import { createClient, type Client } from '@libsql/client';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { generateVAPIDKeys } from 'web-push';

let client: Client | null = null;
let initPromise: Promise<void> | null = null;

export function getDb(): Client {
  if (client) return client;

  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  const tursoToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (tursoUrl) {
    client = createClient({
      url: tursoUrl,
      authToken: tursoToken || undefined,
    });
  } else {
    const customDbPath = process.env.DB_FILE_PATH?.trim();
    const azureDefaultPath = process.env.WEBSITE_INSTANCE_ID
      ? '/home/data/midnight-post.db'
      : '';
    const dbFile = customDbPath
      ? path.resolve(customDbPath)
      : azureDefaultPath || path.join(path.resolve(process.cwd(), 'data'), 'midnight-post.db');
    const dataDir = path.dirname(dbFile);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    client = createClient({
      url: `file:${dbFile}`,
    });
  }

  return client;
}

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(secret, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export async function getSetting(key: string): Promise<string | null> {
  await ensureDbInitialized();
  const db = getDb();
  const res = await db.execute({
    sql: 'SELECT value FROM settings WHERE key = ?',
    args: [key],
  });
  if (res.rows.length === 0) return null;
  return String(res.rows[0].value ?? '');
}

export async function setSetting(key: string, value: string): Promise<void> {
  await ensureDbInitialized();
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO settings (key, value) VALUES (?, ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    args: [key, value],
  });
}

export async function ensureDbInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = initializeDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

async function initializeDatabase(): Promise<void> {
  const db = getDb();

  await db.execute(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS letters (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      sign_off TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'letter',
      open_when_prompt TEXT,
      is_sealed INTEGER NOT NULL DEFAULT 0,
      is_read INTEGER NOT NULL DEFAULT 0,
      read_at TEXT,
      is_favorited INTEGER NOT NULL DEFAULT 0,
      image_url TEXT,
      created_at TEXT NOT NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      caption TEXT NOT NULL,
      memory_date TEXT NOT NULL,
      image_url TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      endpoint TEXT UNIQUE NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      device_label TEXT,
      created_at TEXT NOT NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS notification_logs (
      id TEXT PRIMARY KEY,
      letter_id TEXT,
      channel TEXT NOT NULL,
      status TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `);

  const existingInit = await db.execute({
    sql: 'SELECT value FROM settings WHERE key = ?',
    args: ['seeded_v1'],
  });

  if (existingInit.rows.length === 0) {
    const defaultPasscode = process.env.DEFAULT_SHARED_PASSCODE?.trim() || 'starlight';
    const defaultWriterPin = process.env.DEFAULT_WRITER_PIN?.trim() || '2468';
    const sessionSecret = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
    const vapidKeys =
      process.env.VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim()
        ? {
            publicKey: process.env.VAPID_PUBLIC_KEY.trim(),
            privateKey: process.env.VAPID_PRIVATE_KEY.trim(),
          }
        : generateVAPIDKeys();

    const defaults: Array<[string, string]> = [
      ['shared_passcode_hash', hashSecret(defaultPasscode)],
      ['writer_pin_hash', hashSecret(defaultWriterPin)],
      ['shared_customized', '0'],
      ['writer_customized', '0'],
      ['session_secret', sessionSecret],
      ['vapid_public_key', vapidKeys.publicKey],
      ['vapid_private_key', vapidKeys.privateKey],
      ['boyfriend_email', ''],
      ['sender_name', 'Your Girlfriend'],
      ['boyfriend_name', 'My Love'],
    ];

    for (const [key, val] of defaults) {
      await db.execute({
        sql: `INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`,
        args: [key, val],
      });
    }

    const now = Date.now();
    const starterLetters = [
      {
        id: 'letter_welcome_night',
        title: 'A quiet corner just for us',
        body:
          "Whenever the day feels loud or the night runs late, this little corner is yours.\n\n" +
          "I wanted a place where I could leave you real letters whenever a thought about you crosses my mind—not buried in fast-moving chat messages, just waiting here under warm lights for whenever you want to open and re-read them.\n\n" +
          "Every note I post stays tucked safely in this archive forever. Take your time, make a mug of something warm, and know how deeply loved you are tonight.",
        signOff: 'Always yours,',
        kind: 'letter',
        openWhenPrompt: null,
        isSealed: 0,
        isRead: 0,
        readAt: null,
        isFavorited: 1,
        imageUrl: '/src/assets/images/hero_fairy_lights_desk_1797453495578.jpg',
        createdAt: new Date(now - 1000 * 60 * 30).toISOString(),
      },
      {
        id: 'letter_rainy_tuesday',
        title: 'That rainy evening walk home',
        body:
          "I still think about how we ducked under that tiny corner awning while the streetlamps reflected on the wet sidewalk, laughing with cold hands and warm coffee cups.\n\n" +
          "You make even the most ordinary errands feel like a scene I want to keep in a frame. Thank you for always being my favorite place to land at the end of any day.",
        signOff: 'With all my warmth,',
        kind: 'letter',
        openWhenPrompt: null,
        isSealed: 0,
        isRead: 1,
        readAt: new Date(now - 1000 * 60 * 60 * 24 * 2).toISOString(),
        isFavorited: 1,
        imageUrl: '/src/assets/images/memory_late_night_walk_1797453493550.jpg',
        createdAt: new Date(now - 1000 * 60 * 60 * 24 * 3).toISOString(),
      },
      {
        id: 'open_when_long_day',
        title: 'Drop your shoulders and breathe out',
        body:
          "If you are opening this one, today asked too much of you.\n\n" +
          "You don't have to fix everything tonight, and you don't have to carry it alone. Drink a glass of water, put your phone on silent for twenty minutes, and remember that I am endlessly proud of how hard you try—even on the quiet, uncelebrated days.\n\n" +
          "Come lean on me whenever you are ready.",
        signOff: 'In your corner always,',
        kind: 'open_when',
        openWhenPrompt: 'Open when you had a long, exhausting day',
        isSealed: 1,
        isRead: 0,
        readAt: null,
        isFavorited: 0,
        imageUrl: null,
        createdAt: new Date(now - 1000 * 60 * 60 * 24 * 5).toISOString(),
      },
      {
        id: 'open_when_miss_me',
        title: 'Under the same night sky',
        body:
          "Even when we are in different rooms or different time zones, look out the window for just a second.\n\n" +
          "You are never far from my thoughts. Every good song, silly joke, or quiet sunset still makes me reach to tell you first. Counting down until I get to hug you properly.",
        signOff: 'Missing you right back,',
        kind: 'open_when',
        openWhenPrompt: 'Open when you miss me at midnight',
        isSealed: 1,
        isRead: 0,
        readAt: null,
        isFavorited: 0,
        imageUrl: null,
        createdAt: new Date(now - 1000 * 60 * 60 * 24 * 7).toISOString(),
      },
    ];

    for (const letter of starterLetters) {
      await db.execute({
        sql: `INSERT OR IGNORE INTO letters
              (id, title, body, sign_off, kind, open_when_prompt, is_sealed, is_read, read_at, is_favorited, image_url, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          letter.id,
          letter.title,
          letter.body,
          letter.signOff,
          letter.kind,
          letter.openWhenPrompt,
          letter.isSealed,
          letter.isRead,
          letter.readAt,
          letter.isFavorited,
          letter.imageUrl,
          letter.createdAt,
        ],
      });
    }

    const starterMemories = [
      {
        id: 'memory_corner_cafe',
        title: 'Warm window on a rainy night',
        caption: 'Two warm mugs while the rain tapped against the glass outside.',
        memoryDate: 'November 2026',
        imageUrl: '/src/assets/images/memory_late_night_walk_1797453493550.jpg',
        createdAt: new Date(now - 1000 * 60 * 60 * 24 * 4).toISOString(),
      },
      {
        id: 'memory_balcony_lights',
        title: 'String lights & quiet evening',
        caption: 'Wrapped in a heavy knit blanket talking until the city went quiet.',
        memoryDate: 'December 2026',
        imageUrl: '/src/assets/images/memory_stargazing_blanket_1797453494416.jpg',
        createdAt: new Date(now - 1000 * 60 * 60 * 24 * 1).toISOString(),
      },
    ];

    for (const mem of starterMemories) {
      await db.execute({
        sql: `INSERT OR IGNORE INTO memories (id, title, caption, memory_date, image_url, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [mem.id, mem.title, mem.caption, mem.memoryDate, mem.imageUrl, mem.createdAt],
      });
    }

    await db.execute({
      sql: `INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`,
      args: ['seeded_v1', '1'],
    });
  }
}
