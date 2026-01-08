import { useState } from "react";
import { useNavigate } from "react-router-dom";
import * as XLSX from "xlsx";
import type { DraftState } from "../lib/types";
import { parseRightclick } from "../lib/parseRightclick";
import { parseBombay } from "../lib/parseBombay";

export function UploadPage() {
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sourceType, setSourceType] = useState<"Rightclick" | "Bombay">("Rightclick");

  async function handle(file: File) {
    setErr(null);
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });

      const items = sourceType === "Rightclick" ? parseRightclick(wb) : parseBombay(wb);
      if (!items.length) throw new Error("No items detected. Double-check the file format.");

      const draft: DraftState = {
        sourceType,
        preparedFor: "",
        request: "",
        preparer: null,
        items
      };

      sessionStorage.setItem("draft", JSON.stringify(draft));
      nav("/review");
    } catch (e: any) {
      setErr(e?.message ?? "Failed to parse file.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container">
      <div className="card">
        <div className="h1">Order Sheet Builder</div>
        <p className="p">
          Upload a <b>Rightclick</b> or <b>Bombay</b> Excel file. Review/edit fields, upload missing images if needed,
          then generate a clean client link.
        </p>

        <div className="row">
          <div className="col">
            <div className="small" style={{ marginBottom: 8 }}>File type</div>
            <select value={sourceType} onChange={(e) => setSourceType(e.target.value as any)}>
              <option value="Rightclick">Type A — Rightclick</option>
              <option value="Bombay">Type B — Bombay</option>
            </select>
            <div className="small" style={{ marginTop: 8 }}>
              Tip: Images in Excel exports are often floating objects. If we can’t extract them reliably, you can upload images during review.
            </div>
          </div>

          <div className="col">
            <div className="small" style={{ marginBottom: 8 }}>Upload .xlsx or .xls</div>
            <input
              className="input"
              type="file"
              accept=".xlsx,.xls"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handle(f);
              }}
            />
            {busy && <div className="small" style={{ marginTop: 10 }}>Parsing…</div>}
            {err && <div style={{ marginTop: 10, color: "#fca5a5" }}>{err}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
