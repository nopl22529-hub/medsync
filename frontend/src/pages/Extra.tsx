import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, CheckCircle2, Droplets, Trash2, UserPlus, Users, X } from "lucide-react";
import { api, apiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Empty, ErrorBox } from "../components/Layout";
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

function WarnBox({ text }: { text: string }) {
  return (
    <div className="rounded-2xl bg-amber-400/10 border border-amber-300/30 text-amber-100 px-4 py-3 text-sm flex items-start gap-2.5" role="note">
      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

function statusBadge(status: string) {
  const map: Record<string, string> = {
    pending: "bg-amber-400/15 text-amber-200 border border-amber-300/25",
    accepted: "bg-teal-bright/15 text-mint border border-teal-bright/30",
    approved: "bg-teal-bright/15 text-mint border border-teal-bright/30",
    rejected: "bg-red-500/15 text-red-200 border border-red-400/30",
    suggested: "bg-amber-400/15 text-amber-200 border border-amber-300/25",
    completed: "bg-teal-bright text-onaccent",
    active: "bg-teal-bright/15 text-mint border border-teal-bright/30",
  };
  return map[status] ?? "bg-paper/[0.07] text-paper/75 border border-mint/15";
}

export function BloodPage() {
  const { t } = useTranslation();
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
    <div className="space-y-5">
      <PageHead eyebrow={t("blood")} title={t("blood")} sub={t("descBlood")} />
      <WarnBox text="MedSync never auto-allocates blood. Every request needs blood-bank admin review. Compatibility info is informational only." />
      {err && <ErrorBox text={err} />}{msg && <SuccessBox text={msg} />}
      {user?.role === "bloodbank_admin" && (
        <form onSubmit={addUnit} className="card flex gap-3 flex-wrap"><strong className="w-full font-display text-paper">Record units</strong>
          <select className="input w-28" value={unit.blood_group} onChange={(e) => setUnit({ ...unit, blood_group: e.target.value })} aria-label="Blood group">{["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((g) => <option key={g}>{g}</option>)}</select>
          <input className="input w-28" type="number" min="0" value={unit.units} onChange={(e) => setUnit({ ...unit, units: e.target.value })} aria-label="Units" />
          <input className="input w-44" type="date" value={unit.expiry_date} onChange={(e) => setUnit({ ...unit, expiry_date: e.target.value })} aria-label="Expiry date" />
          <button className="btn-primary">Add</button>
          <div className="w-full text-sm text-paper/60">My stock: {units.map((u) => `${s(u.blood_group)}:${s(u.units)}`).join(" · ") || "—"}</div>
        </form>
      )}
      {user?.role === "hospital_admin" && (
        <form onSubmit={addReq} className="card flex gap-3 flex-wrap"><strong className="w-full font-display text-paper">Request blood</strong>
          <select className="input w-28" value={req.blood_group} onChange={(e) => setReq({ ...req, blood_group: e.target.value })} aria-label="Blood group">{["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((g) => <option key={g}>{g}</option>)}</select>
          <input className="input w-28" type="number" min="1" value={req.units_needed} onChange={(e) => setReq({ ...req, units_needed: e.target.value })} aria-label="Units needed" />
          <select className="input w-36" value={req.urgency} onChange={(e) => setReq({ ...req, urgency: e.target.value })} aria-label="Urgency"><option>normal</option><option>urgent</option><option>emergency</option></select>
          <button className="btn-primary">Send request</button></form>
      )}
      <div className="card"><h2 className="font-display font-semibold text-paper mb-3">Availability across blood banks</h2>
        {avail.length === 0 ? <p className="text-sm text-paper/50">No availability recorded.</p> : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">{avail.slice(0, 16).map((a, i) => (
            <div key={i} className="glass-quiet rounded-2xl p-4 text-sm">
              <span className="flex items-center gap-2"><Droplets size={15} className="text-teal-bright" aria-hidden="true" /><strong className="font-display text-paper">{s(a.blood_group)}</strong><span className="text-paper/60">· {s(a.units)} units</span></span>
              <span className="block text-paper/70 mt-1.5">{s(a.bloodbank_name)}</span>
              <span className="block text-paper/40 text-xs mt-0.5">exp {s(a.expiry_date) || "—"}</span>
            </div>))}</div>)}
      </div>
      <div className="card"><h2 className="font-display font-semibold text-paper mb-2">Requests</h2>
        {reqs.length === 0 ? <p className="text-sm text-paper/50">No requests.</p> : reqs.map((r) => (
          <div key={s(r.id)} className="flex flex-wrap gap-3 items-center py-3 border-b border-mint/[0.07] last:border-0 text-sm">
            <span className="text-paper/85">#{s(r.id)} {s(r.blood_group)} ×{s(r.units_needed)} · {s(r.urgency)}</span>
            <span className={`badge ${statusBadge(s(r.status))}`}>{s(r.status)}</span>
            {user?.role === "bloodbank_admin" && s(r.status) === "pending" && <span className="flex gap-2"><button className="btn-primary !py-1 !px-3" onClick={() => review(r.id, true)}>Accept</button><button className="btn-ghost !py-1 !px-3" onClick={() => review(r.id, false)}>Reject</button></span>}
          </div>))}
      </div>
    </div>
  );
}

export function AiPage() {
  const { t } = useTranslation();
  const [preds, setPreds] = useState<Row[]>([]);
  const [transfers, setTransfers] = useState<Row[]>([]); const [pid, setPid] = useState("");
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const load = () => { api.get("/ai/predictions").then((r) => setPreds(r.data)).catch(() => {}); api.get("/ai/transfers").then((r) => setTransfers(r.data)).catch(() => {}); };
  useEffect(() => { load(); }, []);
  async function forecast() { try { await api.post(`/ai/forecast/${pid}`); setMsg("Forecast generated (baseline model)."); load(); } catch (ex) { setErr(apiError(ex)); } }
  async function suggest() { try { const r = await api.post("/ai/redistribution/suggest"); setMsg(`${r.data.length} redistribution suggestion(s) created — approval required.`); load(); } catch (ex) { setErr(apiError(ex)); } }
  async function decide(id: unknown, approve: boolean) { try { await api.post(`/ai/transfers/${id}/decide`, { approve }); setMsg(`Transfer #${id} ${approve ? "completed" : "rejected"}.`); load(); } catch (ex) { setErr(apiError(ex)); } }
  return (
    <div className="space-y-5">
      <PageHead eyebrow={t("ai")} title={t("ai")} sub={t("descAi")} />
      <WarnBox text={t("baselineNote")} />
      {err && <ErrorBox text={err} />}{msg && <SuccessBox text={msg} />}
      <div className="card flex gap-3 flex-wrap">
        <span className="flex-1 min-w-52"><ProductPicker value={pid ? Number(pid) : null}
          onChange={(p) => setPid(p ? String(p.id) : "")} placeholder={t("pickerForecast")} /></span>
        <button className="btn-primary" disabled={!pid} onClick={forecast}>Run 30-day forecast</button>
        <button className="btn-ghost" onClick={suggest}>Suggest redistribution</button>
      </div>
      <div className="card"><h2 className="font-display font-semibold text-paper mb-2">Predictions</h2>
        {preds.length === 0 ? <p className="text-sm text-paper/50">No predictions yet.</p> : preds.map((p) => (
          <div key={s(p.id)} className="text-sm py-3 border-b border-mint/[0.07] last:border-0 text-paper/80 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Product #{s(p.product_id)} · demand <strong className="text-paper">{s(p.predicted_demand)}</strong> vs stock {s(p.current_stock)} · risk</span>
            <span className={`badge ${s(p.shortage_risk) === "high" ? "bg-red-500/15 text-red-200 border border-red-400/30" : s(p.shortage_risk) === "medium" ? "bg-amber-400/15 text-amber-200 border border-amber-300/25" : "bg-teal-bright/15 text-mint border border-teal-bright/30"}`}>{s(p.shortage_risk)}</span>
            <span>· order {s(p.recommended_order_qty)}</span>

          </div>))}
      </div>
      <div className="card"><h2 className="font-display font-semibold text-paper mb-2">Redistribution suggestions (approval required)</h2>
        {transfers.length === 0 ? <p className="text-sm text-paper/50">None yet — click “Suggest redistribution”.</p> : transfers.map((x) => (
          <div key={s(x.id)} className="flex flex-wrap gap-3 items-center text-sm py-3 border-b border-mint/[0.07] last:border-0">
            <span className="text-paper/85">Org {s(x.from_org_id)} → Org {s(x.to_org_id)} · product #{s(x.product_id)} ×{s(x.quantity)}</span>
            <span className={`badge ${statusBadge(s(x.status))}`}>{s(x.status)}</span>
            {s(x.status) === "suggested" && <span className="flex gap-2"><button className="btn-primary !py-1 !px-3" onClick={() => decide(x.id, true)}>Approve & move</button><button className="btn-ghost !py-1 !px-3" onClick={() => decide(x.id, false)}>Reject</button></span>}
          </div>))}
      </div>
    </div>
  );
}

export function NotificationsPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[]>([]);
  const load = () => api.get("/notifications").then((r) => setRows(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);
  async function read(id: unknown) { await api.post(`/notifications/${id}/read`).catch(() => {}); load(); }
  return (
    <div className="space-y-4">
      <PageHead eyebrow={t("notifications")} title={t("notifications")} sub={t("descNotifications")} />
      {rows.length === 0 ? <Empty text="No notifications yet." /> : rows.map((n) => (
        <div key={s(n.id)} className={`card flex justify-between gap-3 ${n.is_read ? "opacity-55" : ""}`}>
          <div className="flex gap-3">
            {!n.is_read && <span className="w-2 h-2 rounded-full bg-teal-bright mt-2 shrink-0 pulse-dot" aria-hidden="true" />}
            <div>
              <div className="font-semibold text-paper">{s(n.title)}</div>
              <div className="text-sm text-paper/60 mt-0.5">{s(n.body)}</div>
              <div className="text-xs text-mint/50 mt-1.5 uppercase tracking-wider">{s(n.type)}</div>
            </div>
          </div>
          {!n.is_read && <button className="btn-ghost !py-1 !px-3 h-fit shrink-0" onClick={() => read(n.id)}>Mark read</button>}
        </div>))}
    </div>
  );
}

export function AdminPage() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[]>([]); const [err, setErr] = useState("");
  const [pendingProducts, setPendingProducts] = useState<Row[]>([]);
  const load = () => {
    api.get("/admin/organizations").then((r) => setRows(r.data)).catch((e) => setErr(apiError(e)));
    api.get("/admin/products", { params: { status: "pending" } }).then((r) => setPendingProducts(r.data)).catch(() => {});
  };
  useEffect(() => { load(); }, []);
  async function act(id: unknown, verb: string) { try { await api.post(`/admin/organizations/${id}/${verb}`); load(); } catch (ex) { setErr(apiError(ex)); } }
  async function actProduct(id: unknown, verb: string) { try { await api.post(`/admin/products/${id}/${verb}`); load(); } catch (ex) { setErr(apiError(ex)); } }
  return (
    <div className="space-y-4">
      <PageHead eyebrow={t("admin")} title={t("admin")} sub={t("descAdmin")} />
      {err && <ErrorBox text={err} />}
      {rows.length === 0 ? <Empty text="No organizations." /> : (
        <div className="card overflow-x-auto"><table className="tbl min-w-[600px]">
          <thead><tr><th>Name</th><th>Type</th><th>City</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{rows.map((o) => <tr key={s(o.id)}>
            <td className="font-medium text-paper">{s(o.name)}</td>
            <td>{s(o.type)}</td><td>{s(o.city)}</td>
            <td><span className={`badge ${statusBadge(s(o.status))}`}>{s(o.status)}</span></td>
            <td>{s(o.status) === "pending" && <span className="flex gap-2"><button className="btn-primary !py-1 !px-3" onClick={() => act(o.id, "approve")}>{t("approve")}</button><button className="btn-ghost !py-1 !px-3" onClick={() => act(o.id, "reject")}>{t("reject")}</button></span>}</td>
          </tr>)}</tbody></table></div>)}
      <div className="card">
        <h2 className="font-display font-semibold text-paper mb-2">{t("pendingProducts")} ({pendingProducts.length})</h2>
        {pendingProducts.length === 0 ? <p className="text-sm text-paper/50">{t("noPendingProducts")}</p> : pendingProducts.map((p) => (
          <div key={s(p.id)} className="flex flex-wrap gap-3 items-center py-3 border-b border-mint/[0.07] last:border-0 text-sm">
            <span className="text-paper/85 flex-1 min-w-48">
              <strong className="font-display text-paper">{s(p.name)}</strong>
              <span className="block text-xs text-paper/45">{[s(p.generic_name), s(p.category), s(p.unit)].filter(Boolean).join(" · ") || "—"}{p.manufacturer_org_id ? ` · Org ${s(p.manufacturer_org_id)}` : ""}</span>
            </span>
            <span className={`badge ${statusBadge(s(p.status))}`}>{s(p.status)}</span>
            <span className="flex gap-2">
              <button className="btn-primary !py-1 !px-3" onClick={() => actProduct(p.id, "approve")}>{t("approve")}</button>
              <button className="btn-ghost !py-1 !px-3" onClick={() => actProduct(p.id, "reject")}>{t("reject")}</button>
            </span>
          </div>))}
      </div>
    </div>
  );
}

function TeamPanel() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [members, setMembers] = useState<Row[]>([]);
  const [invites, setInvites] = useState<Row[]>([]);
  const [email, setEmail] = useState("");
  const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const isOwner = user?.org_role === "owner";
  const load = () => {
    api.get("/org/members").then((r) => setMembers(r.data)).catch(() => {});
    if (isOwner) api.get("/org/invites").then((r) => setInvites(r.data)).catch(() => {});
  };
  useEffect(load, []);
  async function invite(e: FormEvent) {
    e.preventDefault(); setErr(""); setMsg("");
    try {
      const r = await api.post("/org/invites", { email: email.trim() });
      setMsg(r.data.status === "accepted" ? t("memberAdded") : t("inviteSent"));
      setEmail(""); load();
    } catch (ex) { setErr(apiError(ex)); }
  }
  async function revoke(id: unknown) {
    setErr("");
    try { await api.delete(`/org/invites/${id}`); load(); } catch (ex) { setErr(apiError(ex)); }
  }
  async function removeMember(id: unknown) {
    setErr("");
    try { await api.delete(`/org/members/${id}`); load(); } catch (ex) { setErr(apiError(ex)); }
  }
  return (
    <div className="card space-y-4">
      <h2 className="font-display font-semibold text-paper flex items-center gap-2">
        <Users size={17} className="text-teal-bright" aria-hidden="true" /> {t("teamMembers")}
      </h2>
      {err && <ErrorBox text={err} />}{msg && <SuccessBox text={msg} />}
      {members.length === 0 ? <p className="text-sm text-paper/50">{t("noMembers")}</p> : (
        <div className="overflow-x-auto"><table className="tbl min-w-[520px]">
          <thead><tr><th>{t("fullName")}</th><th>{t("email")}</th><th>{t("team")}</th><th /></tr></thead>
          <tbody>{members.map((m) => (
            <tr key={s(m.id)}>
              <td className="font-medium text-paper">{s(m.name)}{m.id === user?.id ? ` (${t("you")})` : ""}</td>
              <td>{s(m.email)}</td>
              <td><span className={`badge ${s(m.org_role) === "owner" ? "bg-teal-bright text-onaccent" : "bg-paper/[0.07] text-paper/75 border border-mint/15"}`}>
                {s(m.org_role) === "owner" ? t("ownerBadge") : t("memberBadge")}</span></td>
              <td>{isOwner && s(m.org_role) !== "owner" && m.id !== user?.id && (
                <button className="btn-ghost !py-1 !px-3" onClick={() => removeMember(m.id)}>
                  <Trash2 size={13} aria-hidden="true" /> {t("removeMember")}
                </button>)}</td>
            </tr>))}</tbody></table></div>
      )}
      {isOwner && (
        <>
          <form onSubmit={invite} className="flex gap-2 flex-wrap">
            <input className="input flex-1 min-w-52" type="email" required placeholder={t("inviteEmailPlaceholder")}
              value={email} onChange={(e) => setEmail(e.target.value)} aria-label={t("inviteMember")} />
            <button className="btn-primary"><UserPlus size={15} aria-hidden="true" /> {t("sendInvite")}</button>
          </form>
          <div>
            <h3 className="text-sm font-semibold text-paper/80 mb-2">{t("pendingInvites")}</h3>
            {invites.length === 0 ? <p className="text-sm text-paper/50">{t("noPendingInvites")}</p> : invites.map((inv) => (
              <div key={s(inv.id)} className="flex items-center gap-3 py-2 border-b border-mint/[0.07] last:border-0 text-sm">
                <span className="text-paper/85 flex-1">{s(inv.email)}</span>
                <button className="btn-ghost !py-1 !px-3" onClick={() => revoke(inv.id)}>
                  <X size={13} aria-hidden="true" /> {t("revoke")}
                </button>
              </div>))}
          </div>
        </>
      )}
    </div>
  );
}

export function ProfilePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [org, setOrg] = useState<Row | null>(null); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [pw, setPw] = useState({ current_password: "", new_password: "" });
  useEffect(() => { if (user?.role !== "super_admin") api.get("/organizations/me").then((r) => setOrg(r.data)).catch(() => {}); }, [user]);
  async function saveOrg(e: FormEvent) { e.preventDefault(); if (!org) return; try { await api.patch("/organizations/me", { name: org.name, phone: org.phone, city: org.city, address: org.address }); setMsg("Organization profile saved."); } catch (ex) { setErr(apiError(ex)); } }
  async function changePw(e: FormEvent) { e.preventDefault(); try { await api.post("/auth/change-password", pw); setMsg("Password changed."); setPw({ current_password: "", new_password: "" }); } catch (ex) { setErr(apiError(ex)); } }
  return (
    <div className="space-y-5 max-w-2xl">
      <PageHead eyebrow={t("profile")} title={t("profile")} sub={t("descProfile")} />
      {err && <ErrorBox text={err} />}{msg && <SuccessBox text={msg} />}
      <div className="card flex items-center gap-4">
        <span className="grid place-items-center w-14 h-14 rounded-2xl bg-teal-brand/40 border border-teal-bright/30 font-display text-xl font-bold text-mint shrink-0" aria-hidden="true">
          {(user?.full_name ?? "?").slice(0, 1).toUpperCase()}
        </span>
        <div className="text-sm space-y-0.5">
          <div className="font-display font-semibold text-paper text-base">{user?.full_name}</div>
          <div className="text-paper/65">{user?.email}</div>
          <div className="text-paper/45 capitalize">{s(user?.role).replaceAll("_", " ")}</div>
        </div>
      </div>
      {user?.role !== "super_admin" && user?.organization_id != null && <TeamPanel />}
      {org && <form onSubmit={saveOrg} className="card space-y-3"><h2 className="font-display font-semibold text-paper">Organization</h2>
        <input className="input" value={s(org.name)} onChange={(e) => setOrg({ ...org, name: e.target.value })} aria-label="Organization name" />
        <input className="input" placeholder="Phone" value={s(org.phone)} onChange={(e) => setOrg({ ...org, phone: e.target.value })} aria-label="Phone" />
        <input className="input" placeholder="City" value={s(org.city)} onChange={(e) => setOrg({ ...org, city: e.target.value })} aria-label="City" />
        <input className="input" placeholder="Address" value={s(org.address)} onChange={(e) => setOrg({ ...org, address: e.target.value })} aria-label="Address" />
        <button className="btn-primary">Save</button></form>}
      <form onSubmit={changePw} className="card space-y-3"><h2 className="font-display font-semibold text-paper">Change password</h2>
        <input className="input" type="password" required placeholder="Current password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} aria-label="Current password" />
        <input className="input" type="password" required minLength={8} placeholder="New password (min 8)" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} aria-label="New password" />
        <button className="btn-primary">Change password</button></form>
    </div>
  );
}
