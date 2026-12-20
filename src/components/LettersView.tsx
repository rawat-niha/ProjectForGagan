import { BookOpen, Heart, RefreshCw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MEDIA } from '../assets/media';
import type { Letter } from '../types';
import { estimateReadMinutes, formatLetterDate } from './LetterReaderModal';
import { PWAInstallButton } from './PWAInstallButton';
import { ResilientImage } from './ResilientImage';

interface LettersViewProps {
  letters: Letter[];
  boyfriendName: string;
  senderName: string;
  refreshing: boolean;
  onRefresh: () => Promise<void>;
  onOpenLetter: (letter: Letter) => void;
  onToggleFavorite: (id: string) => Promise<void>;
}

type ArchiveFilter = 'all' | 'unread' | 'favorites';

export function LettersView({
  letters,
  boyfriendName,
  senderName,
  refreshing,
  onRefresh,
  onOpenLetter,
  onToggleFavorite,
}: LettersViewProps) {
  const [filter, setFilter] = useState<ArchiveFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const readableLetters = useMemo(
    () => letters.filter((l) => l.kind === 'letter'),
    [letters],
  );

  const unreadCount = useMemo(
    () => readableLetters.filter((l) => !l.isRead).length,
    [readableLetters],
  );

  const favoriteCount = useMemo(
    () => readableLetters.filter((l) => l.isFavorited).length,
    [readableLetters],
  );

  const spotlightLetter = useMemo(() => {
    return (
      readableLetters.find((l) => !l.isRead) ||
      readableLetters.find((l) => l.isFavorited) ||
      readableLetters[0] ||
      null
    );
  }, [readableLetters]);

  const filteredLetters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return readableLetters.filter((l) => {
      if (filter === 'unread' && l.isRead) return false;
      if (filter === 'favorites' && !l.isFavorited) return false;
      if (!q) return true;
      const dateLabel = formatLetterDate(l.createdAt).toLowerCase();
      const signName = (l.signOffName || senderName || '').toLowerCase();
      return (
        dateLabel.includes(q) ||
        l.signOff.toLowerCase().includes(q) ||
        signName.includes(q)
      );
    });
  }, [readableLetters, filter, searchQuery, senderName]);

  return (
    <div className="space-y-12">
      {/* 2-Column Romantic Hero Split */}
      <section className="love-card grid items-stretch gap-8 overflow-hidden rounded-3xl p-6 sm:p-9 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#B82E4B]">
              From your {senderName && senderName.toLowerCase() !== 'your girlfriend' ? senderName : 'Nixie'} · Love letter archive
            </p>
            <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#431A26] sm:text-4xl [text-wrap:balance]">
              Sweet notes waiting for you, {boyfriendName}
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#6E4050] sm:text-base">
              Every letter written for you stays tucked safely here—ready to unfold tonight or
              re-read anytime you miss us.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#855262] tabular-nums">
              <span>{readableLetters.length} saved letters</span>
              <span aria-hidden="true">·</span>
              <span className={unreadCount > 0 ? 'font-semibold text-[#B82E4B]' : ''}>
                {unreadCount} unread
              </span>
              <span aria-hidden="true">·</span>
              <span>{favoriteCount} favorites</span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {spotlightLetter && (
              <button
                type="button"
                onClick={() => onOpenLetter(spotlightLetter)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#B82E4B] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(184,46,75,0.24)] transition-colors hover:bg-[#98223C] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                {spotlightLetter.isRead ? 'Read Latest Letter' : 'Open Unread Letter'}
              </button>
            )}

            <button
              type="button"
              disabled={refreshing}
              onClick={onRefresh}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E5B8C4] bg-[#FFF5F7] px-4 py-2.5 text-sm font-medium text-[#6B2B3E] transition-colors hover:border-[#B82E4B] hover:bg-[#FFEBEF] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 text-[#B82E4B] ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {refreshing ? 'Checking...' : 'Check for New Letters'}
            </button>

            <PWAInstallButton />
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#ECCBD3] bg-[#FCECEF] lg:col-span-5">
          <ResilientImage
            src={MEDIA.bowEnvelopeHero}
            alt="Love letter envelope sealed with a crimson heart on pink and red stripes"
            className="h-72 w-full object-cover object-center lg:h-full"
            fallbackTitle="The NG Post"
          />
        </div>
      </section>

      {/* Complete Always-Available Letters Archive */}
      <section aria-labelledby="archive-heading" className="space-y-6">
        <div className="flex flex-col gap-4 border-b border-[#E9C6CF] pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 id="archive-heading" className="font-display text-2xl font-semibold text-[#431A26]">
              All Posted Letters
            </h2>
            <p className="mt-1 text-sm text-[#7B4B5A]">
              Every letter posted for you stays permanently archived here to revisit anytime.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9E6B7A]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by date..."
                aria-label="Search letters by date"
                className="w-full rounded-xl border border-[#E5BFC9] bg-[#FFFBF8] py-2 pr-3 pl-9 text-sm text-[#431A26] placeholder-[#A87A88] focus:border-[#B82E4B] focus:outline-none sm:w-56"
              />
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-[#E5BFC9] bg-[#FCEEF2] p-1">
              {(
                [
                  { id: 'all', label: `All (${readableLetters.length})` },
                  { id: 'unread', label: `Unread (${unreadCount})` },
                  { id: 'favorites', label: `Favorites (${favoriteCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    filter === tab.id
                      ? 'bg-[#FFFBF8] text-[#B82E4B] shadow-xs'
                      : 'text-[#7B4B5A] hover:text-[#431A26]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredLetters.length === 0 ? (
          <div className="love-card rounded-3xl p-10 text-center">
            <Heart className="mx-auto mb-3 h-6 w-6 text-[#D96B84]" aria-hidden="true" />
            <p className="font-display text-lg font-medium text-[#431A26]">
              {readableLetters.length === 0
                ? 'No letters posted yet'
                : 'No letters match this view yet'}
            </p>
            <p className="mt-2 text-sm text-[#7B4B5A]">
              {readableLetters.length === 0
                ? 'New letters will appear right here as soon as they are sent.'
                : searchQuery
                  ? 'Try clearing your search phrase to view all posted letters.'
                  : 'Switch to All to browse every letter saved in the archive.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {filteredLetters.map((letter) => {
              const isUnread = !letter.isRead;
              const mins = estimateReadMinutes(letter.body);
              const dateLabel = formatLetterDate(letter.createdAt);

              return (
                <article
                  key={letter.id}
                  className={`group flex flex-col justify-between rounded-2xl p-6 transition-all ${
                    isUnread
                      ? 'love-card-unread hover:border-[#B82E4B]'
                      : 'love-card hover:border-[#D98B9E]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div
                        className={`flex flex-wrap items-center gap-2 text-xs tabular-nums ${
                          isUnread ? 'text-[#6E3446]' : 'text-[#855262]'
                        }`}
                      >
                        <span>{mins} min read</span>
                        {isUnread && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#B82E4B]">Unread</span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleFavorite(letter.id)}
                        aria-label={
                          letter.isFavorited ? 'Remove from favorites' : 'Save to favorites'
                        }
                        className="rounded-lg p-1.5 text-[#9B6374] transition-colors hover:bg-[#FCE6EC] hover:text-[#B82E4B] cursor-pointer"
                      >
                        <Heart
                          className={`h-4 w-4 ${
                            letter.isFavorited ? 'fill-[#B82E4B] text-[#B82E4B]' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenLetter(letter)}
                      className="mt-4 block w-full text-left cursor-pointer"
                    >
                      {isUnread ? (
                        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E6B2BF] bg-gradient-to-br from-[#FFF9F6] via-[#FCEEF2] to-[#F9DFE6] px-5 py-6 text-center transition-transform duration-200 group-hover:scale-[1.01]">
                          <div className="relative flex h-20 w-36 items-center justify-center rounded-lg bg-[#FFF8F4] shadow-[0_10px_22px_rgba(128,24,48,0.18)] ring-1 ring-[#DFABB7]">
                            <svg
                              viewBox="0 0 220 128"
                              className="h-full w-full"
                              aria-hidden="true"
                            >
                              <rect x="0" y="0" width="220" height="128" rx="10" fill="#FFF6F2" />
                              <polygon points="0,0 110,72 0,128" fill="#FBE5EA" />
                              <polygon points="220,0 110,72 220,128" fill="#F8DCE3" />
                              <path
                                d="M4 4L110 72L216 4"
                                fill="#F4C7D2"
                                stroke="#DDA0AF"
                                strokeWidth="1.5"
                              />
                              <circle cx="110" cy="70" r="17" fill="#B82E4B" />
                            </svg>
                            <Heart
                              className="pointer-events-none absolute top-[55%] left-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 fill-[#FFF3F6] text-[#FFF3F6]"
                              aria-hidden="true"
                            />
                          </div>
                          <p className="mt-4 font-display text-lg font-semibold text-[#431A26]">
                            {dateLabel}
                          </p>
                          <p className="mt-1 text-xs text-[#7A3F51]">
                            A new letter is waiting · Tap to break the seal
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#F0D6DC] bg-[#FFF6F8] px-5 py-6 text-center transition-colors group-hover:border-[#D98B9E]">
                          <div className="relative flex h-16 w-28 items-center justify-center rounded-lg bg-[#FFFDFB] shadow-[0_6px_16px_rgba(148,48,74,0.1)] ring-1 ring-[#E9C6CF]">
                            <svg
                              viewBox="0 0 220 128"
                              className="h-full w-full"
                              aria-hidden="true"
                            >
                              <rect x="0" y="0" width="220" height="128" rx="10" fill="#FFFBF8" />
                              <polygon points="0,0 110,70 0,128" fill="#FBEFF2" />
                              <polygon points="220,0 110,70 220,128" fill="#F7E5EA" />
                              <path
                                d="M4 128L110 62L216 128"
                                fill="#FFFDFB"
                                stroke="#E6C5CE"
                                strokeWidth="1.5"
                              />
                              <path
                                d="M6 4L110 64L214 4"
                                fill="none"
                                stroke="#D9A3B1"
                                strokeWidth="1.5"
                              />
                            </svg>
                          </div>
                          <p className="mt-4 font-display text-lg font-medium text-[#431A26] group-hover:text-[#98223C]">
                            {dateLabel}
                          </p>
                          <p className="mt-1 text-xs text-[#855262]">
                            Saved keepsake letter
                          </p>
                        </div>
                      )}
                    </button>
                  </div>

                  <div
                    className={`mt-6 flex items-center justify-between border-t pt-4 ${
                      isUnread ? 'border-[#E6B2BF]' : 'border-[#F0D6DC]'
                    }`}
                  >
                    <span
                      className={`font-display text-xs italic ${
                        isUnread ? 'text-[#8E2A44]' : 'text-[#855262]'
                      }`}
                    >
                      From {letter.signOffName || (senderName && senderName.toLowerCase() !== 'your girlfriend' ? senderName : 'Nixie')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenLetter(letter)}
                      className={
                        isUnread
                          ? 'rounded-lg bg-[#B82E4B] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#98223C] cursor-pointer'
                          : 'text-xs font-medium text-[#855262] transition-colors hover:text-[#B82E4B] cursor-pointer'
                      }
                    >
                      {isUnread ? 'Open letter' : 'Read again'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
