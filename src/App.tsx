import { Lock, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MEDIA } from './assets/media';
import { LetterReaderModal } from './components/LetterReaderModal';
import { LettersView } from './components/LettersView';
import { OpenWhenView } from './components/OpenWhenView';
import { PasscodeGate } from './components/PasscodeGate';
import { ScrapbookView } from './components/ScrapbookView';
import { WriterDeskView } from './components/WriterDeskView';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  deleteLetter,
  deleteMemory,
  fetchSanctuaryData,
  getAuthStatus,
  getCachedSanctuarySnapshot,
  lockSanctuary,
  markLetterRead,
  toggleLetterFavorite,
  unsealOpenWhenEnvelope,
} from './services/sanctuaryApi';
import type { AuthStatus, Letter, Memory } from './types';

type ReaderView = 'letters' | 'open_when' | 'scrapbook';

export default function App() {
  const [initialSnapshot] = useState(() => getCachedSanctuarySnapshot());
  const [authStatus, setAuthStatus] = useState<AuthStatus>(initialSnapshot.status);

  const [activeView, setActiveView] = useState<ReaderView>('letters');
  const [writerInitialTab, setWriterInitialTab] = useState<
    'compose' | 'memory' | 'manage' | 'settings' | 'setup'
  >('compose');

  const [letters, setLetters] = useState<Letter[]>(initialSnapshot.letters);
  const [memories, setMemories] = useState<Memory[]>(initialSnapshot.memories);
  const [loadingData, setLoadingData] = useState(false);
  const [activeLetterId, setActiveLetterId] = useState<string | null>(null);

  const isOnline = useOnlineStatus();

  const refreshAuth = useCallback(async () => {
    try {
      const status = await getAuthStatus();
      setAuthStatus(status);
      return status;
    } catch {
      return authStatus;
    }
  }, [authStatus]);

  const fetchContent = useCallback(async () => {
    setLoadingData(true);
    try {
      const data = await fetchSanctuaryData();
      setLetters(data.letters);
      setMemories(data.memories);
      setAuthStatus(data.status);
    } catch {
      // If session expired/unauthorized, sanctuaryApi clears the token; reflect immediately
      const latest = getCachedSanctuarySnapshot();
      setAuthStatus(latest.status);
      if (!latest.status.unlocked) {
        setLetters([]);
        setMemories([]);
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (initialSnapshot.status.unlocked) {
      fetchContent();
    } else if (initialSnapshot.status.connectedToGoogleDoc) {
      getAuthStatus()
        .then((status) => {
          setAuthStatus(status);
          if (status.unlocked) {
            fetchContent();
          }
        })
        .catch(() => {
          // Stay on instant passcode screen if offline
        });
    }
  }, [initialSnapshot.status.unlocked, initialSnapshot.status.connectedToGoogleDoc, fetchContent]);

  useEffect(() => {
    if (!authStatus?.unlocked || authStatus.isWriter || letters.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const linkedId = params.get('letter');
    if (linkedId) {
      const found = letters.find((l) => l.id === linkedId);
      if (found) {
        if (found.kind === 'open_when') {
          setActiveView('open_when');
          if (!found.isSealed) {
            setActiveLetterId(found.id);
          }
        } else {
          setActiveView('letters');
          setActiveLetterId(found.id);
        }
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, [authStatus?.unlocked, authStatus?.isWriter, letters]);

  const handleUnlocked = async () => {
    const snap = getCachedSanctuarySnapshot();
    setAuthStatus(snap.status);
    setLetters(snap.letters);
    setMemories(snap.memories);
    setActiveLetterId(null);
    setActiveView('letters');
    setWriterInitialTab('compose');
  };

  const handleLock = () => {
    lockSanctuary();
    const snap = getCachedSanctuarySnapshot();
    setAuthStatus(snap.status);
    setLetters([]);
    setMemories([]);
    setActiveLetterId(null);
    setActiveView('letters');
    setWriterInitialTab('compose');
  };

  const handleOpenLetter = async (letter: Letter) => {
    setActiveLetterId(letter.id);
    if (!authStatus.isWriter && !letter.isRead) {
      setLetters((prev) =>
        prev.map((l) =>
          l.id === letter.id ? { ...l, isRead: true, readAt: new Date().toISOString() } : l,
        ),
      );
      try {
        await markLetterRead(letter.id);
      } catch {
        // Keep optimistic state when offline
      }
    }
  };

  const handlePreviewLetter = (letter: Letter) => {
    setActiveLetterId(letter.id);
  };

  const handleToggleFavorite = async (id: string) => {
    setLetters((prev) =>
      prev.map((l) => (l.id === id ? { ...l, isFavorited: !l.isFavorited } : l)),
    );
    try {
      const nextFav = await toggleLetterFavorite(id);
      if (typeof nextFav === 'boolean') {
        setLetters((prev) =>
          prev.map((l) => (l.id === id ? { ...l, isFavorited: nextFav } : l)),
        );
      }
    } catch {
      // Offline optimistic state
    }
  };

  const handleUnsealEnvelope = async (id: string) => {
    const updated = await unsealOpenWhenEnvelope(id);
    if (updated) {
      setLetters((prev) => prev.map((l) => (l.id === id ? updated : l)));
      setActiveLetterId(updated.id);
    }
  };

  const handleDeleteLetter = async (id: string) => {
    await deleteLetter(id);
    setLetters((prev) => prev.filter((l) => l.id !== id));
    if (activeLetterId === id) {
      setActiveLetterId(null);
    }
  };

  const handleDeleteMemory = async (id: string) => {
    await deleteMemory(id);
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  const unreadLetterCount = useMemo(
    () => letters.filter((l) => l.kind === 'letter' && !l.isRead).length,
    [letters],
  );

  const unopenedOpenWhenCount = useMemo(
    () => letters.filter((l) => l.kind === 'open_when' && l.isSealed).length,
    [letters],
  );

  const activeLetterObj = useMemo(
    () => letters.find((l) => l.id === activeLetterId) || null,
    [letters, activeLetterId],
  );

  const readableArchive = useMemo(() => {
    if (!activeLetterObj) return [];
    if (authStatus.isWriter) {
      return activeLetterObj.kind === 'open_when'
        ? letters.filter((l) => l.kind === 'open_when')
        : letters.filter((l) => l.kind === 'letter');
    }
    return activeLetterObj.kind === 'open_when'
      ? letters.filter((l) => l.kind === 'open_when' && !l.isSealed)
      : letters.filter((l) => l.kind === 'letter');
  }, [letters, activeLetterObj, authStatus.isWriter]);

  const activeLetterIndex = useMemo(
    () => readableArchive.findIndex((l) => l.id === activeLetterId),
    [readableArchive, activeLetterId],
  );

  const activeLetter = activeLetterIndex >= 0 ? readableArchive[activeLetterIndex] : null;

  if (!authStatus.unlocked) {
    return (
      <PasscodeGate
        sharedCustomized={authStatus.sharedCustomized}
        boyfriendName={authStatus.boyfriendName}
        onUnlocked={handleUnlocked}
      />
    );
  }

  const readerNavItems = [
    { id: 'letters' as const, label: 'Letters', badge: unreadLetterCount },
    { id: 'open_when' as const, label: 'Open When', badge: unopenedOpenWhenCount },
    { id: 'scrapbook' as const, label: 'Scrapbook', badge: 0 },
  ];

  return (
    <div
      className="relative min-h-screen text-[#431A26]"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(255, 246, 247, 0.86) 0%, rgba(253, 240, 243, 0.84) 100%), url(${MEDIA.heartsSketchBg})`,
        backgroundSize: '520px auto',
        backgroundRepeat: 'repeat',
        backgroundAttachment: 'fixed',
      }}
    >
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#EBC6D0] bg-[#FFFBF8]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={() => {
              if (!authStatus.isWriter) setActiveView('letters');
            }}
            className="font-display text-xl font-semibold tracking-tight text-[#431A26] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Midnight Post
          </button>

          {authStatus.isWriter ? (
            <div className="text-xs font-semibold tracking-wide text-[#B82E4B] whitespace-nowrap">
              Writer Desk
            </div>
          ) : (
            <nav
              aria-label="Primary"
              className="hidden items-center gap-7 text-sm font-medium md:flex"
            >
              {readerNavItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`inline-flex items-center gap-2 border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === item.id
                      ? 'border-[#B82E4B] text-[#B82E4B]'
                      : 'border-transparent text-[#7B4B5A] hover:text-[#431A26]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge > 0 && (
                    <span
                      className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B82E4B] px-1 text-[10px] font-bold leading-none text-white tabular-nums"
                      aria-label={`${item.badge} unread`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          )}

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleLock}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E5B8C4] bg-[#FFF5F7] px-4 py-2 text-xs font-medium text-[#6B2B3E] transition-colors hover:border-[#B82E4B] hover:bg-[#FFEBEF] hover:text-[#431A26] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5 text-[#B82E4B]" aria-hidden="true" />
              Lock
            </button>
          </div>
        </div>

        {!authStatus.isWriter && (
          <nav
            aria-label="Mobile Navigation"
            className="flex items-center justify-around border-t border-[#F0D3DA] px-4 py-2.5 text-xs font-medium md:hidden"
          >
            {readerNavItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`inline-flex items-center gap-1.5 px-2 py-1 whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === item.id ? 'font-semibold text-[#B82E4B]' : 'text-[#7B4B5A]'
                }`}
              >
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span
                    className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B82E4B] px-1 text-[10px] font-bold leading-none text-white tabular-nums"
                    aria-label={`${item.badge} unread`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10 sm:py-12">
        {loadingData && letters.length === 0 && !authStatus.isWriter ? (
          <div className="love-card rounded-3xl p-12 text-center text-sm text-[#7B4B5A]">
            Opening your letters...
          </div>
        ) : authStatus.isWriter ? (
          <WriterDeskView
            isWriter
            writerCustomized={authStatus.writerCustomized}
            initialSubTab={writerInitialTab}
            letters={letters}
            memories={memories}
            onWriterUnlocked={async () => {
              setAuthStatus((prev) => ({ ...prev, isWriter: true }));
            }}
            onLetterPublished={(newLetter) => {
              setLetters((prev) => [newLetter, ...prev]);
            }}
            onMemoryAdded={(newMem) => {
              setMemories((prev) => [newMem, ...prev]);
            }}
            onDeleteLetter={handleDeleteLetter}
            onDeleteMemory={handleDeleteMemory}
            onPreviewLetter={handlePreviewLetter}
            onSettingsUpdated={async () => {
              await refreshAuth();
            }}
            onReconnected={async () => {
              await fetchContent();
            }}
          />
        ) : activeView === 'letters' ? (
          <LettersView
            letters={letters}
            boyfriendName={authStatus.boyfriendName}
            senderName={authStatus.senderName}
            refreshing={loadingData}
            onRefresh={fetchContent}
            onOpenLetter={handleOpenLetter}
            onToggleFavorite={handleToggleFavorite}
          />
        ) : activeView === 'open_when' ? (
          <OpenWhenView
            letters={letters}
            onUnsealEnvelope={handleUnsealEnvelope}
            onOpenLetter={handleOpenLetter}
          />
        ) : (
          <ScrapbookView
            memories={memories}
            isWriter={false}
            onGoToAddMemory={() => {}}
            onDeleteMemory={handleDeleteMemory}
          />
        )}
      </main>

      <footer className="mx-auto max-w-6xl border-t border-[#EBC6D0] px-6 py-8 text-xs text-[#855262]">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <span className="font-display italic text-[#6B2B3E]">
            Midnight Post · Private Letters &amp; Shared Memories
          </span>
          <span>
            {authStatus.isWriter
              ? 'Signed in as writer. Lock anytime to return to the passcode screen.'
              : 'All posted letters stay saved for you anytime.'}
          </span>
        </div>
      </footer>

      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-xl border border-[#E5B8C4] bg-[#FFFBF8] px-3.5 py-2 text-xs font-medium text-[#7A2840] shadow-lg">
          <WifiOff className="h-3.5 w-3.5 text-[#B82E4B]" aria-hidden="true" />
          <span>Offline — Reading saved letters</span>
        </div>
      )}

      {activeLetter && (
        <LetterReaderModal
          letter={activeLetter}
          senderName={authStatus.senderName}
          boyfriendName={authStatus.boyfriendName}
          isWriter={authStatus.isWriter}
          hasPrev={activeLetterIndex > 0}
          hasNext={activeLetterIndex < readableArchive.length - 1}
          onPrev={() => {
            if (activeLetterIndex > 0) {
              handleOpenLetter(readableArchive[activeLetterIndex - 1]);
            }
          }}
          onNext={() => {
            if (activeLetterIndex < readableArchive.length - 1) {
              handleOpenLetter(readableArchive[activeLetterIndex + 1]);
            }
          }}
          onClose={() => setActiveLetterId(null)}
          onToggleFavorite={handleToggleFavorite}
          onDelete={authStatus.isWriter ? handleDeleteLetter : undefined}
        />
      )}
    </div>
  );
}
