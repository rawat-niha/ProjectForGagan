import { Eye, EyeOff, Heart, Lock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { MEDIA } from '../assets/media';
import { unlockSanctuary } from '../services/sanctuaryApi';
import { HeartFillLoader } from './HeartFillLoader';
import { ResilientImage } from './ResilientImage';

interface PasscodeGateProps {
  sharedCustomized: boolean;
  boyfriendName: string;
  onUnlocked: () => Promise<void>;
}

export function PasscodeGate({ sharedCustomized, boyfriendName, onUnlocked }: PasscodeGateProps) {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) {
      setError('Enter your passcode to open Midnight Post.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await unlockSanctuary(passcode);
      await onUnlocked();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'That passcode did not match.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="relative flex min-h-screen flex-col items-center justify-center px-6 py-12"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(255, 236, 240, 0.72) 0%, rgba(253, 224, 232, 0.68) 100%), url(${MEDIA.heartSunburstBg})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-[#E7B5C2] bg-[#FFFBF8] shadow-[0_30px_70px_rgba(128,24,48,0.22)] md:grid-cols-2">
        <div className="relative hidden min-h-[460px] md:block">
          <ResilientImage
            src={MEDIA.bowEnvelopeHero}
            alt="Cream love letter envelope with a pink bow and red heart wax seal"
            className="h-full w-full object-cover object-center"
            fallbackTitle="Midnight Post"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#431A26]/70 via-[#431A26]/10 to-transparent" />
          <div className="absolute right-7 bottom-7 left-7">
            <p className="text-xs font-medium tracking-wide text-[#FFE0E8]">Private Love Letters</p>
            <p className="mt-1 font-display text-xl leading-snug text-[#FFFBF8] italic">
              Kept warm and waiting, whenever you want to read a piece of my heart.
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-center bg-[#FFFBF8] p-8 sm:p-11">
          <div className="mb-5 flex items-center gap-2 text-xs font-medium tracking-wide text-[#B82E4B]">
            <Heart
              className={`h-4 w-4 fill-[#B82E4B] transition-transform ${
                submitting ? 'scale-110 animate-pulse' : ''
              }`}
              aria-hidden="true"
            />
            <span>{submitting ? 'Opening our keepsake box...' : 'Private Sanctuary'}</span>
          </div>

          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#431A26] sm:text-4xl [text-wrap:balance]">
            Midnight Post
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#6E4050]">
            {boyfriendName
              ? `Welcome home, ${boyfriendName}. Enter your passcode to continue.`
              : 'Enter your passcode to open Midnight Post.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label htmlFor="shared-passcode" className="block text-xs font-medium text-[#5C2F3E]">
                Passcode
              </label>
              <div className="relative mt-2">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#A76D7E]"
                  aria-hidden="true"
                />
                <input
                  id="shared-passcode"
                  type={showPasscode ? 'text' : 'password'}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter passcode"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-[#E6C1CB] bg-[#FFF5F7] py-3 pr-11 pl-10 text-sm text-[#431A26] placeholder-[#A87A88] transition-colors focus:border-[#B82E4B] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-[#855262] hover:text-[#431A26] cursor-pointer"
                >
                  {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className={`relative flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl bg-[#B82E4B] px-4 py-3 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(184,46,75,0.28)] transition-all hover:bg-[#98223C] disabled:cursor-wait ${
                submitting ? 'unlock-shimmer bg-[#C93B59]' : 'cursor-pointer'
              }`}
            >
              {submitting ? (
                <>
                  <HeartFillLoader className="h-5 w-5 text-[#FFF3F6]" />
                  <span>Unlocking...</span>
                </>
              ) : (
                'Unlock'
              )}
            </button>
          </form>

          {!sharedCustomized && (
            <p className="mt-6 border-t border-[#F0D3DA] pt-4 text-xs leading-relaxed text-[#855262]">
              First visit? Starter reader passcode is{' '}
              <span className="font-semibold text-[#B82E4B]">starlight</span>.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
