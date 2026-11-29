/// <reference lib="webworker" />

import type { LocalCoverCandidate, MediaItem, MetadataAuditIssue } from '../types/media';
import { auditLibraryItems } from '../utils/metadataAudit';

export interface AuditWorkerRequest {
  type: 'SCAN_LIBRARY';
  requestId: number;
  items: MediaItem[];
  coverCandidates: LocalCoverCandidate[];
}

export type AuditWorkerResponse =
  | {
      type: 'SCAN_PROGRESS';
      requestId: number;
      scannedCount: number;
      totalCount: number;
    }
  | {
      type: 'SCAN_COMPLETE';
      requestId: number;
      scannedCount: number;
      totalCount: number;
      issues: MetadataAuditIssue[];
      autoMatchedArtwork: Record<string, { url: string; fileName: string }>;
    };

const ctx: DedicatedWorkerGlobalScope = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (event: MessageEvent<AuditWorkerRequest>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'SCAN_LIBRARY') return;

  const { requestId, items, coverCandidates } = msg;
  const totalCount = items.length;

  const chunkSize = 25;
  const allIssues: MetadataAuditIssue[] = [];
  const allMatched: Record<string, { url: string; fileName: string }> = {};

  for (let i = 0; i < totalCount; i += chunkSize) {
    const slice = items.slice(i, i + chunkSize);
    const { issues, autoMatchedArtwork } = auditLibraryItems(slice, coverCandidates);
    allIssues.push(...issues);
    Object.assign(allMatched, autoMatchedArtwork);

    ctx.postMessage({
      type: 'SCAN_PROGRESS',
      requestId,
      scannedCount: Math.min(totalCount, i + slice.length),
      totalCount,
    } satisfies AuditWorkerResponse);
  }

  ctx.postMessage({
    type: 'SCAN_COMPLETE',
    requestId,
    scannedCount: totalCount,
    totalCount,
    issues: allIssues,
    autoMatchedArtwork: allMatched,
  } satisfies AuditWorkerResponse);
};
