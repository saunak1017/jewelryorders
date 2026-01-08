import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { DraftState, Item, StoneBreakdownRow } from "../lib/types";
import { PREPARERS } from "../lib/preparers";
import { fileToDataUrl } from "../lib/utils";
import { detectCategory, detectMetal, normalizePrice, detectStoneBreakdown, detectTotalWeightFromDesc, parseDiamondQuality } from "../lib/textParse";

function loadDraft(): DraftState | null {
  const raw = sessionStorage.getItem("draft");
  return raw ? (JSON.parse(raw) as DraftState) : null;
}

function saveDraft(d: DraftState) {
  sessionStorage.setItem("draft", JSON.stringify(d));
}

function flagStyle(flags: string[], contains: string) {
  return flags.some(f => f.toLowerCase().includes(contains.toLowerCase()));
}

export function ReviewPage() {
  const nav = useNavigate();
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const d = loadDraft();
    if (!d) { nav("/", { replace: true }); return; }
    setDraft(d);
  }, [nav]);

  const flaggedCount = useMemo(() => {
    if (!draft) return 0;
    return draft.items.filter(i => i.flags.length).length;
  }, [draft]);

  if (!draft) return null;

  async function uploadImage(itemId: string, file: File) {
    const dataUrl = await fileToDataUrl(file);
    const nextItems = draft.items.map(it => it.id === itemId ? ({ ...it, imageDataUrl: dataUrl, flags: it.flags.filter(f => !f.toLowerCase().includes("image")) }) : it);
    const next = { ...draft, items: nextItems };
    setDraft(next);
    saveDraft(next);
  }

  function updateItem(itemId: string, patch: Partial<Item>) {
    const nextItems = draft.items.map(it => it.id === itemId ? ({ ...it, ...patch }) : it);
    const next = { ...draft, items: nextItems };
    setDraft(next);
    saveDraft(next);
  }

  function setFlag(itemId: string, label: string, on: boolean) {
    const it = draft.items.find(i => i.id === itemId);
    if (!it) return;
    const flags = new Set(it.flags);
    if (on) flags.add(label); else flags.delete(label);
    updateItem(itemId, { flags: Array.from(flags) });
  }

  function reRunDetections(itemId: string) {
    const it = draft.items.find(i => i.id === itemId);
    if (!it) return;

    const flags: string[] = it.flags.filter(f => f.toLowerCase().includes("image")); // keep image flags

    const cat = detectCategory(it.descriptionRaw);
    if (cat.needsReview) flags.push("Category needs review");

    const metal = it.sourceType === "Bombay"
      ? (it.metal ? { value: it.metal, needsReview: false } : detectMetal(it.descriptionRaw))
      : detectMetal(it.descriptionRaw);
    if (metal.needsReview) flags.push("Metal needs review");

    let totalWeight = it.totalWeight;
    if (it.sourceType === "Rightclick") {
      const tw = detectTotalWeightFromDesc(it.descriptionRaw);
      totalWeight = tw.value ?? it.totalWeight;
      if (tw.needsReview) flags.push("Total weight needs manual entry");
    } else {
      if (!totalWeight) flags.push("Total weight missing (manual)");
    }

    // Diamond quality: only for Bombay
    let color = it.color, clarity = it.clarity;
    if (it.sourceType === "Bombay") {
      // If user stored both into color/clarity, keep; otherwise re-run from description doesn't help.
      if (!color || !clarity) flags.push("Color/Clarity needs review");
    }

    const breakdown = detectStoneBreakdown(it.descriptionRaw);

    updateItem(itemId, {
      category: cat.value ?? it.category,
      metal: metal.value ?? it.metal,
      totalWeight,
      color,
      clarity,
      stoneBreakdown: breakdown,
      flags,
    });
  }

  async function generate() {
    if (!draft.preparer) { alert("Pick Prepared by."); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json() as { slug: string };
      nav(`/o/${data.slug}`);
    } catch (e: any) {
      alert(e?.message ?? "Failed to generate link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container">
      <div className="card">
        <div className="h1">Review & Edit</div>
        <p className="p">
          Fix anything flagged, upload missing images if needed, then generate the client link.
        </p>

        <div className="row">
          <div className="col">
            <div className="small" style={{ marginBottom: 8 }}>Prepared For</div>
            <input className="input" value={draft.preparedFor} onChange={(e) => {
              const next = { ...draft, preparedFor: e.target.value };
              setDraft(next); saveDraft(next);
            }} />
          </div>
          <div className="col">
            <div className="small" style={{ marginBottom: 8 }}>Request</div>
            <textarea value={draft.request} onChange={(e) => {
              const next = { ...draft, request: e.target.value };
              setDraft(next); saveDraft(next);
            }} />
          </div>
          <div className="col">
            <div className="small" style={{ marginBottom: 8 }}>Prepared by</div>
            <select value={draft.preparer?.name ?? ""} onChange={(e) => {
              const name = e.target.value;
              const p = PREPARERS.find(x => x.name === name) ?? null;
              const next = { ...draft, preparer: p };
              setDraft(next); saveDraft(next);
            }}>
              <option value="">Select…</option>
              {PREPARERS.map(p => (
                <option key={p.name} value={p.name}>{p.name} | {p.email} | Ext {p.ext}</option>
              ))}
            </select>

            <div style={{ marginTop: 10, display:"flex", gap:10, flexWrap:"wrap", alignItems:"center" }}>
              <span className="badge">{draft.items.length} items</span>
              <span className={"badge " + (flaggedCount ? "warn" : "")}>{flaggedCount} flagged</span>
              <button className="btn primary" onClick={generate} disabled={busy}>
                {busy ? "Generating…" : "Generate Client Link"}
              </button>
            </div>

            <div className="small" style={{ marginTop: 8 }}>
              Note: Excel images aren’t reliably extractable in the browser; use the Image upload buttons below when needed.
            </div>
          </div>
        </div>

        <hr />

        <div className="tableWrap">
          <table>
            <thead>
              <tr>
                <th>Image</th>
                <th>Style #</th>
                <th>Category</th>
                <th>Metal</th>
                {draft.sourceType === "Bombay" && (<><th>Color</th><th>Clarity</th></>)}
                <th>Total Wt</th>
                <th>Price</th>
                <th>Description (raw)</th>
                <th>Stone Breakdown (edit)</th>
                <th>Flags</th>
              </tr>
            </thead>
            <tbody>
              {draft.items.map((it) => (
                <tr key={it.id}>
                  <td>
                    <div className="thumb">
                      {it.imageDataUrl ? <img src={it.imageDataUrl} alt="" /> : <span className="small">No image</span>}
                    </div>
                    <div style={{ marginTop: 8 }}>
                      <input
                        type="file"
                        accept="image/*"
                        className="input"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) uploadImage(it.id, f);
                        }}
                      />
                    </div>
                  </td>

                  <td><input value={it.styleNumber} onChange={(e) => updateItem(it.id, { styleNumber: e.target.value })} /></td>

                  <td>
                    <input value={it.category ?? ""} onChange={(e) => updateItem(it.id, { category: e.target.value })} />
                    <div style={{ marginTop: 6 }}>
                      <label className="small">
                        <input type="checkbox" checked={!flagStyle(it.flags,"Category")} onChange={(e) => setFlag(it.id, "Category needs review", !e.target.checked)} />{" "}
                        Mark category OK
                      </label>
                    </div>
                  </td>

                  <td>
                    <input value={it.metal ?? ""} onChange={(e) => updateItem(it.id, { metal: e.target.value })} />
                    <div style={{ marginTop: 6 }}>
                      <label className="small">
                        <input type="checkbox" checked={!flagStyle(it.flags,"Metal")} onChange={(e) => setFlag(it.id, "Metal needs review", !e.target.checked)} />{" "}
                        Mark metal OK
                      </label>
                    </div>
                  </td>

                  {draft.sourceType === "Bombay" && (
                    <>
                      <td><input value={it.color ?? ""} onChange={(e) => updateItem(it.id, { color: e.target.value })} /></td>
                      <td><input value={it.clarity ?? ""} onChange={(e) => updateItem(it.id, { clarity: e.target.value })} /></td>
                    </>
                  )}

                  <td>
                    <input value={it.totalWeight ?? ""} onChange={(e) => updateItem(it.id, { totalWeight: e.target.value })} />
                    <div style={{ marginTop: 6 }}>
                      <label className="small">
                        <input type="checkbox" checked={!flagStyle(it.flags,"weight")} onChange={(e) => setFlag(it.id, it.sourceType==="Rightclick" ? "Total weight needs manual entry" : "Total weight missing (manual)", !e.target.checked)} />{" "}
                        Mark weight OK / intentionally blank
                      </label>
                    </div>
                  </td>

                  <td>
                    <input
                      value={it.priceOut ?? ""}
                      onChange={(e) => updateItem(it.id, { priceOut: e.target.value })}
                      placeholder="$0"
                    />
                  </td>

                  <td>
                    <textarea value={it.descriptionRaw} onChange={(e) => updateItem(it.id, { descriptionRaw: e.target.value })} />
                    <div style={{ marginTop: 8, display:"flex", gap:8, flexWrap:"wrap" }}>
                      <button className="btn" type="button" onClick={() => reRunDetections(it.id)}>Re-scan text</button>
                    </div>
                  </td>

                  <td>
                    <textarea
                      value={(it.stoneBreakdown ?? []).map((r: StoneBreakdownRow) => `${r.shape ?? ""} | ${r.pcs ?? ""} | ${r.cts ?? ""}`).join("\n")}
                      onChange={(e) => {
                        const lines = e.target.value.split(/\r?\n/).filter(Boolean);
                        const rows: StoneBreakdownRow[] = lines.map((ln) => {
                          const parts = ln.split("|").map(x => x.trim());
                          return { shape: parts[0] || undefined, pcs: parts[1] || undefined, cts: parts[2] || undefined, needsReview: false };
                        });
                        updateItem(it.id, { stoneBreakdown: rows });
                      }}
                      placeholder="Marquise | 8 | 0.52 cts"
                    />
                    <div className="small" style={{ marginTop: 6 }}>
                      One per line: Shape | Pcs | Cts. Delete lines you don’t want.
                    </div>
                  </td>

                  <td>
                    <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
                      {it.flags.length ? it.flags.map((f, idx) => <span key={idx} className="badge warn">{f}</span>) : <span className="badge">OK</span>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      </div>
    </div>
  );
}
