import { Bell, BellOff, BookOpen, Heart, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Letter } from '../types';
import { estimateReadMinutes, formatLetterDate } from './LetterReaderModal';
import { PWAInstallButton } from './PWAInstallButton';
import { ResilientImage } from './ResilientImage';

interface LettersViewProps {
  letters: Letter[];
  boyfriendName: string;
  senderName: string;
  pushSupported: boolean;
  pushSubscribed: boolean;
  pushBusy: boolean;
  pushFeedback: string | null;
  onEnablePush: () => Promise<void>;
  onDisablePush: () => Promise<void>;
  onOpenLetter: (letter: Letter) => void;
  onToggleFavorite: (id: string) => Promise<void>;
}

type ArchiveFilter = 'all' | 'unread' | 'favorites';

export function LettersView({
  letters,
  boyfriendName,
  senderName,
  pushSupported,
  pushSubscribed,
  pushBusy,
  pushFeedback,
  onEnablePush,
  onDisablePush,
  onOpenLetter,
  onToggleFavorite,
}: LettersViewProps) {
  const [filter, setFilter] = useState<ArchiveFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Show all regular letters plus any Open When letters that have already been unsealed
  const readableLetters = useMemo(
    () => letters.filter((l) => l.kind === 'letter' || !l.isSealed),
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
      return (
        l.title.toLowerCase().includes(q) ||
        l.body.toLowerCase().includes(q) ||
        (l.openWhenPrompt && l.openWhenPrompt.toLowerCase().includes(q))
      );
    });
  }, [readableLetters, filter, searchQuery]);

  return (
    <div className="space-y-12">
      {/* 2-Column Hero Split */}
      <section className="grid items-stretch gap-8 rounded-2xl border border-[#31293C] bg-[#1B1622] p-6 sm:p-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <p className="text-xs tracking-wider text-[#F2B866]">
              From {senderName} · Permanent Letter Archive
            </p>
            <h1 className="mt-3 font-display text-3xl font-medium tracking-tight text-[#F5EFE6] sm:text-4xl [text-wrap:balance]">
              Cozy notes waiting for you, {boyfriendName}
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#D6CCDE] sm:text-base">
              Every letter written for you stays tucked safely here—ready to open tonight or
              re-read anytime you miss us.
            </p>

            {/* Unboxed Summary Strip */}
            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#A89BB2] tabular-nums">
              <span>{readableLetters.length} saved letters</span>
              <span aria-hidden="true">·</span>
              <span className={unreadCount > 0 ? 'text-[#FBE2A8] font-medium' : ''}>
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
                className="inline-flex items-center gap-2 rounded-lg bg-[#F2B866] px-5 py-2.5 text-sm font-semibold text-[#120F17] transition-colors hover:bg-[#FBE2A8] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                {spotlightLetter.isRead ? 'Read Latest Letter' : 'Open Unread Letter'}
              </button>
            )}

            {pushSupported && (
              <button
                type="button"
                disabled={pushBusy}
                onClick={pushSubscribed ? onDisablePush : onEnablePush}
                className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  pushSubscribed
                    ? 'border-[#31293C] bg-[#120F17] text-[#D6CCDE] hover:border-[#F2B866]/45'
                    : 'border-[#F2B866]/40 bg-[#F2B866]/10 text-[#FBE2A8] hover:bg-[#F2B866]/20'
                }`}
              >
                {pushSubscribed ? (
                  <>
                    <BellOff className="h-4 w-4 text-[#A89BB2]" aria-hidden="true" />
                    Push Alerts On
                  </>
                ) : (
                  <>
                    <Bell className="h-4 w-4 text-[#F2B866]" aria-hidden="true" />
                    {pushBusy ? 'Enabling...' : 'Enable Push Alerts'}
                  </>
                )}
              </button>
            )}

            <PWAInstallButton />
          </div>

          {pushFeedback && <p className="mt-3 text-xs text-[#FBE2A8]">{pushFeedback}</p>}
        </div>

        <div className="overflow-hidden rounded-xl border border-[#31293C] lg:col-span-5">
          <ResilientImage
            src="/src/assets/images/hero_fairy_lights_desk_1797453495578.jpg"
            alt="Writing desk lit by warm fairy lights at night"
            className="h-64 w-full object-cover lg:h-full"
            fallbackTitle="Midnight Post"
          />
        </div>
      </section>

      {/* Complete Always-Available Letters Archive */}
      <section aria-labelledby="archive-heading" className="space-y-6">
        <div className="flex flex-col gap-4 border-b border-[#31293C] pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 id="archive-heading" className="font-display text-2xl font-medium text-[#F5EFE6]">
              All Posted Letters
            </h2>
            <p className="mt-1 text-sm text-[#A89BB2]">
              Every note and opened envelope stays permanently archived for you to revisit anytime.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#A89BB2]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search letters..."
                aria-label="Search letters"
                className="w-full rounded-lg border border-[#31293C] bg-[#1B1622] py-2 pr-3 pl-9 text-sm text-[#F5EFE6] placeholder-[#6F647B] focus:border-[#F2B866] focus:outline-none sm:w-56"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-[#31293C] bg-[#1B1622] p-1">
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
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    filter === tab.id
                      ? 'bg-[#221C2B] text-[#FBE2A8]'
                      : 'text-[#A89BB2] hover:text-[#F5EFE6]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredLetters.length === 0 ? (
          <div className="rounded-2xl border border-[#31293C] bg-[#1B1622] p-10 text-center">
            <p className="font-display text-lg text-[#F5EFE6]">No letters match this view yet</p>
            <p className="mt-2 text-sm text-[#A89BB2]">
              {searchQuery
                ? 'Try clearing your search phrase to view all posted letters.'
                : 'Switch to All to browse every letter saved in the archive.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {filteredLetters.map((letter) => {
              const excerpt =
                letter.body.length > 170 ? `${letter.body.slice(0, 170).trim()}...` : letter.body;
              const mins = estimateReadMinutes(letter.body);

              return (
                <article
                  key={letter.id}
                  className="group flex flex-col justify-between rounded-2xl border border-[#31293C] bg-[#1B1622] p-6 transition-colors hover:border-[#F2B866]/45"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#A89BB2] tabular-nums">
                        <span>{formatLetterDate(letter.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{mins} min read</span>
                        {!letter.isRead && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-[#F2B866]">Unread</span>
                          </>
                        )}
                        {letter.kind === 'open_when' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Open When</span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleFavorite(letter.id)}
                        aria-label={
                          letter.isFavorited ? 'Remove from favorites' : 'Save to favorites'
                        }
                        className="rounded-md p-1.5 text-[#A89BB2] transition-colors hover:bg-[#221C2B] hover:text-[#FBE2A8] cursor-pointer"
                      >
                        <Heart
                          className={`h-4 w-4 ${
                            letter.isFavorited ? 'fill-[#F2B866] text-[#F2B866]' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenLetter(letter)}
                      className="mt-3 block w-full text-left cursor-pointer"
                    >
                      <h3 className="font-display text-xl font-medium text-[#F5EFE6] transition-colors group-hover:text-[#FBE2A8] [text-wrap:balance]">
                        {letter.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#A89BB2]">{excerpt}</p>
                    </button>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-[#31293C] pt-4">
                    <span className="text-xs italic text-[#D6CCDE]">{letter.signOff}</span>
                    <button
                      type="button"
                      onClick={() => onOpenLetter(letter)}
                      className="text-xs font-medium text-[#F2B866] hover:text-[#FBE2A8] cursor-pointer"
                    >
                      {letter.isRead ? 'Read again' : 'Open letter'}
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
