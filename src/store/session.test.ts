import { describe, expect, it } from "vitest";
import { safeNextPath } from "./session";

describe("safeNextPath()", () => {
  it("hanya menerima halaman editor di situs ini", () => {
    expect(safeNextPath("/editor/sop_abc123")).toBe("/editor/sop_abc123");
    expect(safeNextPath("/editor/a/b")).toBe("/");
    expect(safeNextPath("https://jahat.example/editor/x")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });
});
