"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { canCreateSop } from "@/domain/accounts";
import NoSopScreen from "@/features/home/NoSopScreen";
import { pickStartDoc } from "@/store/access";
import { dataAccess } from "@/store/dataAccess";
import { createBlankSopId } from "@/store/persistence";
import { useSession } from "@/store/useSession";

export default function DirectEditorEntry() {
  const router = useRouter();
  const { ready, account } = useSession();
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!account) {
      router.replace("/masuk");
      return;
    }
    let cancelled = false;
    /* id terakhir dipakai hanya bila masih boleh diakses akun ini; kalau tidak: yang menunggu keputusan, lalu yang terbaru */
    Promise.all([dataAccess.lastSopId(account.id), dataAccess.loadWorkspace(account)])
      .then(async ([last, ws]) => {
        const found = pickStartDoc(ws, account, last);
        if (!found && !canCreateSop(account)) {
          if (!cancelled) setEmpty(true);
          return;
        }
        const target = found ?? (await createBlankSopId());
        if (!cancelled) router.replace(`/editor/${encodeURIComponent(target)}`);
      })
      .catch(() => {
        if (!cancelled) router.replace("/masuk");
      });
    return () => {
      cancelled = true;
    };
  }, [account, ready, router]);

  if (empty && account) return <NoSopScreen account={account} />;

  return (
    <main className="flex min-h-screen items-center justify-center p-8 text-muted" role="status">
      Membuka editor…
    </main>
  );
}
