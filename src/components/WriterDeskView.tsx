import {
  BellRing,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Feather,
  ImagePlus,
  KeyRound,
  Mail,
  Send,
  Settings,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type { Letter, Memory, NotificationDelivery, SettingsSummary } from '../types';
import { compressImageFile } from '../utils/imageResize';
import { estimateReadMinutes } from './LetterReaderModal';
import { ResilientImage } from './ResilientImage';

interface WriterDeskViewProps {
  isWriter: boolean;
  writerCustomized: boolean;
  initialSubTab?: 'compose' | 'memory' | 'settings';
  onWriterUnlocked: () => Promise<void>;
  onLetterPublished: (letter: Letter) => void;
  onMemoryAdded: (memory: Memory) => void;
  onSettingsUpdated: () => Promise<void>;
}

const OPEN_WHEN_SUGGESTIONS = [
  'Open when you had a rough day',
  'Open when you cannot fall asleep',
  'Open when you need a reminder of how loved you are',
  'Open when we are apart for the weekend',
];

export function WriterDeskView({
  isWriter,
  writerCustomized,
  initialSubTab = 'compose',
  onWriterUnlocked,
  onLetterPublished,
  onMemoryAdded,
  onSettingsUpdated,
}: WriterDeskViewProps) {
  const [subTab, setSubTab] = useState<'compose' | 'memory' | 'settings'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Writer PIN unlock state
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [unlockingPin, setUnlockingPin] = useState(false);

  // Compose letter state
  const [kind, setKind] = useState<'letter' | 'open_when'>('letter');
  const [openWhenPrompt, setOpenWhenPrompt] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [signOff, setSignOff] = useState('Always yours,');
  const [letterImage, setLetterImage] = useState<string | null>(null);
  const [sendNotifications, setSendNotifications] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);
  const [deliveryNotice, setDeliveryNotice] = useState<{
    message: string;
    delivery: NotificationDelivery | null;
  } | null>(null);

  // Memory upload state
  const [memTitle, setMemTitle] = useState('');
  const [memDate, setMemDate] = useState(
    new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  );
  const [memCaption, setMemCaption] = useState('');
  const [memImage, setMemImage] = useState('');
  const [savingMem, setSavingMem] = useState(false);
  const [memNotice, setMemNotice] = useState<string | null>(null);
  const [memError, setMemError] = useState<string | null>(null);

  // Settings state
  const [settings, setSettings] = useState<SettingsSummary | null>(null);
  const [senderName, setSenderName] = useState('');
  const [boyfriendName, setBoyfriendName] = useState('');
  const [boyfriendEmail, setBoyfriendEmail] = useState('');
  const [newSharedPasscode, setNewSharedPasscode] = useState('');
  const [newWriterPin, setNewWriterPin] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [testingNotify, setTestingNotify] = useState(false);
  const [testResult, setTestResult] = useState<NotificationDelivery | null>(null);

  const loadSettings = async () => {
    try {
      const resp = await fetch('/api/settings', { credentials: 'include' });
      if (!resp.ok) return;
      const data = (await resp.json()) as SettingsSummary;
      setSettings(data);
      setSenderName(data.senderName);
      setBoyfriendName(data.boyfriendName);
      setBoyfriendEmail(data.boyfriendEmail);
    } catch {
      // Ignore transient errors
    }
  };

  useEffect(() => {
    if (isWriter) {
      loadSettings();
    }
  }, [isWriter]);

  const handlePinUnlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) {
      setPinError('Enter your Writer PIN to compose letters or change settings.');
      return;
    }
    setUnlockingPin(true);
    setPinError(null);
    try {
      const resp = await fetch('/api/auth/writer-unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ pin: pinInput }),
      });
      const data = (await resp.json()) as { error?: string; isWriter?: boolean };
      if (!resp.ok || !data.isWriter) {
        setPinError(data.error || 'Incorrect Writer PIN.');
        return;
      }
      setPinInput('');
      await onWriterUnlocked();
    } catch {
      setPinError('Could not verify Writer PIN.');
    } finally {
      setUnlockingPin(false);
    }
  };

  const handleLetterPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setLetterImage(dataUrl);
    } catch (err: unknown) {
      setComposeError(err instanceof Error ? err.message : 'Could not load photo.');
    }
  };

  const handleMemoryPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setMemImage(dataUrl);
      setMemError(null);
    } catch (err: unknown) {
      setMemError(err instanceof Error ? err.message : 'Could not load photo.');
    }
  };

  const handlePublishLetter = async (e: FormEvent) => {
    e.preventDefault();
    setComposeError(null);
    setDeliveryNotice(null);

    if (!title.trim() || !body.trim()) {
      setComposeError('Please add both a title and your letter message.');
      return;
    }
    if (kind === 'open_when' && !openWhenPrompt.trim()) {
      setComposeError('Please enter an "Open when..." prompt for this sealed envelope.');
      return;
    }

    setPublishing(true);
    try {
      const resp = await fetch('/api/letters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title,
          body,
          signOff,
          kind,
          openWhenPrompt: kind === 'open_when' ? openWhenPrompt : null,
          imageUrl: letterImage,
          sendNotifications,
        }),
      });
      const data = (await resp.json()) as {
        error?: string;
        letter?: Letter;
        delivery?: NotificationDelivery | null;
      };
      if (!resp.ok || !data.letter) {
        setComposeError(data.error || 'Could not publish letter.');
        return;
      }

      onLetterPublished(data.letter);
      setTitle('');
      setBody('');
      setOpenWhenPrompt('');
      setLetterImage(null);
      setDeliveryNotice({
        message:
          kind === 'open_when'
            ? 'Sealed "Open When" envelope added to the shelf.'
            : 'Letter posted to his permanent archive.',
        delivery: data.delivery ?? null,
      });
      loadSettings();
    } catch {
      setComposeError('Network error while publishing.');
    } finally {
      setPublishing(false);
    }
  };

  const handleAddMemory = async (e: FormEvent) => {
    e.preventDefault();
    setMemError(null);
    setMemNotice(null);

    if (!memTitle.trim() || !memImage) {
      setMemError('Please attach a photo and give this memory a title.');
      return;
    }

    setSavingMem(true);
    try {
      const resp = await fetch('/api/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: memTitle,
          caption: memCaption,
          memoryDate: memDate,
          imageUrl: memImage,
        }),
      });
      const data = (await resp.json()) as { error?: string; memory?: Memory };
      if (!resp.ok || !data.memory) {
        setMemError(data.error || 'Could not save memory.');
        return;
      }

      onMemoryAdded(data.memory);
      setMemTitle('');
      setMemCaption('');
      setMemImage('');
      setMemNotice('Added to your shared Scrapbook.');
    } catch {
      setMemError('Could not save memory.');
    } finally {
      setSavingMem(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsError(null);
    setSettingsNotice(null);
    setSavingSettings(true);

    try {
      const resp = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          senderName,
          boyfriendName,
          boyfriendEmail,
          newSharedPasscode: newSharedPasscode.trim() || undefined,
          newWriterPin: newWriterPin.trim() || undefined,
        }),
      });
      const data = (await resp.json()) as { error?: string; saved?: boolean };
      if (!resp.ok || !data.saved) {
        setSettingsError(data.error || 'Could not save settings.');
        return;
      }

      setNewSharedPasscode('');
      setNewWriterPin('');
      setSettingsNotice('Settings and security passcodes updated.');
      await loadSettings();
      await onSettingsUpdated();
    } catch {
      setSettingsError('Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestNotification = async () => {
    setTestingNotify(true);
    setTestResult(null);
    try {
      const resp = await fetch('/api/notifications/test', {
        method: 'POST',
        credentials: 'include',
      });
      const data = (await resp.json()) as { delivery?: NotificationDelivery };
      if (data.delivery) {
        setTestResult(data.delivery);
      }
      loadSettings();
    } finally {
      setTestingNotify(false);
    }
  };

  if (!isWriter) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[#31293C] bg-[#1B1622] p-8">
        <div className="flex items-center gap-2 text-sm text-[#F2B866]">
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          <span>Writer Desk</span>
        </div>
        <h1 className="mt-3 font-display text-2xl font-medium text-[#F5EFE6]">
          Enter Writer PIN
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#A89BB2]">
          This area lets you post new letters, upload scrapbook photos, send alerts, and change the
          shared secret passcode anytime.
        </p>

        <form onSubmit={handlePinUnlock} className="mt-6 space-y-4">
          <div className="relative">
            <input
              type={showPin ? 'text' : 'password'}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Writer PIN"
              className="w-full rounded-lg border border-[#31293C] bg-[#120F17] py-3 pr-11 pl-4 text-sm text-[#F5EFE6] placeholder-[#6F647B] focus:border-[#F2B866] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPin((p) => !p)}
              aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-[#A89BB2] hover:text-[#F5EFE6] cursor-pointer"
            >
              {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {pinError && (
            <p role="alert" className="text-xs text-[#F48C8C]">
              {pinError}
            </p>
          )}

          <button
            type="submit"
            disabled={unlockingPin}
            className="w-full rounded-lg bg-[#F2B866] px-4 py-2.5 text-sm font-semibold text-[#120F17] hover:bg-[#FBE2A8] disabled:opacity-60 cursor-pointer"
          >
            {unlockingPin ? 'Checking PIN...' : 'Open Writer Desk'}
          </button>
        </form>

        {!writerCustomized && (
          <p className="mt-5 border-t border-[#31293C] pt-4 text-xs text-[#A89BB2]">
            First time here? Default Writer PIN is{' '}
            <span className="font-medium text-[#FBE2A8]">2468</span>. You can change it inside
            Settings.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-4 border-b border-[#31293C] pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs tracking-wider text-[#F2B866]">Writer Desk</p>
          <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#F5EFE6]">
            Write, Seal &amp; Manage
          </h1>
          <p className="mt-1.5 text-sm text-[#A89BB2]">
            Post letters anytime, add scrapbook memories, or update passcodes and notification
            preferences.
          </p>
        </div>

        <div className="flex items-center gap-1 self-start rounded-lg border border-[#31293C] bg-[#1B1622] p-1">
          <button
            type="button"
            onClick={() => setSubTab('compose')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'compose'
                ? 'bg-[#221C2B] text-[#FBE2A8]'
                : 'text-[#A89BB2] hover:text-[#F5EFE6]'
            }`}
          >
            <Feather className="h-3.5 w-3.5" aria-hidden="true" />
            Write Letter
          </button>
          <button
            type="button"
            onClick={() => setSubTab('memory')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'memory'
                ? 'bg-[#221C2B] text-[#FBE2A8]'
                : 'text-[#A89BB2] hover:text-[#F5EFE6]'
            }`}
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            Add Memory
          </button>
          <button
            type="button"
            onClick={() => setSubTab('settings')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'settings'
                ? 'bg-[#221C2B] text-[#FBE2A8]'
                : 'text-[#A89BB2] hover:text-[#F5EFE6]'
            }`}
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            Passcode &amp; Alerts
          </button>
        </div>
      </section>

      {subTab === 'compose' && (
        <form
          onSubmit={handlePublishLetter}
          className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-[#31293C] bg-[#1B1622] p-6 sm:p-8"
        >
          {/* Letter Type Switcher */}
          <div>
            <span className="block text-xs font-medium text-[#D6CCDE]">Letter Format</span>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setKind('letter')}
                className={`rounded-lg border px-4 py-3 text-left transition-colors cursor-pointer ${
                  kind === 'letter'
                    ? 'border-[#F2B866] bg-[#221C2B] text-[#F5EFE6]'
                    : 'border-[#31293C] bg-[#120F17] text-[#A89BB2] hover:text-[#F5EFE6]'
                }`}
              >
                <div className="text-sm font-medium">Regular Letter</div>
                <div className="mt-0.5 text-xs text-[#A89BB2]">
                  Opens immediately in his permanent archive
                </div>
              </button>

              <button
                type="button"
                onClick={() => setKind('open_when')}
                className={`rounded-lg border px-4 py-3 text-left transition-colors cursor-pointer ${
                  kind === 'open_when'
                    ? 'border-[#F2B866] bg-[#221C2B] text-[#F5EFE6]'
                    : 'border-[#31293C] bg-[#120F17] text-[#A89BB2] hover:text-[#F5EFE6]'
                }`}
              >
                <div className="text-sm font-medium">Open When Envelope</div>
                <div className="mt-0.5 text-xs text-[#A89BB2]">
                  Sealed with wax until the mood arrives
                </div>
              </button>
            </div>
          </div>

          {kind === 'open_when' && (
            <div>
              <label htmlFor="open-when-prompt" className="block text-xs font-medium text-[#D6CCDE]">
                Envelope Label
              </label>
              <input
                id="open-when-prompt"
                type="text"
                value={openWhenPrompt}
                onChange={(e) => setOpenWhenPrompt(e.target.value)}
                placeholder="Open when you miss me..."
                className="mt-2 w-full rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6F647B] focus:border-[#F2B866] focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {OPEN_WHEN_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setOpenWhenPrompt(s)}
                    className="rounded-md border border-[#31293C] bg-[#120F17] px-2.5 py-1 text-xs text-[#A89BB2] hover:border-[#F2B866]/50 hover:text-[#FBE2A8] cursor-pointer"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="letter-title" className="block text-xs font-medium text-[#D6CCDE]">
              Letter Title
            </label>
            <input
              id="letter-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="A midnight thought about you"
              className="mt-2 w-full rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-2.5 font-display text-lg text-[#F5EFE6] placeholder-[#6F647B] focus:border-[#F2B866] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="letter-body" className="block text-xs font-medium text-[#D6CCDE]">
                Your Letter
              </label>
              <span className="text-xs text-[#A89BB2] tabular-nums">
                {body.trim() ? `${estimateReadMinutes(body)} min read` : 'Start writing'}
              </span>
            </div>
            <textarea
              id="letter-body"
              rows={9}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write everything you want him to keep forever..."
              className="mt-2 w-full rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-3 text-[15px] leading-relaxed text-[#F5EFE6] placeholder-[#6F647B] focus:border-[#F2B866] focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="letter-signoff" className="block text-xs font-medium text-[#D6CCDE]">
                Sign-off
              </label>
              <input
                id="letter-signoff"
                type="text"
                value={signOff}
                onChange={(e) => setSignOff(e.target.value)}
                placeholder="Always yours,"
                className="mt-2 w-full rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6F647B] focus:border-[#F2B866] focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[#D6CCDE]">
                Optional Photo Attachment
              </span>
              <div className="mt-2 flex items-center gap-3">
                <label className="inline-flex items-center gap-2 rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-2.5 text-xs font-medium text-[#D6CCDE] hover:border-[#F2B866]/50 cursor-pointer">
                  <ImagePlus className="h-4 w-4 text-[#F2B866]" aria-hidden="true" />
                  {letterImage ? 'Change photo' : 'Attach photo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLetterPhotoUpload}
                    className="sr-only"
                  />
                </label>
                {letterImage && (
                  <button
                    type="button"
                    onClick={() => setLetterImage(null)}
                    className="text-xs text-[#A89BB2] hover:text-[#F48C8C] cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          {letterImage && (
            <div className="overflow-hidden rounded-xl border border-[#31293C]">
              <ResilientImage
                src={letterImage}
                alt="Attached letter preview"
                className="max-h-56 w-full object-cover"
              />
            </div>
          )}

          <label className="flex items-start gap-3 rounded-xl border border-[#31293C] bg-[#120F17] p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={sendNotifications}
              onChange={(e) => setSendNotifications(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#F2B866]"
            />
            <div>
              <div className="text-sm font-medium text-[#F5EFE6]">
                Send push &amp; email notification right away
              </div>
              <div className="mt-0.5 text-xs text-[#A89BB2]">
                Alerts his subscribed devices via Web Push and sends an email to{' '}
                {settings?.boyfriendEmail ? settings.boyfriendEmail : 'the address set in Passcode & Alerts'}.
              </div>
            </div>
          </label>

          {composeError && (
            <p role="alert" className="text-xs text-[#F48C8C]">
              {composeError}
            </p>
          )}

          {deliveryNotice && (
            <div className="rounded-xl border border-[#F2B866]/40 bg-[#221C2B] p-4 text-sm">
              <div className="flex items-center gap-2 font-medium text-[#FBE2A8]">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{deliveryNotice.message}</span>
              </div>
              {deliveryNotice.delivery && (
                <div className="mt-2 space-y-1 text-xs text-[#D6CCDE]">
                  <p>Push: {deliveryNotice.delivery.push.detail}</p>
                  <p>Email: {deliveryNotice.delivery.email.detail}</p>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={publishing}
              className="inline-flex items-center gap-2 rounded-lg bg-[#F2B866] px-6 py-2.5 text-sm font-semibold text-[#120F17] transition-colors hover:bg-[#FBE2A8] disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {publishing ? 'Publishing...' : 'Post Letter'}
            </button>
          </div>
        </form>
      )}

      {subTab === 'memory' && (
        <form
          onSubmit={handleAddMemory}
          className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-[#31293C] bg-[#1B1622] p-6 sm:p-8"
        >
          <h2 className="font-display text-xl font-medium text-[#F5EFE6]">
            Add a Scrapbook Photograph
          </h2>

          <div>
            <span className="block text-xs font-medium text-[#D6CCDE]">Photograph</span>
            <label className="mt-2 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#31293C] bg-[#120F17] px-6 py-8 text-center hover:border-[#F2B866]/50 cursor-pointer">
              {memImage ? (
                <ResilientImage
                  src={memImage}
                  alt="Memory preview"
                  className="max-h-64 rounded-lg object-contain"
                />
              ) : (
                <>
                  <ImagePlus className="mb-2 h-6 w-6 text-[#F2B866]" aria-hidden="true" />
                  <span className="text-sm text-[#D6CCDE]">Choose a photo from your device</span>
                  <span className="mt-1 text-xs text-[#A89BB2]">
                    Automatically resized for cozy, fast loading
                  </span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={handleMemoryPhotoUpload}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="mem-title" className="block text-xs font-medium text-[#D6CCDE]">
                Memory Title
              </label>
              <input
                id="mem-title"
                type="text"
                value={memTitle}
                onChange={(e) => setMemTitle(e.target.value)}
                placeholder="Midnight ramen run"
                className="mt-2 w-full rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6F647B] focus:border-[#F2B866] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mem-date" className="block text-xs font-medium text-[#D6CCDE]">
                Date Label
              </label>
              <input
                id="mem-date"
                type="text"
                value={memDate}
                onChange={(e) => setMemDate(e.target.value)}
                placeholder="December 2026"
                className="mt-2 w-full rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6F647B] focus:border-[#F2B866] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="mem-caption" className="block text-xs font-medium text-[#D6CCDE]">
              Caption Note
            </label>
            <textarea
              id="mem-caption"
              rows={3}
              value={memCaption}
              onChange={(e) => setMemCaption(e.target.value)}
              placeholder="Write a short note about what made this moment special..."
              className="mt-2 w-full rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6F647B] focus:border-[#F2B866] focus:outline-none"
            />
          </div>

          {memError && (
            <p role="alert" className="text-xs text-[#F48C8C]">
              {memError}
            </p>
          )}
          {memNotice && <p className="text-xs text-[#FBE2A8]">{memNotice}</p>}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingMem}
              className="rounded-lg bg-[#F2B866] px-6 py-2.5 text-sm font-semibold text-[#120F17] hover:bg-[#FBE2A8] disabled:opacity-60 cursor-pointer"
            >
              {savingMem ? 'Saving...' : 'Save to Scrapbook'}
            </button>
          </div>
        </form>
      )}

      {subTab === 'settings' && (
        <div className="grid gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleSaveSettings}
            className="space-y-6 rounded-2xl border border-[#31293C] bg-[#1B1622] p-6 sm:p-8 lg:col-span-7"
          >
            <div>
              <h2 className="font-display text-xl font-medium text-[#F5EFE6]">
                Passcodes &amp; Recipient Email
              </h2>
              <p className="mt-1 text-xs text-[#A89BB2]">
                Change your shared secret passcode or Writer PIN whenever you want.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sender-name" className="block text-xs font-medium text-[#D6CCDE]">
                  Your Display Name
                </label>
                <input
                  id="sender-name"
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-2.5 text-sm text-[#F5EFE6] focus:border-[#F2B866] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="bf-name" className="block text-xs font-medium text-[#D6CCDE]">
                  Boyfriend&apos;s Name
                </label>
                <input
                  id="bf-name"
                  type="text"
                  value={boyfriendName}
                  onChange={(e) => setBoyfriendName(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-2.5 text-sm text-[#F5EFE6] focus:border-[#F2B866] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="bf-email" className="block text-xs font-medium text-[#D6CCDE]">
                Boyfriend&apos;s Email for Letter Alerts
              </label>
              <input
                id="bf-email"
                type="email"
                value={boyfriendEmail}
                onChange={(e) => setBoyfriendEmail(e.target.value)}
                placeholder="boyfriend@example.com"
                className="mt-2 w-full rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6F647B] focus:border-[#F2B866] focus:outline-none"
              />
            </div>

            <div className="grid gap-4 border-t border-[#31293C] pt-5 sm:grid-cols-2">
              <div>
                <label htmlFor="new-shared" className="block text-xs font-medium text-[#D6CCDE]">
                  New Shared Passcode
                </label>
                <input
                  id="new-shared"
                  type="password"
                  value={newSharedPasscode}
                  onChange={(e) => setNewSharedPasscode(e.target.value)}
                  placeholder="Leave blank to keep current"
                  className="mt-2 w-full rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6F647B] focus:border-[#F2B866] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-writer-pin" className="block text-xs font-medium text-[#D6CCDE]">
                  New Writer PIN
                </label>
                <input
                  id="new-writer-pin"
                  type="password"
                  value={newWriterPin}
                  onChange={(e) => setNewWriterPin(e.target.value)}
                  placeholder="Leave blank to keep current"
                  className="mt-2 w-full rounded-lg border border-[#31293C] bg-[#120F17] px-4 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6F647B] focus:border-[#F2B866] focus:outline-none"
                />
              </div>
            </div>

            {settingsError && (
              <p role="alert" className="text-xs text-[#F48C8C]">
                {settingsError}
              </p>
            )}
            {settingsNotice && <p className="text-xs text-[#FBE2A8]">{settingsNotice}</p>}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="rounded-lg bg-[#F2B866] px-5 py-2.5 text-sm font-semibold text-[#120F17] hover:bg-[#FBE2A8] disabled:opacity-60 cursor-pointer"
              >
                {savingSettings ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>

          <div className="space-y-6 lg:col-span-5">
            {/* Notification Status & Test */}
            <div className="rounded-2xl border border-[#31293C] bg-[#1B1622] p-6">
              <h3 className="font-display text-lg font-medium text-[#F5EFE6]">
                Notification Delivery
              </h3>
              <dl className="mt-4 space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-[#31293C] pb-2.5">
                  <dt className="text-[#A89BB2]">Push devices subscribed</dt>
                  <dd className="font-medium text-[#F5EFE6] tabular-nums">
                    {settings?.pushSubscriberCount ?? 0}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-[#31293C] pb-2.5">
                  <dt className="text-[#A89BB2]">Email delivery</dt>
                  <dd className="font-medium text-[#FBE2A8]">
                    {settings?.emailConfigured ? settings.emailProvider : 'Needs host env keys'}
                  </dd>
                </div>
              </dl>

              <button
                type="button"
                disabled={testingNotify}
                onClick={handleTestNotification}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#F2B866]/40 bg-[#F2B866]/10 px-4 py-2.5 text-xs font-medium text-[#FBE2A8] hover:bg-[#F2B866]/20 cursor-pointer"
              >
                <BellRing className="h-4 w-4" aria-hidden="true" />
                {testingNotify ? 'Sending test...' : 'Send Test Push & Email'}
              </button>

              {testResult && (
                <div className="mt-4 space-y-1 rounded-lg border border-[#31293C] bg-[#120F17] p-3 text-xs text-[#D6CCDE]">
                  <p>Push: {testResult.push.detail}</p>
                  <p>Email: {testResult.email.detail}</p>
                </div>
              )}
            </div>

            {/* Free Hosting Reference */}
            <div className="rounded-2xl border border-[#31293C] bg-[#1B1622] p-6">
              <div className="flex items-center gap-2 text-xs text-[#F2B866]">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Free Hosting &amp; Email Guide</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#A89BB2]">
                GitHub Pages only serves static sites, so host this GitHub repo completely for free
                on <strong className="text-[#F5EFE6]">Render (Free Web Service)</strong> or{' '}
                <strong className="text-[#F5EFE6]">Vercel + Turso (Free Cloud SQLite)</strong> so
                letters stay saved permanently and server-side emails &amp; push alerts run safely.
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#A89BB2]">
                For free emails, add a <strong className="text-[#F5EFE6]">Gmail App Password</strong>{' '}
                (<code className="text-[#FBE2A8]">GMAIL_USER</code> /{' '}
                <code className="text-[#FBE2A8]">GMAIL_APP_PASSWORD</code>),{' '}
                <strong className="text-[#F5EFE6]">Brevo</strong> (300/day free), or{' '}
                <strong className="text-[#F5EFE6]">Resend</strong> (100/day free) in your host
                environment variables.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
