"use client";

import { useState, type FormEvent } from "react";
import { accountUnitName, allAccounts, type Account } from "@/domain/accounts";

async function errorOf(response: Response, fallback: string): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  return typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : fallback;
}

type Message = { text: string; ok: boolean } | null;

async function patch(id: string, body: Record<string, unknown>, fallback: string): Promise<void> {
  const response = await fetch(`/api/accounts/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await errorOf(response, fallback));
}

function Row({ account, onChanged }: { account: Account; onChanged: () => Promise<void> }) {
  const [saved, setSaved] = useState(account.title);
  const [title, setTitle] = useState(account.title);
  const [password, setPassword] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  const run = async (job: () => Promise<string>, fallback: string) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ text: await job(), ok: true });
    } catch (cause) {
      setMessage({ text: cause instanceof Error ? cause.message : fallback, ok: false });
    } finally {
      setBusy(false);
    }
  };

  const saveTitle = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await patch(account.id, { title }, "Jabatan tidak bisa disimpan.");
      setSaved(title.trim());
      setTitle(title.trim());
      await onChanged();
      return "Jabatan tersimpan.";
    }, "Jabatan tidak bisa disimpan.");
  };
  const resetPassword = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await patch(account.id, { password }, "Kata sandi tidak bisa diubah.");
      setPassword("");
      return "Kata sandi sementara disimpan. Sesi lama akun ini batal; sampaikan kata sandi barunya dengan aman.";
    }, "Kata sandi tidak bisa diubah.");
  };
  const deactivate = () =>
    void run(async () => {
      await patch(account.id, { active: false }, "Akun tidak bisa dinonaktifkan.");
      setGone(true);
      await onChanged();
      return "Akun dinonaktifkan.";
    }, "Akun tidak bisa dinonaktifkan.");

  if (gone) return null;
  return (
    <li className="grid gap-2 rounded-md border border-line p-2">
      <div className="text-xs">
        <b>{account.name}</b> <span className="text-muted">· {account.email} · {accountUnitName(account)}</span>
      </div>
      <form className="flex gap-2" onSubmit={saveTitle}>
        <input className="field min-w-0 flex-1" aria-label={`Jabatan ${account.name}`} required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} />
        <button type="submit" className="btn" disabled={busy || title.trim() === saved}>Simpan jabatan</button>
      </form>
      <form className="flex gap-2" onSubmit={resetPassword}>
        <input className="field min-w-0 flex-1" type="password" autoComplete="new-password" aria-label={`Kata sandi sementara baru untuk ${account.name}`} placeholder="Kata sandi sementara baru (min. 12 karakter)" minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} />
        <button type="submit" className="btn" disabled={busy || password.length < 12}>Atur kata sandi</button>
      </form>
      {!account.isAdmin && (confirming ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span>Nonaktifkan {account.name}? Akun tidak bisa masuk lagi. SOP milik akun ini akan muncul di &ldquo;SOP tanpa pemilik&rdquo; untuk dialihkan ke akun lain. SOP yang sedang menunggu keputusan akun ini perlu ditolak atau diputuskan dulu.</span>
          <button type="button" className="btn btn-danger" disabled={busy} onClick={deactivate}>Ya, nonaktifkan</button>
          <button type="button" className="btn" disabled={busy} onClick={() => setConfirming(false)}>Batal</button>
        </div>
      ) : (
        <button type="button" className="btn btn-danger w-fit" disabled={busy} onClick={() => setConfirming(true)}>Nonaktifkan akun</button>
      ))}
      {message && <p role={message.ok ? "status" : "alert"} className={`text-xs ${message.ok ? "text-ok" : "text-danger"}`}>{message.text}</p>}
    </li>
  );
}

/** Admin mengelola akun yang sudah ada: jabatan, kata sandi sementara, nonaktifkan. Peran dan departemen tidak diubah di sini. */
export default function AccountManager({ onChanged }: { onChanged: () => Promise<void> }) {
  return (
    <section className="border-t border-line pt-4">
      <h3 className="text-sm font-semibold">Kelola akun</h3>
      <p className="mb-3 mt-1 text-xs text-muted">
        Jabatan tampil di dokumen dan lembar pengesahan baru; SOP yang sudah disahkan tetap memuat jabatan saat pengesahan. Akun yang dinonaktifkan tidak muncul lagi di daftar ini dan tidak bisa diaktifkan kembali dari aplikasi.
      </p>
      <ul className="grid gap-2">
        {allAccounts().map((account) => <Row key={account.id} account={account} onChanged={onChanged} />)}
      </ul>
    </section>
  );
}
