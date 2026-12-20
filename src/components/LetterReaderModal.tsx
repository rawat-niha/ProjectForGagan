import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Heart,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MEDIA } from '../assets/media';
import type { Letter } from '../types';
import { ResilientImage } from './ResilientImage';

interface LetterReaderModalProps {
  letter: Letter;
  senderName: string;
  boyfriendName?: string;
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

function splitParagraphIntoChunks(paragraph: string, maxChars: number): string[] {
  if (paragraph.length <= maxChars) return [paragraph];
  const sentences = paragraph.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [paragraph];
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if (!current) {
      current = trimmed;
    } else if (current.length + 1 + trimmed.length <= maxChars) {
      current += ' ' + trimmed;
    } else {
      chunks.push(current);
      current = trimmed;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function paginateLetterBody(body: string, hasImage: boolean): string[][] {
  const rawParagraphs = body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (rawParagraphs.length === 0) return [['']];

  const firstPageBudget = hasImage ? 340 : 540;
  const nextPageBudget = 680;
  const expanded: string[] = [];

  for (const para of rawParagraphs) {
    expanded.push(...splitParagraphIntoChunks(para, nextPageBudget));
  }

  const pages: string[][] = [];
  let currentPage: string[] = [];
  let currentLen = 0;

  for (const chunk of expanded) {
    const budget = pages.length === 0 ? firstPageBudget : nextPageBudget;
    if (currentPage.length > 0 && currentLen + chunk.length + 24 > budget) {
      pages.push(currentPage);
      currentPage = [chunk];
      currentLen = chunk.length;
    } else {
      currentPage.push(chunk);
      currentLen += chunk.length + 24;
    }
  }

  if (currentPage.length > 0) {
    pages.push(currentPage);
  }

  return pages;
}

export function LetterReaderModal({
  letter,
  senderName,
  isWriter,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
  onToggleFavorite,
  onDelete,
}: LetterReaderModalProps) {
  const [stage, setStage] = useState<'envelope' | 'opening' | 'open'>('envelope');
  const [pageIndex, setPageIndex] = useState(0);
  const [turnDirection, setTurnDirection] = useState<'next' | 'prev' | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const openTimerRef = useRef<number | null>(null);

  const pages = useMemo(
    () => paginateLetterBody(letter.body, Boolean(letter.imageUrl)),
    [letter.body, letter.imageUrl],
  );
  const totalPages = pages.length;
  const isFirstPage = pageIndex === 0;
  const isLastPage = pageIndex >= totalPages - 1;
  const readMins = estimateReadMinutes(letter.body);

  // Reset state whenever switching to another letter
  useEffect(() => {
    setConfirmingDelete(false);
    setPageIndex(0);
    setTurnDirection(null);
    setStage((prev) => (prev === 'open' ? 'open' : 'envelope'));
  }, [letter.id]);

  useEffect(() => {
    return () => {
      if (openTimerRef.current) window.clearTimeout(openTimerRef.current);
    };
  }, []);

  const handleOpenEnvelope = () => {
    if (stage !== 'envelope') return;
    setStage('opening');
    openTimerRef.current = window.setTimeout(() => {
      setStage('open');
    }, 520);
  };

  const goToNextPage = () => {
    if (isLastPage) return;
    setTurnDirection('next');
    setPageIndex((p) => Math.min(totalPages - 1, p + 1));
  };

  const goToPrevPage = () => {
    if (isFirstPage) return;
    setTurnDirection('prev');
    setPageIndex((p) => Math.max(0, p - 1));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (stage === 'envelope' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleOpenEnvelope();
      } else if (stage === 'open' && e.key === 'ArrowRight') {
        if (!isLastPage) goToNextPage();
      } else if (stage === 'open' && e.key === 'ArrowLeft') {
        if (!isFirstPage) goToPrevPage();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const currentParagraphs = pages[pageIndex] || [''];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto px-4 py-6 sm:px-6 sm:py-8"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(255, 236, 240, 0.56) 0%, rgba(252, 226, 234, 0.5) 100%), url(${MEDIA.romanticEnvelopesBg})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={letter.openWhenPrompt || 'Personal letter'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Clean floating top controls */}
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 pb-4">
        <div className="flex flex-wrap items-center gap-2 rounded-full bg-[#4A1C2A]/80 px-3.5 py-1.5 text-xs text-[#FFF3F6] backdrop-blur-md tabular-nums shadow-sm">
          <span>{formatLetterDate(letter.createdAt)}</span>
          <span aria-hidden="true">·</span>
          <span>{readMins} min read</span>
          {letter.kind === 'open_when' && letter.openWhenPrompt && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#FFD6E0]">{letter.openWhenPrompt}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleFavorite(letter.id)}
            aria-label={letter.isFavorited ? 'Remove from favorites' : 'Save to favorites'}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium backdrop-blur-md shadow-sm transition-colors cursor-pointer ${
              letter.isFavorited
                ? 'bg-[#B82E4B] text-white hover:bg-[#98223C]'
                : 'bg-[#4A1C2A]/80 text-[#FFF3F6] hover:bg-[#4A1C2A]'
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${letter.isFavorited ? 'fill-white text-white' : ''}`}
              aria-hidden="true"
            />
            {letter.isFavorited ? 'Saved' : 'Save'}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close letter"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#4A1C2A]/80 text-[#FFF3F6] backdrop-blur-md shadow-sm transition-colors hover:bg-[#4A1C2A] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Center Stage: Closed Real Envelope -> Opened Multi-Page Stationery */}
      <div className="stationery-perspective mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center py-2">
        {stage !== 'open' ? (
          <button
            type="button"
            onClick={handleOpenEnvelope}
            className="group relative w-full max-w-lg cursor-pointer text-left focus:outline-none"
            aria-label="Open envelope to read letter"
          >
            {/* Outer Envelope Body */}
            <div className="relative overflow-hidden rounded-2xl bg-[#FFF6EE] shadow-[0_28px_60px_rgba(74,18,34,0.34)] ring-1 ring-[#D99AA8]/55 transition-transform duration-300 group-hover:-translate-y-1">
              {/* Envelope Folded Inner Side Triangles */}
              <svg
                viewBox="0 0 520 340"
                className="block h-auto w-full"
                aria-hidden="true"
              >
                <rect x="0" y="0" width="520" height="340" fill="#FDEEEF" />
                <polygon points="0,0 260,185 0,340" fill="#F9DDE2" />
                <polygon points="520,0 260,185 520,340" fill="#F7D5DC" />
                <polygon points="0,340 260,152 520,340" fill="#FFF7F2" stroke="#E2B2BD" strokeWidth="1.5" />
              </svg>

              {/* Top Flap (flips open in 3D!) */}
              <div
                className={`envelope-flap pointer-events-none absolute top-0 right-0 left-0 z-10 ${
                  stage === 'opening' ? 'envelope-flap-open' : ''
                }`}
              >
                <svg viewBox="0 0 520 205" className="block w-full" aria-hidden="true">
                  <polygon
                    points="0,0 520,0 260,192"
                    fill="#F4C7D1"
                    stroke="#DC9FAE"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>

              {/* Crimson Heart Wax Seal */}
              <div
                className={`absolute top-[48%] left-1/2 z-20 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#B5354B] shadow-[0_8px_20px_rgba(110,20,38,0.4)] ring-4 ring-[#C84A60]/40 transition-all duration-300 ${
                  stage === 'opening'
                    ? 'scale-110 opacity-0'
                    : 'group-hover:scale-105'
                }`}
              >
                <Heart className="h-7 w-7 fill-[#FFF4F6] text-[#FFF4F6]" aria-hidden="true" />
              </div>

              {/* Minimal envelope front label — no subject/title */}
              <div className="pointer-events-none absolute right-6 bottom-5 left-6 z-10 text-center">
                <p className="font-display text-lg font-medium text-[#4D2230] sm:text-xl [text-wrap:balance]">
                  {letter.kind === 'open_when' && letter.openWhenPrompt
                    ? letter.openWhenPrompt
                    : formatLetterDate(letter.createdAt)}
                </p>
                <p className="mt-1 text-xs font-medium tracking-wide text-[#9E4F63]">
                  Tap the wax seal to open
                </p>
              </div>
            </div>
          </button>
        ) : (
          <div className="relative w-full animate-letter-rise">
            {/* Stacked paper sheets underneath when multiple pages exist */}
            {totalPages > 1 && (
              <>
                <div
                  className="pointer-events-none absolute inset-x-3 -bottom-2.5 h-6 rounded-b-xl bg-[#F4E6DC] shadow-md ring-1 ring-[#D9B8B8]/50"
                  aria-hidden="true"
                />
                {totalPages > 2 && (
                  <div
                    className="pointer-events-none absolute inset-x-6 -bottom-4.5 h-6 rounded-b-xl bg-[#EBD7CC] shadow-sm ring-1 ring-[#CFA9AA]/45"
                    aria-hidden="true"
                  />
                )}
              </>
            )}

            {/* Open Stationery Sheet */}
            <article
              key={`${letter.id}-${pageIndex}`}
              className={`stationery-paper relative flex min-h-[430px] w-full flex-col justify-between overflow-hidden rounded-xl px-7 py-8 sm:min-h-[490px] sm:px-12 sm:py-10 ${
                turnDirection === 'next'
                  ? 'animate-page-next'
                  : turnDirection === 'prev'
                    ? 'animate-page-prev'
                    : ''
              }`}
            >
              {/* Delicate corner fold accent on top-right */}
              <div
                className="pointer-events-none absolute top-0 right-0 h-10 w-10 bg-gradient-to-bl from-[#EDD6D8] via-[#F7E7E5] to-transparent"
                aria-hidden="true"
              />

              <div>
                {/* Minimal top flourish — no title or greeting header */}
                {isFirstPage ? (
                  <div className="mb-6 flex items-center gap-3" aria-hidden="true">
                    <span className="h-px flex-1 bg-[#DC9FAE]/55" />
                    <Heart className="h-3.5 w-3.5 fill-[#C2455B] text-[#C2455B]" />
                    <span className="h-px flex-1 bg-[#DC9FAE]/55" />
                  </div>
                ) : (
                  <div className="mb-5 flex items-center justify-between border-b border-[#DC9FAE]/40 pb-2.5 text-xs italic text-[#8A5B69]">
                    <span>{formatLetterDate(letter.createdAt)}</span>
                    <span className="shrink-0 tabular-nums">
                      Page {pageIndex + 1} of {totalPages}
                    </span>
                  </div>
                )}

                {/* Taped Polaroid photo on Page 1 if attached */}
                {isFirstPage && letter.imageUrl && (
                  <div className="relative mx-auto mb-6 max-w-sm rotate-[-0.8deg] rounded-sm bg-white p-2.5 pb-6 shadow-[0_10px_24px_rgba(74,24,38,0.16)] ring-1 ring-[#E2C9CD]">
                    <div
                      className="pointer-events-none absolute -top-2.5 left-1/2 h-5 w-16 -translate-x-1/2 rotate-[2deg] bg-[#F5D6DE]/80 shadow-xs"
                      aria-hidden="true"
                    />
                    <ResilientImage
                      src={letter.imageUrl}
                      alt="Attached letter photograph"
                      className="max-h-56 w-full object-cover"
                      fallbackTitle="The NG Post"
                    />
                  </div>
                )}

                {/* Letter Body Text */}
                <div className="space-y-4 font-display text-[17px] leading-[32px] text-[#3F232D] sm:text-[18px]">
                  {currentParagraphs.map((para, idx) => (
                    <p
                      key={idx}
                      className={
                        isFirstPage && idx === 0 && !letter.imageUrl
                          ? 'whitespace-pre-line first-letter:float-left first-letter:mr-2.5 first-letter:mt-1 first-letter:font-display first-letter:text-5xl first-letter:font-semibold first-letter:leading-[0.9] first-letter:text-[#B5354B]'
                          : 'whitespace-pre-line'
                      }
                    >
                      {para}
                    </p>
                  ))}
                </div>

                {/* Handwritten-feel Sign-Off on Final Page */}
                {isLastPage && (
                  <div className="mt-9 pt-4">
                    <p className="font-display text-xl italic text-[#B5354B]">{letter.signOff}</p>
                    <p className="mt-1 text-sm font-medium text-[#5A3240]">
                      {letter.signOffName || (senderName && senderName.toLowerCase() !== 'your girlfriend' ? senderName : 'Nixie')}
                    </p>
                  </div>
                )}
              </div>

              {/* Paper Footer: Real Page Turning Controls */}
              <div className="mt-10 flex items-center justify-between gap-3 border-t border-[#DC9FAE]/40 pt-4 text-xs text-[#7D4F5E]">
                {totalPages > 1 ? (
                  <>
                    <button
                      type="button"
                      onClick={goToPrevPage}
                      disabled={isFirstPage}
                      className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium text-[#6B3345] transition-colors hover:bg-[#F5DCE2] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      Prev page
                    </button>

                    <span className="font-medium tracking-wide tabular-nums">
                      Page {pageIndex + 1} of {totalPages}
                    </span>

                    <button
                      type="button"
                      onClick={goToNextPage}
                      disabled={isLastPage}
                      className="inline-flex items-center gap-1 rounded-md bg-[#B5354B] px-3 py-1.5 font-semibold text-white transition-colors hover:bg-[#99293D] disabled:bg-[#E7CCD2] disabled:text-[#8A616E] cursor-pointer disabled:cursor-not-allowed"
                    >
                      Next page
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <div className="flex w-full items-center justify-between">
                    <span className="italic">{formatLetterDate(letter.createdAt)}</span>
                    <button
                      type="button"
                      onClick={() => setStage('envelope')}
                      className="font-medium text-[#9E4F63] hover:text-[#6B3345] cursor-pointer"
                    >
                      Fold back in envelope
                    </button>
                  </div>
                )}
              </div>
            </article>
          </div>
        )}
      </div>

      {/* Bottom Archive Controls (separate from turning pages inside the letter) */}
      <div className="mx-auto mt-6 flex w-full max-w-2xl flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrev}
            disabled={!hasPrev}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#4A1C2A]/80 px-3.5 py-1.5 text-xs font-medium text-[#FFF3F6] backdrop-blur-md shadow-sm transition-colors hover:bg-[#4A1C2A] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Newer letter
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={!hasNext}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#4A1C2A]/80 px-3.5 py-1.5 text-xs font-medium text-[#FFF3F6] backdrop-blur-md shadow-sm transition-colors hover:bg-[#4A1C2A] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            Older letter
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {isWriter && onDelete && (
          <div className="flex items-center gap-2">
            {!confirmingDelete ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#4A1C2A]/80 px-3.5 py-1.5 text-xs font-medium text-[#FFD9E3] backdrop-blur-md shadow-sm hover:bg-[#991B1B] hover:text-white cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete letter
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-full bg-[#4A1C2A]/92 px-3.5 py-1.5 backdrop-blur-md shadow-sm">
                <span className="text-xs text-[#FFF3F6]">Remove permanently?</span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    await onDelete(letter.id);
                    setDeleting(false);
                  }}
                  className="rounded-full bg-[#B91C1C] px-3 py-1 text-xs font-medium text-white hover:bg-[#991B1B] cursor-pointer"
                >
                  {deleting ? 'Removing...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="rounded-full bg-white/15 px-2.5 py-1 text-xs text-white hover:bg-white/25 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
