\
import type { StoneBreakdownRow } from "./types";

const CATEGORY_WORDS = [
  { key: "Bracelet", rx: /\bBRACELET\b/i },
  { key: "Ring", rx: /\bRING\b/i },
  { key: "Pendant", rx: /\bPENDANT\b/i },
  { key: "Earrings", rx: /\bEARRINGS?\b/i },
  { key: "Necklace", rx: /\bNECKLACE\b/i }
];

export function detectCategory(description: string): { value?: string; needsReview: boolean } {
  const d = description ?? "";
  // Special rule: if "Bolo" appears => Bolo Bracelet
  if (/\bBOLO\b/i.test(d)) return { value: "Bolo Bracelet", needsReview: false };

  const matches: string[] = [];
  for (const c of CATEGORY_WORDS) {
    if (c.rx.test(d)) matches.push(c.key);
  }

  const uniq = Array.from(new Set(matches));
  if (uniq.length === 0) return { needsReview: true };
  if (uniq.length === 1) return { value: uniq[0], needsReview: false };
  return { needsReview: true }; // multiple categories -> don't guess
}

const METAL_SINGLE = ["10KY","10KW","10KP","14KY","14KW","14KP","18KY","18KW","18KP"];
const METAL_TWOTONE = ["10KYW","14KYW","18KYW","10KYP","14KYP","18KYP","10KWP","14KWP","18KWP"];

function karatText(k: string) {
  if (k === "10") return "10 Karat";
  if (k === "14") return "14 Karat";
  if (k === "18") return "18 Karat";
  return `${k} Karat`;
}

export function detectMetal(text: string): { value?: string; needsReview: boolean } {
  const raw = (text ?? "").toString();
  const t = raw.toUpperCase();
  const found: string[] = [];

  for (const m of METAL_TWOTONE) if (t.includes(m)) found.push(m);

  for (const m of METAL_SINGLE) {
    const rx = new RegExp(`\\b${m}\\b`, "i");
    if (rx.test(raw)) found.push(m);
  }

  const uniq = Array.from(new Set(found));
  if (uniq.length === 0) return { needsReview: false }; // blank, no flag
  if (uniq.length > 1) return { needsReview: true }; // don't guess

  const code = uniq[0];
  const k = code.slice(0,2); // 10/14/18
  const suffix = code.slice(2); // W, YW, etc

  if (suffix.length === 1) {
    const color = suffix === "Y" ? "Yellow" : suffix === "W" ? "White" : "Rose";
    return { value: `${karatText(k)} ${color} Gold`, needsReview: false };
  }

  const a = suffix[0] === "Y" ? "Yellow" : suffix[0] === "W" ? "White" : "Rose";
  const b = suffix[1] === "Y" ? "Yellow" : suffix[1] === "W" ? "White" : "Rose";
  return { value: `${karatText(k)} – Two Tone – ${a} & ${b}`, needsReview: false };
}

export function detectTotalWeightFromDesc(desc: string): { value?: string; needsReview: boolean } {
  const d = (desc ?? "").toString();
  const m = d.match(/\bTW\s*([0-9]+(?:\.[0-9]+)?)\b/i);
  if (m) return { value: `${m[1]} cts`, needsReview: false };

  if (/\bCTTW\b/i.test(d)) return { needsReview: true };

  return { needsReview: true };
}

export function normalizePrice(p: string): string | undefined {
  const s = (p ?? "").toString().trim();
  if (!s) return undefined;
  const num = s.replace(/[^0-9.]/g, "");
  if (!num) return undefined;
  return `$${num}`;
}

/**
 * Stone breakdown candidates (always needsReview=true).
 */
const SHAPE_MAP: Record<string,string> = {
  "MQ":"Marquise",
  "RD":"Round",
  "EM":"Emerald Cut",
  "EC":"Emerald Cut",
  "OV":"Oval",
  "PS":"Pear",
  "CU":"Cushion",
  "PR":"Princess",
  "TRAP":"Trapezoid",
  "TRAPEZOID":"Trapezoid",
  "HM":"Half Moon",
  "HFMOON":"Half Moon",
  "HALFMOON":"Half Moon",
  "HMOON":"Half Moon",
  "BG":"Baguette",
  "BAG":"Baguette",
};

export function detectStoneBreakdown(desc: string): StoneBreakdownRow[] {
  const out: StoneBreakdownRow[] = [];
  const t = (desc ?? "").toString().toUpperCase();

  // TOKEN 8/ 0.52
  const rx1 = /\b([A-Z]{2,10})\s+(\d+)\s*\/\s*([0-9]+(?:\.[0-9]+)?)\b/g;
  let m: RegExpExecArray | null;
  while ((m = rx1.exec(t)) !== null) {
    const raw = m[1];
    const shape = SHAPE_MAP[raw] ?? raw;
    out.push({ shape, pcs: m[2], cts: `${m[3]} cts`, needsReview: true });
  }

  // "Emerald Cuts Pcs. 54" / "EMERALD CUT PCS 54"
  const rx2 = /\b([A-Z ]{3,24})\s+PCS\.?\s*(\d+)\b/g;
  while ((m = rx2.exec(t)) !== null) {
    const rawName = m[1].trim().replace(/\s+/g," ");
    let shape = rawName;
    if (rawName.includes("EMERALD")) shape = "Emerald Cut";
    else if (rawName.includes("ROUND")) shape = "Round";
    else if (rawName.includes("MARQUISE")) shape = "Marquise";
    else if (rawName.includes("HALF MOON") || rawName.includes("HALFMOON") || rawName.includes("HFMOON")) shape = "Half Moon";
    out.push({ shape, pcs: m[2], cts: undefined, needsReview: true });
  }

  // de-dupe
  const seen = new Set<string>();
  return out.filter((r) => {
    const k = `${r.shape||""}|${r.pcs||""}|${r.cts||""}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Bombay Column F diamond quality parsing.
 */
export function parseDiamondQuality(q: string): { color?: string; clarity?: string; needsReview: boolean } {
  const s = (q ?? "").toString().trim().toUpperCase();
  if (!s) return { needsReview: false };

  // COLOR:
  // - single token like "G" or "G+"
  // - ranges: "JK", "J K", "G H" -> "J/K" or "G/H"
  let color: string | undefined;
  const spacedLetters = s.match(/\b([D-Z]\+?)\b/g) ?? [];
  const compactRange = s.match(/\b([D-Z]{2})\b/); // "JK"
  const uniqLetters = Array.from(new Set(spacedLetters));

  if (uniqLetters.length === 1) {
    color = uniqLetters[0];
  } else if (uniqLetters.length === 2) {
    color = `${uniqLetters[0]}/${uniqLetters[1]}`;
  } else if (uniqLetters.length === 0 && compactRange) {
    color = `${compactRange[1][0]}/${compactRange[1][1]}`;
  } else if (uniqLetters.length > 2) {
    // too many letter tokens, ambiguous
    color = undefined;
  }

  // CLARITY:
  // accept tokens like VS, VVS, SI1, SI2, SI3+, IF, I1, I2, I3, etc
  // also accept "SI1/2" -> SI1/SI2
  let clarity: string | undefined;
  let needsReview = false;

  const frac = s.match(/\b(SI|VS|VVS)(\d)\s*\/\s*(\d)\b/);
  if (frac) {
    clarity = `${frac[1]}${frac[2]}/${frac[1]}${frac[3]}`; // SI1/SI2
  } else {
    // tokens like "SI1", "SI2", "SI3+", "VS", "VVS2"
    const tokens = s.match(/\b(IF|FL|VVS\d\+?|VS\d\+?|SI\d\+?|I\d)\b/g) ?? [];
    const uniq = Array.from(new Set(tokens));
    if (uniq.length === 1) clarity = uniq[0];
    else if (uniq.length === 2) clarity = `${uniq[0]}/${uniq[1]}`;
    else if (uniq.length > 2) needsReview = true;
  }

  if (!color && !clarity) return { needsReview: true };
  if (!color || !clarity) needsReview = true;

  return { color, clarity, needsReview };
}
