"use client";

import { IconClose } from "../icons";
import Link from "next/link";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { cx } from "@/lib/files";
import { initialsOf, type SidebarTheme } from "@/store/workspace";
import { DEPARTMENTS, ROLE_LABEL, type AccountRole } from "@/domain/accounts";
import type { PopoversProps } from "./types";
import SignaturePad from "./SignaturePad";
import AccountManager from "./AccountManager";
import OrphanDocs from "./OrphanDocs";

const SETTINGS_TABS = [
  { id: "appearance", label: "Tampilan", description: "Atur tampilan sidebar aplikasi." },
  { id: "account", label: "Akun", description: "Kelola sesi masuk dan akun aplikasi." },
  { id: "data", label: "Data", description: "Cadangkan atau muat isi SOP, serta buka panduan." },
  { id: "shortcuts", label: "Pintasan", description: "Lihat tombol cepat untuk tindakan umum." },
] as const;

type SettingsTab = (typeof SETTINGS_TABS)[number]["id"];

type SettingsProps = Pick<
  PopoversProps,
  "prefs" | "accountName" | "accountEmail" | "accountTitle" | "accountUnit" | "isAdmin" | "onUpdatePrefs" | "onClose" | "onExportJson" | "onImportJson" | "onOpenGuide" | "onLogout" | "onAccountsChanged" | "onUpdateProfile" | "hasSignature" | "onSignatureChanged"
> & { accountOnly?: boolean };

export default function SettingsDialog({
  prefs,
  accountName,
  accountEmail,
  accountTitle,
  accountUnit,
  isAdmin,
  onUpdatePrefs,
  onClose,
  onExportJson,
  onImportJson,
  onOpenGuide,
  onLogout,
  onAccountsChanged,
  onUpdateProfile,
  hasSignature,
  onSignatureChanged,
  accountOnly,
}: SettingsProps) {
  const [tab, setTab] = useState<SettingsTab>(accountOnly ? "account" : "appearance");
  /* tanpa SOP yang terbuka, hanya urusan akun yang relevan */
  const tabs = accountOnly ? SETTINGS_TABS.filter((item) => item.id === "account") : SETTINGS_TABS;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [unit, setUnit] = useState(""); // "" = belum dipilih, "all" = lintas departemen
  const [role, setRole] = useState<AccountRole | "">("");
  const department = DEPARTMENTS.find((d) => d.id === unit);
  const positions: [AccountRole, string][] = department
    ? [["staf", `SPV ${department.name}`], ["kepala-bagian", `Manager ${department.name}`]]
    : unit === "all" ? [["kepala-divisi", "Direktur"]] : [];
  const title = positions.find(([value]) => value === role)?.[1] ?? "";
  const [password, setPassword] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountMessage, setAccountMessage] = useState<string | null>(null);
  const [profileName, setProfileName] = useState(accountName);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [orphanTick, setOrphanTick] = useState(0);
  const profileChanged = profileName.trim() !== accountName;
  const initials = initialsOf(accountName);
  const activeTab = SETTINGS_TABS.find((item) => item.id === tab)!;

  const themes: { id: SidebarTheme; label: string; bg: string; hi: string }[] = [
    { id: "plain", label: "Polos", bg: "#16213e", hi: "#8fb0ff" },
    { id: "space", label: "Luar angkasa", bg: "#0b1022", hi: "#8fb0ff" },
  ];

  const shortcuts: [string, string][] = [
    ["Ciutkan atau lebarkan sidebar", "Ctrl B"],
    ["Urungkan perubahan", "Ctrl Z"],
    ["Ulangi perubahan", "Ctrl Shift Z"],
    ["Cetak atau simpan PDF", "Ctrl P"],
    ["Tutup popup atau dialog", "Esc"],
    ["Simpan nama folder atau draf", "Enter"],
  ];

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const currentIndex = tabs.findIndex((item) => item.id === tab);
    const nextIndex =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? (currentIndex + 1) % tabs.length
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? (currentIndex + tabs.length - 1) % tabs.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? tabs.length - 1
              : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const next = tabs[nextIndex];
    setTab(next.id);
    document.getElementById(`settings-tab-${next.id}`)?.focus();
  };

  const createAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAccountBusy(true);
    setAccountError(null);
    setAccountMessage(null);
    try {
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          title,
          role,
          departmentId: department?.id ?? null,
          password,
        }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
            ? body.error
            : "Akun tidak bisa dibuat.";
        throw new Error(message);
      }
      await onAccountsChanged();
      setName("");
      setEmail("");
      setPassword("");
      setRole("");
      setUnit("");
      setAccountMessage("Akun berhasil dibuat dan siap digunakan.");
    } catch (cause) {
      setAccountError(cause instanceof Error ? cause.message : "Akun tidak bisa dibuat.");
    } finally {
      setAccountBusy(false);
    }
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileBusy(true);
    setProfileError(null);
    setProfileMessage(null);
    try {
      await onUpdateProfile(profileName.trim());
      setProfileMessage("Nama disimpan. SOP yang sudah disahkan tetap memuat nama saat pengesahan.");
    } catch (cause) {
      setProfileError(cause instanceof Error ? cause.message : "Profil tidak bisa disimpan.");
    } finally {
      setProfileBusy(false);
    }
  };

  const logoutFromSettings = async () => {
    setAccountError(null);
    try {
      await onLogout();
    } catch (cause) {
      setAccountError(cause instanceof Error ? cause.message : "Tidak bisa keluar.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan"
      className="pop-card settings-dialog"
      style={{
        left: "50%",
        top: "50%",
        transform: "translate(-50%, -50%)",
        width: "min(680px, calc(100vw - 24px))",
        height: "min(500px, calc(100vh - 24px))",
      }}
    >
      <div className="flex shrink-0 flex-col gap-1 bg-[#f1f4f9] p-3 sm:w-44 sm:gap-0.5 sm:px-2 sm:py-3">
        <b className="px-2 pb-1 text-base sm:px-3 sm:pb-2.5 sm:pt-1">Pengaturan</b>
        <div role="tablist" aria-label="Bagian pengaturan" className="flex gap-1 overflow-x-auto sm:flex-col">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              id={`settings-tab-${item.id}`}
              role="tab"
              aria-selected={tab === item.id}
              aria-controls="settings-panel"
              tabIndex={tab === item.id ? 0 : -1}
              className={cx("pop-row min-h-9 w-auto whitespace-nowrap sm:min-h-10 sm:w-full sm:whitespace-normal", tab === item.id && "on")}
              onClick={() => setTab(item.id)}
              onKeyDown={onTabKeyDown}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div
        id="settings-panel"
        role="tabpanel"
        aria-labelledby={`settings-tab-${tab}`}
        tabIndex={0}
        className="relative min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-6"
      >
        <button
          type="button"
          className="btn btn-icon absolute right-3 top-3"
          aria-label="Tutup"
          onClick={onClose}
        >
          <IconClose />
        </button>

        <div className="mb-5 pr-9">
          <h2 className="text-xl font-semibold">{activeTab.label}</h2>
          <p className="mt-1 text-sm text-muted">{activeTab.description}</p>
        </div>

        {tab === "appearance" && (
          <div>
            <h3 className="text-sm font-semibold">Tema sidebar</h3>
            <p className="mb-3 mt-1 text-xs text-muted">
              Tema hanya mengubah warna dan hiasan panel navigasi, bukan tampilan dokumen yang dicetak.
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {themes.map((t) => {
                const active = prefs.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={cx("pop-tl", active && "on")}
                    aria-pressed={active}
                    onClick={() => onUpdatePrefs({ theme: t.id })}
                  >
                    <span className="pop-pv" style={{ background: t.bg }}>
                      <i style={{ background: t.hi }} />
                      <i style={{ background: t.hi, opacity: 0.5, width: "50%" }} />
                    </span>
                    <span className="text-xs">
                      <b>{t.label}</b>
                      <span className="block text-muted">
                        {t.id === "plain" ? "Warna sederhana tanpa hiasan." : "Warna gelap dengan latar bintang."}
                      </span>
                      {active && <span className="block font-semibold text-action">Tema aktif</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === "account" && (
          <div className="grid gap-5">
            <div className="flex items-center gap-3">
              <span
                className="sb-av"
                style={{ width: 44, height: 44, fontSize: 14, background: "#8fb0ff", color: "#16213e" }}
              >
                {initials}
              </span>
              <div>
                <b className="text-sm">{accountName}</b>
                <div className="text-xs text-muted">{accountEmail}</div>
                <div className="text-xs text-muted">{accountUnit}</div>
              </div>
            </div>
            <section className="border-t border-line pt-4">
              <h3 className="text-sm font-semibold">Profil saya</h3>
              <p className="mb-3 mt-1 text-xs text-muted">
                Nama tampil di dokumen dan lembar pengesahan yang Anda susun setelahnya. Jabatan hanya bisa diubah admin.
              </p>
              <form className="grid gap-3" onSubmit={saveProfile}>
                <label className="grid gap-1 text-xs font-medium">
                  Nama
                  <input className="field" required minLength={2} maxLength={120} value={profileName} onChange={(event) => setProfileName(event.target.value)} />
                </label>
                <div className="grid gap-1 text-xs font-medium">
                  Jabatan
                  <p className="text-sm font-normal">{accountTitle}</p>
                </div>
                <button type="submit" className="btn btn-primary w-fit" disabled={profileBusy || !profileChanged}>
                  {profileBusy ? "Menyimpan…" : "Simpan nama"}
                </button>
              </form>
              {profileError && <p role="alert" className="mt-3 text-sm text-danger">{profileError}</p>}
              {profileMessage && <p role="status" className="mt-3 text-sm text-ok">{profileMessage}</p>}
            </section>
            <SignaturePad hasSignature={hasSignature} onChanged={onSignatureChanged} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn" onClick={logoutFromSettings}>Keluar dari akun</button>
              <Link href="/masuk" className="btn">Halaman masuk</Link>
            </div>
            {isAdmin && (
              <section className="rounded-lg border border-line bg-surface p-3 text-xs">
                <h3 className="text-sm font-semibold">Hak admin</h3>
                <p className="mt-1"><b>Bisa:</b> membuat akun, mengubah jabatan, mengatur kata sandi sementara, menonaktifkan akun, mengalihkan SOP milik akun nonaktif, membaca semua SOP (tanpa menyunting), dan memakai Pemeriksaan kemiripan.</p>
                <p className="mt-1"><b>Tidak bisa:</b> membuat atau menghapus SOP, serta memeriksa atau mengesahkan SOP. Pengesah harus akun Direktur non-admin.</p>
              </section>
            )}
            {isAdmin && <AccountManager onChanged={async () => { await onAccountsChanged(); setOrphanTick((tick) => tick + 1); }} />}
            {isAdmin && <OrphanDocs reloadKey={orphanTick} />}
            {isAdmin && (
              <section className="border-t border-line pt-4">
                <h3 className="text-sm font-semibold">Buat akun pengguna</h3>
                <p className="mb-3 mt-1 text-xs text-muted">
                  Akun hanya dapat dibuat oleh admin. Gunakan kata sandi sementara minimal 12 karakter dan bagikan dengan aman.
                </p>
                <form className="grid gap-3" onSubmit={createAccount}>
                  <label className="grid gap-1 text-xs font-medium">
                    Nama
                    <input className="field" required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    Email
                    <input className="field" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    Departemen
                    <select className="field" required value={unit} onChange={(event) => { setUnit(event.target.value); setRole(""); }}>
                      <option value="" disabled>Pilih departemen</option>
                      {DEPARTMENTS.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                      <option value="all">Lintas departemen</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    Jabatan
                    <select className="field" required disabled={!unit} value={role} onChange={(event) => setRole(event.target.value as AccountRole)}>
                      <option value="" disabled>{unit ? "Pilih jabatan" : "Pilih departemen dulu"}</option>
                      {positions.map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  </label>
                  {role && <p className="text-xs text-muted">Peran dalam alur SOP: <b>{ROLE_LABEL[role]}</b></p>}
                  <label className="grid gap-1 text-xs font-medium">
                    Kata sandi sementara
                    <input
                      className="field"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={12}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                  </label>
                  <button type="submit" className="btn btn-primary w-fit" disabled={accountBusy}>
                    {accountBusy ? "Membuat akun…" : "Buat akun"}
                  </button>
                </form>
                {accountError && <p role="alert" className="mt-3 text-sm text-danger">{accountError}</p>}
                {accountMessage && <p role="status" className="mt-3 text-sm text-ok">{accountMessage}</p>}
              </section>
            )}
          </div>
        )}

        {tab === "data" && (
          <div className="grid gap-3">
            <div>
              <h3 className="text-sm font-semibold">Cadangan SOP</h3>
              <p className="mt-1 text-xs text-muted">
                Data disimpan di database. Ekspor mengunduh SOP yang sedang dibuka sebagai berkas JSON; impor mengganti isi draf aktif.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn" onClick={onExportJson}>Ekspor SOP ini (JSON)</button>
              <button type="button" className="btn" onClick={onImportJson}>Impor ke draf ini</button>
            </div>
            <p className="rounded-lg border border-line bg-surface p-3 text-xs text-muted">
              Impor mempertahankan nomor dokumen, versi, status, dan persetujuan pada SOP yang sedang dibuka. Untuk menjaga isi draf lama, duplikatkan draf terlebih dahulu.
            </p>
            <div className="mt-2 border-t border-line pt-4">
              <h3 className="text-sm font-semibold">Panduan penggunaan</h3>
              <p className="mb-2 mt-1 text-xs text-muted">Buka kembali petunjuk singkat tentang menyusun dan mencetak SOP.</p>
              <button type="button" className="btn" onClick={onOpenGuide}>Buka panduan</button>
            </div>
          </div>
        )}

        {tab === "shortcuts" && (
          <div>
            <p className="mb-3 text-xs text-muted">Gunakan pintasan ini saat fokus tidak sedang berada di kolom isian.</p>
            {shortcuts.map(([label, keys]) => (
              <div key={label} className="pop-row min-h-10 cursor-default justify-between hover:bg-transparent">
                <span className="min-w-0">{label}</span>
                <span className="pop-m shrink-0">
                  <kbd className="rounded bg-[#eef1f6] px-2 py-0.5 font-sans text-xs text-ink">
                    {keys}
                  </kbd>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
