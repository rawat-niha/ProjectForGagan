import { ArrowLeft, ArrowRight, Heart, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Letter } from '../types';
import { ResilientImage } from './ResilientImage';

interface LetterReaderModalProps {
  letter: Letter;
  senderName: string;
  boyfriendName: string;
  isWriter: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onToggleFavorite: (id: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function formatLetterDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function estimateReadMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 180));
}

export function LetterReaderModal({
  letter,
  senderName,
  boyfriendName,
  isWriter,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
  onToggleFavorite,
  onDelete,
}: LetterReaderModalProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setConfirmingDelete(false);
  }, [letter.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const paragraphs = letter.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const readMins = estimateReadMinutes(letter.body);

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#0D0A11]/88 px-4 py-8 backdrop-blur-sm sm:py-12"
      role="dialog"
      aria-modal="true"
      aria-labelledby="letter-reader-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mx-auto w-full max-w-3xl rounded-2xl border border-[#31293C] bg-[#1B1622] shadow-2xl">
        {/* Top reading toolbar */}
        <div className="flex items-center justify-between gap-4 border-b border-[#31293C] px-6 py-4 sm:px-10">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#A89BB2] tabular-nums">
            <span>{formatLetterDate(letter.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span>{readMins} min read</span>
            {letter.kind === 'open_when' && letter.openWhenPrompt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#F2B866]">{letter.openWhenPrompt}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleFavorite(letter.id)}
              aria-label={letter.isFavorited ? 'Remove from favorites' : 'Save to favorites'}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                letter.isFavorited
                  ? 'border-[#F2B866]/50 bg-[#F2B866]/15 text-[#FBE2A8]'
                  : 'border-[#31293C] bg-[#120F17] text-[#A89BB2] hover:text-[#F5EFE6]'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${letter.isFavorited ? 'fill-[#F2B866] text-[#F2B866]' : ''}`}
                aria-hidden="true"
              />
              {letter.isFavorited ? 'Saved' : 'Save'}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close letter"
              className="rounded-lg p-1.5 text-[#A89BB2] transition-colors hover:bg-[#221C2B] hover:text-[#F5EFE6] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Reading Sheet */}
        <article className="px-6 py-8 sm:px-12 sm:py-10">
          {letter.imageUrl && (
            <div className="mb-8 overflow-hidden rounded-xl border border-[#31293C]">
              <ResilientImage
                src={letter.imageUrl}
                alt={letter.title}
                className="max-h-80 w-full object-cover"
                fallbackTitle={letter.title}
              />
            </div>
          )}

          <div className="mx-auto max-w-prose">
            <p className="text-sm text-[#A89BB2]">Dear {boyfriendName},</p>

            <h2
              id="letter-reader-title"
              className="mt-2 font-display text-2xl font-medium tracking-tight text-[#F5EFE6] sm:text-3xl [text-wrap:balance]"
            >
              {letter.title}
            </h2>

            <div className="my-6 border-t border-[#31293C]" />

            <div className="space-y-5 text-[16px] leading-[1.8] text-[#EDE4D8]">
              {paragraphs.map((para, idx) => (
                <p
                  key={idx}
                  className={
                    idx === 0
                      ? 'whitespace-pre-line first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-display first-letter:text-5xl first-letter:font-medium first-letter:leading-none first-letter:text-[#F2B866]'
                      : 'whitespace-pre-line'
                  }
                >
                  {para}
                </p>
              ))}
            </div>

            <div className="mt-10 border-t border-[#31293C] pt-6">
              <p className="font-display text-lg italic text-[#F2B866]">{letter.signOff}</p>
              <p className="mt-1 text-sm text-[#D6CCDE]">{senderName}</p>
            </div>
          </div>
        </article>

        {/* Bottom Archive Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#31293C] bg-[#16121C] px-6 py-4 rounded-b-2xl sm:px-10">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              disabled={!hasPrev}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#31293C] px-3 py-1.5 text-xs font-medium text-[#D6CCDE] transition-colors hover:border-[#F2B866]/45 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Newer
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#31293C] px-3 py-1.5 text-xs font-medium text-[#D6CCDE] transition-colors hover:border-[#F2B866]/45 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              Older
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {isWriter && onDelete && (
            <div className="flex items-center gap-2">
              {!confirmingDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-[#A89BB2] hover:text-[#F48C8C] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete letter
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#A89BB2]">Remove permanently?</span>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={async () => {
                      setDeleting(true);
                      await onDelete(letter.id);
                      setDeleting(false);
                    }}
                    className="rounded-lg bg-[#7F1D1D] px-3 py-1 text-xs font-medium text-white hover:bg-[#991B1B] cursor-pointer"
                  >
                    {deleting ? 'Removing...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="rounded-lg border border-[#31293C] px-2.5 py-1 text-xs text-[#D6CCDE] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
