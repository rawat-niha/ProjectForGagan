import { Camera, Heart, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MEDIA } from '../assets/media';
import type { Memory } from '../types';
import { ResilientImage } from './ResilientImage';

interface ScrapbookViewProps {
  memories: Memory[];
  isWriter: boolean;
  onGoToAddMemory: () => void;
  onDeleteMemory: (id: string) => Promise<void>;
}

export function ScrapbookView({
  memories,
  isWriter,
  onGoToAddMemory,
  onDeleteMemory,
}: ScrapbookViewProps) {
  const [selected, setSelected] = useState<Memory | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="space-y-10">
      {/* Romantic Postage Stamps Scrapbook Banner */}
      <section
        className="flex flex-col justify-between gap-4 overflow-hidden rounded-3xl border border-[#ECCBD3] p-6 shadow-[0_12px_32px_rgba(148,48,74,0.1)] sm:flex-row sm:items-end sm:p-9"
        style={{
          backgroundImage: `linear-gradient(100deg, rgba(255, 250, 248, 0.92) 0%, rgba(255, 243, 246, 0.84) 60%, rgba(255, 240, 244, 0.56) 100%), url(${MEDIA.loveStampsBg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div>
          <p className="text-xs font-medium tracking-wide text-[#B82E4B]">Shared Scrapbook</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#431A26] sm:text-4xl [text-wrap:balance]">
            Moments &amp; Photographs
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#5C2F3E] sm:text-base">
            A keepsake album for favorite snapshots, inside jokes, and all the little days together.
          </p>
        </div>

        {isWriter && (
          <button
            type="button"
            onClick={onGoToAddMemory}
            className="inline-flex items-center gap-2 rounded-xl bg-[#B82E4B] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(184,46,75,0.22)] transition-colors hover:bg-[#98223C] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            Add Memory
          </button>
        )}
      </section>

      {memories.length === 0 ? (
        <div className="love-card rounded-3xl p-10 text-center">
          <Heart className="mx-auto mb-3 h-7 w-7 text-[#D96B84]" aria-hidden="true" />
          <p className="font-display text-lg font-medium text-[#431A26]">
            Your scrapbook is waiting
          </p>
          <p className="mt-2 text-sm text-[#7B4B5A]">
            Favorite photos and memory notes will be tucked safely onto this page.
          </p>
        </div>
      ) : (
        <div className="grid gap-7 md:grid-cols-2 lg:grid-cols-3">
          {memories.map((mem, idx) => (
            <figure
              key={mem.id}
              className="group flex flex-col rounded-2xl border border-[#ECCBD3] bg-[#FFFDFB] p-3 pb-5 shadow-[0_12px_28px_rgba(148,48,74,0.1)] transition-transform duration-200 hover:-translate-y-1"
            >
              <button
                type="button"
                onClick={() => setSelected(mem)}
                className="relative block overflow-hidden rounded-xl text-left cursor-pointer"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#FCEEF2]">
                  <ResilientImage
                    src={mem.imageUrl}
                    alt={mem.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    fallbackTitle={mem.title}
                  />
                </div>
              </button>

              <figcaption className="flex flex-1 flex-col justify-between px-2 pt-4">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#855262] tabular-nums">
                    <span>
                      No. {idx + 1} · {mem.memoryDate}
                    </span>
                    {isWriter && (
                      <div>
                        {confirmDeleteId === mem.id ? (
                          <span className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteMemory(mem.id);
                                setConfirmDeleteId(null);
                              }}
                              className="font-medium text-[#B91C1C] hover:underline cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-[#855262] hover:text-[#431A26] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(mem.id)}
                            aria-label="Delete memory"
                            className="rounded p-1 text-[#855262] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <h3 className="mt-2 font-display text-lg font-semibold text-[#431A26]">
                    {mem.title}
                  </h3>
                  {mem.caption && (
                    <p className="mt-1.5 text-sm leading-relaxed text-[#6B3E4C]">{mem.caption}</p>
                  )}
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {/* Keepsake Lightbox Modal framed with romantic postage stamps */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
          style={{
            backgroundImage: `linear-gradient(180deg, rgba(255, 240, 244, 0.72), rgba(252, 228, 236, 0.74)), url(${MEDIA.loveStampsBg})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <div className="w-full max-w-3xl overflow-hidden rounded-3xl border border-[#E5B8C4] bg-[#FFFDFB] shadow-[0_28px_70px_rgba(96,20,42,0.28)]">
            <div className="flex items-center justify-between border-b border-[#F0D6DC] px-6 py-4">
              <div className="text-xs font-medium text-[#855262] tabular-nums">
                {selected.memoryDate}
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close lightbox"
                className="rounded-lg p-1.5 text-[#855262] hover:bg-[#FCECEF] hover:text-[#431A26] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-[#FFF5F7]">
              <ResilientImage
                src={selected.imageUrl}
                alt={selected.title}
                className="max-h-[65vh] w-full object-contain"
                fallbackTitle={selected.title}
              />
            </div>
            <div className="p-6">
              <h3 className="font-display text-xl font-semibold text-[#431A26]">
                {selected.title}
              </h3>
              {selected.caption && (
                <p className="mt-2 text-sm leading-relaxed text-[#5C2F3E]">{selected.caption}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
