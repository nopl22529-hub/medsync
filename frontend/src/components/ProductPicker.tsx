import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Clock, Plus, Search, X } from "lucide-react";
import { api, apiError } from "../lib/api";

export interface Product {
  id: number;
  name: string;
  generic_name?: string | null;
  category?: string | null;
  unit?: string;
  status?: string;
  manufacturer_org_id?: number | null;
  created_by_user_id?: number | null;
}

interface Props {
  value: number | null;
  onChange: (p: Product | null) => void;
  placeholder?: string;
  disabled?: boolean;
}

/** Searchable product combobox: type to search the shared catalog, or add a
 * new item by name (submitted for Super Admin approval; usable immediately
 * by the suggesting organization while pending). */
export default function ProductPicker({ value, onChange, placeholder, disabled }: Props) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [selected, setSelected] = useState<Product | null>(null);
  const [results, setResults] = useState<Product[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const rootRef = useRef<HTMLDivElement>(null);

  // Resolve an externally-set value (e.g. form reset / prefilled id) to a name.
  useEffect(() => {
    if (value == null) {
      if (selected) { setSelected(null); setText(""); }
      return;
    }
    if (selected?.id === value) return;
    api.get("/products").then((r) => {
      const found = (r.data as Product[]).find((p) => p.id === value);
      if (found) { setSelected(found); setText(found.name); }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function search(q: string) {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      api.get("/products", { params: { q } })
        .then((r) => setResults(r.data as Product[]))
        .catch(() => setResults([]));
    }, 250);
  }

  function handleType(v: string) {
    setText(v);
    setErr("");
    if (selected && v !== selected.name) { setSelected(null); onChange(null); }
    setOpen(true);
    search(v.trim());
  }

  function pick(p: Product) {
    setSelected(p);
    setText(p.name);
    setOpen(false);
    onChange(p);
  }

  function clear() {
    setSelected(null);
    setText("");
    onChange(null);
    setResults([]);
  }

  async function addNew() {
    const name = text.trim();
    if (!name || busy) return;
    setBusy(true); setErr("");
    try {
      const r = await api.post("/products/suggest", { name, unit: "unit" });
      pick(r.data as Product);
    } catch (ex) {
      setErr(apiError(ex));
    } finally {
      setBusy(false);
    }
  }

  const typed = text.trim();
  const exact = results.some((p) => p.name.toLowerCase() === typed.toLowerCase());
  const showAdd = typed.length >= 2 && !exact && !selected;

  return (
    <div ref={rootRef} className="relative w-full">
      <span className="relative block">
        <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-mint/50 pointer-events-none" aria-hidden="true" />
        <input
          className="input !ps-10 !pe-9"
          value={text}
          disabled={disabled}
          placeholder={placeholder ?? t("pickerSearch")}
          aria-label={placeholder ?? t("pickerSearch")}
          onChange={(e) => handleType(e.target.value)}
          onFocus={() => { setOpen(true); if (!results.length) search(typed); }}
        />
        {selected ? (
          <button type="button" onClick={clear} disabled={disabled} aria-label="Clear"
            className="absolute end-2 top-1/2 -translate-y-1/2 text-paper/50 hover:text-paper p-1">
            <X size={15} aria-hidden="true" />
          </button>
        ) : (
          <span className="absolute end-3 top-1/2 -translate-y-1/2 text-paper/25 text-xs" aria-hidden="true">▾</span>
        )}
      </span>

      {selected?.status === "pending" && (
        <p className="text-xs text-amber-200/90 mt-1.5 flex items-center gap-1.5">
          <Clock size={12} aria-hidden="true" /> {t("pickerPendingHint")}
        </p>
      )}
      {err && <p className="text-xs text-red-300 mt-1.5" role="alert">{err}</p>}

      {open && !disabled && (
        <div className="absolute z-30 mt-1.5 w-full max-h-72 overflow-auto rounded-xl border border-mint/20 bg-deep shadow-2xl shadow-black/50 py-1.5">
          {results.length === 0 && !showAdd && (
            <p className="px-3.5 py-2.5 text-sm text-paper/50">{t("pickerNoMatches")}</p>
          )}
          {results.map((p) => (
            <button key={p.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)}
              className="w-full text-start px-3.5 py-2.5 hover:bg-teal-bright/10 flex items-start gap-2.5">
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium text-paper truncate">{p.name}</span>
                <span className="block text-xs text-paper/45 truncate">
                  {[p.generic_name, p.category, p.unit].filter(Boolean).join(" · ") || "—"}
                </span>
              </span>
              {p.status === "pending" && (
                <span className="badge bg-amber-400/15 text-amber-200 border border-amber-300/25 shrink-0">{t("pickerPending")}</span>
              )}
              {selected?.id === p.id && <Check size={15} className="text-teal-bright shrink-0 mt-0.5" aria-hidden="true" />}
            </button>
          ))}
          {showAdd && (
            <button type="button" disabled={busy} onMouseDown={(e) => e.preventDefault()} onClick={addNew}
              className="w-full text-start px-3.5 py-2.5 border-t border-mint/10 hover:bg-teal-bright/10 flex items-center gap-2 text-sm text-mint disabled:opacity-50">
              <Plus size={15} aria-hidden="true" />
              {busy ? t("loading") : t("pickerAddNew", { name: typed })}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
