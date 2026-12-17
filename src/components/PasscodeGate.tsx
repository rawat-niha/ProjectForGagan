import { Eye, EyeOff, Lock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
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
      setError('Enter your shared secret passcode to open the letters.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const resp = await fetch('/api/auth/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ passcode }),
      });

      const data = (await resp.json()) as { error?: string; unlocked?: boolean };
      if (!resp.ok || !data.unlocked) {
        setError(data.error || 'That passcode did not match.');
        return;
      }

      await onUnlocked();
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-6 py-12">
      {/* Subtle warm fairy-light strand SVG at top */}
      <svg
        className="pointer-events-none absolute top-0 left-0 h-28 w-full opacity-80"
        viewBox="0 0 1200 120"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0,18 Q200,72 400,26 T800,34 T1200,18"
          fill="none"
          stroke="rgba(242, 184, 102, 0.25)"
          strokeWidth="1.5"
        />
        {[120, 260, 400, 560, 720, 880, 1040].map((cx, i) => {
          const cy = i % 2 === 0 ? 44 : 28;
          return (
            <g key={cx}>
              <circle cx={cx} cy={cy} r="14" fill="rgba(242, 184, 102, 0.14)" />
              <circle cx={cx} cy={cy} r="3.5" fill="#FBE2A8" />
            </g>
          );
        })}
      </svg>

      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-[#31293C] bg-[#1B1622] shadow-2xl md:grid-cols-2">
        <div className="relative hidden min-h-[420px] md:block">
          <ResilientImage
            src="/src/assets/images/hero_fairy_lights_desk_1797453495578.jpg"
            alt="Cozy wooden desk illuminated by warm evening fairy lights"
            className="h-full w-full object-cover"
            fallbackTitle="Midnight Post"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#120F17]/90 via-[#120F17]/25 to-transparent" />
          <div className="absolute right-6 bottom-6 left-6">
            <p className="text-xs tracking-wider text-[#F2B866]">Private Correspondence</p>
            <p className="mt-1 font-display text-lg text-[#F5EFE6]">
              Warm letters waiting under quiet lights, ready whenever you want to read.
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-center p-8 sm:p-10">
          <div className="mb-6 flex items-center gap-2.5 text-sm text-[#F2B866]">
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>Private Sanctuary</span>
          </div>

          <h1 className="font-display text-3xl font-medium tracking-tight text-[#F5EFE6] [text-wrap:balance]">
            Midnight Post
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#A89BB2]">
            Welcome home, {boyfriendName}. Enter our shared passcode to read your letters and
            memories.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label htmlFor="shared-passcode" className="block text-xs font-medium text-[#D6CCDE]">
                Shared Secret Passcode
              </label>
              <div className="relative mt-2">
                <input
                  id="shared-passcode"
                  type={showPasscode ? 'text' : 'password'}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter passcode"
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-[#31293C] bg-[#120F17] py-3 pr-11 pl-4 text-sm text-[#F5EFE6] placeholder-[#6F647B] transition-colors focus:border-[#F2B866] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-[#A89BB2] hover:text-[#F5EFE6] cursor-pointer"
                >
                  {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-xs text-[#F48C8C]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#F2B866] px-4 py-3 text-sm font-semibold text-[#120F17] transition-colors hover:bg-[#FBE2A8] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Unlocking...' : 'Unlock Letters'}
            </button>
          </form>

          {!sharedCustomized && (
            <p className="mt-6 border-t border-[#31293C] pt-4 text-xs leading-relaxed text-[#A89BB2]">
              First visit? The starter passcode is{' '}
              <span className="font-medium text-[#FBE2A8]">starlight</span>. You can change it
              anytime inside Write → Settings.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
