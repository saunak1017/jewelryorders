import * as XLSX from "xlsx";
import type { Item } from "./types";
import { uid } from "./utils";
import { detectCategory, detectMetal, normalizePrice, detectStoneBreakdown, parseDiamondQuality } from "./textParse";

function cell(ws: XLSX.WorkSheet, addr: string): string {
  const v = (ws as any)[addr]?.v;
  return v === undefined || v === null ? "" : String(v).trim();
}

export function parseBombay(workbook: XLSX.WorkBook): Item[] {
  const sheetName = workbook.SheetNames[0];
  const ws = workbook.Sheets[sheetName];
  const items: Item[] = [];

  // Ignore rows 1-4; data starts row 6
  for (let r = 6; r <= 500; r++) {
    const style = cell(ws, `B${r}`);
    const stoneDetails = cell(ws, `D${r}`);
    const metalCell = cell(ws, `E${r}`);
    const qual = cell(ws, `F${r}`);
    const tw = cell(ws, `G${r}`);
    const price = cell(ws, `H${r}`);

    // stop when we hit a fully empty row (style + details + price empty)
    if (!style && !stoneDetails && !price) {
      // allow trailing empties: break after first empty past some see
      if (r > 10) break;
      continue;
    }
    if (!style) continue; // per your rule, style present for real items

    const flags: string[] = [];
    const cat = detectCategory(stoneDetails);
    if (cat.needsReview) flags.push("Category needs review");

    const metal = metalCell ? detectMetal(metalCell) : detectMetal(stoneDetails);
    if (metal.needsReview) flags.push("Metal needs review");

    const dq = parseDiamondQuality(qual);
    if (dq.needsReview) flags.push("Color/Clarity needs review");

    // Total weight: Column G primary
    let totalWeight = tw ? tw : "";
    if (!totalWeight) flags.push("Total weight missing (manual)");

    // price
    const priceOut = normalizePrice(price);

    // Images: not reliably extractable client-side; leave blank and flag for manual upload
    flags.push("Image missing (upload)");

    const breakdown = detectStoneBreakdown(stoneDetails);

    items.push({
      id: uid("item"),
      sourceType: "Bombay",
      styleNumber: style,
      priceRaw: price,
      priceOut,
      descriptionRaw: stoneDetails,
      category: cat.value,
      metal: metal.value,
      color: dq.color,
      clarity: dq.clarity,
      totalWeight,
      stoneBreakdown: breakdown,
      flags,
    });
  }

  return items;
}
