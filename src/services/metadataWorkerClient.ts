import type { LocalCoverCandidate, MediaItem, MetadataAuditIssue } from '../types/media';
import { auditLibraryItems } from '../utils/metadataAudit';
import type {
  AuditWorkerRequest,
  AuditWorkerResponse,
} from '../workers/metadataAuditWorker';

export interface AuditRunCallbacks {
  onProgress?: (scannedCount: number, totalCount: number) => void;
  onComplete: (result: {
    scannedCount: number;
    totalCount: number;
    issues: MetadataAuditIssue[];
    autoMatchedArtwork: Record<string, { url: string; fileName: string }>;
  }) => void;
}

/**
 * Manages the dedicated background metadata & artwork Web Worker.
 * Falls back cleanly to a micro-chunked async scan if Web Workers are unavailable.
 */
export class MetadataWorkerClient {
  private worker: Worker | null = null;
  private requestCounter = 0;
  private activeCallbacks = new Map<number, AuditRunCallbacks>();

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (typeof Worker === 'undefined') return null;
    try {
      const worker = new Worker(
        new URL('../workers/metadataAuditWorker.ts', import.meta.url),
        { type: 'module' }
      );
      worker.onmessage = (event: MessageEvent<AuditWorkerResponse>) => {
        const msg = event.data;
        if (!msg) return;
        const cb = this.activeCallbacks.get(msg.requestId);
        if (!cb) return;

        if (msg.type === 'SCAN_PROGRESS') {
          cb.onProgress?.(msg.scannedCount, msg.totalCount);
        } else if (msg.type === 'SCAN_COMPLETE') {
          this.activeCallbacks.delete(msg.requestId);
          cb.onComplete({
            scannedCount: msg.scannedCount,
            totalCount: msg.totalCount,
            issues: msg.issues,
            autoMatchedArtwork: msg.autoMatchedArtwork,
          });
        }
      };
      worker.onerror = () => {
        // Fallback gracefully if worker fails to initialize
        this.worker = null;
      };
      this.worker = worker;
      return worker;
    } catch {
      return null;
    }
  }

  scanLibrary(
    items: MediaItem[],
    coverCandidates: LocalCoverCandidate[],
    callbacks: AuditRunCallbacks
  ): number {
    const requestId = ++this.requestCounter;
    const worker = this.ensureWorker();

    if (worker) {
      this.activeCallbacks.set(requestId, callbacks);
      const payload: AuditWorkerRequest = {
        type: 'SCAN_LIBRARY',
        requestId,
        items,
        coverCandidates,
      };
      worker.postMessage(payload);
      return requestId;
    }

    // Async fallback if Worker API is restricted
    window.setTimeout(() => {
      const { issues, autoMatchedArtwork } = auditLibraryItems(items, coverCandidates);
      callbacks.onComplete({
        scannedCount: items.length,
        totalCount: items.length,
        issues,
        autoMatchedArtwork,
      });
    }, 0);
    return requestId;
  }

  destroy(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.activeCallbacks.clear();
  }
}
