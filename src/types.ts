export type LetterKind = 'letter' | 'open_when';

export interface Letter {
  id: string;
  title: string;
  body: string;
  signOff: string;
  signOffName?: string;
  kind: LetterKind;
  openWhenPrompt: string | null;
  isSealed: boolean;
  isRead: boolean;
  readAt: string | null;
  isFavorited: boolean;
  imageUrl: string | null;
  createdAt: string;
}

export interface Memory {
  id: string;
  title: string;
  caption: string;
  memoryDate: string;
  imageUrl: string;
  createdAt: string;
}

export interface AuthStatus {
  unlocked: boolean;
  isWriter: boolean;
  sharedCustomized: boolean;
  writerCustomized: boolean;
  senderName: string;
  boyfriendName: string;
  connectedToGoogleDoc: boolean;
}

export interface EmailDeliveryResult {
  sent: boolean;
  detail: string;
}

export interface SettingsSummary {
  senderName: string;
  boyfriendName: string;
  boyfriendEmail: string;
  sharedCustomized: boolean;
  writerCustomized: boolean;
  docId?: string;
}
