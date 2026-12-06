import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, MapPin, MessageCircle, PackageMinus, PackagePlus, Search, X } from "lucide-react";
import { api, apiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Empty, ErrorBox, Loading } from "../components/Layout";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");

type Kind = "need" | "surplus";
type Filter = "all" | Kind | "mine";
type Category = "medicine" | "blood" | "supplies" | "equipment" | "other";

const CATEGORIES: Category[] = ["medicine", "blood", "supplies", "equipment", "other"];
const CATEGORY_KEY: Record<Category, string> = {
  medicine: "catMedicine",
  blood: "catBlood",
  supplies: "catSupplies",
  equipment: "catEquipment",
  other: "catOther",
};

const ORG_TYPE_KEY: Record<string, string> = {
  hospital: "orgTypeHospital",
  pharmacy: "orgTypePharmacy",
  pharma_company: "orgTypePharma",
  supplier: "orgTypeSupplier",
  blood_bank: "orgTypeBloodBank",
};

function SuccessBox({ text }: { text: string }) {
  return (
    <div className="rounded-2xl bg-teal-bright/10 border border-teal-bright/30 text-mint px-4 py-3 text-sm flex items-start gap-2.5" role="status">
      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-teal-bright" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

async function startChat(navigate: ReturnType<typeof useNavigate>, orgId: unknown) {
  const r = await api.post("/messages/conversations", { org_id: Number(orgId) });
  navigate(`/messages?c=${(r.data as { id: number }).id}`);
}

export default function StockBoardPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [formKind, setFormKind] = useState<Kind | null>(
    params.get("kind") === "surplus" ? "surplus" : params.get("kind") === "need" ? "need" : null,
  );
  const [form, setForm] = useState({ item_name: "", category: "medicine" as Category, quantity: "", urgency: "normal", notes: "" });
  const [saving, setSaving] = useState(false);

  const load = (f: Filter = filter, q: string = search) => {
    const url = f === "mine" ? "/stock-board/mine" : "/stock-board";
    const p: Record<string, string> = {};
    if (f === "need" || f === "surplus") p.kind = f;
    if (q.trim()) p.q = q.trim();
    api.get(url, { params: p }).then((r) => setRows(r.data)).catch((e) => setErr(apiError(e)));
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  function pick(kind: Kind) {
    setFormKind(kind);
    setErr(""); setMsg("");
  }

  async function publish(e: FormEvent) {
    e.preventDefault();
    if (!formKind) return;
    setErr(""); setMsg(""); setSaving(true);
    try {
      await api.post("/stock-board", {
        kind: formKind,
        item_name: form.item_name.trim(),
        category: form.category,
        quantity: Number(form.quantity),
        urgency: formKind === "need" ? form.urgency : "normal",
        notes: form.notes.trim() || null,
      });
      setMsg(t("postPublished"));
      setForm({ item_name: "", category: "medicine", quantity: "", urgency: "normal", notes: "" });
      setFormKind(null);
      load();
    } catch (ex) { setErr(apiError(ex)); }
    setSaving(false);
  }

  async function closePost(id: unknown) {
    try {
      await api.post(`/stock-board/${id}/close`);
      setMsg(t("postClosed"));
      load();
    } catch (ex) { setErr(apiError(ex)); }
  }

  const chips: { key: Filter; label: string }[] = [
    { key: "all", label: t("allPosts") },
    { key: "need", label: t("iNeed") },
    { key: "surplus", label: t("iHaveSurplus") },
    { key: "mine", label: t("myPosts") },
  ];

  const urgencyBadge = (u: string) =>
    u === "emergency"
      ? "bg-red-500/15 text-red-200 border border-red-400/30"
      : u === "urgent"
        ? "bg-amber-400/15 text-amber-200 border border-amber-300/25"
        : "";

  return (
    <div className="space-y-5">
      <header>
        <p className="eyebrow">{t("stockBoard")}</p>
        <h1 className="page-title mt-1.5">{t("stockBoard")}</h1>
        <p className="page-sub">{t("descStockBoard")}</p>
      </header>

      {/* The two big buttons */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => pick("need")}
          className={`card !py-5 flex flex-col items-center gap-2 text-center transition hover:border-teal-bright/50 ${formKind === "need" ? "!border-teal-bright/60 bg-teal-bright/10" : ""}`}
        >
          <PackageMinus size={26} className="text-teal-bright" aria-hidden="true" />
          <span className="font-display font-bold text-lg text-paper">{t("iNeed")}</span>
        </button>
        <button
          type="button"
          onClick={() => pick("surplus")}
          className={`card !py-5 flex flex-col items-center gap-2 text-center transition hover:border-teal-bright/50 ${formKind === "surplus" ? "!border-teal-bright/60 bg-teal-bright/10" : ""}`}
        >
          <PackagePlus size={26} className="text-teal-bright" aria-hidden="true" />
          <span className="font-display font-bold text-lg text-paper">{t("iHaveSurplus")}</span>
        </button>
      </div>

      {err && <ErrorBox text={err} />}{msg && <SuccessBox text={msg} />}

      {/* Simple form: item name + quantity, everything else optional.
          Any item works — medicine, blood, supplies, equipment. */}
      {formKind && (
        <form onSubmit={publish} className="card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-paper">
              {formKind === "need" ? t("iNeed") : t("iHaveSurplus")}
            </h2>
            <button type="button" aria-label={t("close")} className="text-paper/50 hover:text-paper" onClick={() => setFormKind(null)}>
              <X size={17} aria-hidden="true" />
            </button>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            <input
              className="input" required placeholder={t("itemName")} aria-label={t("itemName")}
              value={form.item_name} onChange={(e) => setForm({ ...form, item_name: e.target.value })}
            />
            <input
              className="input" required type="number" min="1" placeholder={t("quantity")} aria-label={t("quantity")}
              value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            />
            <select
              className="input" aria-label={t("category")}
              value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Category })}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{t(CATEGORY_KEY[c])}</option>
              ))}
            </select>
            {formKind === "need" && (
              <select
                className="input" aria-label={t("urgency")}
                value={form.urgency} onChange={(e) => setForm({ ...form, urgency: e.target.value })}
              >
                <option value="normal">{t("urgencyNormal")}</option>
                <option value="urgent">{t("urgencyUrgent")}</option>
                <option value="emergency">{t("urgencyEmergency")}</option>
              </select>
            )}
            <input
              className="input" placeholder={t("notesOptional")} aria-label={t("notesOptional")}
              value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
          {form.category === "blood" && (
            <p className="text-xs text-amber-200/90 bg-amber-400/10 border border-amber-300/25 rounded-xl px-3 py-2">
              {t("bloodNote")}
            </p>
          )}
          <button className="btn-primary justify-center w-full md:w-auto" disabled={saving}>
            {saving ? t("loading") : t("publishPost")}
          </button>
        </form>
      )}

      {/* Filters + search */}
      <div className="flex flex-wrap items-center gap-2">
        {chips.map((c) => (
          <button
            key={c.key} type="button"
            className={`btn-ghost !py-1.5 !px-3.5 text-sm ${filter === c.key ? "!border-teal-bright/60 bg-teal-bright/10 text-paper" : ""}`}
            onClick={() => { setFilter(c.key); load(c.key); }}
          >
            {c.label}
          </button>
        ))}
        <span className="relative flex-1 min-w-[180px]">
          <Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-paper/40" aria-hidden="true" />
          <input
            className="input !ps-9" placeholder={t("searchItem")} aria-label={t("searchItem")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") load(filter, search); }}
            onBlur={() => load(filter, search)}
          />
        </span>
      </div>

      {/* Board */}
      {!rows ? <Loading /> : rows.length === 0 ? <Empty text={t("noPosts")} /> : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {rows.map((r) => {
            const kind = s(r.kind) as Kind;
            const category = (s(r.category) || "medicine") as Category;
            const mine = Boolean(r.is_mine);
            const closed = s(r.status) === "closed";
            return (
              <div key={s(r.id)} className={`card space-y-3 ${closed ? "opacity-55" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <span className={`badge ${kind === "need" ? "bg-amber-400/15 text-amber-200 border border-amber-300/25" : "bg-teal-bright/15 text-mint border border-teal-bright/30"}`}>
                      {kind === "need" ? t("iNeed") : t("iHaveSurplus")}
                    </span>
                    <span className="badge bg-paper/[0.07] text-paper/70 border border-mint/15">
                      {t(CATEGORY_KEY[category] ?? "catOther")}
                    </span>
                  </span>
                  {kind === "need" && s(r.urgency) !== "normal" && (
                    <span className={`badge ${urgencyBadge(s(r.urgency))}`}>
                      {s(r.urgency) === "emergency" ? t("urgencyEmergency") : t("urgencyUrgent")}
                    </span>
                  )}
                </div>
                <div>
                  <div className="font-display font-semibold text-paper text-lg leading-snug">{s(r.item_name)}</div>
                  <div className="text-sm text-paper/60 mt-0.5">
                    {t("quantity")}: <span className="font-semibold text-paper">{s(r.quantity)}</span>
                  </div>
                </div>
                <div className="text-xs text-paper/55 space-y-1">
                  <div className="font-medium text-paper/75">
                    {s(r.org_name)}
                    <span className="text-paper/45"> · {t(ORG_TYPE_KEY[s(r.org_type)] ?? "orgName")}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {s(r.org_city) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={12} className="text-teal-bright" aria-hidden="true" />{s(r.org_city)}
                      </span>
                    )}
                    <span>{new Date(s(r.created_at)).toLocaleDateString(i18n.language === "ar" ? "ar-EG" : "en-GB")}</span>
                  </div>
                  {s(r.notes) && <p className="text-paper/60">{s(r.notes)}</p>}
                </div>
                {category === "blood" && (
                  <p className="text-xs text-amber-200/90 bg-amber-400/10 border border-amber-300/25 rounded-xl px-3 py-2">
                    {t("bloodNote")}
                  </p>
                )}
                {/* Inventory cross-check: who has surplus (for needs) or who is running low (for surplus) */}
                {Array.isArray(r.matches) && (r.matches as Row[]).length > 0 && (
                  <div className="rounded-xl bg-paper/[0.04] border border-mint/15 p-2.5 space-y-2">
                    <div className="text-xs font-semibold text-paper/80">
                      {kind === "need" ? t("availableAt") : t("needsThis")}
                    </div>
                    {(r.matches as Row[]).slice(0, 3).map((m) => (
                      <div key={s(m.organization_id)} className="flex items-center justify-between gap-2">
                        <div className="text-xs text-paper/65 min-w-0">
                          <span className="font-medium text-paper/85">{s(m.org_name)}</span>
                          {s(m.org_city) && <span> · {s(m.org_city)}</span>}
                          <div>
                            {kind === "need"
                              ? t("surplusQty", { count: Number(m.surplus_quantity) || 0 })
                              : t("shortBy", { count: Number(m.shortage_quantity) || 0 })}
                            {s(m.nearest_expiry) && (
                              <> · {t("nearestExpiry")}: {new Date(s(m.nearest_expiry)).toLocaleDateString(i18n.language === "ar" ? "ar-EG" : "en-GB")}</>
                            )}
                          </div>
                        </div>
                        {Number(m.organization_id) !== user?.organization_id && (
                          <button
                            type="button" className="btn-primary !py-1 !px-2.5 text-xs shrink-0"
                            onClick={() => startChat(navigate, m.organization_id).catch((e) => setErr(apiError(e)))}
                          >
                            <MessageCircle size={13} aria-hidden="true" /> {t("message")}
                          </button>
                        )}
                      </div>
                    ))}
                    {(r.matches as Row[]).length > 3 && (
                      <div className="text-xs text-paper/45">{t("moreMatches", { count: (r.matches as Row[]).length - 3 })}</div>
                    )}
                  </div>
                )}
                <div className="pt-1">
                  {mine ? (
                    closed ? (
                      <span className="badge bg-paper/[0.07] text-paper/60 border border-mint/15">{t("postClosedBadge")}</span>
                    ) : (
                      <button type="button" className="btn-ghost !py-1.5 !px-3 text-sm" onClick={() => closePost(r.id)}>
                        {t("closePost")}
                      </button>
                    )
                  ) : (
                    <button
                      type="button" className="btn-primary !py-1.5 !px-3 text-sm"
                      onClick={() => startChat(navigate, r.organization_id).catch((e) => setErr(apiError(e)))}
                    >
                      <MessageCircle size={14} aria-hidden="true" /> {t("message")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
