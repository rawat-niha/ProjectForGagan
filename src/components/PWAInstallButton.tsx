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
        className="inline-flex items-center gap-2 rounded-lg border border-[#F2B866]/40 bg-[#F2B866]/10 px-4 py-2 text-sm font-medium text-[#FBE2A8] transition-colors hover:bg-[#F2B866]/20 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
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
          className="inline-flex items-center gap-2 rounded-lg border border-[#31293C] bg-[#1B1622] px-4 py-2 text-sm font-medium text-[#F5EFE6] transition-colors hover:border-[#F2B866]/45 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="h-4 w-4 text-[#F2B866]" aria-hidden="true" />
          Install on iPhone
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-[#31293C] bg-[#1B1622] p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <h3 className="font-display text-xl font-medium text-[#F5EFE6]">
                  Add Midnight Post to Home Screen
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="rounded-lg p-1.5 text-[#A89BB2] hover:bg-[#221C2B] hover:text-[#F5EFE6] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#D6CCDE]">
                <li>1. Tap the Safari Share button at the bottom of your screen.</li>
                <li>2. Scroll down and select Add to Home Screen.</li>
                <li>
                  3. Open Midnight Post from your home screen to enable lock-screen push alerts.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full rounded-lg bg-[#F2B866] px-4 py-2.5 text-sm font-semibold text-[#120F17] hover:bg-[#FBE2A8] cursor-pointer"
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
