export interface PageChunk {
  start: number; // indeks baris pertama (inklusif)
  end: number; // indeks baris terakhir (eksklusif)
}

export interface Pagination {
  pages: PageChunk[];
  /** true bila blok tanda tangan tidak muat di halaman terakhir dan butuh halaman sendiri */
  signatureOnOwnPage: boolean;
}

/**
 * Membagi baris flowchart ke halaman tanpa memotong baris (jadi tanpa memotong simbol).
 * `avail` = tinggi area tabel per halaman, sudah termasuk tinggi header yang diulang tiap halaman.
 * Satu baris yang lebih tinggi dari `avail` tetap ditempatkan sendiri.
 */
export function paginate(rowHeights: number[], avail: number, headerHeight: number, signatureHeight: number): Pagination {
  const pages: PageChunk[] = [];
  let start = 0;
  let used = headerHeight;
  rowHeights.forEach((h, r) => {
    if (used + h > avail && r > start) {
      pages.push({ start, end: r });
      start = r;
      used = headerHeight;
    }
    used += h;
  });
  pages.push({ start, end: rowHeights.length });
  return { pages, signatureOnOwnPage: used + signatureHeight > avail };
}

/**
 * Seperti `paginate`, tetapi ruang legenda hanya dicadangkan di halaman terakhir (legenda cuma tampil di sana).
 * Bila baris terakhir tidak muat bersama legenda, legenda dicadangkan di semua halaman supaya baris itu pindah
 * ke halaman berikutnya dan legenda tetap utuh. `avail` di sini belum dikurangi tinggi legenda.
 */
export function paginateWithLegend(rowHeights: number[], avail: number, headerHeight: number, legendHeight: number): Pagination {
  const loose = paginate(rowHeights, avail, headerHeight, 0);
  const last = loose.pages[loose.pages.length - 1];
  const lastUsed = rowHeights.slice(last.start, last.end).reduce((sum, h) => sum + h, headerHeight);
  return lastUsed + legendHeight <= avail ? loose : paginate(rowHeights, avail - legendHeight, headerHeight, 0);
}
