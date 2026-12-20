import { MEDIA } from '../assets/media';
import { getAppsScriptUrl } from '../config';
import type {
  AuthStatus,
  EmailDeliveryResult,
  Letter,
  Memory,
  SettingsSummary,
} from '../types';

const SESSION_TOKEN_KEY = 'midnight_post_session_token_v2';
const LOCAL_STORE_KEY = 'midnight_post_local_preview_v2';
const AUTH_CACHE_KEY = 'midnight_post_auth_cache_v2';
const LETTERS_CACHE_KEY = 'midnight_post_letters_backup_v2';
const MEMORIES_CACHE_KEY = 'midnight_post_memories_backup_v2';

interface LocalStore {
  unlocked: boolean;
  isWriter: boolean;
  sharedPasscode: string;
  writerPin: string;
  sharedCustomized: boolean;
  writerCustomized: boolean;
  senderName: string;
  boyfriendName: string;
  boyfriendEmail: string;
  letters: Letter[];
  memories: Memory[];
}

function getDefaultLocalStore(): LocalStore {
  const now = Date.now();
  return {
    unlocked: false,
    isWriter: false,
    sharedPasscode: 'starlight',
    writerPin: '2468',
    sharedCustomized: false,
    writerCustomized: false,
    senderName: 'Your Girlfriend',
    boyfriendName: 'My Love',
    boyfriendEmail: '',
    letters: [],
    memories: [
      {
        id: 'memory_corner_cafe',
        title: 'Warm window on a rainy night',
        caption: 'Two warm mugs while the rain tapped against the glass outside.',
        memoryDate: 'November 2026',
        imageUrl: MEDIA.memoryCafe,
        createdAt: new Date(now - 1000 * 60 * 60 * 24 * 4).toISOString(),
      },
      {
        id: 'memory_balcony_lights',
        title: 'String lights & quiet evening',
        caption: 'Wrapped in a heavy knit blanket talking until the city went quiet.',
        memoryDate: 'December 2026',
        imageUrl: MEDIA.memoryBalcony,
        createdAt: new Date(now - 1000 * 60 * 60 * 24 * 1).toISOString(),
      },
    ],
  };
}

function loadLocalStore(): LocalStore {
  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    if (!raw) {
      const initial = getDefaultLocalStore();
      localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as LocalStore;
  } catch {
    return getDefaultLocalStore();
  }
}

function saveLocalStore(store: LocalStore): void {
  try {
    localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

function getSessionToken(): string {
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function setSessionToken(token: string): void {
  try {
    if (token) {
      localStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore
  }
}

function writeCachedSnapshot(
  status: AuthStatus,
  letters?: Letter[],
  memories?: Memory[],
): void {
  try {
    localStorage.setItem(AUTH_CACHE_KEY, JSON.stringify(status));
    if (letters) {
      localStorage.setItem(LETTERS_CACHE_KEY, JSON.stringify(letters));
    }
    if (memories) {
      localStorage.setItem(MEMORIES_CACHE_KEY, JSON.stringify(memories));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCachedSnapshot(keepCustomFlags = true): void {
  try {
    if (keepCustomFlags) {
      const raw = localStorage.getItem(AUTH_CACHE_KEY);
      if (raw) {
        const prev = JSON.parse(raw) as AuthStatus;
        localStorage.setItem(
          AUTH_CACHE_KEY,
          JSON.stringify({
            unlocked: false,
            isWriter: false,
            sharedCustomized: Boolean(prev.sharedCustomized),
            writerCustomized: Boolean(prev.writerCustomized),
            senderName: '',
            boyfriendName: '',
            connectedToGoogleDoc: isConnectedToGoogleDoc(),
          }),
        );
      }
    } else {
      localStorage.removeItem(AUTH_CACHE_KEY);
    }
    localStorage.removeItem(LETTERS_CACHE_KEY);
    localStorage.removeItem(MEMORIES_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getCachedSanctuarySnapshot(): {
  status: AuthStatus;
  letters: Letter[];
  memories: Memory[];
} {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    const visibleLetters = store.unlocked
      ? store.letters.map((l) =>
          l.kind === 'open_when' && l.isSealed
            ? { ...l, title: 'Sealed Envelope', body: '', signOff: '', signOffName: '', imageUrl: null }
            : l,
        )
      : [];
    return {
      status: {
        unlocked: store.unlocked,
        isWriter: store.isWriter,
        sharedCustomized: store.sharedCustomized,
        writerCustomized: store.writerCustomized,
        senderName: store.unlocked ? store.senderName : '',
        boyfriendName: store.unlocked ? store.boyfriendName : '',
        connectedToGoogleDoc: false,
      },
      letters: visibleLetters,
      memories: store.unlocked ? store.memories : [],
    };
  }

  const hasToken = Boolean(getSessionToken());
  let cachedStatus: AuthStatus | null = null;
  try {
    const rawAuth = localStorage.getItem(AUTH_CACHE_KEY);
    if (rawAuth) {
      cachedStatus = JSON.parse(rawAuth) as AuthStatus;
    }
  } catch {
    cachedStatus = null;
  }

  if (!hasToken) {
    return {
      status: {
        unlocked: false,
        isWriter: false,
        sharedCustomized: cachedStatus?.sharedCustomized ?? false,
        writerCustomized: cachedStatus?.writerCustomized ?? false,
        senderName: '',
        boyfriendName: '',
        connectedToGoogleDoc: true,
      },
      letters: [],
      memories: [],
    };
  }

  let letters: Letter[] = [];
  let memories: Memory[] = [];
  try {
    const rawLetters = localStorage.getItem(LETTERS_CACHE_KEY);
    const rawMemories = localStorage.getItem(MEMORIES_CACHE_KEY);
    if (rawLetters) letters = JSON.parse(rawLetters) as Letter[];
    if (rawMemories) memories = JSON.parse(rawMemories) as Memory[];
  } catch {
    letters = [];
    memories = [];
  }

  return {
    status: cachedStatus
      ? { ...cachedStatus, unlocked: true, connectedToGoogleDoc: true }
      : {
          unlocked: true,
          isWriter: false,
          sharedCustomized: false,
          writerCustomized: false,
          senderName: 'Your Girlfriend',
          boyfriendName: 'My Love',
          connectedToGoogleDoc: true,
        },
    letters,
    memories,
  };
}

async function callAppsScript<T>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const url = getAppsScriptUrl();
  if (!url) {
    throw new Error('Google Apps Script URL is not configured.');
  }

  const resp = await fetch(url, {
    method: 'POST',
    // text/plain avoids CORS preflight OPTIONS, which Google Apps Script does not support
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    redirect: 'follow',
    body: JSON.stringify({
      action,
      sessionToken: getSessionToken(),
      ...payload,
    }),
  });

  if (!resp.ok) {
    throw new Error(`Google Apps Script returned HTTP ${resp.status}`);
  }

  const data = (await resp.json()) as T & { error?: string; unauthorized?: boolean };
  if (data.unauthorized) {
    setSessionToken('');
    clearCachedSnapshot(true);
  }
  if (data.error) {
    throw new Error(data.error);
  }
  return data;
}

export function isConnectedToGoogleDoc(): boolean {
  return Boolean(getAppsScriptUrl());
}

export async function testAppsScriptConnection(testUrl: string): Promise<{
  ok: boolean;
  configured?: boolean;
  message: string;
}> {
  const trimmed = testUrl.trim();
  if (!trimmed.startsWith('https://script.google.com/')) {
    return {
      ok: false,
      message: 'Paste a valid Google Apps Script Web App URL (https://script.google.com/.../exec).',
    };
  }
  try {
    const resp = await fetch(trimmed, { method: 'GET', redirect: 'follow' });
    if (!resp.ok) {
      return { ok: false, message: `Endpoint responded with HTTP ${resp.status}.` };
    }
    const data = (await resp.json()) as { ok?: boolean; configured?: boolean };
    if (!data.ok) {
      return { ok: false, message: 'Unexpected response from Apps Script.' };
    }
    if (!data.configured) {
      return {
        ok: false,
        configured: false,
        message: 'Connected, but DRIVE_FOLDER_ID in Code.gs could not be accessed in your Drive.',
      };
    }
    return {
      ok: true,
      configured: true,
      message: 'Connected to your private Google Doc bridge.',
    };
  } catch {
    return {
      ok: false,
      message:
        'Could not reach that URL. Make sure Apps Script is deployed as a Web App with access set to "Anyone".',
    };
  }
}

export async function getAuthStatus(): Promise<AuthStatus> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    return {
      unlocked: store.unlocked,
      isWriter: store.isWriter,
      sharedCustomized: store.sharedCustomized,
      writerCustomized: store.writerCustomized,
      senderName: store.senderName,
      boyfriendName: store.boyfriendName,
      connectedToGoogleDoc: false,
    };
  }

  const res = await callAppsScript<Omit<AuthStatus, 'connectedToGoogleDoc'>>('status');
  const nextStatus: AuthStatus = { ...res, connectedToGoogleDoc: true };
  if (!nextStatus.unlocked) {
    setSessionToken('');
    clearCachedSnapshot(false);
  }
  writeCachedSnapshot(nextStatus);
  return nextStatus;
}

export async function unlockSanctuary(passcode: string): Promise<void> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    const entered = passcode.trim();
    const matchedWriter = Boolean(entered && entered === store.writerPin);
    const matchedReader = !matchedWriter && Boolean(entered && entered === store.sharedPasscode);
    if (!matchedWriter && !matchedReader) {
      throw new Error('That passcode did not match. Try again.');
    }
    store.unlocked = true;
    store.isWriter = matchedWriter;
    saveLocalStore(store);
    return;
  }

  const res = await callAppsScript<{
    unlocked: boolean;
    sessionToken: string;
    letters?: Letter[];
    memories?: Memory[];
    status?: Omit<AuthStatus, 'connectedToGoogleDoc'>;
  }>('unlock', {
    passcode,
  });
  setSessionToken(res.sessionToken);
  if (res.status) {
    writeCachedSnapshot(
      { ...res.status, connectedToGoogleDoc: true },
      res.letters || [],
      res.memories || [],
    );
  }
}

export async function unlockWriterDesk(pin: string): Promise<void> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    if (pin.trim() !== store.writerPin) {
      throw new Error('Incorrect Writer PIN.');
    }
    store.isWriter = true;
    saveLocalStore(store);
    return;
  }

  const res = await callAppsScript<{ isWriter: boolean; sessionToken: string }>('writerUnlock', {
    pin,
  });
  setSessionToken(res.sessionToken);
  const current = getCachedSanctuarySnapshot();
  writeCachedSnapshot({ ...current.status, unlocked: true, isWriter: true });
}

export function lockSanctuary(): void {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    store.unlocked = false;
    store.isWriter = false;
    saveLocalStore(store);
    return;
  }

  const previousToken = getSessionToken();
  const url = getAppsScriptUrl();

  // Clear local credentials and cached letters immediately so locking is instant
  setSessionToken('');
  clearCachedSnapshot(true);

  if (previousToken && url) {
    // Revoke the session on Google Drive in the background without blocking the UI
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      keepalive: true,
      body: JSON.stringify({
        action: 'lock',
        sessionToken: previousToken,
      }),
    }).catch(() => {
      // Ignore background revocation errors; local token is already cleared
    });
  }
}

export async function fetchSanctuaryData(): Promise<{
  letters: Letter[];
  memories: Memory[];
  status: AuthStatus;
}> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    const visibleLetters = store.letters.map((l) =>
      l.kind === 'open_when' && l.isSealed
        ? { ...l, title: 'Sealed Envelope', body: '', signOff: '', signOffName: '', imageUrl: null }
        : l,
    );
    return {
      letters: visibleLetters,
      memories: store.memories,
      status: {
        unlocked: store.unlocked,
        isWriter: store.isWriter,
        sharedCustomized: store.sharedCustomized,
        writerCustomized: store.writerCustomized,
        senderName: store.senderName,
        boyfriendName: store.boyfriendName,
        connectedToGoogleDoc: false,
      },
    };
  }

  const res = await callAppsScript<{
    letters: Letter[];
    memories: Memory[];
    status: Omit<AuthStatus, 'connectedToGoogleDoc'>;
  }>('getData');

  const nextStatus: AuthStatus = { ...res.status, connectedToGoogleDoc: true };
  writeCachedSnapshot(nextStatus, res.letters, res.memories);

  return {
    letters: res.letters,
    memories: res.memories,
    status: nextStatus,
  };
}

export async function markLetterRead(id: string): Promise<void> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    store.letters = store.letters.map((l) =>
      l.id === id && !l.isRead ? { ...l, isRead: true, readAt: new Date().toISOString() } : l,
    );
    saveLocalStore(store);
    return;
  }

  await callAppsScript('markRead', { id });
}

export async function toggleLetterFavorite(id: string): Promise<boolean | null> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    let nextFav: boolean | null = null;
    store.letters = store.letters.map((l) => {
      if (l.id === id) {
        nextFav = !l.isFavorited;
        return { ...l, isFavorited: nextFav };
      }
      return l;
    });
    saveLocalStore(store);
    return nextFav;
  }

  const res = await callAppsScript<{
    ok?: boolean;
    isFavorited?: boolean;
    letter?: Letter | null;
  }>('toggleFavorite', { id });
  if (typeof res.isFavorited === 'boolean') return res.isFavorited;
  return res.letter ? res.letter.isFavorited : null;
}

export async function unsealOpenWhenEnvelope(id: string): Promise<Letter | null> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    let updated: Letter | null = null;
    store.letters = store.letters.map((l) => {
      if (l.id === id) {
        updated = {
          ...l,
          isSealed: false,
          isRead: true,
          readAt: l.readAt || new Date().toISOString(),
        };
        return updated;
      }
      return l;
    });
    saveLocalStore(store);
    return updated;
  }

  const res = await callAppsScript<{ letter: Letter | null }>('unsealEnvelope', { id });
  return res.letter;
}

export async function publishLetter(input: {
  title: string;
  body: string;
  signOff: string;
  signOffName?: string;
  kind: 'letter' | 'open_when';
  openWhenPrompt: string | null;
  imageUrl: string | null;
  sendNotifications: boolean;
}): Promise<{ letter: Letter; emailResult: EmailDeliveryResult }> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    const letter: Letter = {
      id: `ltr_${Math.random().toString(36).slice(2, 10)}`,
      title: input.title.trim(),
      body: input.body.trim(),
      signOff: input.signOff.trim() || 'Always yours,',
      signOffName: input.signOffName?.trim() || '',
      kind: input.kind,
      openWhenPrompt: input.kind === 'open_when' ? input.openWhenPrompt : null,
      isSealed: input.kind === 'open_when',
      isRead: false,
      readAt: null,
      isFavorited: false,
      imageUrl: input.imageUrl,
      createdAt: new Date().toISOString(),
    };
    store.letters = [letter, ...store.letters];
    saveLocalStore(store);

    return {
      letter,
      emailResult: {
        sent: false,
        detail:
          'Saved in browser preview. Connect your Google Apps Script URL in Google Doc Setup to save directly to your Google Doc & send Gmail alerts.',
      },
    };
  }

  const res = await callAppsScript<{ letter: Letter; emailResult: EmailDeliveryResult }>(
    'postLetter',
    {
      ...input,
      appUrl: window.location.origin + window.location.pathname,
    },
  );
  return res;
}

export async function deleteLetter(id: string): Promise<void> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    store.letters = store.letters.filter((l) => l.id !== id);
    saveLocalStore(store);
    return;
  }

  await callAppsScript('deleteLetter', { id });
}

export async function addMemory(input: {
  title: string;
  caption: string;
  memoryDate: string;
  imageUrl: string;
}): Promise<Memory> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    const memory: Memory = {
      id: `mem_${Math.random().toString(36).slice(2, 10)}`,
      title: input.title.trim(),
      caption: input.caption.trim(),
      memoryDate: input.memoryDate.trim(),
      imageUrl: input.imageUrl,
      createdAt: new Date().toISOString(),
    };
    store.memories = [memory, ...store.memories];
    saveLocalStore(store);
    return memory;
  }

  const res = await callAppsScript<{ memory: Memory }>('addMemory', input);
  return res.memory;
}

export async function deleteMemory(id: string): Promise<void> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    store.memories = store.memories.filter((m) => m.id !== id);
    saveLocalStore(store);
    return;
  }

  await callAppsScript('deleteMemory', { id });
}

export async function getWriterSettings(): Promise<SettingsSummary> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    return {
      senderName: store.senderName,
      boyfriendName: store.boyfriendName,
      boyfriendEmail: store.boyfriendEmail,
      sharedCustomized: store.sharedCustomized,
      writerCustomized: store.writerCustomized,
    };
  }

  return callAppsScript<SettingsSummary>('getSettings');
}

export async function updateWriterSettings(input: {
  senderName: string;
  boyfriendName: string;
  boyfriendEmail: string;
  newSharedPasscode?: string;
  newWriterPin?: string;
}): Promise<void> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    const nextShared =
      input.newSharedPasscode && input.newSharedPasscode.trim().length >= 4
        ? input.newSharedPasscode.trim()
        : '';
    const nextWriter =
      input.newWriterPin && input.newWriterPin.trim().length >= 4
        ? input.newWriterPin.trim()
        : '';

    if (nextShared && nextWriter && nextShared === nextWriter) {
      throw new Error('Reader passcode and Writer passcode must be different.');
    }
    if (nextShared && nextShared === store.writerPin) {
      throw new Error('Reader passcode cannot match your current Writer passcode.');
    }
    if (nextWriter && nextWriter === store.sharedPasscode) {
      throw new Error('Writer passcode cannot match your current Reader passcode.');
    }

    if (input.senderName.trim()) store.senderName = input.senderName.trim();
    if (input.boyfriendName.trim()) store.boyfriendName = input.boyfriendName.trim();
    store.boyfriendEmail = input.boyfriendEmail.trim();
    if (nextShared) {
      store.sharedPasscode = nextShared;
      store.sharedCustomized = true;
    }
    if (nextWriter) {
      store.writerPin = nextWriter;
      store.writerCustomized = true;
    }
    saveLocalStore(store);
    return;
  }

  await callAppsScript('updateSettings', input);
}

export async function sendEmailAlert(mode: 'notifyLatest' | 'testEmail'): Promise<EmailDeliveryResult> {
  if (!isConnectedToGoogleDoc()) {
    return {
      sent: false,
      detail: 'Connect your Google Apps Script URL first so Gmail can send real email alerts.',
    };
  }

  const res = await callAppsScript<{ emailResult: EmailDeliveryResult }>(mode, {
    appUrl: window.location.origin + window.location.pathname,
  });
  return res.emailResult;
}
