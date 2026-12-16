import { NextResponse } from "next/server";

/** Kesalahan server (umumnya database) dijawab sebagai JSON; rinciannya hanya di terminal. */
export async function guard(run: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await run();
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Database tidak bisa diakses. Pastikan MySQL di Laragon menyala dan .env.local benar." }, { status: 503 });
  }
}
