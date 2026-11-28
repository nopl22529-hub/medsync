import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, apiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Empty, ErrorBox, Loading, StatCard } from "../components/Layout";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");

export function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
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
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900">{t("dashboard")} — {user?.full_name}</h1>
        <p className="text-sm text-slate-500">{s(user?.role).replaceAll("_", " ")} · {t("demo")}</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {"total_organizations" in data && <StatCard label="Organizations" value={s(data.total_organizations)} />}
        {"total_products" in data && <StatCard label="Products" value={s(data.total_products)} />}
        <StatCard label={t("inventoryValue")} value={s(data.inventory_value)} />
        <StatCard label={t("lowStock")} value={s(data.low_stock_products)} />
        <StatCard label={t("expiring")} value={s(data.expiring_products)} />
        <StatCard label={t("activeOrders")} value={s(data.active_orders)} />
        <StatCard label="Blood units" value={s(data.blood_units_total)} />
        {"unread_notifications" in data && <StatCard label={t("notifications")} value={s(data.unread_notifications)} hint="unread" />}
      </div>
      <div className="card">
        <h2 className="font-bold text-navy-900">Demand forecast vs stock (baseline, simulated)</h2>
        <p className="text-xs text-slate-500">{t("simulatedNote")}</p>
        {chart.length === 0 ? <p className="text-sm text-slate-500 mt-3">No forecasts yet — run one from AI Insights.</p> : (
          <div className="h-64 mt-3"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis /><Tooltip />
              <Bar dataKey="demand" fill="#22B8CF" name="Predicted demand" /><Bar dataKey="stock" fill="#0E7C7B" name="Current stock" />
            </BarChart></ResponsiveContainer></div>
        )}
      </div>
    </div>
  );
}

export function InventoryPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [products, setProducts] = useState<Row[]>([]);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ product_id: "", batch_number: "", quantity: "10", expiry_date: "", reorder_level: "20", unit_cost: "10" });
  const load = () => api.get("/inventory").then((r) => setRows(r.data)).catch((e) => setErr(apiError(e)));
  useEffect(() => { load(); api.get("/products").then((r) => setProducts(r.data)).catch(() => {}); }, []);
  const nameOf = (id: unknown) => s(products.find((p) => p.id === id)?.name || id);
  async function add(e: FormEvent) {
    e.preventDefault(); setErr(""); setMsg("");
    try {
      await api.post("/inventory", { product_id: Number(form.product_id), batch_number: form.batch_number, quantity: Number(form.quantity), expiry_date: form.expiry_date || null, reorder_level: Number(form.reorder_level), unit_cost: Number(form.unit_cost) });
      setMsg("Inventory item added."); load();
    } catch (ex) { setErr(apiError(ex)); }
  }
  async function adjust(id: unknown, delta: number) {
    try { await api.post(`/inventory/${id}/adjust`, { change_qty: delta, reason: "adjustment" }); load(); } catch (ex) { setErr(apiError(ex)); }
  }
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy-900">Inventory</h1>
      {err && <ErrorBox text={err} />}{msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 text-sm">{msg}</div>}
      <form onSubmit={add} className="card grid md:grid-cols-3 gap-3">
        <select className="input" required value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })}>
          <option value="">Select product…</option>{products.map((p) => <option key={s(p.id)} value={s(p.id)}>{s(p.name)}</option>)}
        </select>
        <input className="input" required placeholder="Batch number" value={form.batch_number} onChange={(e) => setForm({ ...form, batch_number: e.target.value })} />
        <input className="input" required type="number" min="0" placeholder="Quantity" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
        <input className="input" type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} />
        <input className="input" type="number" min="0" placeholder="Reorder level" value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} />
        <button className="btn-primary justify-center">Add batch</button>
      </form>
      {rows.length === 0 ? <Empty text="No inventory yet. Add your first batch above." /> : (
        <div className="card overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Product</th><th>Batch</th><th>Qty</th><th>Reorder</th><th>Expiry</th><th>Actions</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={s(r.id)} className="border-b last:border-0">
              <td className="py-2 font-medium">{nameOf(r.product_id)}{Boolean(r.is_demo) && <span className="badge bg-amber-100 text-amber-700 ml-2">demo</span>}</td>
              <td>{s(r.batch_number)}</td>
              <td>{Number(r.quantity) <= Number(r.reorder_level) ? <span className="badge bg-red-100 text-red-700">{s(r.quantity)} low</span> : s(r.quantity)}</td>
              <td>{s(r.reorder_level)}</td><td>{s(r.expiry_date) || "—"}</td>
              <td className="space-x-2"><button className="btn-ghost !py-1" onClick={() => adjust(r.id, 10)}>+10</button><button className="btn-ghost !py-1" onClick={() => adjust(r.id, -1)}>−1</button></td>
            </tr>))}</tbody></table></div>
      )}
    </div>
  );
}

export function ProductsPage() {
  const [products, setProducts] = useState<Row[]>([]); const [offers, setOffers] = useState<Row[]>([]);
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [p, setP] = useState({ name: "", generic_name: "", category: "", unit: "unit", description: "" });
  const [o, setO] = useState({ product_id: "", price: "", quantity_available: "", delivery_days: "3" });
  const load = () => { api.get("/products").then((r) => setProducts(r.data)).catch((e) => setErr(apiError(e))); api.get("/offers/mine").then((r) => setOffers(r.data)).catch(() => {}); };
  useEffect(load, []);
  async function addProduct(e: FormEvent) { e.preventDefault(); try { await api.post("/products", p); setMsg("Product created."); load(); } catch (ex) { setErr(apiError(ex)); } }
  async function addOffer(e: FormEvent) { e.preventDefault(); try { await api.post("/offers", { product_id: Number(o.product_id), price: Number(o.price), quantity_available: Number(o.quantity_available), delivery_days: Number(o.delivery_days) }); setMsg("Offer published to marketplace."); load(); } catch (ex) { setErr(apiError(ex)); } }
  return (
    <div className="space-y-5"><h1 className="text-2xl font-extrabold text-navy-900">Products & Offers</h1>
      {err && <ErrorBox text={err} />}{msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 text-sm">{msg}</div>}
      <div className="grid lg:grid-cols-2 gap-5">
        <form onSubmit={addProduct} className="card space-y-3"><h2 className="font-bold">New product</h2>
          <input className="input" required placeholder="Name" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
          <input className="input" placeholder="Generic name" value={p.generic_name} onChange={(e) => setP({ ...p, generic_name: e.target.value })} />
          <input className="input" placeholder="Category" value={p.category} onChange={(e) => setP({ ...p, category: e.target.value })} />
          <button className="btn-primary">Create product</button></form>
        <form onSubmit={addOffer} className="card space-y-3"><h2 className="font-bold">Publish offer</h2>
          <select className="input" required value={o.product_id} onChange={(e) => setO({ ...o, product_id: e.target.value })}><option value="">Select product…</option>{products.map((x) => <option key={s(x.id)} value={s(x.id)}>{s(x.name)}</option>)}</select>
          <input className="input" required type="number" step="0.01" min="0" placeholder="Price" value={o.price} onChange={(e) => setO({ ...o, price: e.target.value })} />
          <input className="input" required type="number" min="0" placeholder="Quantity available" value={o.quantity_available} onChange={(e) => setO({ ...o, quantity_available: e.target.value })} />
          <input className="input" type="number" min="0" placeholder="Delivery days" value={o.delivery_days} onChange={(e) => setO({ ...o, delivery_days: e.target.value })} />
          <button className="btn-primary">Publish offer</button></form>
      </div>
      <div className="card"><h2 className="font-bold mb-2">My offers ({offers.length})</h2>
        {offers.length === 0 ? <p className="text-sm text-slate-500">No offers yet.</p> : offers.map((x) => <div key={s(x.id)} className="text-sm py-1 border-b last:border-0">Product #{s(x.product_id)} — {s(x.price)} · qty {s(x.quantity_available)} · {s(x.delivery_days)}d</div>)}
      </div>
    </div>
  );
}

export function MarketplacePage() {
  const { t } = useTranslation();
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
  return (
    <div className="space-y-5"><h1 className="text-2xl font-extrabold text-navy-900">{t("marketplace")}</h1>
      {err && <ErrorBox text={err} />}{msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 text-sm">{msg}</div>}
      <form onSubmit={search} className="card flex gap-3 flex-wrap">
        <input className="input flex-1 min-w-52" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <input className="input w-28" type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Needed quantity" />
        <button className="btn-primary">{t("compare")}</button>
      </form>
      <p className="text-xs text-slate-500">Score = price 40% · availability 25% · delivery 20% · reliability 15%. Recommendation needs your confirmation.</p>
      {results.length === 0 ? <Empty text="No supplier offers match. Try another search." /> : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">{results.map((r) => (
          <div key={s(r.offer_id)} className={`card ${r.offer_id === best ? "ring-2 ring-teal-brand" : ""}`}>
            <div className="flex justify-between"><strong>{s(r.product_name)}</strong>{r.offer_id === best && <span className="badge bg-teal-brand text-white">{t("bestMatch")}</span>}</div>
            <div className="text-sm text-slate-600 mt-1">{s(r.supplier_name)} · {s(r.supplier_city)}</div>
            <div className="text-sm mt-2">Price <strong>{s(r.price)}</strong> · Stock {s(r.quantity_available)} · {s(r.delivery_days)}d · ★ {s(r.rating)}</div>
            <div className="text-2xl font-extrabold text-navy-900 mt-2">{s(r.score)}<span className="text-sm text-slate-400">/100</span></div>
            <button className="btn-primary mt-3 w-full justify-center" onClick={() => order(r)}>Order {qty}</button>
          </div>))}</div>
      )}
    </div>
  );
}

export function OrdersPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const load = () => api.get("/orders").then((r) => setRows(r.data)).catch((e) => setErr(apiError(e)));
  useEffect(() => { load(); }, []);
  async function setStatus(id: unknown, status: string) {
    setErr(""); setMsg("");
    try { await api.post(`/orders/${id}/status`, { status }); setMsg(`Order #${id} → ${status}`); load(); } catch (ex) { setErr(apiError(ex)); }
  }
  async function rate(id: unknown) {
    try { await api.post(`/orders/${id}/rate`, { rating: 5, comment: "Rated from dashboard" }); setMsg("Thanks — supplier rated 5★."); } catch (ex) { setErr(apiError(ex)); }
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
    <div className="space-y-5"><h1 className="text-2xl font-extrabold text-navy-900">Orders</h1>
      {err && <ErrorBox text={err} />}{msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 text-sm">{msg}</div>}
      {rows.length === 0 ? <Empty text="No orders yet. Create one from the Marketplace." /> : (
        <div className="card overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">#</th><th>Buyer</th><th>Supplier</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{rows.map((o) => <tr key={s(o.id)} className="border-b last:border-0">
            <td className="py-2">{s(o.id)}{Boolean(o.is_demo) && <span className="badge bg-amber-100 text-amber-700 ml-1">demo</span>}</td>
            <td>Org {s(o.buyer_org_id)}</td><td>Org {s(o.supplier_org_id)}</td><td>{s(o.total_amount)}</td>
            <td><span className="badge bg-slate-100 text-slate-700">{s(o.status)}</span></td>
            <td className="space-x-2 py-1">{nextFor(o).map(([st, label]) => <button key={st} className="btn-ghost !py-1" onClick={() => setStatus(o.id, st)}>{label}</button>)}
              {s(o.status) === "confirmed" && o.buyer_org_id === user?.organization_id && <button className="btn-ghost !py-1" onClick={() => rate(o.id)}>Rate ★5</button>}</td>
          </tr>)}</tbody></table></div>
      )}
    </div>
  );
}
