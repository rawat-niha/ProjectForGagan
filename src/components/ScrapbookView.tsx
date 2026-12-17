import { Camera, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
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
      <section className="flex flex-col justify-between gap-4 border-b border-[#31293C] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs tracking-wider text-[#F2B866]">Shared Scrapbook</p>
          <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#F5EFE6] [text-wrap:balance]">
            Moments &amp; Photographs
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#A89BB2]">
            A quiet keepsake wall for snapshots, inside jokes, and late-night walks together.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToAddMemory}
          className="inline-flex items-center gap-2 rounded-lg border border-[#F2B866]/40 bg-[#F2B866]/10 px-4 py-2 text-sm font-medium text-[#FBE2A8] transition-colors hover:bg-[#F2B866]/20 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          Add Memory
        </button>
      </section>

      {memories.length === 0 ? (
        <div className="rounded-2xl border border-[#31293C] bg-[#1B1622] p-10 text-center">
          <Camera className="mx-auto mb-3 h-7 w-7 text-[#F2B866]/70" aria-hidden="true" />
          <p className="font-display text-lg text-[#F5EFE6]">Your scrapbook is waiting</p>
          <p className="mt-2 text-sm text-[#A89BB2]">
            Add your first photo and memory note from the Writer Desk anytime.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {memories.map((mem, idx) => (
            <figure
              key={mem.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#31293C] bg-[#1B1622] transition-colors hover:border-[#F2B866]/45"
            >
              <button
                type="button"
                onClick={() => setSelected(mem)}
                className="block overflow-hidden text-left cursor-pointer"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#120F17]">
                  <ResilientImage
                    src={mem.imageUrl}
                    alt={mem.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    fallbackTitle={mem.title}
                  />
                </div>
              </button>

              <figcaption className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#A89BB2] tabular-nums">
                    <span>
                      Fig. {idx + 1} · {mem.memoryDate}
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
                              className="font-medium text-[#F48C8C] hover:underline cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-[#A89BB2] hover:text-[#F5EFE6] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(mem.id)}
                            aria-label="Delete memory"
                            className="rounded p-1 text-[#A89BB2] hover:text-[#F48C8C] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <h3 className="mt-2 font-display text-lg font-medium text-[#F5EFE6]">
                    {mem.title}
                  </h3>
                  {mem.caption && (
                    <p className="mt-1.5 text-sm leading-relaxed text-[#A89BB2]">{mem.caption}</p>
                  )}
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {/* Lightbox Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-[#31293C] bg-[#1B1622] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#31293C] px-6 py-4">
              <div className="text-xs text-[#A89BB2] tabular-nums">{selected.memoryDate}</div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close lightbox"
                className="rounded-lg p-1.5 text-[#A89BB2] hover:bg-[#221C2B] hover:text-[#F5EFE6] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-[#120F17]">
              <ResilientImage
                src={selected.imageUrl}
                alt={selected.title}
                className="max-h-[65vh] w-full object-contain"
                fallbackTitle={selected.title}
              />
            </div>
            <div className="p-6">
              <h3 className="font-display text-xl font-medium text-[#F5EFE6]">{selected.title}</h3>
              {selected.caption && (
                <p className="mt-2 text-sm leading-relaxed text-[#D6CCDE]">{selected.caption}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
