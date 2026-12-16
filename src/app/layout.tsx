import type { Metadata, Viewport } from "next";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/newsreader";
import "./globals.css";

export const metadata: Metadata = {
  title: "Editor SOP Visual",
  description: "Susun SOP langkah demi langkah, dapatkan flowchart dan dokumen SOP berformat baku yang siap cetak. Tanpa login, data tersimpan di perangkat Anda.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
