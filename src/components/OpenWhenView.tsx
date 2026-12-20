import { BookOpen, Mail } from 'lucide-react';
import { useState } from 'react';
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
      <section className="border-b border-[#31293C] pb-6">
        <p className="text-xs tracking-wider text-[#F2B866]">Mood Envelopes</p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#F5EFE6] [text-wrap:balance]">
          Open When Letters
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#A89BB2]">
          Sealed letters saved for the exact moments you need them. Break the wax seal whenever the
          moment arrives—and once opened, each letter stays unlocked here forever.
        </p>
      </section>

      {openWhenLetters.length === 0 ? (
        <div className="rounded-2xl border border-[#31293C] bg-[#1B1622] p-10 text-center">
          <Mail className="mx-auto mb-3 h-7 w-7 text-[#F2B866]/70" aria-hidden="true" />
          <p className="font-display text-lg text-[#F5EFE6]">No Open When envelopes yet</p>
          <p className="mt-2 text-sm text-[#A89BB2]">
            Use the Write tab to seal an envelope for a rainy day, midnight, or celebration.
          </p>
        </div>
      ) : (
        <>
          {/* Sealed Envelopes */}
          <section className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-medium text-[#F5EFE6]">
                Waiting to Be Opened
              </h2>
              <span className="text-xs text-[#A89BB2] tabular-nums">{sealed.length} sealed</span>
            </div>

            {sealed.length === 0 ? (
              <p className="rounded-xl border border-[#31293C] bg-[#1B1622] p-6 text-sm text-[#A89BB2]">
                You have opened every waiting envelope. Check back anytime or re-read your unlocked
                letters below.
              </p>
            ) : (
              <div className="grid gap-6 md:grid-cols-2">
                {sealed.map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#F2B866]/55 border-l-4 border-l-[#F2B866] bg-[#261E2E] p-6 shadow-[0_0_24px_rgba(242,184,102,0.08)]"
                  >
                    <div>
                      {/* Custom inline SVG wax-sealed envelope */}
                      <div className="mb-5 flex items-center justify-center rounded-xl border border-[#F2B866]/30 bg-[#14101A] py-6">
                        <svg
                          viewBox="0 0 220 128"
                          className="h-28 w-48"
                          aria-hidden="true"
                        >
                          <rect
                            x="14"
                            y="16"
                            width="192"
                            height="96"
                            rx="10"
                            fill="#221C2B"
                            stroke="#F2B866"
                            strokeOpacity="0.65"
                            strokeWidth="2"
                          />
                          <path
                            d="M18 20L110 76L202 20"
                            fill="none"
                            stroke="#F2B866"
                            strokeOpacity="0.8"
                            strokeWidth="2"
                          />
                          <circle cx="110" cy="74" r="14" fill="#F2B866" />
                          <circle cx="110" cy="74" r="8" fill="#1B1622" fillOpacity="0.35" />
                        </svg>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#E6D9CE] tabular-nums">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#F2B866] shadow-[0_0_8px_#F2B866]"
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-[#FBE2A8]">Unopened</span>
                        <span aria-hidden="true">·</span>
                        <span>Sealed {formatLetterDate(item.createdAt)}</span>
                      </div>
                      <h3 className="mt-2 font-display text-xl font-semibold text-[#FFF7EA] [text-wrap:balance]">
                        {item.openWhenPrompt || 'Open when you need a reminder'}
                      </h3>
                    </div>

                    <button
                      type="button"
                      disabled={unsealingId === item.id}
                      onClick={() => handleBreakSeal(item.id)}
                      className="mt-6 w-full rounded-lg bg-[#F2B866] px-4 py-2.5 text-sm font-semibold text-[#120F17] transition-colors hover:bg-[#FBE2A8] disabled:opacity-60 cursor-pointer"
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
              <div className="flex items-center justify-between border-t border-[#31293C] pt-8">
                <h2 className="font-display text-xl font-medium text-[#F5EFE6]">
                  Opened Envelopes
                </h2>
                <span className="text-xs text-[#A89BB2] tabular-nums">
                  {opened.length} unlocked forever
                </span>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                {opened.map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#31293C] bg-[#1B1622] p-6"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#A89BB2] tabular-nums">
                        <span>{formatLetterDate(item.createdAt)}</span>
                      </div>
                      {item.openWhenPrompt && (
                        <h3 className="mt-2 font-display text-lg font-medium text-[#F2B866]">
                          {item.openWhenPrompt}
                        </h3>
                      )}
                      <p className="mt-2 text-sm leading-relaxed text-[#B9ADC5]">
                        {item.body.length > 140 ? `${item.body.slice(0, 140).trim()}...` : item.body}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenLetter(item)}
                      className="mt-5 inline-flex items-center gap-2 text-xs font-medium text-[#A89BB2] hover:text-[#FBE2A8] cursor-pointer"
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
