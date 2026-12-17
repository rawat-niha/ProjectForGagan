import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  clearSessionCookie,
  requireUnlocked,
  requireWriter,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  signSessionToken,
  verifySessionToken,
  type AuthedRequest,
} from './server/auth.ts';
import {
  ensureDbInitialized,
  getDb,
  getSetting,
  hashSecret,
  setSetting,
  verifySecret,
} from './server/db.ts';
import { dispatchLetterNotifications, getEmailStatus } from './server/notifications.ts';

dotenv.config();

const PORT =
  process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;

interface LetterRow {
  id: string;
  title: string;
  body: string;
  sign_off: string;
  kind: string;
  open_when_prompt: string | null;
  is_sealed: number;
  is_read: number;
  read_at: string | null;
  is_favorited: number;
  image_url: string | null;
  created_at: string;
}

function serializeLetter(row: Record<string, unknown>, redactIfSealed = true) {
  const r = row as unknown as LetterRow;
  const isSealed = Boolean(r.is_sealed);
  return {
    id: String(r.id),
    title: isSealed && redactIfSealed ? 'Sealed Envelope' : String(r.title),
    body: isSealed && redactIfSealed ? '' : String(r.body),
    signOff: isSealed && redactIfSealed ? '' : String(r.sign_off),
    kind: r.kind === 'open_when' ? ('open_when' as const) : ('letter' as const),
    openWhenPrompt: r.open_when_prompt ? String(r.open_when_prompt) : null,
    isSealed,
    isRead: Boolean(r.is_read),
    readAt: r.read_at ? String(r.read_at) : null,
    isFavorited: Boolean(r.is_favorited),
    imageUrl: isSealed && redactIfSealed ? null : r.image_url ? String(r.image_url) : null,
    createdAt: String(r.created_at),
  };
}

function getRequestOrigin(req: express.Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL') return envUrl;
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

async function startServer() {
  await ensureDbInitialized();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/status', async (req, res) => {
    try {
      const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
      const session = await verifySessionToken(token);
      const sharedCustomized = (await getSetting('shared_customized')) === '1';
      const writerCustomized = (await getSetting('writer_customized')) === '1';
      const senderName = (await getSetting('sender_name')) || 'Your Girlfriend';
      const boyfriendName = (await getSetting('boyfriend_name')) || 'My Love';

      res.json({
        unlocked: Boolean(session?.unlocked),
        isWriter: Boolean(session?.isWriter),
        sharedCustomized,
        writerCustomized,
        senderName,
        boyfriendName,
      });
    } catch {
      res.status(500).json({ error: 'Failed to load sanctuary status.' });
    }
  });

  app.post('/api/auth/unlock', async (req, res) => {
    try {
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
      if (!passcode) {
        res.status(400).json({ error: 'Please enter the shared passcode.' });
        return;
      }

      const storedHash = await getSetting('shared_passcode_hash');
      if (!storedHash || !verifySecret(passcode, storedHash)) {
        res.status(401).json({ error: 'That passcode did not match. Try again.' });
        return;
      }

      const token = await signSessionToken({
        unlocked: true,
        isWriter: false,
        exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
      });
      setSessionCookie(req, res, token);
      res.json({ unlocked: true, isWriter: false });
    } catch {
      res.status(500).json({ error: 'Unable to verify passcode right now.' });
    }
  });

  app.post('/api/auth/writer-unlock', requireUnlocked, async (req: AuthedRequest, res) => {
    try {
      const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
      if (!pin) {
        res.status(400).json({ error: 'Please enter your Writer PIN.' });
        return;
      }

      const storedHash = await getSetting('writer_pin_hash');
      if (!storedHash || !verifySecret(pin, storedHash)) {
        res.status(401).json({ error: 'Incorrect Writer PIN.' });
        return;
      }

      const token = await signSessionToken({
        unlocked: true,
        isWriter: true,
        exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
      });
      setSessionCookie(req, res, token);
      res.json({ unlocked: true, isWriter: true });
    } catch {
      res.status(500).json({ error: 'Unable to unlock Writer Desk.' });
    }
  });

  app.post('/api/auth/lock', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ unlocked: false, isWriter: false });
  });

  app.get('/api/letters', requireUnlocked, async (_req, res) => {
    try {
      const db = getDb();
      const result = await db.execute('SELECT * FROM letters ORDER BY created_at DESC');
      const letters = result.rows.map((row) => serializeLetter(row, true));
      res.json({ letters });
    } catch {
      res.status(500).json({ error: 'Could not load letters.' });
    }
  });

  app.post('/api/letters', requireWriter, async (req, res) => {
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
      const signOff =
        typeof req.body?.signOff === 'string' && req.body.signOff.trim()
          ? req.body.signOff.trim()
          : 'Always yours,';
      const kind = req.body?.kind === 'open_when' ? 'open_when' : 'letter';
      const openWhenPrompt =
        kind === 'open_when' && typeof req.body?.openWhenPrompt === 'string'
          ? req.body.openWhenPrompt.trim()
          : null;
      const imageUrl =
        typeof req.body?.imageUrl === 'string' && req.body.imageUrl.trim()
          ? req.body.imageUrl.trim()
          : null;
      const sendNotifications = req.body?.sendNotifications !== false;

      if (!title || title.length > 140) {
        res.status(400).json({ error: 'Please include a title under 140 characters.' });
        return;
      }
      if (!body || body.length > 20000) {
        res.status(400).json({ error: 'Please write your letter body.' });
        return;
      }
      if (kind === 'open_when' && (!openWhenPrompt || openWhenPrompt.length > 160)) {
        res.status(400).json({ error: 'Please add an "Open when..." prompt for sealed letters.' });
        return;
      }

      const id = `ltr_${crypto.randomUUID().slice(0, 12)}`;
      const createdAt = new Date().toISOString();
      const isSealed = kind === 'open_when' ? 1 : 0;

      const db = getDb();
      await db.execute({
        sql: `INSERT INTO letters
              (id, title, body, sign_off, kind, open_when_prompt, is_sealed, is_read, read_at, is_favorited, image_url, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, 0, ?, ?)`,
        args: [id, title, body, signOff, kind, openWhenPrompt, isSealed, imageUrl, createdAt],
      });

      const createdRes = await db.execute({
        sql: 'SELECT * FROM letters WHERE id = ?',
        args: [id],
      });

      let delivery = null;
      if (sendNotifications) {
        delivery = await dispatchLetterNotifications({
          letterId: id,
          title,
          preview: body.slice(0, 140),
          kind,
          openWhenPrompt,
          appUrl: getRequestOrigin(req),
        });
      }

      res.status(201).json({
        letter: serializeLetter(createdRes.rows[0], false),
        delivery,
      });
    } catch {
      res.status(500).json({ error: 'Failed to publish letter.' });
    }
  });

  app.post('/api/letters/:id/read', requireUnlocked, async (req, res) => {
    try {
      const id = String(req.params.id);
      const db = getDb();
      await db.execute({
        sql: `UPDATE letters SET is_read = 1, read_at = COALESCE(read_at, ?) WHERE id = ?`,
        args: [new Date().toISOString(), id],
      });
      const updated = await db.execute({ sql: 'SELECT * FROM letters WHERE id = ?', args: [id] });
      if (updated.rows.length === 0) {
        res.status(404).json({ error: 'Letter not found.' });
        return;
      }
      res.json({ letter: serializeLetter(updated.rows[0], true) });
    } catch {
      res.status(500).json({ error: 'Could not mark letter as read.' });
    }
  });

  app.post('/api/letters/:id/favorite', requireUnlocked, async (req, res) => {
    try {
      const id = String(req.params.id);
      const db = getDb();
      await db.execute({
        sql: `UPDATE letters SET is_favorited = CASE WHEN is_favorited = 1 THEN 0 ELSE 1 END WHERE id = ?`,
        args: [id],
      });
      const updated = await db.execute({ sql: 'SELECT * FROM letters WHERE id = ?', args: [id] });
      if (updated.rows.length === 0) {
        res.status(404).json({ error: 'Letter not found.' });
        return;
      }
      res.json({ letter: serializeLetter(updated.rows[0], true) });
    } catch {
      res.status(500).json({ error: 'Could not toggle favorite.' });
    }
  });

  app.post('/api/letters/:id/unseal', requireUnlocked, async (req, res) => {
    try {
      const id = String(req.params.id);
      const db = getDb();
      await db.execute({
        sql: `UPDATE letters SET is_sealed = 0, is_read = 1, read_at = COALESCE(read_at, ?) WHERE id = ?`,
        args: [new Date().toISOString(), id],
      });
      const updated = await db.execute({ sql: 'SELECT * FROM letters WHERE id = ?', args: [id] });
      if (updated.rows.length === 0) {
        res.status(404).json({ error: 'Envelope not found.' });
        return;
      }
      res.json({ letter: serializeLetter(updated.rows[0], false) });
    } catch {
      res.status(500).json({ error: 'Could not open envelope.' });
    }
  });

  app.delete('/api/letters/:id', requireWriter, async (req, res) => {
    try {
      const id = String(req.params.id);
      const db = getDb();
      await db.execute({ sql: 'DELETE FROM letters WHERE id = ?', args: [id] });
      res.json({ deleted: true });
    } catch {
      res.status(500).json({ error: 'Could not delete letter.' });
    }
  });

  app.get('/api/memories', requireUnlocked, async (_req, res) => {
    try {
      const db = getDb();
      const result = await db.execute('SELECT * FROM memories ORDER BY created_at DESC');
      const memories = result.rows.map((row) => ({
        id: String(row.id),
        title: String(row.title),
        caption: String(row.caption),
        memoryDate: String(row.memory_date),
        imageUrl: String(row.image_url),
        createdAt: String(row.created_at),
      }));
      res.json({ memories });
    } catch {
      res.status(500).json({ error: 'Could not load scrapbook memories.' });
    }
  });

  app.post('/api/memories', requireWriter, async (req, res) => {
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : '';
      const memoryDate =
        typeof req.body?.memoryDate === 'string' && req.body.memoryDate.trim()
          ? req.body.memoryDate.trim()
          : new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';

      if (!title || title.length > 100) {
        res.status(400).json({ error: 'Please add a short title for this memory.' });
        return;
      }
      if (!imageUrl) {
        res.status(400).json({ error: 'Please attach a photo for the scrapbook.' });
        return;
      }

      const id = `mem_${crypto.randomUUID().slice(0, 12)}`;
      const createdAt = new Date().toISOString();
      const db = getDb();
      await db.execute({
        sql: `INSERT INTO memories (id, title, caption, memory_date, image_url, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [id, title, caption, memoryDate, imageUrl, createdAt],
      });

      res.status(201).json({
        memory: { id, title, caption, memoryDate, imageUrl, createdAt },
      });
    } catch {
      res.status(500).json({ error: 'Could not save memory.' });
    }
  });

  app.delete('/api/memories/:id', requireWriter, async (req, res) => {
    try {
      const id = String(req.params.id);
      const db = getDb();
      await db.execute({ sql: 'DELETE FROM memories WHERE id = ?', args: [id] });
      res.json({ deleted: true });
    } catch {
      res.status(500).json({ error: 'Could not remove memory.' });
    }
  });

  app.get('/api/push/vapid-public-key', requireUnlocked, async (_req, res) => {
    try {
      const publicKey = (await getSetting('vapid_public_key')) || '';
      res.json({ publicKey });
    } catch {
      res.status(500).json({ error: 'Could not fetch push key.' });
    }
  });

  app.post('/api/push/subscribe', requireUnlocked, async (req, res) => {
    try {
      const sub = req.body?.subscription;
      const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint : '';
      const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh : '';
      const auth = typeof sub?.keys?.auth === 'string' ? sub.keys.auth : '';
      const deviceLabel =
        typeof req.body?.deviceLabel === 'string' ? req.body.deviceLabel.slice(0, 80) : 'Browser';

      if (!endpoint || !p256dh || !auth) {
        res.status(400).json({ error: 'Invalid push subscription payload.' });
        return;
      }

      const db = getDb();
      await db.execute({
        sql: `INSERT INTO push_subscriptions (id, endpoint, p256dh, auth, device_label, created_at)
              VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(endpoint) DO UPDATE SET
                p256dh = excluded.p256dh,
                auth = excluded.auth,
                device_label = excluded.device_label`,
        args: [crypto.randomUUID(), endpoint, p256dh, auth, deviceLabel, new Date().toISOString()],
      });

      res.json({ subscribed: true });
    } catch {
      res.status(500).json({ error: 'Could not save push subscription.' });
    }
  });

  app.delete('/api/push/subscribe', requireUnlocked, async (req, res) => {
    try {
      const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
      if (endpoint) {
        const db = getDb();
        await db.execute({
          sql: 'DELETE FROM push_subscriptions WHERE endpoint = ?',
          args: [endpoint],
        });
      }
      res.json({ unsubscribed: true });
    } catch {
      res.status(500).json({ error: 'Could not unsubscribe device.' });
    }
  });

  app.get('/api/settings', requireWriter, async (_req, res) => {
    try {
      const db = getDb();
      const senderName = (await getSetting('sender_name')) || 'Your Girlfriend';
      const boyfriendName = (await getSetting('boyfriend_name')) || 'My Love';
      const boyfriendEmail = (await getSetting('boyfriend_email')) || '';
      const sharedCustomized = (await getSetting('shared_customized')) === '1';
      const writerCustomized = (await getSetting('writer_customized')) === '1';

      const subCountRes = await db.execute('SELECT COUNT(*) as total FROM push_subscriptions');
      const pushSubscriberCount = Number(subCountRes.rows[0]?.total ?? 0);

      const logsRes = await db.execute(
        'SELECT channel, status, detail, created_at FROM notification_logs ORDER BY created_at DESC LIMIT 6',
      );
      const recentDeliveries = logsRes.rows.map((r) => ({
        channel: String(r.channel),
        status: String(r.status),
        detail: String(r.detail),
        createdAt: String(r.created_at),
      }));

      const emailStatus = getEmailStatus();

      res.json({
        senderName,
        boyfriendName,
        boyfriendEmail,
        sharedCustomized,
        writerCustomized,
        pushSubscriberCount,
        emailConfigured: emailStatus.configured,
        emailProvider: emailStatus.provider,
        recentDeliveries,
      });
    } catch {
      res.status(500).json({ error: 'Could not load settings.' });
    }
  });

  app.put('/api/settings', requireWriter, async (req, res) => {
    try {
      const senderName =
        typeof req.body?.senderName === 'string' ? req.body.senderName.trim().slice(0, 60) : '';
      const boyfriendName =
        typeof req.body?.boyfriendName === 'string' ? req.body.boyfriendName.trim().slice(0, 60) : '';
      const boyfriendEmail =
        typeof req.body?.boyfriendEmail === 'string' ? req.body.boyfriendEmail.trim().slice(0, 120) : '';
      const newSharedPasscode =
        typeof req.body?.newSharedPasscode === 'string' ? req.body.newSharedPasscode.trim() : '';
      const newWriterPin =
        typeof req.body?.newWriterPin === 'string' ? req.body.newWriterPin.trim() : '';

      if (senderName) await setSetting('sender_name', senderName);
      if (boyfriendName) await setSetting('boyfriend_name', boyfriendName);
      await setSetting('boyfriend_email', boyfriendEmail);

      if (newSharedPasscode) {
        if (newSharedPasscode.length < 4) {
          res.status(400).json({ error: 'Shared passcode must be at least 4 characters.' });
          return;
        }
        await setSetting('shared_passcode_hash', hashSecret(newSharedPasscode));
        await setSetting('shared_customized', '1');
      }

      if (newWriterPin) {
        if (newWriterPin.length < 4) {
          res.status(400).json({ error: 'Writer PIN must be at least 4 characters.' });
          return;
        }
        await setSetting('writer_pin_hash', hashSecret(newWriterPin));
        await setSetting('writer_customized', '1');
      }

      res.json({ saved: true });
    } catch {
      res.status(500).json({ error: 'Failed to update settings.' });
    }
  });

  app.post('/api/notifications/test', requireWriter, async (req, res) => {
    try {
      const delivery = await dispatchLetterNotifications({
        letterId: null,
        title: 'Warm fairy lights check-in',
        preview: 'This is a test notification from Midnight Post.',
        kind: 'letter',
        openWhenPrompt: null,
        appUrl: getRequestOrigin(req),
      });
      res.json({ delivery });
    } catch {
      res.status(500).json({ error: 'Test notification failed.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Midnight Post server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
