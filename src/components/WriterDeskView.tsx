import {
  BellRing,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Feather,
  FileText,
  ImagePlus,
  KeyRound,
  Mail,
  MailOpen,
  Send,
  Settings,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import appsScriptCode from '../../google-apps-script/Code.gs?raw';
import { DEFAULT_APPS_SCRIPT_URL, getAppsScriptUrl, setCustomAppsScriptUrl } from '../config';
import {
  addMemory,
  getWriterSettings,
  isConnectedToGoogleDoc,
  publishLetter,
  sendEmailAlert,
  testAppsScriptConnection,
  unlockWriterDesk,
  updateWriterSettings,
} from '../services/sanctuaryApi';
import type { EmailDeliveryResult, Letter, Memory, SettingsSummary } from '../types';
import { compressImageFile } from '../utils/imageResize';
import { HeartFillLoader } from './HeartFillLoader';
import { estimateReadMinutes } from './LetterReaderModal';
import { ResilientImage } from './ResilientImage';

export type WriterSubTab = 'compose' | 'memory' | 'manage' | 'settings' | 'setup';

interface WriterDeskViewProps {
  isWriter: boolean;
  writerCustomized: boolean;
  initialSubTab?: WriterSubTab;
  letters: Letter[];
  memories: Memory[];
  onWriterUnlocked: () => Promise<void>;
  onLetterPublished: (letter: Letter) => void;
  onMemoryAdded: (memory: Memory) => void;
  onDeleteLetter: (id: string) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onPreviewLetter: (letter: Letter) => void;
  onSettingsUpdated: () => Promise<void>;
  onReconnected: () => Promise<void>;
}

const OPEN_WHEN_SUGGESTIONS = [
  'Open when you had a rough day',
  'Open when you cannot fall asleep',
  'Open when you need a reminder of how loved you are',
  'Open when we are apart for the weekend',
];

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const inputCls =
  'w-full rounded-xl border border-[#E5BFC9] bg-[#FFF5F7] px-4 py-2.5 text-sm text-[#431A26] placeholder-[#A87A88] transition-colors focus:border-[#B82E4B] focus:bg-white focus:outline-none';

export function WriterDeskView({
  isWriter,
  writerCustomized,
  initialSubTab = 'compose',
  letters,
  memories,
  onWriterUnlocked,
  onLetterPublished,
  onMemoryAdded,
  onDeleteLetter,
  onDeleteMemory,
  onPreviewLetter,
  onSettingsUpdated,
  onReconnected,
}: WriterDeskViewProps) {
  const [subTab, setSubTab] = useState<WriterSubTab>(initialSubTab);
  const [confirmDeleteLetterId, setConfirmDeleteLetterId] = useState<string | null>(null);
  const [confirmDeleteMemoryId, setConfirmDeleteMemoryId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [manageError, setManageError] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Writer PIN unlock state (fallback guard)
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [unlockingPin, setUnlockingPin] = useState(false);

  // Compose letter state
  const [kind, setKind] = useState<'letter' | 'open_when'>('letter');
  const [openWhenPrompt, setOpenWhenPrompt] = useState('');
  const [body, setBody] = useState('');
  const [signOff, setSignOff] = useState('Always yours,');
  const [signOffName, setSignOffName] = useState('');
  const [letterImage, setLetterImage] = useState<string | null>(null);
  const [sendNotifications, setSendNotifications] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);
  const [deliveryNotice, setDeliveryNotice] = useState<{
    message: string;
    emailResult: EmailDeliveryResult;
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
  const [testResult, setTestResult] = useState<EmailDeliveryResult | null>(null);

  // Google Doc Setup state
  const [scriptUrlInput, setScriptUrlInput] = useState(() => getAppsScriptUrl());
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionFeedback, setConnectionFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const loadSettings = async () => {
    try {
      const data = await getWriterSettings();
      setSettings(data);
      setSenderName(data.senderName);
      setSignOffName((prev) => prev || data.senderName);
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
      setPinError('Enter your Writer passcode to compose letters or change settings.');
      return;
    }
    setUnlockingPin(true);
    setPinError(null);
    try {
      await unlockWriterDesk(pinInput);
      setPinInput('');
      await onWriterUnlocked();
    } catch (err: unknown) {
      setPinError(err instanceof Error ? err.message : 'Incorrect Writer passcode.');
    } finally {
      setUnlockingPin(false);
    }
  };

  const handleLetterPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 900);
      setLetterImage(dataUrl);
    } catch (err: unknown) {
      setComposeError(err instanceof Error ? err.message : 'Could not load photo.');
    }
  };

  const handleMemoryPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 900);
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

    if (!body.trim()) {
      setComposeError('Please write your letter message before posting.');
      return;
    }
    if (kind === 'open_when' && !openWhenPrompt.trim()) {
      setComposeError('Please enter an "Open when..." prompt for this sealed envelope.');
      return;
    }

    setPublishing(true);
    try {
      const res = await publishLetter({
        title: '',
        body,
        signOff,
        signOffName: signOffName.trim(),
        kind,
        openWhenPrompt: kind === 'open_when' ? openWhenPrompt : null,
        imageUrl: letterImage,
        sendNotifications,
      });

      onLetterPublished(res.letter);
      setBody('');
      setOpenWhenPrompt('');
      setLetterImage(null);
      setDeliveryNotice({
        message:
          kind === 'open_when'
            ? 'Sealed "Open When" envelope added to the shelf.'
            : 'Letter posted to the permanent archive.',
        emailResult: res.emailResult,
      });
    } catch (err: unknown) {
      setComposeError(err instanceof Error ? err.message : 'Could not publish letter.');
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
      const memory = await addMemory({
        title: memTitle,
        caption: memCaption,
        memoryDate: memDate,
        imageUrl: memImage,
      });

      onMemoryAdded(memory);
      setMemTitle('');
      setMemCaption('');
      setMemImage('');
      setMemNotice('Added to your shared Scrapbook.');
    } catch (err: unknown) {
      setMemError(err instanceof Error ? err.message : 'Could not save memory.');
    } finally {
      setSavingMem(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsError(null);
    setSettingsNotice(null);

    const trimmedShared = newSharedPasscode.trim();
    const trimmedWriter = newWriterPin.trim();
    if (trimmedShared && trimmedShared.length < 4) {
      setSettingsError('Reader passcode must be at least 4 characters.');
      return;
    }
    if (trimmedWriter && trimmedWriter.length < 4) {
      setSettingsError('Writer passcode must be at least 4 characters.');
      return;
    }
    if (trimmedShared && trimmedWriter && trimmedShared === trimmedWriter) {
      setSettingsError('Reader and Writer passcodes must be different so each opens the right view.');
      return;
    }

    setSavingSettings(true);
    try {
      await updateWriterSettings({
        senderName,
        boyfriendName,
        boyfriendEmail,
        newSharedPasscode: trimmedShared || undefined,
        newWriterPin: trimmedWriter || undefined,
      });

      setNewSharedPasscode('');
      setNewWriterPin('');
      setSettingsNotice('Settings and security passcodes updated.');
      await loadSettings();
      await onSettingsUpdated();
    } catch (err: unknown) {
      setSettingsError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleEmailAction = async (mode: 'notifyLatest' | 'testEmail') => {
    setTestingNotify(true);
    setTestResult(null);
    try {
      const result = await sendEmailAlert(mode);
      setTestResult(result);
    } catch (err: unknown) {
      setTestResult({
        sent: false,
        detail: err instanceof Error ? err.message : 'Could not send email.',
      });
    } finally {
      setTestingNotify(false);
    }
  };

  const handleConnectScript = async (e: FormEvent) => {
    e.preventDefault();
    setTestingConnection(true);
    setConnectionFeedback(null);
    try {
      const result = await testAppsScriptConnection(scriptUrlInput);
      setConnectionFeedback(result);
      if (result.ok) {
        setCustomAppsScriptUrl(scriptUrlInput.trim());
        await onReconnected();
      }
    } finally {
      setTestingConnection(false);
    }
  };

  const handleDisconnectScript = async () => {
    setCustomAppsScriptUrl('');
    setScriptUrlInput('');
    setConnectionFeedback({
      ok: true,
      message: 'Switched back to local browser preview mode.',
    });
    await onReconnected();
  };

  const handleCopyAppsScript = async () => {
    try {
      await navigator.clipboard.writeText(appsScriptCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // Fallback handled by manual select inside textarea
    }
  };

  if (!isWriter) {
    return (
      <div className="love-card mx-auto max-w-md rounded-3xl p-8">
        <div className="flex items-center gap-2 text-xs font-medium text-[#B82E4B]">
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          <span>Writer Desk</span>
        </div>
        <h1 className="mt-3 font-display text-2xl font-semibold text-[#431A26]">
          Enter Writer Passcode
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#6E4050]">
          This area lets you write letters to your private Google Doc, add scrapbook memories,
          send email alerts, and change passcodes anytime.
        </p>

        <form onSubmit={handlePinUnlock} className="mt-6 space-y-4">
          <div className="relative">
            <input
              type={showPin ? 'text' : 'password'}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Writer passcode"
              className={`${inputCls} py-3 pr-11`}
            />
            <button
              type="button"
              onClick={() => setShowPin((p) => !p)}
              aria-label={showPin ? 'Hide passcode' : 'Show passcode'}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-[#855262] hover:text-[#431A26] cursor-pointer"
            >
              {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {pinError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {pinError}
            </p>
          )}

          <button
            type="submit"
            disabled={unlockingPin}
            className={`relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-[#B82E4B] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[#98223C] disabled:cursor-wait ${
              unlockingPin ? 'unlock-shimmer bg-[#C93B59]' : 'cursor-pointer'
            }`}
          >
            {unlockingPin ? (
              <>
                <HeartFillLoader className="h-4 w-4 text-[#FFF3F6]" />
                <span>Opening desk...</span>
              </>
            ) : (
              'Open Writer Desk'
            )}
          </button>
        </form>

        {!writerCustomized && (
          <p className="mt-5 border-t border-[#F0D3DA] pt-4 text-xs text-[#855262]">
            First time here? Default Writer passcode is{' '}
            <span className="font-semibold text-[#B82E4B]">2468</span>. You can change it inside
            Passcode &amp; Alerts.
          </p>
        )}
      </div>
    );
  }

  const connected = isConnectedToGoogleDoc();

  return (
    <div className="space-y-8">
      <section className="flex flex-col justify-between gap-4 border-b border-[#E9C6CF] pb-6 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#B82E4B]">
            Writer Desk · {connected ? 'Connected to Private Google Doc' : 'Browser Preview Mode'}
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#431A26]">
            Write, Seal &amp; Manage
          </h1>
          <p className="mt-1.5 text-sm text-[#6E4050]">
            Compose warm letters, seal Open When envelopes, add scrapbook photos, or manage your
            posted keepsakes and passcodes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 self-start rounded-xl border border-[#E5BFC9] bg-[#FCEEF2] p-1">
          {(
            [
              { id: 'compose', label: 'Write Letter', icon: Feather },
              { id: 'memory', label: 'Add Memory', icon: Camera },
              { id: 'manage', label: 'Manage', icon: MailOpen },
              { id: 'settings', label: 'Passcode & Alerts', icon: Settings },
              { id: 'setup', label: 'Google Doc Setup', icon: FileText },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  subTab === tab.id
                    ? 'bg-[#FFFBF8] text-[#B82E4B] shadow-xs'
                    : 'text-[#7B4B5A] hover:text-[#431A26]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {!connected && subTab !== 'setup' && (
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5B8C4] bg-[#FFF0F4] p-4 sm:flex-row sm:items-center">
          <p className="text-xs leading-relaxed text-[#5C2F3E]">
            Currently running in local browser preview mode. Connect your private Google Doc when
            ready so letters sync across devices and trigger free Gmail alerts.
          </p>
          <button
            type="button"
            onClick={() => setSubTab('setup')}
            className="rounded-xl bg-[#B82E4B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#98223C] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Connect Google Doc
          </button>
        </div>
      )}

      {subTab === 'compose' && (
        <form
          onSubmit={handlePublishLetter}
          className="love-card mx-auto max-w-3xl space-y-6 rounded-3xl p-6 sm:p-8"
        >
          <div>
            <span className="block text-xs font-medium text-[#5C2F3E]">Letter Format</span>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setKind('letter')}
                className={`rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                  kind === 'letter'
                    ? 'border-[#B82E4B] bg-[#FFF0F4] text-[#431A26]'
                    : 'border-[#E5BFC9] bg-[#FFFBF8] text-[#7B4B5A] hover:text-[#431A26]'
                }`}
              >
                <div className="text-sm font-semibold">Regular Letter</div>
                <div className="mt-0.5 text-xs text-[#855262]">
                  Opens immediately in the permanent archive
                </div>
              </button>

              <button
                type="button"
                onClick={() => setKind('open_when')}
                className={`rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                  kind === 'open_when'
                    ? 'border-[#B82E4B] bg-[#FFF0F4] text-[#431A26]'
                    : 'border-[#E5BFC9] bg-[#FFFBF8] text-[#7B4B5A] hover:text-[#431A26]'
                }`}
              >
                <div className="text-sm font-semibold">Open When Envelope</div>
                <div className="mt-0.5 text-xs text-[#855262]">
                  Sealed with wax until the mood arrives
                </div>
              </button>
            </div>
          </div>

          {kind === 'open_when' && (
            <div>
              <label htmlFor="open-when-prompt" className="block text-xs font-medium text-[#5C2F3E]">
                Envelope Label
              </label>
              <input
                id="open-when-prompt"
                type="text"
                value={openWhenPrompt}
                onChange={(e) => setOpenWhenPrompt(e.target.value)}
                placeholder="Open when you miss me..."
                className={`${inputCls} mt-2`}
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {OPEN_WHEN_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setOpenWhenPrompt(s)}
                    className="rounded-lg border border-[#E5BFC9] bg-[#FFF5F7] px-2.5 py-1 text-xs text-[#6B3E4C] hover:border-[#B82E4B] hover:text-[#B82E4B] cursor-pointer"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="letter-body" className="block text-xs font-medium text-[#5C2F3E]">
                Your Letter
              </label>
              <span className="text-xs text-[#855262] tabular-nums">
                {body.trim() ? `${estimateReadMinutes(body)} min read` : 'Start writing'}
              </span>
            </div>
            <textarea
              id="letter-body"
              rows={9}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write everything you want kept forever..."
              className="mt-2 w-full rounded-xl border border-[#E5BFC9] bg-[#FFF5F7] px-4 py-3 font-display text-[16px] leading-relaxed text-[#431A26] placeholder-[#A87A88] transition-colors focus:border-[#B82E4B] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="letter-signoff" className="block text-xs font-medium text-[#5C2F3E]">
                Sign-off Message
              </label>
              <input
                id="letter-signoff"
                type="text"
                value={signOff}
                onChange={(e) => setSignOff(e.target.value)}
                placeholder="Always yours,"
                className={`${inputCls} mt-2`}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {['Always yours,', 'Yours truly,', 'With all my love,'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSignOff(preset)}
                    className="rounded-lg border border-[#E5BFC9] bg-[#FFF5F7] px-2.5 py-1 text-[11px] text-[#6B3E4C] hover:border-[#B82E4B] hover:text-[#B82E4B] cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="letter-signoff-name" className="block text-xs font-medium text-[#5C2F3E]">
                Sign-off Name
              </label>
              <input
                id="letter-signoff-name"
                type="text"
                value={signOffName}
                onChange={(e) => setSignOffName(e.target.value)}
                placeholder={settings?.senderName || 'Your Girlfriend'}
                className={`${inputCls} mt-2`}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Array.from(
                  new Set(
                    [settings?.senderName, 'Your Girlfriend'].filter(
                      (v): v is string => Boolean(v && v.trim()),
                    ),
                  ),
                ).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSignOffName(preset)}
                    className="rounded-lg border border-[#E5BFC9] bg-[#FFF5F7] px-2.5 py-1 text-[11px] text-[#6B3E4C] hover:border-[#B82E4B] hover:text-[#B82E4B] cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#5C2F3E]">
              Optional Photo Attachment
            </span>
            <div className="mt-2 flex items-center gap-3">
              <label className="inline-flex items-center gap-2 rounded-xl border border-[#E5BFC9] bg-[#FFF5F7] px-4 py-2.5 text-xs font-medium text-[#6B2B3E] hover:border-[#B82E4B] cursor-pointer">
                <ImagePlus className="h-4 w-4 text-[#B82E4B]" aria-hidden="true" />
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
                  className="text-xs text-[#855262] hover:text-[#B91C1C] cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          {letterImage && (
            <div className="overflow-hidden rounded-2xl border border-[#ECCBD3]">
              <ResilientImage
                src={letterImage}
                alt="Attached letter preview"
                className="max-h-56 w-full object-cover"
              />
            </div>
          )}

          <label className="flex items-start gap-3 rounded-2xl border border-[#F0D3DA] bg-[#FFF5F7] p-4 cursor-pointer">
            <input
              type="checkbox"
              checked={sendNotifications}
              onChange={(e) => setSendNotifications(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#B82E4B]"
            />
            <div>
              <div className="text-sm font-medium text-[#431A26]">
                Send Gmail alert right away
              </div>
              <div className="mt-0.5 text-xs text-[#7B4B5A]">
                Sends a free email notification via your Google account to{' '}
                {settings?.boyfriendEmail
                  ? settings.boyfriendEmail
                  : 'the address set in Passcode & Alerts'}
                .
              </div>
            </div>
          </label>

          {composeError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {composeError}
            </p>
          )}

          {deliveryNotice && (
            <div className="rounded-2xl border border-[#D98B9E] bg-[#FFF0F4] p-4 text-sm">
              <div className="flex items-center gap-2 font-semibold text-[#8E223D]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#B82E4B]" aria-hidden="true" />
                <span>{deliveryNotice.message}</span>
              </div>
              <p className="mt-2 text-xs text-[#5C2F3E]">{deliveryNotice.emailResult.detail}</p>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={publishing}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B82E4B] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(184,46,75,0.24)] transition-colors hover:bg-[#98223C] disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {publishing ? 'Sending...' : 'Post Letter'}
            </button>
          </div>
        </form>
      )}

      {subTab === 'memory' && (
        <form
          onSubmit={handleAddMemory}
          className="love-card mx-auto max-w-2xl space-y-5 rounded-3xl p-6 sm:p-8"
        >
          <h2 className="font-display text-2xl font-semibold text-[#431A26]">
            Add a Scrapbook Photograph
          </h2>

          <div>
            <span className="block text-xs font-medium text-[#5C2F3E]">Photograph</span>
            <label className="mt-2 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#DCA8B6] bg-[#FFF5F7] px-6 py-8 text-center hover:border-[#B82E4B] cursor-pointer">
              {memImage ? (
                <ResilientImage
                  src={memImage}
                  alt="Memory preview"
                  className="max-h-64 rounded-xl object-contain"
                />
              ) : (
                <>
                  <ImagePlus className="mb-2 h-6 w-6 text-[#B82E4B]" aria-hidden="true" />
                  <span className="text-sm font-medium text-[#5C2F3E]">
                    Choose a photo from your device
                  </span>
                  <span className="mt-1 text-xs text-[#855262]">
                    Saved privately in your Google Drive vault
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
              <label htmlFor="mem-title" className="block text-xs font-medium text-[#5C2F3E]">
                Memory Title
              </label>
              <input
                id="mem-title"
                type="text"
                value={memTitle}
                onChange={(e) => setMemTitle(e.target.value)}
                placeholder="Midnight ramen run"
                className={`${inputCls} mt-2`}
              />
            </div>

            <div>
              <label htmlFor="mem-date" className="block text-xs font-medium text-[#5C2F3E]">
                Date Label
              </label>
              <input
                id="mem-date"
                type="text"
                value={memDate}
                onChange={(e) => setMemDate(e.target.value)}
                placeholder="December 2026"
                className={`${inputCls} mt-2`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="mem-caption" className="block text-xs font-medium text-[#5C2F3E]">
              Caption Note
            </label>
            <textarea
              id="mem-caption"
              rows={3}
              value={memCaption}
              onChange={(e) => setMemCaption(e.target.value)}
              placeholder="Write a short note about what made this moment special..."
              className={`${inputCls} mt-2`}
            />
          </div>

          {memError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {memError}
            </p>
          )}
          {memNotice && <p className="text-xs font-semibold text-[#B82E4B]">{memNotice}</p>}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingMem}
              className="rounded-xl bg-[#B82E4B] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#98223C] disabled:opacity-60 cursor-pointer"
            >
              {savingMem ? 'Saving...' : 'Save to Scrapbook'}
            </button>
          </div>
        </form>
      )}

      {subTab === 'manage' && (() => {
        const regularLetters = letters.filter((l) => l.kind === 'letter');
        const openWhenLetters = letters.filter((l) => l.kind === 'open_when');

        const confirmRemoveLetter = async (id: string) => {
          setDeletingId(id);
          setManageError(null);
          try {
            await onDeleteLetter(id);
            setConfirmDeleteLetterId(null);
          } catch (err: unknown) {
            setManageError(err instanceof Error ? err.message : 'Could not delete letter.');
          } finally {
            setDeletingId(null);
          }
        };

        const confirmRemoveMemory = async (id: string) => {
          setDeletingId(id);
          setManageError(null);
          try {
            await onDeleteMemory(id);
            setConfirmDeleteMemoryId(null);
          } catch (err: unknown) {
            setManageError(err instanceof Error ? err.message : 'Could not delete memory.');
          } finally {
            setDeletingId(null);
          }
        };

        return (
          <div className="space-y-8">
            {manageError && (
              <p
                role="alert"
                className="rounded-xl border border-[#F5B7B1] bg-[#FFF0F0] px-4 py-2.5 text-xs font-medium text-[#B91C1C]"
              >
                {manageError}
              </p>
            )}

            {/* Regular Letters */}
            <section className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-[#E9C6CF] pb-2">
                <h2 className="font-display text-xl font-semibold text-[#431A26]">
                  Posted Letters ({regularLetters.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setSubTab('compose')}
                  className="text-xs font-semibold text-[#B82E4B] hover:text-[#98223C] cursor-pointer"
                >
                  Write another
                </button>
              </div>
              {regularLetters.length === 0 ? (
                <p className="love-card rounded-2xl p-6 text-center text-xs text-[#855262]">
                  No regular letters posted yet.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {regularLetters.map((letter) => (
                    <div
                      key={letter.id}
                      className="love-card flex flex-col justify-between gap-4 rounded-2xl p-5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#855262] tabular-nums">
                          <span>{formatShortDate(letter.createdAt)}</span>
                          <span className={letter.isRead ? 'text-[#855262]' : 'font-semibold text-[#B82E4B]'}>
                            {letter.isRead ? 'Read' : 'Unread'}
                          </span>
                        </div>
                        <p className="mt-2 line-clamp-3 font-display text-[15px] leading-relaxed text-[#431A26]">
                          {letter.body}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-[#F0D6DC] pt-3">
                        <button
                          type="button"
                          onClick={() => onPreviewLetter(letter)}
                          className="text-xs font-semibold text-[#B82E4B] hover:text-[#98223C] cursor-pointer"
                        >
                          Preview letter
                        </button>
                        {confirmDeleteLetterId === letter.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingId === letter.id}
                              onClick={() => confirmRemoveLetter(letter.id)}
                              className="rounded-lg bg-[#B91C1C] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer"
                            >
                              {deletingId === letter.id ? 'Removing...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteLetterId(null)}
                              className="text-[11px] text-[#855262] hover:text-[#431A26] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLetterId(letter.id)}
                            className="inline-flex items-center gap-1 text-xs text-[#855262] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Open When Envelopes */}
            <section className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-[#E9C6CF] pb-2">
                <h2 className="font-display text-xl font-semibold text-[#431A26]">
                  Open When Envelopes ({openWhenLetters.length})
                </h2>
              </div>
              {openWhenLetters.length === 0 ? (
                <p className="love-card rounded-2xl p-6 text-center text-xs text-[#855262]">
                  No Open When envelopes created yet.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {openWhenLetters.map((env) => (
                    <div
                      key={env.id}
                      className="love-card flex flex-col justify-between gap-4 rounded-2xl p-5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#855262] tabular-nums">
                          <span>{formatShortDate(env.createdAt)}</span>
                          <span className={env.isSealed ? 'font-semibold text-[#B82E4B]' : 'text-[#855262]'}>
                            {env.isSealed ? 'Sealed' : 'Opened'}
                          </span>
                        </div>
                        <p className="mt-2 font-display text-base font-semibold text-[#431A26]">
                          {env.openWhenPrompt || 'Open when...'}
                        </p>
                        {env.body && (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#6E4050]">
                            {env.body}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-[#F0D6DC] pt-3">
                        <button
                          type="button"
                          onClick={() => onPreviewLetter(env)}
                          className="text-xs font-semibold text-[#B82E4B] hover:text-[#98223C] cursor-pointer"
                        >
                          Preview envelope
                        </button>
                        {confirmDeleteLetterId === env.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingId === env.id}
                              onClick={() => confirmRemoveLetter(env.id)}
                              className="rounded-lg bg-[#B91C1C] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer"
                            >
                              {deletingId === env.id ? 'Removing...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteLetterId(null)}
                              className="text-[11px] text-[#855262] hover:text-[#431A26] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLetterId(env.id)}
                            className="inline-flex items-center gap-1 text-xs text-[#855262] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Scrapbook Memories */}
            <section className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-[#E9C6CF] pb-2">
                <h2 className="font-display text-xl font-semibold text-[#431A26]">
                  Scrapbook Photos ({memories.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setSubTab('memory')}
                  className="text-xs font-semibold text-[#B82E4B] hover:text-[#98223C] cursor-pointer"
                >
                  Add photo
                </button>
              </div>
              {memories.length === 0 ? (
                <p className="love-card rounded-2xl p-6 text-center text-xs text-[#855262]">
                  No scrapbook memories added yet.
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {memories.map((memory) => (
                    <div
                      key={memory.id}
                      className="love-card overflow-hidden rounded-2xl p-2.5"
                    >
                      <div className="aspect-[4/3] overflow-hidden rounded-xl bg-[#FCEEF2]">
                        <ResilientImage
                          src={memory.imageUrl}
                          alt={memory.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="space-y-2 px-1.5 pt-3 pb-1">
                        <div>
                          <p className="text-[11px] text-[#855262]">{memory.memoryDate}</p>
                          <p className="font-display text-sm font-semibold text-[#431A26]">
                            {memory.title}
                          </p>
                        </div>
                        <div className="flex justify-end border-t border-[#F0D6DC] pt-2">
                          {confirmDeleteMemoryId === memory.id ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={deletingId === memory.id}
                                onClick={() => confirmRemoveMemory(memory.id)}
                                className="rounded-lg bg-[#B91C1C] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer"
                              >
                                {deletingId === memory.id ? 'Removing...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMemoryId(null)}
                                className="text-[11px] text-[#855262] hover:text-[#431A26] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteMemoryId(memory.id)}
                              className="inline-flex items-center gap-1 text-xs text-[#855262] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        );
      })()}

      {subTab === 'settings' && (
        <div className="grid gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleSaveSettings}
            className="love-card space-y-6 rounded-3xl p-6 sm:p-8 lg:col-span-7"
          >
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#431A26]">
                Passcodes &amp; Recipient Email
              </h2>
              <p className="mt-1 text-xs text-[#7B4B5A]">
                The unlock screen opens either the Reader view or Writer Desk depending on which
                passcode is entered. Keep them different from each other.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="sender-name" className="block text-xs font-medium text-[#5C2F3E]">
                  Your Display Name
                </label>
                <input
                  id="sender-name"
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className={`${inputCls} mt-2`}
                />
              </div>

              <div>
                <label htmlFor="bf-name" className="block text-xs font-medium text-[#5C2F3E]">
                  Partner&apos;s Name
                </label>
                <input
                  id="bf-name"
                  type="text"
                  value={boyfriendName}
                  onChange={(e) => setBoyfriendName(e.target.value)}
                  className={`${inputCls} mt-2`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="bf-email" className="block text-xs font-medium text-[#5C2F3E]">
                Email for Letter Alerts
              </label>
              <input
                id="bf-email"
                type="email"
                value={boyfriendEmail}
                onChange={(e) => setBoyfriendEmail(e.target.value)}
                placeholder="partner@example.com"
                className={`${inputCls} mt-2`}
              />
            </div>

            <div className="grid gap-4 border-t border-[#F0D3DA] pt-5 sm:grid-cols-2">
              <div>
                <label htmlFor="new-shared" className="block text-xs font-medium text-[#5C2F3E]">
                  Reader Passcode (opens Letters)
                </label>
                <input
                  id="new-shared"
                  type="password"
                  value={newSharedPasscode}
                  onChange={(e) => setNewSharedPasscode(e.target.value)}
                  placeholder="Leave blank to keep current"
                  className={`${inputCls} mt-2`}
                />
              </div>

              <div>
                <label htmlFor="new-writer-pin" className="block text-xs font-medium text-[#5C2F3E]">
                  Writer Passcode (opens Writer Desk)
                </label>
                <input
                  id="new-writer-pin"
                  type="password"
                  value={newWriterPin}
                  onChange={(e) => setNewWriterPin(e.target.value)}
                  placeholder="Leave blank to keep current"
                  className={`${inputCls} mt-2`}
                />
              </div>
            </div>

            {settingsError && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                {settingsError}
              </p>
            )}
            {settingsNotice && (
              <p className="text-xs font-semibold text-[#B82E4B]">{settingsNotice}</p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="rounded-xl bg-[#B82E4B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#98223C] disabled:opacity-60 cursor-pointer"
              >
                {savingSettings ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>

          <div className="space-y-6 lg:col-span-5">
            <div className="love-card rounded-3xl p-6">
              <div className="flex items-center gap-2 text-xs font-medium text-[#B82E4B]">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Free Gmail Alerts</span>
              </div>
              <h3 className="mt-2 font-display text-lg font-semibold text-[#431A26]">
                Send an Email Notification
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6E4050]">
                If you typed a letter directly inside your Google Doc on your phone, tap below to
                notify right away.
              </p>

              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  disabled={testingNotify}
                  onClick={() => handleEmailAction('notifyLatest')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#B82E4B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#98223C] cursor-pointer disabled:opacity-60"
                >
                  <BellRing className="h-4 w-4" aria-hidden="true" />
                  {testingNotify ? 'Sending...' : 'Notify About Latest Google Doc Letter'}
                </button>

                <button
                  type="button"
                  disabled={testingNotify}
                  onClick={() => handleEmailAction('testEmail')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#E5B8C4] bg-[#FFF5F7] px-4 py-2.5 text-xs font-medium text-[#6B2B3E] hover:border-[#B82E4B] cursor-pointer disabled:opacity-60"
                >
                  Send Test Email
                </button>
              </div>

              {testResult && (
                <div className="mt-4 rounded-xl border border-[#F0D3DA] bg-[#FFF5F7] p-3 text-xs text-[#5C2F3E]">
                  {testResult.detail}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'setup' && (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="love-card space-y-6 rounded-3xl p-6 sm:p-8 lg:col-span-7">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#431A26]">
                Private Google Drive Folder Setup
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6E4050]">
                Your letters Google Doc, uploaded photos, and private passcode/settings vault all
                stay neatly inside your designated private Google Drive folder—never checked into
                GitHub and never published to the public web.
              </p>
            </div>

            <ol className="space-y-3 text-xs leading-relaxed text-[#5C2F3E]">
              <li>
                <strong className="text-[#8E223D]">1. Open script.google.com</strong> → New
                project → paste the script below (it is already pointed at your private Google Drive
                folder and will automatically create{' '}
                <code className="text-[#B82E4B]">Midnight Post — Letters</code>,{' '}
                <code className="text-[#B82E4B]">midnight-post-vault.json</code>, and a{' '}
                <code className="text-[#B82E4B]">Photos/</code> subfolder inside it).
              </li>
              <li>
                <strong className="text-[#8E223D]">2. Deploy as Web App</strong> (Deploy → New
                deployment → Web app → Execute as: <strong>Me</strong> → Who has access:{' '}
                <strong>Anyone</strong>). Authorize Google Docs, Drive, and Gmail when prompted.
              </li>
              <li>
                <strong className="text-[#8E223D]">3. Host free on GitHub Pages:</strong> Copy the{' '}
                <code className="text-[#B82E4B]">/exec</code> Web App URL, add it as a GitHub
                Repository Variable named <code className="text-[#B82E4B]">VITE_APPS_SCRIPT_URL</code>{' '}
                (Settings → Secrets and variables → Actions → Variables), and set GitHub Pages
                source to <strong>GitHub Actions</strong>.
              </li>
            </ol>

            <div className="space-y-2 border-t border-[#F0D3DA] pt-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#5C2F3E]">
                  Google Apps Script (Code.gs)
                </span>
                <button
                  type="button"
                  onClick={handleCopyAppsScript}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5B8C4] bg-[#FFF0F4] px-3 py-1.5 text-xs font-semibold text-[#B82E4B] hover:bg-[#FFE3EA] cursor-pointer"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy Script
                    </>
                  )}
                </button>
              </div>
              <textarea
                readOnly
                rows={8}
                value={appsScriptCode}
                aria-label="Google Apps Script code"
                className="w-full rounded-xl border border-[#E5BFC9] bg-[#FFF5F7] p-3 font-mono text-[11px] leading-relaxed text-[#5C2F3E] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <form
              onSubmit={handleConnectScript}
              className="love-card space-y-4 rounded-3xl p-6"
            >
              <h3 className="font-display text-lg font-semibold text-[#431A26]">
                Test &amp; Connect Web App URL
              </h3>
              <p className="text-xs leading-relaxed text-[#6E4050]">
                Paste your <code className="text-[#B82E4B]">/exec</code> URL here to test it right
                now in this browser.
              </p>

              <input
                type="url"
                value={scriptUrlInput}
                onChange={(e) => setScriptUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                disabled={Boolean(DEFAULT_APPS_SCRIPT_URL)}
                className={`${inputCls} text-xs disabled:opacity-60`}
              />

              {DEFAULT_APPS_SCRIPT_URL && (
                <p className="text-xs font-medium text-[#B82E4B]">
                  Connected via build variable <code>VITE_APPS_SCRIPT_URL</code>.
                </p>
              )}

              {connectionFeedback && (
                <p
                  className={`text-xs font-medium ${
                    connectionFeedback.ok ? 'text-[#8E223D]' : 'text-[#B91C1C]'
                  }`}
                >
                  {connectionFeedback.message}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                {!DEFAULT_APPS_SCRIPT_URL && (
                  <button
                    type="submit"
                    disabled={testingConnection}
                    className="rounded-xl bg-[#B82E4B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#98223C] disabled:opacity-60 cursor-pointer"
                  >
                    {testingConnection ? 'Testing...' : 'Test & Connect'}
                  </button>
                )}

                {!DEFAULT_APPS_SCRIPT_URL && connected && (
                  <button
                    type="button"
                    onClick={handleDisconnectScript}
                    className="rounded-xl border border-[#E5B8C4] px-3.5 py-2 text-xs text-[#6B2B3E] hover:border-[#B82E4B] cursor-pointer"
                  >
                    Use Preview Mode
                  </button>
                )}
              </div>
            </form>

            <div className="love-card rounded-3xl p-6">
              <h3 className="font-display text-base font-semibold text-[#431A26]">
                Writing Directly in Google Docs
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#6E4050]">
                Want to write a letter from the Google Docs mobile app? Wrap it in your Doc like
                this:
              </p>
              <pre className="mt-3 overflow-x-auto rounded-xl border border-[#E5BFC9] bg-[#FFF5F7] p-3 text-[11px] leading-relaxed text-[#5C2F3E]">
{`=== LETTER ===
SignOff: Always yours,
SignOffName: Your Girlfriend

Your paragraphs here...
=== END ===`}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
