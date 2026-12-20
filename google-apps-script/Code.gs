/**
 * The NG Post — Private Google Drive Folder, Docs & Gmail Bridge
 *
 * All artifacts (letters Doc, private vault settings/passcodes JSON, and uploaded photos)
 * stay inside your private Google Drive folder (DRIVE_FOLDER_ID below).
 *
 * Setup:
 * 1. Open script.google.com -> New project -> paste this file.
 * 2. Click Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone (your shared passcode & Writer PIN lock all letters/settings)
 * 3. Authorize Google Docs, Drive, and Gmail when prompted.
 * 4. Copy the Web App URL ending in /exec into GitHub repo variable VITE_APPS_SCRIPT_URL
 *    (or into The NG Post -> Write -> Google Doc Setup).
 */

const DRIVE_FOLDER_ID = '1Iuem4FDChG9-bNSRYq6GCRd4zjabCH9O';
// Leave as 'AUTO_CREATE_IN_FOLDER' to auto-create "Midnight Post — Letters" inside your folder,
// or paste a specific Google Doc ID / URL if you already created one there.
const DOC_ID = 'AUTO_CREATE_IN_FOLDER';
const DOC_TITLE = 'Midnight Post — Letters';
const VAULT_FILENAME = 'midnight-post-vault.json';
const PHOTOS_SUBFOLDER_NAME = 'Photos';
const HASH_ITERATIONS = 25;
const MAX_FAILED_ATTEMPTS = 6;
const LOCKOUT_MS = 60 * 1000;
var _vaultFileCache = null;

function extractDriveId_(raw, pattern) {
  const str = String(raw || '').trim();
  if (!str) return '';
  const match = str.match(pattern);
  return match ? match[1] : str;
}

function getTargetFolder_() {
  const folderId = extractDriveId_(DRIVE_FOLDER_ID, /\/folders\/([a-zA-Z0-9_-]+)/);
  if (!folderId || folderId === 'PASTE_YOUR_GOOGLE_DRIVE_FOLDER_ID_HERE') {
    throw new Error('DRIVE_FOLDER_ID is not configured in Code.gs.');
  }
  return DriveApp.getFolderById(folderId);
}

function hasStaticConfig_() {
  const folderId = extractDriveId_(DRIVE_FOLDER_ID, /\/folders\/([a-zA-Z0-9_-]+)/);
  if (!folderId || folderId === 'PASTE_YOUR_GOOGLE_DRIVE_FOLDER_ID_HERE') {
    return false;
  }
  const explicitDocId = extractDriveId_(DOC_ID, /\/document\/d\/([a-zA-Z0-9_-]+)/);
  if (explicitDocId === 'PASTE_YOUR_PRIVATE_GOOGLE_DOC_ID_HERE') {
    return false;
  }
  return true;
}

function isConfigured_() {
  if (!hasStaticConfig_()) return false;
  try {
    const folderId = extractDriveId_(DRIVE_FOLDER_ID, /\/folders\/([a-zA-Z0-9_-]+)/);
    DriveApp.getFolderById(folderId);
    return true;
  } catch (e) {
    return false;
  }
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function doGet() {
  const folderId = extractDriveId_(DRIVE_FOLDER_ID, /\/folders\/([a-zA-Z0-9_-]+)/);
  return jsonResponse_({
    ok: true,
    service: 'The NG Post Google Drive & Docs Bridge',
    configured: isConfigured_(),
    folderId: folderId,
  });
}

function doPost(e) {
  try {
    _vaultFileCache = null;
    const payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = String(payload.action || '');

    if (!hasStaticConfig_()) {
      return jsonResponse_({
        error: 'DRIVE_FOLDER_ID in Code.gs could not be accessed. Verify folder permissions and redeploy.',
      });
    }

    const vault = loadVault_();

    if (action === 'status') {
      const session = getSession_(vault, payload.sessionToken);
      const unlocked = Boolean(session);
      return jsonResponse_({
        unlocked: unlocked,
        isWriter: Boolean(session && session.isWriter),
        sharedCustomized: Boolean(vault.sharedCustomized),
        writerCustomized: Boolean(vault.writerCustomized),
        // Do not expose personal names before the shared passcode is verified
        senderName: unlocked
          ? vault.senderName && vault.senderName.toLowerCase() !== 'your girlfriend'
            ? vault.senderName
            : 'Nixie'
          : '',
        boyfriendName: unlocked ? vault.boyfriendName || 'My Love' : '',
      });
    }

    if (action === 'unlock') {
      const lockMsg = checkRateLimit_(vault, 'shared');
      if (lockMsg) {
        return jsonResponse_({ error: lockMsg });
      }
      const passcode = String(payload.passcode || '').trim();
      const matchedWriter = Boolean(passcode && verifyHash_(passcode, vault.writerPinHash));
      const matchedReader =
        !matchedWriter && Boolean(passcode && verifyHash_(passcode, vault.sharedPasscodeHash));

      if (!matchedWriter && !matchedReader) {
        recordFailedAttempt_(vault, 'shared');
        saveVault_(vault);
        return jsonResponse_({ error: 'That passcode did not match. Try again.' });
      }

      if (matchedWriter && needsFastRehash_(vault.writerPinHash)) {
        vault.writerPinHash = makeHash_(passcode);
      }
      if (matchedReader && needsFastRehash_(vault.sharedPasscodeHash)) {
        vault.sharedPasscodeHash = makeHash_(passcode);
      }

      clearRateLimit_(vault, 'shared');
      const token = createSession_(vault, matchedWriter);
      saveVault_(vault);
      const letters = readLettersFromDoc_(vault, !matchedWriter);
      const memories = (vault.memories || []).map(hydrateMemory_);
      return jsonResponse_({
        unlocked: true,
        isWriter: matchedWriter,
        sessionToken: token,
        letters: letters,
        memories: memories,
        status: {
          unlocked: true,
          isWriter: matchedWriter,
          sharedCustomized: Boolean(vault.sharedCustomized),
          writerCustomized: Boolean(vault.writerCustomized),
          senderName:
            vault.senderName && vault.senderName.toLowerCase() !== 'your girlfriend'
              ? vault.senderName
              : 'Nixie',
          boyfriendName: vault.boyfriendName || 'My Love',
        },
      });
    }

    if (action === 'lock') {
      if (payload.sessionToken && vault.sessions[payload.sessionToken]) {
        delete vault.sessions[payload.sessionToken];
        saveVault_(vault);
      }
      return jsonResponse_({ unlocked: false, isWriter: false });
    }

    const session = getSession_(vault, payload.sessionToken);
    if (!session) {
      return jsonResponse_({
        unauthorized: true,
        error: 'Sanctuary is locked. Please enter the shared passcode.',
      });
    }

    if (action === 'writerUnlock') {
      const lockMsg = checkRateLimit_(vault, 'writer');
      if (lockMsg) {
        return jsonResponse_({ error: lockMsg });
      }
      const pin = String(payload.pin || '').trim();
      if (!pin || !verifyHash_(pin, vault.writerPinHash)) {
        recordFailedAttempt_(vault, 'writer');
        saveVault_(vault);
        return jsonResponse_({ error: 'Incorrect Writer PIN.' });
      }
      if (needsFastRehash_(vault.writerPinHash)) {
        vault.writerPinHash = makeHash_(pin);
      }
      clearRateLimit_(vault, 'writer');
      const token = createSession_(vault, true);
      if (payload.sessionToken && vault.sessions[payload.sessionToken]) {
        delete vault.sessions[payload.sessionToken];
      }
      saveVault_(vault);
      return jsonResponse_({ unlocked: true, isWriter: true, sessionToken: token });
    }

    if (action === 'getData') {
      const letters = readLettersFromDoc_(vault, !session.isWriter);
      const memories = (vault.memories || []).map(hydrateMemory_);
      return jsonResponse_({
        letters: letters,
        memories: memories,
        status: {
          unlocked: true,
          isWriter: Boolean(session.isWriter),
          sharedCustomized: Boolean(vault.sharedCustomized),
          writerCustomized: Boolean(vault.writerCustomized),
          senderName:
            vault.senderName && vault.senderName.toLowerCase() !== 'your girlfriend'
              ? vault.senderName
              : 'Nixie',
          boyfriendName: vault.boyfriendName || 'My Love',
        },
      });
    }

    if (action === 'markRead') {
      const id = String(payload.id || '');
      if (!vault.readMap[id]) {
        vault.readMap[id] = new Date().toISOString();
        saveVault_(vault);
      }
      return jsonResponse_({ ok: true });
    }

    if (action === 'toggleFavorite') {
      const id = String(payload.id || '');
      vault.favoriteMap[id] = !vault.favoriteMap[id];
      saveVault_(vault);
      return jsonResponse_({ ok: true, id: id, isFavorited: Boolean(vault.favoriteMap[id]) });
    }

    if (action === 'unsealEnvelope') {
      const id = String(payload.id || '');
      vault.unsealedMap[id] = true;
      if (!vault.readMap[id]) {
        vault.readMap[id] = new Date().toISOString();
      }
      saveVault_(vault);
      const letters = readLettersFromDoc_(vault, true, id);
      const letter = letters.find(function (l) {
        return l.id === id;
      });
      return jsonResponse_({ letter: letter || null });
    }

    // Writer-only actions below
    if (!session.isWriter) {
      return jsonResponse_({ error: 'Writer PIN is required for this action.' });
    }

    if (action === 'postLetter') {
      const title = String(payload.title || '').trim();
      const body = String(payload.body || '').trim();
      const signOff = String(payload.signOff || '').trim() || 'Always yours,';
      const signOffName = String(payload.signOffName || '').trim();
      const kind = payload.kind === 'open_when' ? 'open_when' : 'letter';
      const openWhenPrompt =
        kind === 'open_when' ? String(payload.openWhenPrompt || '').trim() : '';
      const rawImage = payload.imageUrl ? String(payload.imageUrl).trim() : '';
      const sendNotifications = payload.sendNotifications !== false;

      if (!body) {
        return jsonResponse_({ error: 'Please write your letter body.' });
      }

      const id = 'ltr_' + Utilities.getUuid().slice(0, 10);
      const createdAt = new Date().toISOString();

      var imageFileId = '';
      var externalImageUrl = '';
      if (rawImage.indexOf('data:image/') === 0) {
        imageFileId = savePhotoToDrive_(rawImage, 'letter_' + id + '.jpg');
      } else if (rawImage) {
        externalImageUrl = rawImage;
      }

      appendLetterToDoc_(vault, {
        id: id,
        title: title,
        body: body,
        signOff: signOff,
        signOffName: signOffName,
        kind: kind,
        openWhenPrompt: openWhenPrompt,
        imageFileId: imageFileId,
        imageUrl: externalImageUrl,
        createdAt: createdAt,
      });

      var emailResult = {
        sent: false,
        detail: 'Email skipped for this letter.',
      };

      if (sendNotifications) {
        emailResult = sendLetterEmail_(
          vault,
          title,
          kind,
          openWhenPrompt,
          String(payload.appUrl || ''),
        );
      }

      return jsonResponse_({
        letter: {
          id: id,
          title: title,
          body: body,
          signOff: signOff,
          signOffName: signOffName,
          kind: kind,
          openWhenPrompt: openWhenPrompt || null,
          isSealed: kind === 'open_when',
          isRead: false,
          readAt: null,
          isFavorited: false,
          imageUrl: rawImage || null,
          createdAt: createdAt,
        },
        emailResult: emailResult,
      });
    }

    if (action === 'deleteLetter') {
      const id = String(payload.id || '');
      deleteLetterFromDoc_(vault, id);
      return jsonResponse_({ deleted: true });
    }

    if (action === 'addMemory') {
      const title = String(payload.title || '').trim();
      const caption = String(payload.caption || '').trim();
      const memoryDate = String(payload.memoryDate || '').trim() || 'Recent';
      const rawImage = String(payload.imageUrl || '').trim();
      if (!title || !rawImage) {
        return jsonResponse_({ error: 'Please add a photo and memory title.' });
      }

      const id = 'mem_' + Utilities.getUuid().slice(0, 10);
      var driveFileId = '';
      var storedImageUrl = '';
      if (rawImage.indexOf('data:image/') === 0) {
        driveFileId = savePhotoToDrive_(rawImage, 'memory_' + id + '.jpg');
      } else {
        storedImageUrl = rawImage;
      }

      const memoryRecord = {
        id: id,
        title: title,
        caption: caption,
        memoryDate: memoryDate,
        driveFileId: driveFileId,
        imageUrl: storedImageUrl,
        createdAt: new Date().toISOString(),
      };
      vault.memories = [memoryRecord].concat(vault.memories || []);
      saveVault_(vault);

      return jsonResponse_({
        memory: {
          id: memoryRecord.id,
          title: memoryRecord.title,
          caption: memoryRecord.caption,
          memoryDate: memoryRecord.memoryDate,
          imageUrl: rawImage,
          createdAt: memoryRecord.createdAt,
        },
      });
    }

    if (action === 'deleteMemory') {
      const id = String(payload.id || '');
      const remaining = [];
      (vault.memories || []).forEach(function (m) {
        if (m.id === id) {
          if (m.driveFileId) {
            trashDriveFile_(m.driveFileId);
          }
        } else {
          remaining.push(m);
        }
      });
      vault.memories = remaining;
      saveVault_(vault);
      return jsonResponse_({ deleted: true });
    }

    if (action === 'getSettings') {
      const doc = getOrCreateLettersDoc_(vault);
      return jsonResponse_({
        senderName:
          vault.senderName && vault.senderName.toLowerCase() !== 'your girlfriend'
            ? vault.senderName
            : 'Nixie',
        boyfriendName: vault.boyfriendName || 'My Love',
        boyfriendEmail: vault.boyfriendEmail || '',
        sharedCustomized: Boolean(vault.sharedCustomized),
        writerCustomized: Boolean(vault.writerCustomized),
        docId: doc.getId(),
      });
    }

    if (action === 'updateSettings') {
      const nextShared =
        payload.newSharedPasscode && String(payload.newSharedPasscode).trim().length >= 4
          ? String(payload.newSharedPasscode).trim()
          : '';
      const nextWriter =
        payload.newWriterPin && String(payload.newWriterPin).trim().length >= 4
          ? String(payload.newWriterPin).trim()
          : '';

      if (nextShared && nextWriter && nextShared === nextWriter) {
        return jsonResponse_({
          error: 'Reader passcode and Writer passcode must be different.',
        });
      }
      if (nextShared && verifyHash_(nextShared, vault.writerPinHash)) {
        return jsonResponse_({
          error: 'Reader passcode cannot match your current Writer passcode.',
        });
      }
      if (nextWriter && verifyHash_(nextWriter, vault.sharedPasscodeHash)) {
        return jsonResponse_({
          error: 'Writer passcode cannot match your current Reader passcode.',
        });
      }

      if (payload.senderName) vault.senderName = String(payload.senderName).trim();
      if (payload.boyfriendName) vault.boyfriendName = String(payload.boyfriendName).trim();
      if (typeof payload.boyfriendEmail === 'string') {
        vault.boyfriendEmail = payload.boyfriendEmail.trim();
      }
      if (nextShared) {
        vault.sharedPasscodeHash = makeHash_(nextShared);
        vault.sharedCustomized = true;
      }
      if (nextWriter) {
        vault.writerPinHash = makeHash_(nextWriter);
        vault.writerCustomized = true;
      }
      saveVault_(vault);
      return jsonResponse_({ saved: true });
    }

    if (action === 'notifyLatest' || action === 'testEmail') {
      const letters = readLettersFromDoc_(vault, false);
      const target = letters[0];
      const title =
        action === 'testEmail' || !target ? 'Warm fairy lights check-in' : target.title;
      const kind = action === 'testEmail' || !target ? 'letter' : target.kind;
      const prompt = action === 'testEmail' || !target ? '' : target.openWhenPrompt || '';
      const emailResult = sendLetterEmail_(
        vault,
        title,
        kind,
        prompt,
        String(payload.appUrl || ''),
      );
      return jsonResponse_({ emailResult: emailResult });
    }

    return jsonResponse_({ error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse_({
      error: err && err.message ? err.message : 'Apps Script execution error.',
    });
  }
}

/* ---------- Drive Folder, Vault & Photo Helpers ---------- */

function moveFileToFolderIfNeeded_(file, targetFolder) {
  const parents = file.getParents();
  var alreadyInTarget = false;
  while (parents.hasNext()) {
    if (parents.next().getId() === targetFolder.getId()) {
      alreadyInTarget = true;
      break;
    }
  }
  if (!alreadyInTarget) {
    file.moveTo(targetFolder);
  }
}

function getOrCreatePhotosFolder_() {
  const props = PropertiesService.getScriptProperties();
  const cachedFolderId = props.getProperty('MP_PHOTOS_FOLDER_ID');
  if (cachedFolderId) {
    try {
      const folder = DriveApp.getFolderById(cachedFolderId);
      if (!folder.isTrashed()) return folder;
    } catch (e) {
      // Fall through
    }
  }
  const rootFolder = getTargetFolder_();
  const existing = rootFolder.getFoldersByName(PHOTOS_SUBFOLDER_NAME);
  const folder = existing.hasNext()
    ? existing.next()
    : rootFolder.createFolder(PHOTOS_SUBFOLDER_NAME);
  props.setProperty('MP_PHOTOS_FOLDER_ID', folder.getId());
  return folder;
}

function savePhotoToDrive_(dataUrl, filename) {
  const match = String(dataUrl || '').match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (!match) {
    throw new Error('Invalid image attachment format.');
  }
  const mimeType = match[1];
  const bytes = Utilities.base64Decode(match[2]);
  const blob = Utilities.newBlob(bytes, mimeType, filename);
  const photosFolder = getOrCreatePhotosFolder_();
  const file = photosFolder.createFile(blob);
  return file.getId();
}

function resolveDrivePhotoDataUrl_(fileId) {
  if (!fileId) return null;
  try {
    const file = DriveApp.getFileById(String(fileId).trim());
    if (file.isTrashed()) return null;
    const blob = file.getBlob();
    const mimeType = blob.getContentType() || 'image/jpeg';
    const b64 = Utilities.base64Encode(blob.getBytes());
    return 'data:' + mimeType + ';base64,' + b64;
  } catch (e) {
    return null;
  }
}

function trashDriveFile_(fileId) {
  if (!fileId) return;
  try {
    DriveApp.getFileById(String(fileId).trim()).setTrashed(true);
  } catch (e) {
    // Ignore if already deleted
  }
}

function hydrateMemory_(m) {
  var imageUrl = m.imageUrl || null;
  if (m.driveFileId) {
    imageUrl = resolveDrivePhotoDataUrl_(m.driveFileId) || imageUrl;
  }
  return {
    id: m.id,
    title: m.title,
    caption: m.caption,
    memoryDate: m.memoryDate,
    imageUrl: imageUrl,
    createdAt: m.createdAt,
  };
}

function getVaultFile_() {
  if (_vaultFileCache) return _vaultFileCache;

  const props = PropertiesService.getScriptProperties();
  const cachedId = props.getProperty('MP_VAULT_FILE_ID');
  if (cachedId) {
    try {
      const f = DriveApp.getFileById(cachedId);
      if (!f.isTrashed()) {
        _vaultFileCache = f;
        return f;
      }
    } catch (e) {
      // Fall through to folder lookup
    }
  }

  const targetFolder = getTargetFolder_();

  const folderFiles = targetFolder.getFilesByName(VAULT_FILENAME);
  if (folderFiles.hasNext()) {
    const existingInFolder = folderFiles.next();
    props.setProperty('MP_VAULT_FILE_ID', existingInFolder.getId());
    _vaultFileCache = existingInFolder;
    return existingInFolder;
  }

  // Migrate an existing vault file if one was previously created outside the target folder
  const globalFiles = DriveApp.getFilesByName(VAULT_FILENAME);
  if (globalFiles.hasNext()) {
    const existing = globalFiles.next();
    moveFileToFolderIfNeeded_(existing, targetFolder);
    props.setProperty('MP_VAULT_FILE_ID', existing.getId());
    _vaultFileCache = existing;
    return existing;
  }

  const initialVault = {
    sharedPasscodeHash: makeHash_('starlight'),
    writerPinHash: makeHash_('2468'),
    sharedCustomized: false,
    writerCustomized: false,
    senderName: 'Nixie',
    boyfriendName: 'My Love',
    boyfriendEmail: '',
    lettersDocId: '',
    readMap: {},
    favoriteMap: {},
    unsealedMap: {},
    memories: [],
    sessions: {},
    authRateLimit: {},
  };
  const created = targetFolder.createFile(
    VAULT_FILENAME,
    JSON.stringify(initialVault, null, 2),
    MimeType.PLAIN_TEXT,
  );
  props.setProperty('MP_VAULT_FILE_ID', created.getId());
  _vaultFileCache = created;
  return created;
}

function loadVault_() {
  const file = getVaultFile_();
  const text = file.getBlob().getDataAsString();
  const vault = JSON.parse(text || '{}');
  vault.readMap = vault.readMap || {};
  vault.favoriteMap = vault.favoriteMap || {};
  vault.unsealedMap = vault.unsealedMap || {};
  vault.memories = vault.memories || [];
  vault.sessions = vault.sessions || {};
  vault.authRateLimit = vault.authRateLimit || {};
  return vault;
}

function saveVault_(vault) {
  const now = Date.now();
  Object.keys(vault.sessions).forEach(function (tok) {
    if (!vault.sessions[tok] || vault.sessions[tok].exp < now) {
      delete vault.sessions[tok];
    }
  });
  const file = getVaultFile_();
  file.setContent(JSON.stringify(vault));
}

/* ---------- Salted Iterated SHA-256 Auth & Rate-Limiting ---------- */

function makeHash_(secret) {
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const digest = stretchSha256_(salt + ':' + secret, HASH_ITERATIONS);
  return 'v2:' + salt + ':' + HASH_ITERATIONS + ':' + digest;
}

function needsFastRehash_(stored) {
  const parts = String(stored || '').split(':');
  if (parts.length !== 4 || parts[0] !== 'v2') return true;
  return (parseInt(parts[2], 10) || 0) > HASH_ITERATIONS;
}

function verifyHash_(secret, stored) {
  const raw = String(stored || '');
  const parts = raw.split(':');
  if (parts.length === 4 && parts[0] === 'v2') {
    const iterations = parseInt(parts[2], 10) || HASH_ITERATIONS;
    return stretchSha256_(parts[1] + ':' + secret, iterations) === parts[3];
  }
  if (parts.length === 2) {
    return computeSha256Hex_(parts[0] + ':' + secret) === parts[1];
  }
  return false;
}

function stretchSha256_(input, iterations) {
  var current = computeSha256Hex_(input);
  for (var i = 1; i < iterations; i++) {
    current = computeSha256Hex_(current);
  }
  return current;
}

function computeSha256Hex_(input) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input);
  return bytes
    .map(function (b) {
      const v = b < 0 ? b + 256 : b;
      return ('0' + v.toString(16)).slice(-2);
    })
    .join('');
}

function checkRateLimit_(vault, bucket) {
  const entry = vault.authRateLimit && vault.authRateLimit[bucket];
  if (!entry || !entry.lockedUntil) return null;
  if (entry.lockedUntil > Date.now()) {
    const secs = Math.ceil((entry.lockedUntil - Date.now()) / 1000);
    return 'Too many incorrect attempts. Please wait ' + secs + ' seconds and try again.';
  }
  return null;
}

function recordFailedAttempt_(vault, bucket) {
  vault.authRateLimit = vault.authRateLimit || {};
  const now = Date.now();
  const entry = vault.authRateLimit[bucket] || { count: 0, lockedUntil: 0, lastFail: 0 };
  if (now - entry.lastFail > 10 * 60 * 1000) {
    entry.count = 0;
  }
  entry.count += 1;
  entry.lastFail = now;
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_MS;
    entry.count = 0;
  }
  vault.authRateLimit[bucket] = entry;
}

function clearRateLimit_(vault, bucket) {
  if (vault.authRateLimit && vault.authRateLimit[bucket]) {
    delete vault.authRateLimit[bucket];
  }
}

function createSession_(vault, isWriter) {
  const token = Utilities.getUuid() + Utilities.getUuid().slice(0, 8);
  vault.sessions[token] = {
    isWriter: Boolean(isWriter),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
  };
  return token;
}

function getSession_(vault, token) {
  if (!token || !vault.sessions[token]) return null;
  const s = vault.sessions[token];
  if (!s.exp || s.exp < Date.now()) return null;
  return s;
}

/* ---------- Google Doc Letter Parsing & Writing ---------- */

function getOrCreateLettersDoc_(vault) {
  const explicitDocId = extractDriveId_(DOC_ID, /\/document\/d\/([a-zA-Z0-9_-]+)/);

  if (
    explicitDocId &&
    explicitDocId !== 'AUTO_CREATE_IN_FOLDER' &&
    explicitDocId !== 'PASTE_YOUR_PRIVATE_GOOGLE_DOC_ID_HERE'
  ) {
    return DocumentApp.openById(explicitDocId);
  }

  if (vault.lettersDocId) {
    try {
      return DocumentApp.openById(vault.lettersDocId);
    } catch (e) {
      // Fall through to find or create inside targetFolder
    }
  }

  const targetFolder = getTargetFolder_();
  const existingDocs = targetFolder.getFilesByName(DOC_TITLE);
  while (existingDocs.hasNext()) {
    const candidate = existingDocs.next();
    if (!candidate.isTrashed() && candidate.getMimeType() === MimeType.GOOGLE_DOCS) {
      vault.lettersDocId = candidate.getId();
      saveVault_(vault);
      return DocumentApp.openById(candidate.getId());
    }
  }

  const doc = DocumentApp.create(DOC_TITLE);
  const newFile = DriveApp.getFileById(doc.getId());
  moveFileToFolderIfNeeded_(newFile, targetFolder);
  vault.lettersDocId = doc.getId();
  saveVault_(vault);
  seedStarterLettersInDoc_(doc);
  return doc;
}

function normalizeDocLine_(raw) {
  return String(raw || '')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\u00a0/g, ' ');
}

function getNormalizedDocText_(doc) {
  const body = doc.getBody();
  const numChildren = body.getNumChildren();
  const lines = [];

  for (var i = 0; i < numChildren; i++) {
    const child = body.getChild(i);
    const type = child.getType();
    var raw = '';
    if (type === DocumentApp.ElementType.PARAGRAPH) {
      raw = child.asParagraph().getText();
    } else if (type === DocumentApp.ElementType.LIST_ITEM) {
      raw = child.asListItem().getText();
    } else {
      continue;
    }
    const split = String(raw || '')
      .replace(/\r\n|\r|\u000b|\u000c|\u2028|\u2029/g, '\n')
      .split('\n');
    for (var s = 0; s < split.length; s++) {
      lines.push(normalizeDocLine_(split[s]));
    }
  }

  return lines.join('\n').trim();
}

function writeDocLines_(doc, lines) {
  const body = doc.getBody();
  body.clear();
  if (!lines || lines.length === 0) {
    doc.saveAndClose();
    return;
  }
  const first = body.getChild(0).asParagraph();
  first.setText(String(lines[0]));
  for (var i = 1; i < lines.length; i++) {
    body.appendParagraph(String(lines[i]));
  }
  doc.saveAndClose();
}

function parseLettersFromText_(text, vault, redactSealed, onlyId) {
  const KNOWN_META_KEYS = {
    id: true,
    title: true,
    date: true,
    kind: true,
    prompt: true,
    signoff: true,
    signoffname: true,
    imagefile: true,
    image: true,
  };

  const normalized = String(text || '')
    .replace(/\r\n|\r|\u000b|\u000c|\u2028|\u2029/g, '\n')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\u00a0/g, ' ');

  const allLines = normalized.split('\n');
  const rawBlocks = [];
  var currentBlock = null;

  for (var i = 0; i < allLines.length; i++) {
    var trimmedLine = allLines[i].trim();
    if (/^===\s*LETTER\s*===$/i.test(trimmedLine)) {
      if (currentBlock) {
        rawBlocks.push(currentBlock);
      }
      currentBlock = [];
      continue;
    }
    if (/^===\s*END\s*===$/i.test(trimmedLine)) {
      if (currentBlock) {
        rawBlocks.push(currentBlock);
        currentBlock = null;
      }
      continue;
    }
    if (currentBlock) {
      currentBlock.push(allLines[i]);
    }
  }
  if (currentBlock) {
    rawBlocks.push(currentBlock);
  }

  const letters = [];

  for (var b = 0; b < rawBlocks.length; b++) {
    var lines = rawBlocks[b];
    // Trim leading/trailing blank lines in this block
    while (lines.length > 0 && lines[0].trim() === '') lines.shift();
    while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();
    if (lines.length === 0) continue;

    var meta = {};
    var bodyStartIdx = 0;

    for (var j = 0; j < lines.length; j++) {
      var line = lines[j];
      if (line.trim() === '') {
        bodyStartIdx = j + 1;
        break;
      }
      var colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        var key = line.slice(0, colonIdx).trim().toLowerCase();
        if (KNOWN_META_KEYS[key]) {
          meta[key] = line.slice(colonIdx + 1).trim();
          bodyStartIdx = j + 1;
          continue;
        }
      }
      bodyStartIdx = j;
      break;
    }

    var letterBody = lines.slice(bodyStartIdx).join('\n').trim();
    if (!meta.title && !letterBody) {
      continue;
    }

    var title = meta.title || '';
    var kind = (meta.kind || '').toLowerCase() === 'open_when' ? 'open_when' : 'letter';
    var id =
      meta.id ||
      'doc_' + computeSha256Hex_(title + '|' + letterBody.slice(0, 60)).slice(0, 12);

    if (onlyId && id !== onlyId) {
      continue;
    }

    var createdAt = meta.date || new Date().toISOString();
    var signOff = meta.signoff || 'Always yours,';
    var signOffName = meta.signoffname || '';
    var openWhenPrompt = meta.prompt || null;

    var isSealed = kind === 'open_when' && !vault.unsealedMap[id];
    var isRead = Boolean(vault.readMap[id]);
    var readAt = vault.readMap[id] || null;
    var isFavorited = Boolean(vault.favoriteMap[id]);

    var resolvedImage = null;
    if (!(isSealed && redactSealed)) {
      if (meta.imagefile) {
        resolvedImage = resolveDrivePhotoDataUrl_(meta.imagefile);
      } else if (meta.image) {
        resolvedImage = meta.image;
      }
    }

    letters.push({
      id: id,
      title: isSealed && redactSealed ? 'Sealed Envelope' : title,
      body: isSealed && redactSealed ? '' : letterBody,
      signOff: isSealed && redactSealed ? '' : signOff,
      signOffName: isSealed && redactSealed ? '' : signOffName,
      kind: kind,
      openWhenPrompt: openWhenPrompt,
      isSealed: isSealed,
      isRead: isRead,
      readAt: readAt,
      isFavorited: isFavorited,
      imageUrl: resolvedImage,
      createdAt: createdAt,
    });
  }

  letters.sort(function (a, b) {
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return letters;
}

function readLettersFromDoc_(vault, redactSealed, onlyId) {
  const doc = getOrCreateLettersDoc_(vault);
  var text = getNormalizedDocText_(doc);

  if (!text) {
    seedStarterLettersInDoc_(doc);
    text = getNormalizedDocText_(doc);
  }

  return parseLettersFromText_(text, vault, redactSealed, onlyId);
}

function appendLetterToDoc_(vault, letter) {
  const doc = getOrCreateLettersDoc_(vault);
  const body = doc.getBody();
  const bodyLines = String(letter.body || '')
    .replace(/\r\n|\r|\u000b|\u000c|\u2028|\u2029/g, '\n')
    .split('\n');

  const lines = [
    '',
    '=== LETTER ===',
    'ID: ' + letter.id,
    'Title: ' + letter.title,
    'Date: ' + letter.createdAt,
    'Kind: ' + letter.kind,
    'Prompt: ' + (letter.openWhenPrompt || ''),
    'SignOff: ' + letter.signOff,
    'SignOffName: ' + (letter.signOffName || ''),
    'ImageFile: ' + (letter.imageFileId || ''),
    'Image: ' + (letter.imageUrl || ''),
    '',
  ].concat(bodyLines, ['=== END ===', '']);

  // Append each line as its own real Google Doc paragraph so getText() always separates with \n
  for (var i = 0; i < lines.length; i++) {
    body.appendParagraph(lines[i]);
  }
  doc.saveAndClose();
}

function deleteLetterFromDoc_(vault, id) {
  const doc = getOrCreateLettersDoc_(vault);
  const fullText = getNormalizedDocText_(doc);
  const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    '(?:^|\\n)===\\s*LETTER\\s*===[\\s\\S]*?^ID:\\s*' +
      escapedId +
      '\\s*$[\\s\\S]*?^===\\s*END\\s*===\\s*(?:\\n|$)',
    'mi',
  );
  const match = fullText.match(pattern);
  if (match) {
    const fileMatch = match[0].match(/^ImageFile:\s*([a-zA-Z0-9_-]+)/m);
    if (fileMatch && fileMatch[1]) {
      trashDriveFile_(fileMatch[1]);
    }
  }
  const updated = fullText.replace(pattern, '\n').trim();
  writeDocLines_(doc, updated ? updated.split('\n') : []);
}

function seedStarterLettersInDoc_(doc) {
  writeDocLines_(doc, [
    'The NG Post — Private Letters Archive',
    'Write letters from the web app, or add letter blocks below.',
  ]);
}

/* ---------- Free Gmail Notification Helper ---------- */

function sendLetterEmail_(vault, title, kind, openWhenPrompt, appUrl) {
  const to = String(vault.boyfriendEmail || '').trim();
  if (!to) {
    return {
      sent: false,
      detail: 'Add his email address in Passcode & Alerts to send email notifications.',
    };
  }

  const sender =
    vault.senderName && vault.senderName.toLowerCase() !== 'your girlfriend'
      ? vault.senderName
      : 'Nixie';
  const boyfriend = vault.boyfriendName || 'My Love';
  const subject =
    kind === 'open_when'
      ? 'A sealed "Open When" letter from ' + sender
      : title
        ? sender + ' left you a new letter: "' + title + '"'
        : sender + ' left you a new letter';
  const headline =
    kind === 'open_when' && openWhenPrompt
      ? openWhenPrompt
      : title || 'A new letter is waiting for you';
  const linkLine = appUrl
    ? '<p style="margin:24px 0 0;"><a href="' +
      appUrl +
      '" style="display:inline-block;background:#B82E4B;color:#FFFFFF;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;font-family:sans-serif;font-size:14px;">Open Your Letter</a></p>'
    : '';

  const htmlBody =
    '<div style="background:#FDF4F5;padding:32px 20px;font-family:Georgia,serif;color:#431A26;">' +
    '<div style="max-width:520px;margin:0 auto;background:#FFFBF8;border:1px solid #ECCBD3;border-radius:18px;padding:28px;">' +
    '<p style="margin:0 0 10px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#B82E4B;font-family:sans-serif;">The NG Post</p>' +
    '<h1 style="margin:0 0 14px;font-size:24px;font-weight:500;color:#431A26;">' +
    headline +
    '</h1>' +
    '<p style="margin:0;font-size:15px;line-height:1.7;color:#5C2F3E;font-family:sans-serif;">Dear ' +
    boyfriend +
    ', ' +
    sender +
    ' just left a new ' +
    (kind === 'open_when' ? 'sealed Open When envelope' : 'letter') +
    ' waiting for you.</p>' +
    linkLine +
    '</div></div>';

  MailApp.sendEmail({
    to: to,
    subject: subject,
    htmlBody: htmlBody,
  });

  return {
    sent: true,
    detail: 'Email alert sent to ' + to + ' via Gmail.',
  };
}
