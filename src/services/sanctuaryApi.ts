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
    letters: [
      {
        id: 'letter_welcome_night',
        title: 'A quiet corner just for us',
        body:
          'Whenever the day feels loud or the night runs late, this little corner is yours.\n\n' +
          'I wanted a place where I could leave you real letters whenever a thought about you crosses my mind—not buried in fast-moving chat messages, just waiting here under warm lights for whenever you want to open and re-read them.\n\n' +
          'Every note I post stays tucked safely in this archive forever. Take your time, make a mug of something warm, and know how deeply loved you are tonight.',
        signOff: 'Always yours,',
        kind: 'letter',
        openWhenPrompt: null,
        isSealed: false,
        isRead: false,
        readAt: null,
        isFavorited: true,
        imageUrl: MEDIA.heroDesk,
        createdAt: new Date(now - 1000 * 60 * 30).toISOString(),
      },
      {
        id: 'letter_rainy_tuesday',
        title: 'That rainy evening walk home',
        body:
          'I still think about how we ducked under that tiny corner awning while the streetlamps reflected on the wet sidewalk, laughing with cold hands and warm coffee cups.\n\n' +
          'You make even the most ordinary errands feel like a scene I want to keep in a frame. Thank you for always being my favorite place to land at the end of any day.',
        signOff: 'With all my warmth,',
        kind: 'letter',
        openWhenPrompt: null,
        isSealed: false,
        isRead: true,
        readAt: new Date(now - 1000 * 60 * 60 * 24 * 2).toISOString(),
        isFavorited: true,
        imageUrl: MEDIA.memoryCafe,
        createdAt: new Date(now - 1000 * 60 * 60 * 24 * 3).toISOString(),
      },
      {
        id: 'open_when_long_day',
        title: 'Drop your shoulders and breathe out',
        body:
          "If you are opening this one, today asked too much of you.\n\n" +
          "You don't have to fix everything tonight, and you don't have to carry it alone. Drink a glass of water, put your phone on silent for twenty minutes, and remember that I am endlessly proud of how hard you try—even on the quiet, uncelebrated days.",
        signOff: 'In your corner always,',
        kind: 'open_when',
        openWhenPrompt: 'Open when you had a long, exhausting day',
        isSealed: true,
        isRead: false,
        readAt: null,
        isFavorited: false,
        imageUrl: null,
        createdAt: new Date(now - 1000 * 60 * 60 * 24 * 5).toISOString(),
      },
      {
        id: 'open_when_miss_me',
        title: 'Under the same night sky',
        body:
          'Even when we are in different rooms or different time zones, look out the window for just a second.\n\n' +
          'You are never far from my thoughts. Every good song, silly joke, or quiet sunset still makes me reach to tell you first. Counting down until I get to hug you properly.',
        signOff: 'Missing you right back,',
        kind: 'open_when',
        openWhenPrompt: 'Open when you miss me at midnight',
        isSealed: true,
        isRead: false,
        readAt: null,
        isFavorited: false,
        imageUrl: null,
        createdAt: new Date(now - 1000 * 60 * 60 * 24 * 7).toISOString(),
      },
    ],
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
  return { ...res, connectedToGoogleDoc: true };
}

export async function unlockSanctuary(passcode: string): Promise<void> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    if (passcode.trim() !== store.sharedPasscode) {
      throw new Error('That passcode did not match. Try again.');
    }
    store.unlocked = true;
    store.isWriter = false;
    saveLocalStore(store);
    return;
  }

  const res = await callAppsScript<{ unlocked: boolean; sessionToken: string }>('unlock', {
    passcode,
  });
  setSessionToken(res.sessionToken);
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
}

export async function lockSanctuary(): Promise<void> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    store.unlocked = false;
    store.isWriter = false;
    saveLocalStore(store);
    return;
  }

  try {
    await callAppsScript('lock');
  } finally {
    setSessionToken('');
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
        ? { ...l, title: 'Sealed Envelope', body: '', signOff: '', imageUrl: null }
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

  return {
    letters: res.letters,
    memories: res.memories,
    status: { ...res.status, connectedToGoogleDoc: true },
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

export async function toggleLetterFavorite(id: string): Promise<Letter | null> {
  if (!isConnectedToGoogleDoc()) {
    const store = loadLocalStore();
    let updated: Letter | null = null;
    store.letters = store.letters.map((l) => {
      if (l.id === id) {
        updated = { ...l, isFavorited: !l.isFavorited };
        return updated;
      }
      return l;
    });
    saveLocalStore(store);
    return updated;
  }

  const res = await callAppsScript<{ letter: Letter | null }>('toggleFavorite', { id });
  return res.letter;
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
    if (input.senderName.trim()) store.senderName = input.senderName.trim();
    if (input.boyfriendName.trim()) store.boyfriendName = input.boyfriendName.trim();
    store.boyfriendEmail = input.boyfriendEmail.trim();
    if (input.newSharedPasscode && input.newSharedPasscode.trim().length >= 4) {
      store.sharedPasscode = input.newSharedPasscode.trim();
      store.sharedCustomized = true;
    }
    if (input.newWriterPin && input.newWriterPin.trim().length >= 4) {
      store.writerPin = input.newWriterPin.trim();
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
