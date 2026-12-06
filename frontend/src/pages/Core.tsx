import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CheckCircle2, Download, Mail, MapPin, MessageCircle, Phone, Search, Star, X } from "lucide-react";
import { api, apiError, downloadFile } from "../lib/api";
import { useAuth } from "../lib/auth";
import { CHART_COLORS, chartTheme, useTheme } from "../lib/theme";
import { Empty, ErrorBox, Loading, StatCard } from "../components/Layout";
import ProductPicker from "../components/ProductPicker";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");

function PageHead({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return (
    <header>
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="page-title mt-1.5">{title}</h1>
      <p className="page-sub">{sub}</p>
    </header>
  );
}

function SuccessBox({ text }: { text: string }) {
  return (
    <div className="rounded-2xl bg-teal-bright/10 border border-teal-bright/30 text-mint px-4 py-3 text-sm flex items-start gap-2.5" role="status">
      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-teal-bright" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

async function startChat(navigate: ReturnType<typeof useNavigate>, orgId: unknown, orderId?: unknown) {
  const r = await api.post("/messages/conversations", {
    org_id: Number(orgId),
    ...(orderId !== undefined ? { order_id: Number(orderId) } : {}),
  });
  navigate(`/messages?c=${(r.data as { id: number }).id}`);
}

function ContactInfo({ c }: { c: Row }) {
  const parts: { icon: typeof Phone; text: string }[] = [];
  if (s(c.phone)) parts.push({ icon: Phone, text: s(c.phone) });
  if (s(c.email)) parts.push({ icon: Mail, text: s(c.email) });
  if (s(c.city)) parts.push({ icon: MapPin, text: s(c.city) });
  if (parts.length === 0) return <span className="text-paper/40">—</span>;
  return (
    <span className="flex flex-col gap-0.5 text-xs text-paper/60">
      {parts.map((p, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          <p.icon size={12} className="text-teal-bright shrink-0" aria-hidden="true" />{p.text}
        </span>
      ))}
    </span>
  );
}

function statusBadge(status: string) {
  const map: Record<string, string> = {
    pending: "bg-amber-400/15 text-amber-200 border border-amber-300/25",
    accepted: "bg-teal-bright/15 text-mint border border-teal-bright/30",
    shipped: "bg-teal-brand/30 text-mint border border-teal-bright/25",
    delivered: "bg-teal-bright/20 text-paper border border-teal-bright/40",
    confirmed: "bg-teal-bright text-onaccent",
    rejected: "bg-red-500/15 text-red-200 border border-red-400/30",
    approved: "bg-teal-bright/15 text-mint border border-teal-bright/30",
    suggested: "bg-amber-400/15 text-amber-200 border border-amber-300/25",
    completed: "bg-teal-bright text-onaccent",
  };
  return map[status] ?? "bg-paper/[0.07] text-paper/75 border border-mint/15";
}

export function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const ct = chartTheme[useTheme()];
  const [data, setData] = useState<Row | null>(null);
  const [preds, setPreds] = useState<Row[]>([]);
  const [err, setErr] = useState("");
  useEffect(() => {
    api.get("/analytics/overview").then((r) => setData(r.data)).catch((e) => setErr(apiError(e)));
    api.get("/ai/predictions").then((r) => setPreds(r.data)).catch(() => {});
  }, []);
  if (err) return <ErrorBox text={err} />;
  if (!data) return <Loading />;
  const chart = preds.slice(0, 8).map((p) => ({ name: `P${p.product_id}`, demand: Number(p.predicted_demand), stock: Number(p.current_stock) }));
  return (
    <div className="space-y-6">
      <PageHead
        eyebrow={t("overview")}
        title={`${t("welcomeBack")}, ${user?.full_name ?? ""}`}
        sub={`${s(user?.role).replaceAll("_", " ")} · ${t("descDashboard")}`}
      />
      <div className="flex gap-2 flex-wrap">
        <button className="btn-ghost !py-1.5 !px-3 text-sm" onClick={() => downloadFile("/reports/expiry.csv", "expiry.csv").catch((e) => setErr(apiError(e)))}>
          <Download size={14} aria-hidden="true" /> {t("exportExpiry")}
        </button>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {"total_organizations" in data && <StatCard label={t("organizations")} value={s(data.total_organizations)} />}
        {"total_products" in data && <StatCard label={t("productsCount")} value={s(data.total_products)} />}
        <StatCard label={t("inventoryValue")} value={s(data.inventory_value)} />
        <StatCard label={t("lowStock")} value={s(data.low_stock_products)} />
        <StatCard label={t("expiring")} value={s(data.expiring_products)} />
        <StatCard label={t("activeOrders")} value={s(data.active_orders)} />
        <StatCard label={t("bloodUnits")} value={s(data.blood_units_total)} />
        {"unread_notifications" in data && <StatCard label={t("notifications")} value={s(data.unread_notifications)} hint={t("unread")} />}
      </div>
      <div className="card">
        <h2 className="font-display font-semibold text-paper">{t("demandVsStock")}</h2>
        <p className="text-xs text-paper/45 mt-1">{t("baselineNote")}</p>
        {chart.length === 0 ? <p className="text-sm text-paper/50 mt-4">{t("noForecasts")}</p> : (
          <div className="h-64 mt-4"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart}>
              <CartesianGrid stroke={ct.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: ct.tick, fontSize: 12 }} axisLine={{ stroke: ct.axis }} tickLine={false} />
              <YAxis tick={{ fill: ct.tick, fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ background: ct.tooltipBg, border: `1px solid ${ct.tooltipBorder}`, borderRadius: 12, color: ct.tooltipColor }}
                labelStyle={{ color: ct.tooltipLabel }}
                cursor={{ fill: ct.cursor }}
              />
              <Bar dataKey="demand" fill={CHART_COLORS[1]} name={t("predictedDemand")} radius={[6, 6, 0, 0]} />
              <Bar dataKey="stock" fill={CHART_COLORS[0]} name={t("currentStock")} radius={[6, 6, 0, 0]} />
            </BarChart></ResponsiveContainer></div>
        )}
      </div>
    </div>
  );
}

export function InventoryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [products, setProducts] = useState<Row[]>([]);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ product_id: "", batch_number: "", quantity: "", manufacturing_date: "", expiry_date: "", reorder_level: "", unit_cost: "" });
  const load = () => api.get("/inventory").then((r) => setRows(r.data)).catch((e) => setErr(apiError(e)));
  useEffect(() => { load(); api.get("/products").then((r) => setProducts(r.data)).catch(() => {}); }, []);
  const nameOf = (id: unknown) => s(products.find((p) => p.id === id)?.name || id);
  async function add(e: FormEvent) {
    e.preventDefault(); setErr(""); setMsg("");
    if (!form.product_id) { setErr("Select or add a product first."); return; }
    try {
      await api.post("/inventory", { product_id: Number(form.product_id), batch_number: form.batch_number, quantity: Number(form.quantity), manufacturing_date: form.manufacturing_date || null, expiry_date: form.expiry_date || null, reorder_level: Number(form.reorder_level), unit_cost: Number(form.unit_cost) });
      setMsg("Inventory item added."); setForm({ product_id: "", batch_number: "", quantity: "", manufacturing_date: "", expiry_date: "", reorder_level: "", unit_cost: "" }); load();
    } catch (ex) { setErr(apiError(ex)); }
  }
  async function adjust(id: unknown, delta: number) {
    try { await api.post(`/inventory/${id}/adjust`, { change_qty: delta, reason: "adjustment" }); load(); } catch (ex) { setErr(apiError(ex)); }
  }
  return (
    <div className="space-y-5">
      <PageHead eyebrow={t("inventory")} title={t("inventory")} sub={t("descInventory")} />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn-primary justify-center !py-3 text-base" onClick={() => navigate("/stock-board?kind=need")}>
          {t("iNeed")}
        </button>
        <button type="button" className="btn-primary justify-center !py-3 text-base" onClick={() => navigate("/stock-board?kind=surplus")}>
          {t("iHaveSurplus")}
        </button>
      </div>
      <div className="flex gap-2 flex-wrap">
        <button className="btn-ghost !py-1.5 !px-3 text-sm" onClick={() => downloadFile("/reports/inventory.csv", "inventory.csv").catch((e) => setErr(apiError(e)))}>
          <Download size={14} aria-hidden="true" /> {t("exportInventory")}
        </button>
        <button className="btn-ghost !py-1.5 !px-3 text-sm" onClick={() => downloadFile("/reports/expiry.csv", "expiry.csv").catch((e) => setErr(apiError(e)))}>
          <Download size={14} aria-hidden="true" /> {t("exportExpiry")}
        </button>
      </div>
      {err && <ErrorBox text={err} />}{msg && <SuccessBox text={msg} />}
      <form onSubmit={add} className="card grid md:grid-cols-3 gap-3">
        <ProductPicker value={form.product_id ? Number(form.product_id) : null}
          onChange={(p) => setForm({ ...form, product_id: p ? String(p.id) : "" })} />
        <input className="input" required placeholder={t("batchNumber")} value={form.batch_number} onChange={(e) => setForm({ ...form, batch_number: e.target.value })} aria-label={t("batchNumber")} />
        <input className="input" required type="number" min="0" placeholder={t("quantity")} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} aria-label={t("quantity")} />
        <label className="block">
          <span className="block text-xs text-paper/50 mb-1">{t("manufacturingDate")}</span>
          <input className="input" type="date" value={form.manufacturing_date} onChange={(e) => setForm({ ...form, manufacturing_date: e.target.value })} aria-label={t("manufacturingDate")} />
        </label>
        <label className="block">
          <span className="block text-xs text-paper/50 mb-1">{t("expiryDate")}</span>
          <input className="input" required type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} aria-label={t("expiryDate")} />
        </label>
        <input className="input" type="number" min="0" placeholder={t("reorderLevel")} value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} aria-label={t("reorderLevel")} />
        <button className="btn-primary justify-center">{t("addBatch")}</button>
      </form>
      {rows.length === 0 ? <Empty text="No inventory yet. Add your first batch above." /> : (
        <div className="card overflow-x-auto"><table className="tbl min-w-[640px]">
          <thead><tr><th>Product</th><th>Batch</th><th>Qty</th><th>Reorder</th><th>{t("manufacturingDate")}</th><th>Expiry</th><th>Actions</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={s(r.id)}>
              <td className="font-medium text-paper">{nameOf(r.product_id)}</td>
              <td>{s(r.batch_number)}</td>
              <td>{Number(r.quantity) <= Number(r.reorder_level) ? <span className="badge bg-red-500/15 text-red-200 border border-red-400/30">{s(r.quantity)} low</span> : s(r.quantity)}</td>
              <td>{s(r.reorder_level)}</td><td>{s(r.manufacturing_date) || "—"}</td><td>{s(r.expiry_date) || "—"}</td>
              <td><span className="flex gap-2"><button className="btn-ghost !py-1 !px-3" onClick={() => adjust(r.id, 10)}>+10</button><button className="btn-ghost !py-1 !px-3" onClick={() => adjust(r.id, -1)}>−1</button></span></td>
            </tr>))}</tbody></table></div>
      )}
    </div>
  );
}

export function ProductsPage() {
  const { t } = useTranslation();
  const [offers, setOffers] = useState<Row[]>([]);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [p, setP] = useState({ name: "", generic_name: "", category: "", unit: "unit", description: "" });
  const [o, setO] = useState({ product_id: "", price: "", quantity_available: "", delivery_days: "3" });
  const load = () => { api.get("/offers/mine").then((r) => setOffers(r.data)).catch(() => {}); };
  useEffect(load, []);
  async function addProduct(e: FormEvent) { e.preventDefault(); try { await api.post("/products", p); setMsg("Product created."); load(); } catch (ex) { setErr(apiError(ex)); } }
  async function addOffer(e: FormEvent) { e.preventDefault(); if (!o.product_id) { setErr("Select or add a product first."); return; } try { await api.post("/offers", { product_id: Number(o.product_id), price: Number(o.price), quantity_available: Number(o.quantity_available), delivery_days: Number(o.delivery_days) }); setMsg("Offer published to marketplace."); load(); } catch (ex) { setErr(apiError(ex)); } }
  return (
    <div className="space-y-5">
      <PageHead eyebrow={t("products")} title={t("products")} sub={t("descProducts")} />
      {err && <ErrorBox text={err} />}{msg && <SuccessBox text={msg} />}
      <div className="grid lg:grid-cols-2 gap-5">
        <form onSubmit={addProduct} className="card space-y-3"><h2 className="font-display font-semibold text-paper">New product</h2>
          <input className="input" required placeholder="Name" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} aria-label="Name" />
          <input className="input" placeholder="Generic name" value={p.generic_name} onChange={(e) => setP({ ...p, generic_name: e.target.value })} aria-label="Generic name" />
          <input className="input" placeholder="Category" value={p.category} onChange={(e) => setP({ ...p, category: e.target.value })} aria-label="Category" />
          <button className="btn-primary">Create product</button></form>
        <form onSubmit={addOffer} className="card space-y-3"><h2 className="font-display font-semibold text-paper">Publish offer</h2>
          <ProductPicker value={o.product_id ? Number(o.product_id) : null}
            onChange={(p) => setO({ ...o, product_id: p ? String(p.id) : "" })} />
          <input className="input" required type="number" step="0.01" min="0" placeholder="Price" value={o.price} onChange={(e) => setO({ ...o, price: e.target.value })} aria-label="Price" />
          <input className="input" required type="number" min="0" placeholder="Quantity available" value={o.quantity_available} onChange={(e) => setO({ ...o, quantity_available: e.target.value })} aria-label="Quantity available" />
          <input className="input" type="number" min="0" placeholder="Delivery days" value={o.delivery_days} onChange={(e) => setO({ ...o, delivery_days: e.target.value })} aria-label="Delivery days" />
          <button className="btn-primary">Publish offer</button></form>
      </div>
      <div className="card"><h2 className="font-display font-semibold text-paper mb-2">My offers ({offers.length})</h2>
        {offers.length === 0 ? <p className="text-sm text-paper/50">No offers yet.</p> : offers.map((x) => <div key={s(x.id)} className="text-sm py-2.5 border-b border-mint/[0.07] last:border-0 text-paper/80">Product #{s(x.product_id)} — {s(x.price)} · qty {s(x.quantity_available)} · {s(x.delivery_days)}d</div>)}
      </div>
    </div>
  );
}

export function MarketplacePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [q, setQ] = useState(""); const [results, setResults] = useState<Row[]>([]); const [best, setBest] = useState<unknown>(null);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState(""); const [qty, setQty] = useState("5");
  async function search(e?: FormEvent) {
    e?.preventDefault(); setErr("");
    try { const r = await api.get("/marketplace/search", { params: { q, needed_qty: Number(qty) || 1 } }); setResults(r.data.results); setBest(r.data.recommended_offer_id); }
    catch (ex) { setErr(apiError(ex)); }
  }
  useEffect(() => { search(); }, []);
  async function order(r: Row) {
    setMsg(""); setErr("");
    try { const res = await api.post("/orders", { supplier_org_id: r.supplier_org_id, items: [{ product_id: r.product_id, quantity: Number(qty) || 1 }] }); setMsg(`Order #${res.data.id} created (pending supplier review).`); }
    catch (ex) { setErr(apiError(ex)); }
  }
  async function messageSupplier(r: Row) {
    setErr("");
    try { await startChat(navigate, r.supplier_org_id); } catch (ex) { setErr(apiError(ex)); }
  }
  return (
    <div className="space-y-5">
      <PageHead eyebrow={t("marketplace")} title={t("marketplace")} sub={t("descMarketplace")} />
      {err && <ErrorBox text={err} />}{msg && <SuccessBox text={msg} />}
      <form onSubmit={search} className="card flex gap-3 flex-wrap">
        <span className="relative flex-1 min-w-52">
          <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-mint/50" aria-hidden="true" />
          <input className="input !ps-10" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("search")} />
        </span>
        <input className="input w-28" type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Needed quantity" />
        <button className="btn-primary">{t("compare")}</button>
      </form>
      <p className="text-xs text-paper/45">Score = price 40% · availability 25% · delivery 20% · reliability 15%. Recommendation needs your confirmation.</p>
      {results.length === 0 ? <Empty text="No supplier offers match. Try another search." /> : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">{results.map((r) => (
          <div key={s(r.offer_id)} className={`card relative ${r.offer_id === best ? "ring-1 ring-teal-bright/60 !border-teal-bright/50" : ""}`}>
            <div className="flex items-start justify-between gap-3"><strong className="font-display text-paper">{s(r.product_name)}</strong>{r.offer_id === best && <span className="badge bg-teal-bright text-onaccent shrink-0">{t("bestMatch")}</span>}</div>
            <div className="text-sm text-paper/55 mt-1">{s(r.supplier_name)} · {s(r.supplier_city)}</div>
            <div className="text-sm mt-3 text-paper/75 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Price <strong className="text-paper">{s(r.price)}</strong></span><span aria-hidden="true">·</span>
              <span>Stock {s(r.quantity_available)}</span><span aria-hidden="true">·</span>
              <span>{s(r.delivery_days)}d</span><span aria-hidden="true">·</span>
              {r.supplier_rating != null ? (
                <span className="inline-flex items-center gap-1">
                  <Star size={13} className="text-teal-bright fill-teal-bright" aria-hidden="true" /> {s(r.supplier_rating)}
                  <span className="text-paper/45">({t("ratingsCount", { count: Number(r.supplier_ratings_count) || 0 })})</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-paper/45">
                  <Star size={13} aria-hidden="true" /> {t("noRatingsYet")}
                </span>
              )}
            </div>
            <div className="flex items-end gap-2 mt-4">
              <span className="font-display text-3xl font-bold text-paper leading-none">{s(r.score)}</span>
              <span className="text-sm text-paper/40">/100</span>
              <span className="flex-1 h-1.5 rounded-full bg-paper/10 overflow-hidden ms-2" aria-hidden="true">
                <span className="block h-full rounded-full bg-gradient-to-r from-teal-brand to-teal-bright" style={{ width: `${Math.min(100, Number(r.score) || 0)}%` }} />
              </span>
            </div>
            <div className="flex gap-2 mt-4">
              <button className="btn-primary flex-1 justify-center" onClick={() => order(r)}>Order {qty}</button>
              <button className="btn-ghost justify-center" onClick={() => messageSupplier(r)}>
                <MessageCircle size={15} aria-hidden="true" /> {t("message")}
              </button>
            </div>
          </div>))}</div>
      )}
    </div>
  );
}

export function OrdersPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const load = () => api.get("/orders").then((r) => setRows(r.data)).catch((e) => setErr(apiError(e)));
  useEffect(() => { load(); }, []);
  async function messageCounterparty(o: Row) {
    setErr("");
    const cp = (o.counterparty ?? {}) as Row;
    const orgId = cp.id ?? (o.buyer_org_id === user?.organization_id ? o.supplier_org_id : o.buyer_org_id);
    try { await startChat(navigate, orgId, o.id); } catch (ex) { setErr(apiError(ex)); }
  }
  async function setStatus(id: unknown, status: string) {
    setErr(""); setMsg("");
    try { await api.post(`/orders/${id}/status`, { status }); setMsg(`Order #${id} → ${status}`); load(); } catch (ex) { setErr(apiError(ex)); }
  }
  const [ratingOrder, setRatingOrder] = useState<Row | null>(null);
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState("");
  async function submitRating() {
    if (!ratingOrder) return;
    setErr(""); setMsg("");
    try {
      await api.post(`/orders/${ratingOrder.id}/rate`, { stars, comment: comment.trim() || null });
      setMsg(`${t("yourRating")}: ${stars}★`);
      setRatingOrder(null); setComment(""); setStars(5);
      load();
    } catch (ex) { setErr(apiError(ex)); }
  }
  const nextFor = (o: Row): [string, string][] => {
    const isSupplier = o.supplier_org_id === user?.organization_id;
    const st = s(o.status);
    if (isSupplier && st === "pending") return [["accepted", "Accept"], ["rejected", "Reject"]];
    if (isSupplier && st === "accepted") return [["shipped", "Mark shipped"]];
    if (isSupplier && st === "shipped") return [["delivered", "Mark delivered"]];
    if (!isSupplier && st === "delivered") return [["confirmed", "Confirm receipt (+ inventory)"]];
    return [];
  };
  return (
    <div className="space-y-5">
      <PageHead eyebrow={t("orders")} title={t("orders")} sub={t("descOrders")} />
      <div className="flex gap-2 flex-wrap">
        <button className="btn-ghost !py-1.5 !px-3 text-sm" onClick={() => downloadFile("/reports/orders.csv", "orders.csv").catch((e) => setErr(apiError(e)))}>
          <Download size={14} aria-hidden="true" /> {t("exportOrders")}
        </button>
      </div>
      {err && <ErrorBox text={err} />}{msg && <SuccessBox text={msg} />}
      {rows.length === 0 ? <Empty text="No orders yet. Create one from the Marketplace." /> : (
        <div className="card overflow-x-auto"><table className="tbl min-w-[760px]">
          <thead><tr><th>#</th><th>Buyer</th><th>Supplier</th><th>{t("contact")}</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{rows.map((o) => { const cp = (o.counterparty ?? {}) as Row; return <tr key={s(o.id)}>
            <td className="font-medium text-paper">{s(o.id)}</td>
            <td>Org {s(o.buyer_org_id)}</td><td>Org {s(o.supplier_org_id)}</td>
            <td>{cp.id ? <span className="flex flex-col gap-0.5"><span className="font-medium text-paper text-sm">{s(cp.name)}</span><ContactInfo c={cp} /></span> : <span className="text-paper/40">—</span>}</td>
            <td>{s(o.total_amount)}</td>
            <td><span className={`badge ${statusBadge(s(o.status))}`}>{s(o.status)}</span></td>
            <td><span className="flex flex-wrap gap-2">{nextFor(o).map(([st, label]) => <button key={st} className="btn-ghost !py-1 !px-3" onClick={() => setStatus(o.id, st)}>{label}</button>)}
              <button className="btn-ghost !py-1 !px-3" onClick={() => messageCounterparty(o)}><MessageCircle size={13} aria-hidden="true" /> {t("message")}</button>
              {s(o.status) === "confirmed" && o.buyer_org_id === user?.organization_id && (o.rated ? (
                <span className="inline-flex items-center gap-1 text-sm text-paper/70" aria-label={`${t("yourRating")}: ${s(o.my_rating)}`}>
                  {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={13} className={n <= Math.round(Number(o.my_rating) || 0) ? "text-teal-bright fill-teal-bright" : "text-paper/30"} aria-hidden="true" />)}
                  {s(o.my_rating)}
                </span>
              ) : (
                <button className="btn-ghost !py-1 !px-3" onClick={() => { setRatingOrder(o); setStars(5); setComment(""); }}>
                  <Star size={13} aria-hidden="true" /> {t("rateSupplier")}
                </button>
              ))}</span></td>
          </tr>; })}</tbody></table></div>
      )}
      {ratingOrder && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={t("rateSupplier")}>
          <div className="card w-full max-w-sm space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display font-semibold text-paper">{t("rateSupplier")} · #{s(ratingOrder.id)}</h2>
              <button className="btn-ghost !py-1 !px-2" onClick={() => setRatingOrder(null)} aria-label={t("close")}>
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center gap-1.5" role="radiogroup" aria-label={t("yourRating")}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n}`}
                  className="p-1 rounded-lg hover:bg-paper/10 transition" onClick={() => setStars(n)}>
                  <Star size={26} className={n <= stars ? "text-teal-bright fill-teal-bright" : "text-paper/30"} aria-hidden="true" />
                </button>))}
              <span className="ms-2 text-sm text-paper/60">{stars}/5</span>
            </div>
            <textarea className="input" rows={3} placeholder={t("ratingCommentPlaceholder")}
              value={comment} onChange={(e) => setComment(e.target.value)} aria-label={t("ratingCommentPlaceholder")} />
            <div className="flex gap-2">
              <button className="btn-primary flex-1 justify-center" onClick={submitRating}>{t("submitRating")}</button>
              <button className="btn-ghost justify-center" onClick={() => setRatingOrder(null)}>{t("cancel")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
