import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onSelectSound?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ onSelectSound }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const isPrivatePreviewHost =
    /^ais-(dev|pre)-/.test(currentHostname) || currentHostname === 'localhost';

  const [publicDeployUrl, setPublicDeployUrl] = useState<string>(() =>
    isPrivatePreviewHost ? '' : currentOrigin
  );

  if (isInstalled) {
    return null;
  }

  const trimmedTargetUrl = publicDeployUrl.trim();
  const isValidPublicUrl =
    /^https:\/\/[^/\s]+\.[^/\s]+/i.test(trimmedTargetUrl) &&
    !/^https:\/\/ais-(dev|pre)-/i.test(trimmedTargetUrl);

  const handleCopyUrl = () => {
    const urlToCopy = trimmedTargetUrl || currentOrigin;
    if (!urlToCopy) return;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(urlToCopy);
    }
    setCopiedUrl(true);
    onSelectSound?.();
    window.setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handlePrimaryClick = async () => {
    onSelectSound?.();
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowModal(true);
      }
      return;
    }
    setShowModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handlePrimaryClick()}
        className="px-3.5 py-2 bg-[#162721]/95 hover:bg-[#1e372e] text-[#34d399] font-display font-bold text-xs uppercase tracking-wider border-2 border-[#34d399] shadow-[0_4px_0_#07050c] flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
      >
        <svg
          className="w-3.5 h-3.5 shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.4"
            d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3"
          />
        </svg>
        <span>{isInstallable ? 'Install App' : isIOS ? 'Install on iOS' : 'Android / APK'}</span>
      </button>

      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 pointer-events-auto"
          onClick={() => setShowModal(false)}
        >
          <div
            className="w-full max-w-[470px] bg-[#151124] border-2 border-[#34d399] p-5 shadow-[0_12px_0_#07050c] space-y-4 text-left max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[#34d399]">
                  MOBILE APP &amp; ANDROID APK
                </div>
                <h2
                  id="pwa-install-title"
                  className="font-display font-extrabold text-xl text-[#faf5e8] mt-0.5"
                >
                  Install Aetheria Gambit
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-2.5 py-1 bg-[#221c38] hover:bg-[#31294f] text-[#dfd3b8] text-xs font-bold border border-[#4a3e6d] cursor-pointer"
                aria-label="Close install guide"
              >
                ✕
              </button>
            </div>

            {isIOS ? (
              <div className="p-3.5 bg-[#1b1630] border border-[#3d3458] space-y-2 text-xs text-[#dfd3b8]">
                <div className="font-display font-bold text-[#faf5e8] uppercase tracking-wider">
                  Install on iPhone / iPad (Safari)
                </div>
                <p>1. Tap the <strong>Share</strong> icon in the Safari toolbar.</p>
                <p>2. Scroll down and tap <strong>Add to Home Screen</strong>.</p>
                <p>3. Tap <strong>Add</strong> to launch fullscreen like a native app.</p>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-[#dfd3b8]">
                <div className="p-3.5 bg-[#1b1630] border border-[#3d3458] space-y-2">
                  <div className="font-display font-bold text-[#faf5e8] uppercase tracking-wider">
                    Option 1: Direct Android Install (Works Immediately)
                  </div>
                  <p>
                    Open this app in <strong>Chrome on Android</strong> and tap{' '}
                    <strong>Menu (⋮) → Install app</strong> for an instant full-screen app with
                    home-screen icon and offline campaign support.
                  </p>
                  {isInstallable && (
                    <button
                      type="button"
                      onClick={() => void install()}
                      className="w-full py-2 bg-[#34d399] hover:bg-[#4ade80] text-[#08150f] font-display font-extrabold text-xs uppercase tracking-wider border-2 border-[#a7f3d0] cursor-pointer"
                    >
                      Install App Now
                    </button>
                  )}
                </div>

                <div className="p-3.5 bg-[#1b1630] border border-[#6b5320] space-y-2.5">
                  <div className="font-display font-bold text-[#f5b83d] uppercase tracking-wider">
                    Option 2: Downloadable .APK via PWABuilder
                  </div>
                  {isPrivatePreviewHost ? (
                    <p className="text-[#ffe694] bg-[#2a1d0d] border border-[#8f6114] p-2.5 leading-relaxed">
                      <strong>Why preview links say &ldquo;Package not ready&rdquo;:</strong>{' '}
                      AI Studio preview links (<code>ais-pre-...</code> / <code>ais-dev-...</code>)
                      require a Google login cookie, so PWABuilder cannot crawl them. Click{' '}
                      <strong>Deploy App</strong> in AI Studio&apos;s top bar first to get a{' '}
                      <strong>public URL</strong>, then paste it below:
                    </p>
                  ) : (
                    <p>
                      This public app includes a verified Web App Manifest, service worker,
                      screenshots, and Android maskable icons ready for APK packaging:
                    </p>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={publicDeployUrl}
                      onChange={(e) => setPublicDeployUrl(e.target.value)}
                      placeholder="https://your-public-deployed-app.run.app"
                      aria-label="Public deployed app URL"
                      className="flex-1 px-2.5 py-1.5 bg-[#100d1c] border border-[#3d3458] focus:border-[#f5b83d] outline-none font-mono-tabular text-[11px] text-[#3be8ff] placeholder:text-[#6f6687]"
                    />
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="px-3 py-1.5 bg-[#261e40] hover:bg-[#342a57] text-[#faf5e8] font-bold text-[11px] uppercase border border-[#6b5320] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedUrl ? 'Copied!' : 'Copy'}
                    </button>
                  </div>

                  {isValidPublicUrl ? (
                    <a
                      href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(trimmedTargetUrl)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-full text-center py-2 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-extrabold text-xs uppercase tracking-wider border-2 border-[#fff3c4]"
                    >
                      Open in PWABuilder → Generate APK
                    </a>
                  ) : (
                    <div className="w-full text-center py-2 bg-[#231d36] text-[#8d82a6] font-display font-bold text-[11px] uppercase tracking-wider border border-[#3d3458]">
                      Deploy App &amp; Paste Public URL Above to Generate APK
                    </div>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="w-full py-2 bg-[#221c38] hover:bg-[#2f274d] text-[#dfd3b8] font-display font-bold text-xs uppercase tracking-wider border border-[#4a3e6d] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 px-3 py-1.5 bg-[#291b09]/95 border-2 border-[#f5b83d] text-[#ffe694] text-xs font-display font-bold tracking-wide shadow-[0_4px_0_#07050c]"
    >
      <span className="h-2 w-2 bg-[#f5b83d] animate-pulse" />
      <span>Offline Mode — Campaign &amp; Local 2P Ready</span>
    </div>
  );
};
