import { Download, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg border border-[#E5B8C4] bg-[#FFFBF8] px-4 py-2.5 text-sm font-medium text-[#7A2840] transition-colors hover:border-[#B82E4B] hover:bg-[#FFF0F4] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-4 w-4 text-[#B82E4B]" aria-hidden="true" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-[#E5B8C4] bg-[#FFFBF8] px-4 py-2.5 text-sm font-medium text-[#6B2B3E] transition-colors hover:border-[#B82E4B] hover:bg-[#FFF0F4] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="h-4 w-4 text-[#B82E4B]" aria-hidden="true" />
          Install on iPhone
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3F1623]/45 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-[#ECCBD3] bg-[#FFFBF8] p-6 shadow-[0_24px_56px_rgba(96,20,42,0.22)]">
              <div className="flex items-start justify-between gap-4">
                <h3 className="font-display text-xl font-medium text-[#431A26]">
                  Add Midnight Post to Home Screen
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="rounded-lg p-1.5 text-[#855262] hover:bg-[#FCECEF] hover:text-[#431A26] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#5C2F3E]">
                <li>1. Tap the Safari Share button at the bottom of your screen.</li>
                <li>2. Scroll down and select Add to Home Screen.</li>
                <li>
                  3. Open Midnight Post from your home screen for quick access anytime.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full rounded-lg bg-[#B82E4B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#98223C] cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
