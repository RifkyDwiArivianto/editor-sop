"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { accountUnitName, type Account } from "@/domain/accounts";
import SettingsDialog from "@/features/editor/popovers/SettingsDialog";
import { useSession } from "@/store/useSession";
import { DEFAULT_UI_PREFS } from "@/store/workspace";

const noop = () => undefined;

/** Halaman awal Direktur/admin saat belum ada SOP yang bisa dibuka (mereka tidak membuat SOP). */
export default function NoSopScreen({ account }: { account: Account }) {
  const router = useRouter();
  const { logout, refreshAccounts, updateProfile, markSignature } = useSession();
  const [open, setOpen] = useState(false);
  const leave = async () => {
    await logout();
    router.replace("/masuk");
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="serif text-2xl font-semibold">Belum ada SOP untuk dibuka</h1>
      <p className="text-muted">
        {account.isAdmin
          ? "Buat akun SPV, Manager, dan Direktur. SOP muncul di sini setelah SPV atau Manager menyusunnya."
          : "SOP muncul di sini setelah diajukan untuk Anda sahkan atau sudah terbit."}
      </p>
      <div className="flex flex-wrap gap-2">
        {account.isAdmin && <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>Kelola akun</button>}
        <button type="button" className="btn" onClick={() => window.location.reload()}>Muat ulang</button>
        <button type="button" className="btn btn-quiet" onClick={leave}>Keluar</button>
      </div>
      {open && (
        <SettingsDialog
          accountOnly
          prefs={DEFAULT_UI_PREFS}
          accountName={account.name}
          accountEmail={account.email ?? ""}
          accountTitle={account.title}
          accountUnit={accountUnitName(account)}
          isAdmin={account.isAdmin === true}
          onUpdatePrefs={noop}
          onClose={() => setOpen(false)}
          onExportJson={noop}
          onImportJson={noop}
          onOpenGuide={noop}
          onLogout={leave}
          onAccountsChanged={async () => { await refreshAccounts(); }}
          onUpdateProfile={updateProfile}
          hasSignature={!!account.hasSignature}
          onSignatureChanged={markSignature}
        />
      )}
    </main>
  );
}
