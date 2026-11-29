import { Film, Music } from 'lucide-react';
import { useState } from 'react';
import type { MediaKind } from '../types/media';

interface MediaArtworkProps {
  src?: string;
  title: string;
  kind: MediaKind;
  className?: string;
  aspect?: 'video' | 'square';
}

export function MediaArtwork({
  src,
  title,
  kind,
  className = '',
  aspect = kind === 'video' ? 'video' : 'square',
}: MediaArtworkProps) {
  const [failed, setFailed] = useState(false);

  const aspectClass = aspect === 'video' ? 'aspect-video' : 'aspect-square';

  if (src && !failed) {
    return (
      <div
        className={`relative overflow-hidden bg-neutral-200/80 dark:bg-neutral-800 ${aspectClass} ${className}`}
      >
        <img
          src={src}
          alt={title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  // Deterministic subtle surface gradient fallback for items without artwork
  const seed = title.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const palettes = [
    'from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900',
    'from-zinc-200 to-neutral-300 dark:from-zinc-800 dark:to-neutral-900',
    'from-stone-200 to-zinc-300 dark:from-stone-800 dark:to-zinc-900',
    'from-sky-100 to-slate-200 dark:from-slate-800 dark:to-sky-950',
  ];
  const gradient = palettes[seed % palettes.length];

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br ${gradient} text-neutral-500 dark:text-neutral-400 ${aspectClass} ${className}`}
      aria-label={`${title} artwork`}
    >
      {kind === 'video' ? (
        <Film className="h-7 w-7 opacity-60" strokeWidth={1.6} aria-hidden="true" />
      ) : (
        <Music className="h-7 w-7 opacity-60" strokeWidth={1.6} aria-hidden="true" />
      )}
    </div>
  );
}
