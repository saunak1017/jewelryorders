import * as XLSX from "xlsx";
import type { Item } from "./types";
import { uid } from "./utils";
import { detectCategory, detectMetal, normalizePrice, detectStoneBreakdown, detectTotalWeightFromDesc } from "./textParse";

function getCellValue(ws: XLSX.WorkSheet, addr: string): string {
  const v = (ws as any)[addr]?.v;
  return v === undefined || v === null ? "" : String(v).trim();
}

function looksLikeStyle(s: string): boolean {
  if (!s) return false;
  const t = s.trim();
  if (t.length < 5) return false;
  if (t.includes(" ")) return false;
  return /^[A-Z0-9][A-Z0-9\-]+$/i.test(t);
}

export function parseRightclick(workbook: XLSX.WorkBook): Item[] {
  const sheetName = workbook.SheetNames[0];
  const ws = workbook.Sheets[sheetName];
  const items: Item[] = [];

  // Strategy: scan for style-number-like cells across B..N and rows 5..400.
  // For every style found, derive price/desc beneath in same column.
  const cols = ["B","C","D","E","F","G","H","I","J","K","L","M","N"];
  for (let r = 5; r <= 400; r++) {
    for (const c of cols) {
      const addr = `${c}${r}`;
      const style = getCellValue(ws, addr);
      if (!looksLikeStyle(style)) continue;

      // prevent duplicates: if we already recorded this style at same addr, skip
      // We'll key by addr.
      const key = `${addr}`;
      if ((items as any)._seen?.has?.(key)) continue;
      (items as any)._seen = (items as any)._seen ?? new Set<string>();
      (items as any)._seen.add(key);

      // Find price: first numeric-ish cell in next 1..5 rows same col
      let priceRaw = "";
      for (let rr = r+1; rr <= r+6; rr++) {
        const v = getCellValue(ws, `${c}${rr}`);
        if (!v) continue;
        if (/[0-9]/.test(v) && v.replace(/[^0-9.]/g,"").length) { priceRaw = v; break; }
      }

      // Find description: first "long text" cell within next 2..10 rows same col
      let desc = "";
      for (let rr = r+1; rr <= r+12; rr++) {
        const v = getCellValue(ws, `${c}${rr}`);
        if (!v) continue;
        // description tends to include spaces and/or commas
        if (v.length >= 8 && (v.includes(" ") || v.includes(","))) { desc = v; break; }
      }
      if (!desc) desc = ""; // keep blank, but flag

      const flags: string[] = [];

      // Category, Metal from description
      const cat = detectCategory(desc);
      if (cat.needsReview) flags.push("Category needs review");

      const metal = detectMetal(desc);
      if (metal.needsReview) flags.push("Metal needs review");

      // Total weight from description
      const tw = detectTotalWeightFromDesc(desc);
      let totalWeight: string | undefined = tw.value;
      if (tw.needsReview) flags.push("Total weight needs manual entry");

      // Price normalized to $xxx
      const priceOut = normalizePrice(priceRaw);
      if (!priceOut) flags.push("Price missing");

      // Images: cannot be extracted reliably; manual upload
      flags.push("Image missing (upload)");

      const breakdown = detectStoneBreakdown(desc);

      items.push({
        id: uid("item"),
        sourceType: "Rightclick",
        styleNumber: style,
        priceRaw,
        priceOut,
        descriptionRaw: desc,
        category: cat.value,
        metal: metal.value,
        totalWeight,
        stoneBreakdown: breakdown,
        flags,
      });
    }
  }

  // Remove helper
  delete (items as any)._seen;

  // De-dupe by styleNumber keeping first
  const seenStyle = new Set<string>();
  const deduped: Item[] = [];
  for (const it of items) {
    const k = it.styleNumber;
    if (seenStyle.has(k)) continue;
    seenStyle.add(k);
    deduped.push(it);
  }
  return deduped;
}
