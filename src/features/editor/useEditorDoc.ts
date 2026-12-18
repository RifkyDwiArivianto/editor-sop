"use client";

import { canCreateSop } from "@/domain/accounts";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Account } from "@/domain/accounts";
import { describeChanges, makeAudit, appendAudit } from "@/domain/audit";
import { createEmptySop, type Sop } from "@/domain/sop";
import { accessOf, publishedSopOf } from "@/store/access";
import { dataAccess, onSaveError, onServerAdjusted, SessionExpiredError, type ApprovalRequest } from "@/store/dataAccess";
import { useSopStore } from "@/store/sopStore";
import { DEFAULT_UI_PREFS, emptyWorkspace, ensureDocInWorkspace, type UiPrefs, type WorkspaceState } from "@/store/workspace";

/**
 * Memuat SOP + workspace untuk satu akun, menyimpan otomatis (ditunda 500 ms), dan menyediakan satu pintu
 * untuk mengubah workspace (`commit`) atau mengganti SOP terbuka tanpa dicatat sebagai suntingan (`replaceSop`).
 * Workspace di sini selalu utuh (semua dokumen); penyaringan per akun dilakukan saat ditampilkan.
 */
export function useEditorDoc(id: string, account: Account | null, sessionReady: boolean) {
  const router = useRouter();
  const [workspace, setWorkspace] = useState<WorkspaceState>(emptyWorkspace);
  const [prefs, setPrefs] = useState<UiPrefs>(DEFAULT_UI_PREFS);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  useEffect(() => onSaveError(setSaveError), []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (useSopStore.getState().status === "menyimpan") e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  const workspaceRef = useRef(workspace);
  const accountRef = useRef(account);
  accountRef.current = account;
  const suppressAudit = useRef(false);
  /** akses baca saja (departemen/supervisor): tidak boleh menyimpan apa pun ke dokumen */
  const viewOnlyRef = useRef(false);
  /** selama aksi persetujuan berjalan, simpan otomatis ditahan agar keadaan lama tidak menimpa hasil server */
  const approvingRef = useRef(false);

  const commit = useCallback((updater: (ws: WorkspaceState) => WorkspaceState) => {
    if (approvingRef.current) return;
    const next = updater(workspaceRef.current);
    if (next === workspaceRef.current) return;
    workspaceRef.current = next;
    setWorkspace(next);
    dataAccess.saveWorkspace(next).catch(() => useSopStore.getState().setStatus("gagal"));
  }, []);

  /** Mengganti SOP terbuka (pindah draf, hasil aksi). Tidak dicatat sebagai suntingan bidang dan menghapus riwayat urungkan. */
  const replaceSop = useCallback((sop: Sop) => {
    suppressAudit.current = true;
    useSopStore.getState().setSop(sop);
    useSopStore.temporal.getState().clear();
    dataAccess.saveSop(sop).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!sessionReady) return;
    if (!account) {
      router.replace("/masuk");
      return;
    }
    let cancelled = false;
    useSopStore.getState().setStatus("memuat");
    (async () => {
      try {
        const [res, storedPrefs] = await Promise.all([dataAccess.loadSop(id), dataAccess.loadUiPrefs()]);
        const loadedWs = await dataAccess.loadWorkspace(account);
        if (cancelled) return;
        if (res && !res.ok && !loadedWs.docs[id]) return setLoadError(res.error);
        /* id yang belum terdaftar dan belum pernah dibuat lewat "SOP baru", template, atau impor = alamat salah */
        if (!res && !loadedWs.docs[id]) return setLoadError("SOP dengan alamat ini tidak ditemukan. Periksa alamatnya atau buka lewat daftar Semua SOP.");
        const existing = loadedWs.docs[id];
        const access = existing ? accessOf(existing, account) : null;
        if (existing && !access) {
          setLoadError("Akun ini tidak memiliki akses ke SOP tersebut.");
          return;
        }
        if (!existing && !canCreateSop(account)) {
          setLoadError("Direktur dan admin tidak membuat SOP.");
          return;
        }
        const activeSop = existing?.drafts.find((d) => d.id === existing.activeDraftId)?.sop;
        viewOnlyRef.current = !!access && access.level !== "explicit";
        if (existing && access && viewOnlyRef.current) {
          /* pembaca departemen melihat versi terbit; supervisor melihat keadaan terkini. Tidak ada yang disimpan. */
          const shown = access.level === "published" ? publishedSopOf(existing) : (activeSop ?? (res?.ok ? res.sop : undefined));
          if (!shown) {
            setLoadError("SOP ini belum memiliki versi terbit yang bisa dibaca.");
            return;
          }
          setPrefs(storedPrefs);
          workspaceRef.current = loadedWs;
          setWorkspace(loadedWs);
          suppressAudit.current = true;
          useSopStore.getState().setSop(shown);
          useSopStore.temporal.getState().clear();
          useSopStore.getState().setStatus("tersimpan");
          return;
        }
        const loadedSop = activeSop ?? (res?.ok ? res.sop : createEmptySop(id));
        const ensured = ensureDocInWorkspace(loadedWs, loadedSop, account);
        setPrefs(storedPrefs);
        workspaceRef.current = ensured.workspace;
        setWorkspace(ensured.workspace);
        if (ensured.changed) await dataAccess.saveWorkspace(ensured.workspace);
        await dataAccess.setLastSopId(account.id, id);
        suppressAudit.current = true;
        useSopStore.getState().setSop(ensured.sop);
        useSopStore.temporal.getState().clear();
        if (!res || ensured.sop !== loadedSop) await dataAccess.saveSop(ensured.sop);
        useSopStore.getState().setStatus("tersimpan");
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Data tidak bisa dimuat. Muat ulang halaman.");
      }
    })();
    return () => {
      cancelled = true;
      useSopStore.getState().setSop(null);
    };
  }, [account, id, router, sessionReady]);

  /* simpan otomatis (500 ms) dan catat jejak audit terkelompok: satu entri per bidang setelah pengguna berhenti mengetik (4 dtk) */
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let auditTimer: ReturnType<typeof setTimeout> | undefined;
    let dirty = false;
    let last = useSopStore.getState().sop;
    /** keadaan SOP saat entri audit terakhir ditulis; selisih dihitung dari sini, bukan per ketikan */
    let auditBase = last;
    let committed: string[] = [];
    let current: string[] = [];
    const flush = (takeLog: boolean, closing?: Sop) => {
      const pending = committed.length + current.length > 0;
      if (!dirty && !(takeLog && pending)) return;
      if (approvingRef.current) {
        if (!closing) setTimeout(() => flush(takeLog), 300);
        return;
      }
      dirty = false;
      const acc = accountRef.current;
      const s = closing ?? useSopStore.getState().sop; // keadaan terbaru, bukan salinan lama (hindari menimpa hasil aksi); saat SOP ditutup: SOP yang ditutup
      let logged: string[] = [];
      if (takeLog) {
        logged = [...committed, ...current];
        committed = [];
        current = [];
        auditBase = s;
      }
      if (!s || !acc) return;
      dataAccess
        .saveSop(s)
        .then(async () => {
          const ensured = ensureDocInWorkspace(workspaceRef.current, s, acc);
          let next = ensured.workspace;
          if (logged.length > 0) {
            const target = { docId: s.id, number: ensured.doc.number };
            next = { ...next, audit: appendAudit(next.audit, ...logged.map((d) => makeAudit("field-changed", acc, target, d))) };
          }
          if (next !== workspaceRef.current) {
            workspaceRef.current = next;
            setWorkspace(next);
          }
          await dataAccess.saveWorkspace(workspaceRef.current);
          const open = useSopStore.getState().sop;
          if (!closing && ensured.sop !== s) replaceSop(ensured.sop); // nomor dikembalikan ke nomor dokumen
          if (open) useSopStore.getState().setStatus("tersimpan"); // SOP lain sedang dimuat: jangan timpa status "memuat"
        })
        .catch(() => useSopStore.getState().setStatus("gagal"));
    };
    const unsub = useSopStore.subscribe((state) => {
      const s = state.sop;
      if (s === last) return;
      const prev = last;
      last = s;
      if (!s) {
        /* SOP ditutup (pindah SOP atau keluar): simpan dulu yang belum tersimpan, jangan menunggu penundaan */
        clearTimeout(timer);
        clearTimeout(auditTimer);
        if (prev && !viewOnlyRef.current && (dirty || committed.length + current.length > 0)) flush(true, prev);
        dirty = false;
        committed = [];
        current = [];
        suppressAudit.current = false;
        auditBase = null;
        return;
      }
      if (auditBase === null) {
        /* SOP baru dibuka: ini keadaan awal, bukan suntingan. Tanda "abaikan" tidak boleh tersisa untuk suntingan pertama. */
        auditBase = s;
        suppressAudit.current = false;
        return;
      }
      if (viewOnlyRef.current) return; // pembaca tidak menyimpan apa pun
      if (suppressAudit.current) {
        suppressAudit.current = false;
        committed = [...committed, ...current];
        current = [];
        auditBase = s;
      } else {
        current = describeChanges(auditBase, s);
      }
      dirty = true;
      useSopStore.getState().setStatus("menyimpan");
      clearTimeout(timer);
      timer = setTimeout(() => flush(false), 500);
      clearTimeout(auditTimer);
      auditTimer = setTimeout(() => flush(true), 4000);
    });
    return () => {
      unsub();
      clearTimeout(timer);
      clearTimeout(auditTimer);
      flush(true);
    };
  }, [replaceSop]);

  /* Tarik perubahan dari orang lain tiap 15 detik dan saat tab kembali aktif, supaya penolakan atau persetujuan pemeriksa
     langsung terlihat di penyusun tanpa muat ulang. Dilewati saat ada suntingan yang belum tersimpan atau aksi persetujuan berjalan. */
  useEffect(() => {
    if (!sessionReady || !account) return;
    let busy = false;
    const idle = () => {
      const state = useSopStore.getState();
      /* "gagal" ikut dihitung: penarikan digabung tiga arah dengan suntingan lokal, jadi aman, dan tanpa ini satu simpan gagal menghentikan pembaruan selamanya */
      return !!state.sop && (state.status === "tersimpan" || state.status === "gagal") && !approvingRef.current;
    };
    const pull = async () => {
      if (busy || document.hidden || !idle()) return;
      busy = true;
      try {
        const sent = workspaceRef.current;
        const merged = await dataAccess.pullRemote(sent, () => idle() && workspaceRef.current === sent);
        if (!merged) return;
        workspaceRef.current = merged;
        setWorkspace(merged);
        const open = useSopStore.getState().sop;
        const doc = open ? merged.docs[open.id] : undefined;
        const next = doc?.drafts.find((d) => d.id === doc.activeDraftId)?.sop;
        if (open && next && JSON.stringify(next) !== JSON.stringify(open)) replaceSop(next);
      } catch (error) {
        /* sesi habis dan tidak ada suntingan tertunda: ke layar masuk. Selain itu (jaringan putus sesaat, konflik): coba lagi pada putaran berikutnya */
        if (error instanceof SessionExpiredError && useSopStore.getState().status === "tersimpan") router.replace("/masuk");
      } finally {
        busy = false;
      }
    };
    const timer = window.setInterval(pull, 15000);
    /* server memberi nomor SOP yang berbeda dari usulan: tarik segera (setelah status simpan kembali "tersimpan") */
    const stopAdjusted = onServerAdjusted(() => void window.setTimeout(pull, 400));
    const onVisible = () => void pull();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(timer);
      stopAdjusted();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [account, sessionReady, replaceSop, router]);

  /** Aksi persetujuan dijalankan server; hasilnya diambil utuh. null = masih ada aksi yang berjalan. */
  const runApproval = useCallback(
    async (action: ApprovalRequest["action"], reason = ""): Promise<string | null> => {
      const sop = useSopStore.getState().sop;
      const acc = accountRef.current;
      if (!sop || !acc || approvingRef.current) return null;
      const local = ensureDocInWorkspace(workspaceRef.current, sop, acc).workspace;
      approvingRef.current = true;
      try {
        const res = await dataAccess.runApproval(local, { docId: sop.id, action, reason, seenSubmittedAt: sop.approval.submittedAt ?? null });
        workspaceRef.current = res.workspace;
        setWorkspace(res.workspace);
        const doc = res.workspace.docs[sop.id];
        const next = doc?.drafts.find((d) => d.id === doc.activeDraftId)?.sop;
        if (next && useSopStore.getState().sop?.id === next.id) replaceSop(next);
        return res.notice;
      } finally {
        approvingRef.current = false;
      }
    },
    [replaceSop],
  );

  const updatePrefs = useCallback((patch: Partial<UiPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      dataAccess.saveUiPrefs(next).catch(() => undefined);
      return next;
    });
  }, []);

  return { workspace, workspaceRef, commit, replaceSop, runApproval, prefs, updatePrefs, loadError, saveError };
}
