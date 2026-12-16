import { describe, expect, it } from "vitest";
import { SIGNATURE_MAX_CHARS, isValidSignatureDataUrl } from "./signature";

const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe("isValidSignatureDataUrl()", () => {
  it("menerima PNG base64", () => expect(isValidSignatureDataUrl(png)).toBe(true));
  it("menolak jenis lain, SVG, atau teks sembarang", () => {
    expect(isValidSignatureDataUrl("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=")).toBe(false);
    expect(isValidSignatureDataUrl("data:image/png;base64,PHNjcmlwdD4=")).toBe(false);
    expect(isValidSignatureDataUrl("https://situs.example/ttd.png")).toBe(false);
    expect(isValidSignatureDataUrl(null)).toBe(false);
  });
  it("menolak karakter di luar base64 dan ukuran berlebih", () => {
    expect(isValidSignatureDataUrl(`${png}"><script>`)).toBe(false);
    expect(isValidSignatureDataUrl(`${png.slice(0, -2)}${"A".repeat(SIGNATURE_MAX_CHARS)}==`)).toBe(false);
  });
});
