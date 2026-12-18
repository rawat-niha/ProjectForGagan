import { Lock, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
  lockSanctuary,
  markLetterRead,
  toggleLetterFavorite,
  unsealOpenWhenEnvelope,
} from './services/sanctuaryApi';
import type { AuthStatus, Letter, Memory } from './types';

type ActiveView = 'letters' | 'open_when' | 'scrapbook' | 'write';

const OFFLINE_LETTERS_KEY = 'midnight_post_letters_backup_v2';
const OFFLINE_MEMORIES_KEY = 'midnight_post_memories_backup_v2';

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  const [activeView, setActiveView] = useState<ActiveView>('letters');
  const [writerInitialTab, setWriterInitialTab] = useState<
    'compose' | 'memory' | 'settings' | 'setup'
  >('compose');

  const [letters, setLetters] = useState<Letter[]>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [activeLetterId, setActiveLetterId] = useState<string | null>(null);

  const isOnline = useOnlineStatus();

  const refreshAuth = useCallback(async () => {
    try {
      const status = await getAuthStatus();
      setAuthStatus(status);
      return status;
    } catch {
      const fallback: AuthStatus = {
        unlocked: false,
        isWriter: false,
        sharedCustomized: false,
        writerCustomized: false,
        senderName: 'Your Girlfriend',
        boyfriendName: 'My Love',
        connectedToGoogleDoc: false,
      };
      setAuthStatus(fallback);
      return fallback;
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  const fetchContent = useCallback(async () => {
    setLoadingData(true);
    try {
      const data = await fetchSanctuaryData();
      setLetters(data.letters);
      setMemories(data.memories);
      setAuthStatus(data.status);

      try {
        localStorage.setItem(OFFLINE_LETTERS_KEY, JSON.stringify(data.letters));
        localStorage.setItem(OFFLINE_MEMORIES_KEY, JSON.stringify(data.memories));
      } catch {
        // Ignore storage quota errors
      }
    } catch {
      try {
        const cachedLetters = localStorage.getItem(OFFLINE_LETTERS_KEY);
        const cachedMemories = localStorage.getItem(OFFLINE_MEMORIES_KEY);
        if (cachedLetters) setLetters(JSON.parse(cachedLetters) as Letter[]);
        if (cachedMemories) setMemories(JSON.parse(cachedMemories) as Memory[]);
      } catch {
        // Ignore parse failures
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth().then((status) => {
      if (status.unlocked) {
        fetchContent();
      }
    });
  }, [refreshAuth, fetchContent]);

  useEffect(() => {
    if (!authStatus?.unlocked || letters.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const linkedId = params.get('letter');
    if (linkedId) {
      const found = letters.find((l) => l.id === linkedId);
      if (found) {
        if (found.kind === 'open_when' && found.isSealed) {
          setActiveView('open_when');
        } else {
          setActiveLetterId(found.id);
        }
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, [authStatus?.unlocked, letters]);

  const handleUnlocked = async () => {
    await refreshAuth();
    await fetchContent();
  };

  const handleLock = async () => {
    await lockSanctuary();
    try {
      localStorage.removeItem(OFFLINE_LETTERS_KEY);
      localStorage.removeItem(OFFLINE_MEMORIES_KEY);
    } catch {
      // Ignore storage errors
    }
    setLetters([]);
    setMemories([]);
    setActiveLetterId(null);
    setActiveView('letters');
    await refreshAuth();
  };

  const handleOpenLetter = async (letter: Letter) => {
    setActiveLetterId(letter.id);
    if (!letter.isRead) {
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

  const handleToggleFavorite = async (id: string) => {
    setLetters((prev) =>
      prev.map((l) => (l.id === id ? { ...l, isFavorited: !l.isFavorited } : l)),
    );
    try {
      const updated = await toggleLetterFavorite(id);
      if (updated) {
        setLetters((prev) => prev.map((l) => (l.id === id ? updated : l)));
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
    setActiveLetterId(null);
  };

  const handleDeleteMemory = async (id: string) => {
    await deleteMemory(id);
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  const readableArchive = useMemo(
    () => letters.filter((l) => l.kind === 'letter' || !l.isSealed),
    [letters],
  );

  const activeLetterIndex = useMemo(
    () => readableArchive.findIndex((l) => l.id === activeLetterId),
    [readableArchive, activeLetterId],
  );

  const activeLetter = activeLetterIndex >= 0 ? readableArchive[activeLetterIndex] : null;

  if (loadingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#120F17] text-sm text-[#A89BB2]">
        Lighting the fairy lights...
      </div>
    );
  }

  if (!authStatus?.unlocked) {
    return (
      <PasscodeGate
        sharedCustomized={authStatus?.sharedCustomized ?? false}
        boyfriendName={authStatus?.boyfriendName ?? 'My Love'}
        onUnlocked={handleUnlocked}
      />
    );
  }

  return (
    <div className="relative min-h-screen bg-[#120F17] text-[#F5EFE6]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-[#31293C] bg-[#120F17]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={() => setActiveView('letters')}
            className="font-display text-xl font-medium tracking-tight text-[#F5EFE6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Midnight Post
          </button>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-sm font-medium md:flex"
          >
            {(
              [
                { id: 'letters', label: 'Letters' },
                { id: 'open_when', label: 'Open When' },
                { id: 'scrapbook', label: 'Scrapbook' },
                { id: 'write', label: 'Write' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'write') setWriterInitialTab('compose');
                  setActiveView(item.id);
                }}
                className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === item.id
                    ? 'border-[#F2B866] text-[#FBE2A8]'
                    : 'border-transparent text-[#A89BB2] hover:text-[#F5EFE6]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleLock}
              className="inline-flex items-center gap-2 rounded-lg border border-[#31293C] bg-[#1B1622] px-4 py-2 text-xs font-medium text-[#D6CCDE] transition-colors hover:border-[#F2B866]/50 hover:text-[#F5EFE6] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5 text-[#F2B866]" aria-hidden="true" />
              Lock
            </button>
          </div>
        </div>

        <nav
          aria-label="Mobile Navigation"
          className="flex items-center justify-around border-t border-[#31293C] px-4 py-2.5 text-xs font-medium md:hidden"
        >
          {(
            [
              { id: 'letters', label: 'Letters' },
              { id: 'open_when', label: 'Open When' },
              { id: 'scrapbook', label: 'Scrapbook' },
              { id: 'write', label: 'Write' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'write') setWriterInitialTab('compose');
                setActiveView(item.id);
              }}
              className={`px-2 py-1 whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === item.id ? 'text-[#FBE2A8]' : 'text-[#A89BB2]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10 sm:py-12">
        {loadingData && letters.length === 0 ? (
          <div className="rounded-2xl border border-[#31293C] bg-[#1B1622] p-12 text-center text-sm text-[#A89BB2]">
            Opening your letters...
          </div>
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
        ) : activeView === 'scrapbook' ? (
          <ScrapbookView
            memories={memories}
            isWriter={authStatus.isWriter}
            onGoToAddMemory={() => {
              setWriterInitialTab('memory');
              setActiveView('write');
            }}
            onDeleteMemory={handleDeleteMemory}
          />
        ) : (
          <WriterDeskView
            isWriter={authStatus.isWriter}
            writerCustomized={authStatus.writerCustomized}
            initialSubTab={writerInitialTab}
            onWriterUnlocked={async () => {
              await refreshAuth();
            }}
            onLetterPublished={(newLetter) => {
              setLetters((prev) => [newLetter, ...prev]);
            }}
            onMemoryAdded={(newMem) => {
              setMemories((prev) => [newMem, ...prev]);
            }}
            onSettingsUpdated={async () => {
              await refreshAuth();
            }}
            onReconnected={async () => {
              await refreshAuth();
              await fetchContent();
            }}
          />
        )}
      </main>

      <footer className="mx-auto max-w-6xl border-t border-[#31293C] px-6 py-8 text-xs text-[#A89BB2]">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <span>Midnight Post · Private Letters &amp; Shared Memories</span>
          <span>All posted letters stay saved for you anytime.</span>
        </div>
      </footer>

      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-[#F2B866]/40 bg-[#1B1622] px-3.5 py-2 text-xs text-[#FBE2A8] shadow-xl">
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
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
