"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/store/useSession";

export default function LoginScreen() {
  const router = useRouter();
  const { ready, account, error: sessionError, login, logout } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      router.replace("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tidak bisa masuk.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    try {
      await logout();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tidak bisa keluar.");
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 p-6">
      <header>
        <h1 className="serif text-3xl font-semibold">Masuk ke Editor SOP</h1>
        <p className="mt-2 text-muted">Gunakan akun yang dibuat oleh administrator.</p>
      </header>

      <p role="note" className="rounded-lg bg-decision-soft px-3 py-2 text-sm text-decision">
        Aplikasi ini terhubung ke server lokal. Akun dan kata sandi disimpan di database MySQL, bukan di browser.
      </p>

      {account ? (
        <section className="grid gap-3 rounded-lg border border-line bg-surface p-4" aria-label="Sesi aktif">
          <p>
            Anda sudah masuk sebagai <b>{account.name}</b> ({account.email}).
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/" className="btn btn-primary">Lanjutkan ke aplikasi</Link>
            <button type="button" className="btn" onClick={signOut}>Keluar</button>
          </div>
        </section>
      ) : (
        <form className="grid gap-4" onSubmit={submit}>
          <div>
            <label htmlFor="login-email" className="label">Email</label>
            <input
              id="login-email"
              className="field"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="login-password" className="label">Kata sandi</label>
            <input
              id="login-password"
              className="field"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary min-h-11" disabled={!ready || busy}>
            {busy ? "Memeriksa akun…" : "Masuk"}
          </button>
        </form>
      )}

      {(error || sessionError) && (
        <p role="alert" className="rounded-lg bg-danger-soft p-3 text-danger">
          {error ?? sessionError}
        </p>
      )}
    </main>
  );
}
