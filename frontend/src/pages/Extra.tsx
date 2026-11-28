import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, apiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Empty, ErrorBox } from "../components/Layout";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");

export function BloodPage() {
  const { user } = useAuth();
  const [avail, setAvail] = useState<Row[]>([]); const [units, setUnits] = useState<Row[]>([]);
  const [reqs, setReqs] = useState<Row[]>([]); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [unit, setUnit] = useState({ blood_group: "O+", units: "5", expiry_date: "", batch_code: "" });
  const [req, setReq] = useState({ blood_group: "O+", units_needed: "1", urgency: "normal", notes: "" });
  const load = () => {
    api.get("/blood/availability").then((r) => setAvail(r.data)).catch((e) => setErr(apiError(e)));
    api.get("/blood/requests").then((r) => setReqs(r.data)).catch(() => {});
    if (user?.role === "bloodbank_admin") api.get("/blood/units").then((r) => setUnits(r.data)).catch(() => {});
  };
  useEffect(load, []);
  async function addUnit(e: FormEvent) { e.preventDefault(); try { await api.post("/blood/units", { ...unit, units: Number(unit.units), expiry_date: unit.expiry_date || null }); setMsg("Blood units recorded."); load(); } catch (ex) { setErr(apiError(ex)); } }
  async function addReq(e: FormEvent) { e.preventDefault(); try { await api.post("/blood/requests", { ...req, units_needed: Number(req.units_needed) }); setMsg("Request sent for manual blood-bank review (no automatic allocation)."); load(); } catch (ex) { setErr(apiError(ex)); } }
  async function review(id: unknown, accept: boolean) { try { await api.post(`/blood/requests/${id}/review`, { accept }); setMsg(`Request #${id} ${accept ? "accepted" : "rejected"}.`); load(); } catch (ex) { setErr(apiError(ex)); } }
  return (
    <div className="space-y-5"><h1 className="text-2xl font-extrabold text-navy-900">Blood Bank</h1>
      <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2">MedSync never auto-allocates blood. Every request needs blood-bank admin review. Compatibility info is informational only.</p>
      {err && <ErrorBox text={err} />}{msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 text-sm">{msg}</div>}
      {user?.role === "bloodbank_admin" && (
        <form onSubmit={addUnit} className="card flex gap-3 flex-wrap"><strong className="w-full">Record units</strong>
          <select className="input w-28" value={unit.blood_group} onChange={(e) => setUnit({ ...unit, blood_group: e.target.value })}>{["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((g) => <option key={g}>{g}</option>)}</select>
          <input className="input w-28" type="number" min="0" value={unit.units} onChange={(e) => setUnit({ ...unit, units: e.target.value })} />
          <input className="input w-44" type="date" value={unit.expiry_date} onChange={(e) => setUnit({ ...unit, expiry_date: e.target.value })} />
          <button className="btn-primary">Add</button>
          <div className="w-full text-sm text-slate-600">My stock: {units.map((u) => `${s(u.blood_group)}:${s(u.units)}`).join(" · ") || "—"}</div>
        </form>
      )}
      {user?.role === "hospital_admin" && (
        <form onSubmit={addReq} className="card flex gap-3 flex-wrap"><strong className="w-full">Request blood</strong>
          <select className="input w-28" value={req.blood_group} onChange={(e) => setReq({ ...req, blood_group: e.target.value })}>{["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((g) => <option key={g}>{g}</option>)}</select>
          <input className="input w-28" type="number" min="1" value={req.units_needed} onChange={(e) => setReq({ ...req, units_needed: e.target.value })} />
          <select className="input w-36" value={req.urgency} onChange={(e) => setReq({ ...req, urgency: e.target.value })}><option>normal</option><option>urgent</option><option>emergency</option></select>
          <button className="btn-primary">Send request</button></form>
      )}
      <div className="card"><h2 className="font-bold mb-2">Availability across blood banks</h2>
        {avail.length === 0 ? <p className="text-sm text-slate-500">No availability recorded.</p> : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">{avail.slice(0, 16).map((a, i) => <div key={i} className="rounded-xl bg-slate-50 p-3 text-sm"><strong>{s(a.blood_group)}</strong> · {s(a.units)} units<br />{s(a.bloodbank_name)}<br /><span className="text-slate-400">exp {s(a.expiry_date) || "—"}</span></div>)}</div>)}
      </div>
      <div className="card"><h2 className="font-bold mb-2">Requests</h2>
        {reqs.length === 0 ? <p className="text-sm text-slate-500">No requests.</p> : reqs.map((r) => (
          <div key={s(r.id)} className="flex flex-wrap gap-3 items-center py-2 border-b last:border-0 text-sm">
            <span>#{s(r.id)} {s(r.blood_group)} ×{s(r.units_needed)} · {s(r.urgency)}</span>
            <span className="badge bg-slate-100 text-slate-700">{s(r.status)}</span>
            {user?.role === "bloodbank_admin" && s(r.status) === "pending" && <><button className="btn-primary !py-1" onClick={() => review(r.id, true)}>Accept</button><button className="btn-ghost !py-1" onClick={() => review(r.id, false)}>Reject</button></>}
          </div>))}
      </div>
    </div>
  );
}

export function AiPage() {
  const { t } = useTranslation();
  const [products, setProducts] = useState<Row[]>([]); const [preds, setPreds] = useState<Row[]>([]);
  const [transfers, setTransfers] = useState<Row[]>([]); const [pid, setPid] = useState("");
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const load = () => { api.get("/ai/predictions").then((r) => setPreds(r.data)).catch(() => {}); api.get("/ai/transfers").then((r) => setTransfers(r.data)).catch(() => {}); };
  useEffect(() => { api.get("/products").then((r) => setProducts(r.data)).catch(() => {}); load(); }, []);
  async function forecast() { try { await api.post(`/ai/forecast/${pid}`); setMsg("Forecast generated (baseline model)."); load(); } catch (ex) { setErr(apiError(ex)); } }
  async function suggest() { try { const r = await api.post("/ai/redistribution/suggest"); setMsg(`${r.data.length} redistribution suggestion(s) created — approval required.`); load(); } catch (ex) { setErr(apiError(ex)); } }
  async function decide(id: unknown, approve: boolean) { try { await api.post(`/ai/transfers/${id}/decide`, { approve }); setMsg(`Transfer #${id} ${approve ? "completed" : "rejected"}.`); load(); } catch (ex) { setErr(apiError(ex)); } }
  return (
    <div className="space-y-5"><h1 className="text-2xl font-extrabold text-navy-900">AI Insights</h1>
      <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2">{t("simulatedNote")}</p>
      {err && <ErrorBox text={err} />}{msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 text-sm">{msg}</div>}
      <div className="card flex gap-3 flex-wrap">
        <select className="input flex-1 min-w-52" value={pid} onChange={(e) => setPid(e.target.value)}><option value="">Select product to forecast…</option>{products.map((p) => <option key={s(p.id)} value={s(p.id)}>{s(p.name)}</option>)}</select>
        <button className="btn-primary" disabled={!pid} onClick={forecast}>Run 30-day forecast</button>
        <button className="btn-ghost" onClick={suggest}>Suggest redistribution</button>
      </div>
      <div className="card"><h2 className="font-bold mb-2">Predictions</h2>
        {preds.length === 0 ? <p className="text-sm text-slate-500">No predictions yet.</p> : preds.map((p) => (
          <div key={s(p.id)} className="text-sm py-2 border-b last:border-0">Product #{s(p.product_id)} · demand <strong>{s(p.predicted_demand)}</strong> vs stock {s(p.current_stock)} · risk <span className={`badge ${s(p.shortage_risk) === "high" ? "bg-red-100 text-red-700" : s(p.shortage_risk) === "medium" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}>{s(p.shortage_risk)}</span> · order {s(p.recommended_order_qty)} {Boolean(p.is_simulated) && <span className="badge bg-amber-100 text-amber-700">simulated</span>}</div>))}
      </div>
      <div className="card"><h2 className="font-bold mb-2">Redistribution suggestions (approval required)</h2>
        {transfers.length === 0 ? <p className="text-sm text-slate-500">None yet — click “Suggest redistribution”.</p> : transfers.map((x) => (
          <div key={s(x.id)} className="flex flex-wrap gap-3 items-center text-sm py-2 border-b last:border-0">
            <span>Org {s(x.from_org_id)} → Org {s(x.to_org_id)} · product #{s(x.product_id)} ×{s(x.quantity)}</span>
            <span className="badge bg-slate-100 text-slate-700">{s(x.status)}</span>
            {s(x.status) === "suggested" && <><button className="btn-primary !py-1" onClick={() => decide(x.id, true)}>Approve & move</button><button className="btn-ghost !py-1" onClick={() => decide(x.id, false)}>Reject</button></>}
          </div>))}
      </div>
    </div>
  );
}

export function NotificationsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const load = () => api.get("/notifications").then((r) => setRows(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);
  async function read(id: unknown) { await api.post(`/notifications/${id}/read`).catch(() => {}); load(); }
  return (
    <div className="space-y-4"><h1 className="text-2xl font-extrabold text-navy-900">Notifications</h1>
      {rows.length === 0 ? <Empty text="No notifications yet." /> : rows.map((n) => (
        <div key={s(n.id)} className={`card flex justify-between gap-3 ${n.is_read ? "opacity-60" : ""}`}>
          <div><div className="font-semibold">{s(n.title)}</div><div className="text-sm text-slate-600">{s(n.body)}</div><div className="text-xs text-slate-400">{s(n.type)}</div></div>
          {!n.is_read && <button className="btn-ghost !py-1 h-fit" onClick={() => read(n.id)}>Mark read</button>}
        </div>))}
    </div>
  );
}

export function AdminPage() {
  const [rows, setRows] = useState<Row[]>([]); const [err, setErr] = useState("");
  const load = () => api.get("/admin/organizations").then((r) => setRows(r.data)).catch((e) => setErr(apiError(e)));
  useEffect(() => { load(); }, []);
  async function act(id: unknown, verb: string) { try { await api.post(`/admin/organizations/${id}/${verb}`); load(); } catch (ex) { setErr(apiError(ex)); } }
  return (
    <div className="space-y-4"><h1 className="text-2xl font-extrabold text-navy-900">Organization Approvals</h1>
      {err && <ErrorBox text={err} />}
      {rows.length === 0 ? <Empty text="No organizations." /> : (
        <div className="card overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Name</th><th>Type</th><th>City</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{rows.map((o) => <tr key={s(o.id)} className="border-b last:border-0"><td className="py-2 font-medium">{s(o.name)}{Boolean(o.is_demo) && <span className="badge bg-amber-100 text-amber-700 ml-1">demo</span>}</td><td>{s(o.type)}</td><td>{s(o.city)}</td><td><span className="badge bg-slate-100 text-slate-700">{s(o.status)}</span></td>
            <td className="space-x-2">{s(o.status) === "pending" && <><button className="btn-primary !py-1" onClick={() => act(o.id, "approve")}>Approve</button><button className="btn-ghost !py-1" onClick={() => act(o.id, "reject")}>Reject</button></>}</td></tr>)}</tbody></table></div>)}
    </div>
  );
}

export function ProfilePage() {
  const { user } = useAuth();
  const [org, setOrg] = useState<Row | null>(null); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [pw, setPw] = useState({ current_password: "", new_password: "" });
  useEffect(() => { if (user?.role !== "super_admin") api.get("/organizations/me").then((r) => setOrg(r.data)).catch(() => {}); }, [user]);
  async function saveOrg(e: FormEvent) { e.preventDefault(); if (!org) return; try { await api.patch("/organizations/me", { name: org.name, phone: org.phone, city: org.city, address: org.address }); setMsg("Organization profile saved."); } catch (ex) { setErr(apiError(ex)); } }
  async function changePw(e: FormEvent) { e.preventDefault(); try { await api.post("/auth/change-password", pw); setMsg("Password changed."); setPw({ current_password: "", new_password: "" }); } catch (ex) { setErr(apiError(ex)); } }
  return (
    <div className="space-y-5 max-w-2xl"><h1 className="text-2xl font-extrabold text-navy-900">Profile</h1>
      {err && <ErrorBox text={err} />}{msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 text-sm">{msg}</div>}
      <div className="card text-sm space-y-1"><div><strong>{user?.full_name}</strong></div><div>{user?.email}</div><div className="text-slate-500">{s(user?.role).replaceAll("_", " ")}{user?.is_demo ? " · demo account" : ""}</div></div>
      {org && <form onSubmit={saveOrg} className="card space-y-3"><h2 className="font-bold">Organization</h2>
        <input className="input" value={s(org.name)} onChange={(e) => setOrg({ ...org, name: e.target.value })} />
        <input className="input" placeholder="Phone" value={s(org.phone)} onChange={(e) => setOrg({ ...org, phone: e.target.value })} />
        <input className="input" placeholder="City" value={s(org.city)} onChange={(e) => setOrg({ ...org, city: e.target.value })} />
        <input className="input" placeholder="Address" value={s(org.address)} onChange={(e) => setOrg({ ...org, address: e.target.value })} />
        <button className="btn-primary">Save</button></form>}
      <form onSubmit={changePw} className="card space-y-3"><h2 className="font-bold">Change password</h2>
        <input className="input" type="password" required placeholder="Current password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} />
        <input className="input" type="password" required minLength={8} placeholder="New password (min 8)" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} />
        <button className="btn-primary">Change password</button></form>
    </div>
  );
}
