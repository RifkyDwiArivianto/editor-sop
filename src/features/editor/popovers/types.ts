import type { RefObject } from "react";
import type { DocRecord, ShareRole, UiPrefs, WorkspaceState } from "@/store/workspace";

export type ActiveOverlay = null | "files" | "drafts" | "lockVersion" | "share" | "settings";

export interface PopoversProps {
  overlay: ActiveOverlay;
  onClose: () => void;
  collapsed: boolean;
  filesAnchorRef?: RefObject<HTMLElement | null>;
  workspace: WorkspaceState;
  currentSopId: string;
  currentSopTitle: string;
  accountName: string;
  accountEmail: string;
  accountTitle: string;
  accountId: string;
  accountUnit: string;
  isAdmin: boolean;
  canCreate: boolean;
  readOnly?: boolean;
  doc: DocRecord | null;
  prefs: UiPrefs;
  onUpdatePrefs: (patch: Partial<UiPrefs>) => void;
  onOpenSop: (id: string) => void;
  onCreateSop: (folderId: string | null) => void;
  onCreateFolder: (parentId: string | null, name: string) => boolean;
  onExportJson: () => void;
  onImportJson: () => void;
  onOpenGuide: () => void;
  onLogout: () => void;
  onAccountsChanged: () => Promise<void>;
  onUpdateProfile: (name: string) => Promise<void>;
  hasSignature: boolean;
  onSignatureChanged: (has: boolean) => void;
  onSelectDraft: (draftId: string) => void;
  onCreateDraft: () => void;
  onRenameDraft: (draftId: string, name: string) => void;
  onDuplicateDraft: (draftId: string) => void;
  onDeleteDraft: (draftId: string) => void;
  onRestoreVersion: (versionId: string) => void;
  onOpenLockDialog: () => void;
  onLockVersion: (version: string, note: string) => void;
  onAddShare: (accountId: string, role: Exclude<ShareRole, "Pemilik">) => void;
  onChangeShareRole: (shareId: string, role: Exclude<ShareRole, "Pemilik">) => void;
  onRemoveShare: (shareId: string) => void;
}
