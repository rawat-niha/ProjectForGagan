import { BookOpen, Heart, Mail } from 'lucide-react';
import { useState } from 'react';
import { MEDIA } from '../assets/media';
import type { Letter } from '../types';
import { formatLetterDate } from './LetterReaderModal';

interface OpenWhenViewProps {
  letters: Letter[];
  onUnsealEnvelope: (id: string) => Promise<void>;
  onOpenLetter: (letter: Letter) => void;
}

export function OpenWhenView({ letters, onUnsealEnvelope, onOpenLetter }: OpenWhenViewProps) {
  const [unsealingId, setUnsealingId] = useState<string | null>(null);

  const openWhenLetters = letters.filter((l) => l.kind === 'open_when');
  const sealed = openWhenLetters.filter((l) => l.isSealed);
  const opened = openWhenLetters.filter((l) => !l.isSealed);

  const handleBreakSeal = async (id: string) => {
    setUnsealingId(id);
    try {
      await onUnsealEnvelope(id);
    } finally {
      setUnsealingId(null);
    }
  };

  return (
    <div className="space-y-12">
      {/* Romantic Damask Banner Header */}
      <section
        className="overflow-hidden rounded-3xl border border-[#E5B8C4] p-6 shadow-[0_12px_32px_rgba(148,48,74,0.12)] sm:p-9"
        style={{
          backgroundImage: `linear-gradient(100deg, rgba(255, 250, 246, 0.94) 0%, rgba(255, 244, 247, 0.88) 58%, rgba(255, 240, 244, 0.65) 100%), url(${MEDIA.damaskLovePattern})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <p className="text-xs font-medium tracking-wide text-[#B82E4B]">Mood Envelopes</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#431A26] sm:text-4xl [text-wrap:balance]">
          Open When Letters
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#5C2F3E] sm:text-base">
          Sealed envelopes saved for the exact moments you need a piece of my heart. Break the wax
          seal whenever the moment arrives—and once opened, each letter stays unlocked here forever.
        </p>
      </section>

      {openWhenLetters.length === 0 ? (
        <div className="love-card rounded-3xl p-10 text-center">
          <Mail className="mx-auto mb-3 h-7 w-7 text-[#D96B84]" aria-hidden="true" />
          <p className="font-display text-lg font-medium text-[#431A26]">
            No Open When envelopes yet
          </p>
          <p className="mt-2 text-sm text-[#7B4B5A]">
            Sealed mood envelopes for rainy days, late nights, and celebrations will appear here.
          </p>
        </div>
      ) : (
        <>
          {/* Sealed Envelopes */}
          <section className="space-y-5">
            <div className="flex items-center justify-between border-b border-[#E9C6CF] pb-3">
              <h2 className="font-display text-2xl font-semibold text-[#431A26]">
                Waiting to Be Opened
              </h2>
              <span className="text-xs font-medium text-[#B82E4B] tabular-nums">
                {sealed.length} sealed
              </span>
            </div>

            {sealed.length === 0 ? (
              <p className="love-card rounded-2xl p-6 text-sm text-[#7B4B5A]">
                You have opened every waiting envelope. Check back anytime or re-read your unlocked
                letters below.
              </p>
            ) : (
              <div className="grid gap-6 md:grid-cols-2">
                {sealed.map((item) => (
                  <article
                    key={item.id}
                    className="love-card-unread flex flex-col justify-between overflow-hidden rounded-3xl p-6"
                  >
                    <div>
                      {/* Heirloom damask-framed sealed envelope visual */}
                      <div
                        className="mb-5 flex items-center justify-center rounded-2xl border border-[#E6B2BF] py-7"
                        style={{
                          backgroundImage: `linear-gradient(180deg, rgba(138, 22, 48, 0.14), rgba(138, 22, 48, 0.22)), url(${MEDIA.damaskLovePattern})`,
                          backgroundSize: '260px auto',
                          backgroundPosition: 'center',
                        }}
                      >
                        <div className="relative flex h-28 w-48 items-center justify-center rounded-xl bg-[#FFF8F4] shadow-[0_14px_28px_rgba(88,18,36,0.28)] ring-1 ring-[#DFABB7]">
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
                            <circle cx="110" cy="70" r="16" fill="#B82E4B" />
                          </svg>
                          <Heart
                            className="pointer-events-none absolute top-[54%] left-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 fill-[#FFF3F6] text-[#FFF3F6]"
                            aria-hidden="true"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#7A3F51] tabular-nums">
                        <span className="font-semibold text-[#B82E4B]">Unopened</span>
                        <span aria-hidden="true">·</span>
                        <span>Sealed {formatLetterDate(item.createdAt)}</span>
                      </div>
                      <h3 className="mt-2 font-display text-xl font-semibold text-[#431A26] [text-wrap:balance]">
                        {item.openWhenPrompt || 'Open when you need a reminder'}
                      </h3>
                    </div>

                    <button
                      type="button"
                      disabled={unsealingId === item.id}
                      onClick={() => handleBreakSeal(item.id)}
                      className="mt-6 w-full rounded-xl bg-[#B82E4B] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(184,46,75,0.22)] transition-colors hover:bg-[#98223C] disabled:opacity-60 cursor-pointer"
                    >
                      {unsealingId === item.id ? 'Breaking seal...' : 'Open Envelope'}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Previously Opened Envelopes */}
          {opened.length > 0 && (
            <section className="space-y-5">
              <div className="flex items-center justify-between border-t border-[#E9C6CF] pt-8">
                <h2 className="font-display text-2xl font-semibold text-[#431A26]">
                  Opened Envelopes
                </h2>
                <span className="text-xs text-[#855262] tabular-nums">
                  {opened.length} unlocked forever
                </span>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                {opened.map((item) => (
                  <article
                    key={item.id}
                    className="love-card flex flex-col justify-between rounded-2xl p-6"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#855262] tabular-nums">
                        <span>{formatLetterDate(item.createdAt)}</span>
                      </div>
                      {item.openWhenPrompt && (
                        <h3 className="mt-2 font-display text-lg font-medium text-[#B82E4B]">
                          {item.openWhenPrompt}
                        </h3>
                      )}
                      <p className="mt-2 text-sm leading-relaxed text-[#6B3E4C]">
                        {item.body.length > 140 ? `${item.body.slice(0, 140).trim()}...` : item.body}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenLetter(item)}
                      className="mt-5 inline-flex items-center gap-2 text-xs font-medium text-[#855262] transition-colors hover:text-[#B82E4B] cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      Re-read letter
                    </button>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
