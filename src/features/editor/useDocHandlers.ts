"use client";

import { useCallback, type MutableRefObject } from "react";
import { accountById, type Account } from "@/domain/accounts";
import { uid, type Sop } from "@/domain/sop";
import { downloadSopJson, readSopFile } from "@/lib/files";
import * as act from "@/store/docActions";
import { dataAccess } from "@/store/dataAccess";
import { useSopStore } from "@/store/sopStore";
import {
  addNewDoc,
  createBlankSop,
  initialsOf,
  logDoc,
  nowTime,
  type DocRecord,
  type ShareRole,
  type WorkspaceState,
} from "@/store/workspace";

export type Notice = { kind: "ok" | "error"; text: string } | null;

interface Deps {
  id: string;
  account: Account | null;
  workspaceRef: MutableRefObject<WorkspaceState>;
  commit: (updater: (ws: WorkspaceState) => WorkspaceState) => void;
  replaceSop: (sop: Sop) => void;
  runApproval: (action: "submit" | "withdraw" | "approve" | "reject", reason?: string) => Promise<string | null>;
  setNotice: (n: Notice) => void;
  closeOverlay: () => void;
  openSop: (id: string) => void;
  onVersionCreated: () => void;
  onVersionLocked: () => void;
}

/** Penghubung layar → fungsi aksi murni di store/docActions: ambil keadaan terbaru, jalankan, terapkan hasil atau tampilkan penolakan. */
export function useDocHandlers(d: Deps) {
  const { id, account, workspaceRef, commit, replaceSop, setNotice, closeOverlay } = d;

  const ctx = useCallback((): act.Ctx | null => {
    const sop = useSopStore.getState().sop;
    return account && sop ? { ws: workspaceRef.current, sop, actor: account } : null;
  }, [account, workspaceRef]);

  const run = useCallback(
    (res: act.Result): boolean => {
      if (!res.ok) {
        setNotice({ kind: "error", text: res.error });
        return false;
      }
      commit(() => res.workspace);
      if (res.sop) replaceSop(res.sop);
      if (res.notice) setNotice({ kind: "ok", text: res.notice });
      return true;
    },
    [commit, replaceSop, setNotice],
  );

  const withCtx = useCallback((fn: (c: act.Ctx) => act.Result) => {
    const c = ctx();
    return c ? run(fn(c)) : false;
  }, [ctx, run]);

  const approval = async (action: "submit" | "withdraw" | "approve" | "reject", reason?: string) => {
    try {
      const text = await d.runApproval(action, reason);
      if (text) setNotice({ kind: "ok", text });
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Aksi persetujuan gagal." });
    }
  };

  const mutateDoc = useCallback(
    (fn: (doc: DocRecord) => DocRecord) => commit((ws) => (ws.docs[id] ? { ...ws, docs: { ...ws.docs, [id]: fn(ws.docs[id]) } } : ws)),
    [commit, id],
  );

  const initials = account ? initialsOf(account.name) : "";
  const author = account?.name ?? "";

  return {
    submit: () => void approval("submit"),
    withdraw: () => void approval("withdraw"),
    decide: (decision: "approve" | "reject", reason: string) => void approval(decision, reason),
    createVersion: (version: string, description: string, sections?: string) => {
      if (withCtx((c) => act.createVersion(c, version, description, sections))) d.onVersionCreated();
    },
    restoreVersion: (versionId: string) => {
      if (withCtx((c) => act.restoreVersion(c, versionId))) closeOverlay();
    },
    lockVersion: (version: string, note: string) => {
      if (withCtx((c) => act.lockVersion(c, version, note))) {
        closeOverlay();
        d.onVersionLocked();
      }
    },
    selectDraft: (draftId: string) => {
      if (withCtx((c) => act.selectDraft(c, draftId))) closeOverlay();
    },
    createDraft: () => withCtx((c) => act.createDraft(c)),
    renameDraft: (draftId: string, name: string) => withCtx((c) => act.renameDraft(c, draftId, name)),
    duplicateDraft: (draftId: string) => withCtx((c) => act.duplicateDraft(c, draftId)),
    deleteDraft: (draftId: string) => withCtx((c) => act.deleteDraft(c, draftId)),

    importFile: async (file: File) => {
      const parsed = await readSopFile(file);
      if (!parsed.ok) return setNotice({ kind: "error", text: parsed.error });
      withCtx((c) => act.importSop(c, parsed.sop));
    },
    exportJson: () => {
      const sop = useSopStore.getState().sop;
      if (!sop || !account) return;
      closeOverlay();
      commit((ws) => logDoc(ws, id, account, "exported", `SOP v${sop.meta.version || "1.0"} diekspor sebagai JSON`));
      downloadSopJson(sop);
    },
    logPrint: () => {
      const sop = useSopStore.getState().sop;
      if (!account) return;
      commit((ws) => logDoc(ws, id, account, "printed", `SOP v${sop?.meta.version || "1.0"} dicetak`));
    },

    addShare: (accountId: string, role: Exclude<ShareRole, "Pemilik">) => {
      const target = accountById(accountId);
      if (!account || !target) return;
      run(act.addShare({ ws: workspaceRef.current, docId: id, actor: account }, target, role));
    },
    changeShareRole: (shareId: string, role: Exclude<ShareRole, "Pemilik">) => {
      if (account) run(act.changeShareRole({ ws: workspaceRef.current, docId: id, actor: account }, shareId, role));
    },
    removeShare: (shareId: string) => {
      if (account) run(act.removeShare({ ws: workspaceRef.current, docId: id, actor: account }, shareId));
    },

    addComment: (target: string, text: string) =>
      mutateDoc((doc) => ({
        ...doc,
        comments: [{ id: uid("cm"), initials, author, target, text, date: `Hari ini · ${nowTime()}`, replies: [] }, ...doc.comments],
        history: [{ id: uid("hx"), date: "Hari ini", initials, text: `${author} mengomentari ${target}`, time: nowTime() }, ...doc.history],
      })),
    replyComment: (commentId: string, text: string) =>
      mutateDoc((doc) => ({
        ...doc,
        comments: doc.comments.map((c) =>
          c.id === commentId ? { ...c, replies: [...c.replies, { id: uid("rp"), initials, author, text, time: nowTime() }] } : c,
        ),
      })),

    createSop: async (folderId: string | null) => {
      if (!account) return;
      const created = addNewDoc(workspaceRef.current, createBlankSop(), account, folderId);
      workspaceRef.current = created.workspace;
      commit(() => created.workspace);
      await dataAccess.saveSop(created.sop);
      await dataAccess.saveWorkspace(created.workspace);
      d.openSop(created.sop.id);
    },
    createFolder: (parentId: string | null, name: string): boolean => {
      const exists = workspaceRef.current.folders.some((f) => f.parentId === parentId && f.name.toLowerCase() === name.toLowerCase());
      if (exists) return false;
      commit((ws) => ({ ...ws, folders: [...ws.folders, { id: uid("fld"), name, parentId }] }));
      return true;
    },
  };
}
