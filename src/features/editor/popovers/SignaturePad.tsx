"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const W = 480;
const H = 160;
const INK = "#111827";

async function errorOf(response: Response, fallback: string): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  return typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : fallback;
}

/** Kotak untuk menggoreskan tanda tangan dengan mouse, pena, atau jari. Hasilnya PNG transparan yang dipangkas ke goresan. */
export default function SignaturePad({ hasSignature, onChanged }: { hasSignature: boolean; onChanged: (has: boolean) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const box = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [inked, setInked] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!hasSignature) {
      setSaved(null);
      return;
    }
    let cancelled = false;
    fetch("/api/accounts/me/signature", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { signature?: string | null } | null) => {
        if (!cancelled) setSaved(body?.signature ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [hasSignature]);

  const prepare = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = INK;
  }, []);

  useEffect(prepare, [prepare]);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * W, y: ((event.clientY - rect.top) / rect.height) * H };
  };

  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    const p = point(event);
    last.current = p;
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
    }
    grow(p);
    setInked(true);
    setMessage(null);
  };

  const grow = (p: { x: number; y: number }) => {
    const b = box.current;
    box.current = b ? { x0: Math.min(b.x0, p.x), y0: Math.min(b.y0, p.y), x1: Math.max(b.x1, p.x), y1: Math.max(b.y1, p.y) } : { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
  };

  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current || !last.current) return;
    const p = point(event);
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
    grow(p);
  };

  const up = () => {
    drawing.current = false;
    last.current = null;
  };

  const clear = () => {
    prepare();
    box.current = null;
    setInked(false);
    setError(null);
  };

  /** PNG transparan yang dipangkas ke goresan (beri tepi 6 px) dan dibatasi 360 px lebar. */
  const exportPng = (): string | null => {
    const canvas = canvasRef.current;
    const b = box.current;
    if (!canvas || !b) return null;
    const scale = canvas.width / W;
    const pad = 6;
    const sx = Math.max(0, b.x0 - pad) * scale;
    const sy = Math.max(0, b.y0 - pad) * scale;
    const sw = Math.min(W, b.x1 + pad) * scale - sx;
    const sh = Math.min(H, b.y1 + pad) * scale - sy;
    if (sw < 8 || sh < 8) return null;
    const ratio = Math.min(1, 360 / sw);
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(sw * ratio));
    out.height = Math.max(1, Math.round(sh * ratio));
    out.getContext("2d")?.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
    return out.toDataURL("image/png");
  };

  const save = async () => {
    const dataUrl = exportPng();
    if (!dataUrl) {
      setError("Goresan terlalu pendek. Tanda tangan dulu di kotak.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/accounts/me/signature", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ signature: dataUrl }) });
      if (!response.ok) throw new Error(await errorOf(response, "Tanda tangan tidak bisa disimpan."));
      setSaved(dataUrl);
      onChanged(true);
      clear();
      setMessage("Tanda tangan disimpan. Dokumen yang sudah ditandatangani tidak berubah.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tanda tangan tidak bisa disimpan.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/accounts/me/signature", { method: "DELETE" });
      if (!response.ok) throw new Error(await errorOf(response, "Tanda tangan tidak bisa dihapus."));
      setSaved(null);
      onChanged(false);
      setMessage("Tanda tangan dihapus. Anda perlu membuatnya lagi sebelum memeriksa atau mengesahkan SOP.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tanda tangan tidak bisa dihapus.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="border-t border-line pt-4" aria-labelledby="signature-title">
      <h3 id="signature-title" className="text-sm font-semibold">Tanda tangan digital</h3>
      <p className="mb-3 mt-1 text-xs text-muted">
        Muncul di lembar pengesahan menggantikan stempel teks. Wajib dibuat sebelum memeriksa atau mengesahkan SOP. Gambar dengan mouse, pena, atau jari.
      </p>
      {saved && (
        <div className="mb-3">
          <p className="mb-1 text-xs font-medium">Tersimpan</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={saved} alt="Tanda tangan tersimpan" className="h-14 rounded border border-line bg-white p-1" />
        </div>
      )}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Kotak menggambar tanda tangan"
        className="w-full max-w-[480px] cursor-crosshair rounded border border-line bg-white"
        style={{ aspectRatio: `${W} / ${H}`, touchAction: "none" }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" disabled={busy || !inked} onClick={save}>{busy ? "Menyimpan…" : saved ? "Ganti tanda tangan" : "Simpan tanda tangan"}</button>
        <button type="button" className="btn" disabled={busy || !inked} onClick={clear}>Ulangi goresan</button>
        {saved && <button type="button" className="btn" disabled={busy} onClick={remove}>Hapus tanda tangan</button>}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      {message && <p role="status" className="mt-3 text-sm text-ok">{message}</p>}
    </section>
  );
}
