import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Activity } from "lucide-react";
import { api, apiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ErrorBox } from "../components/Layout";
import { setLanguage } from "../i18n";

function Shell({ children }: { children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  return (
    <div className="min-h-screen grid md:grid-cols-2">
      <div className="bg-navy-900 text-white p-10 flex flex-col justify-center max-md:hidden">
        <Activity size={40} className="text-cyan-brand" />
        <h1 className="text-4xl font-extrabold mt-4">Med<span className="text-cyan-brand">Sync</span></h1>
        <p className="text-slate-300 mt-2">{t("tagline")} — hospitals, pharmacies, pharma companies, suppliers & blood banks in one supply ecosystem.</p>
        <ul className="mt-6 space-y-2 text-sm text-slate-200">
          <li>• Live inventory, expiry & low-stock alerts</li>
          <li>• Supplier marketplace with transparent matching</li>
          <li>• Baseline demand forecasts (human-approved)</li>
          <li>• Blood requests with manual review — never auto-allocated</li>
        </ul>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <button className="text-sm text-teal-brand font-semibold mb-4" onClick={() => setLanguage(i18n.language === "ar" ? "en" : "ar")}>
            {i18n.language === "ar" ? "English" : "العربية"}
          </button>
          {children}
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("pharmacy1@medsync.demo");
  const [password, setPassword] = useState("Demo1234!");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await login(email, password); nav("/"); } catch (ex) { setErr(apiError(ex)); } finally { setBusy(false); }
  }
  return (
    <Shell>
      <h2 className="text-2xl font-bold text-navy-900">{t("login")}</h2>
      <p className="text-sm text-slate-500 mt-1">Demo accounts (simulated): admin@ / hospital1@ / pharmacy1@ / pharma1@ / supplier1@ / bloodbank1@medsync.demo — password Demo1234!</p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <div><label className="label">{t("email")}</label><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><label className="label">{t("password")}</label><input className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {err && <ErrorBox text={err} />}
        <button className="btn-primary w-full justify-center" disabled={busy}>{busy ? "…" : t("login")}</button>
      </form>
      <p className="text-sm mt-4"><Link className="text-teal-brand font-semibold" to="/register">{t("register")}</Link></p>
    </Shell>
  );
}

export function RegisterPage() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [form, setForm] = useState({ organization_name: "", organization_type: "pharmacy", license_no: "", city: "", phone: "", full_name: "", email: "", password: "" });
  const [err, setErr] = useState(""); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api.post("/auth/register", form); setDone(true); } catch (ex) { setErr(apiError(ex)); } finally { setBusy(false); }
  }
  if (done) return <Shell><div className="card"><h2 className="font-bold text-navy-900">Registered ✓</h2><p className="text-sm text-slate-600 mt-2">{t("pendingApproval")}</p><button className="btn-primary mt-4" onClick={() => nav("/login")}>{t("login")}</button></div></Shell>;
  return (
    <Shell>
      <h2 className="text-2xl font-bold text-navy-900">{t("register")}</h2>
      <form onSubmit={submit} className="mt-5 space-y-3">
        <div><label className="label">{t("orgName")}</label><input className="input" required minLength={2} value={form.organization_name} onChange={(e) => set("organization_name", e.target.value)} /></div>
        <div><label className="label">{t("orgType")}</label>
          <select className="input" value={form.organization_type} onChange={(e) => set("organization_type", e.target.value)}>
            <option value="hospital">Hospital</option><option value="pharmacy">Pharmacy</option>
            <option value="pharma_company">Pharmaceutical Company</option><option value="supplier">Supplier</option><option value="blood_bank">Blood Bank</option>
          </select></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">License no.</label><input className="input" value={form.license_no} onChange={(e) => set("license_no", e.target.value)} /></div>
          <div><label className="label">City</label><input className="input" value={form.city} onChange={(e) => set("city", e.target.value)} /></div>
        </div>
        <div><label className="label">{t("fullName")}</label><input className="input" required value={form.full_name} onChange={(e) => set("full_name", e.target.value)} /></div>
        <div><label className="label">{t("email")}</label><input className="input" type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} /></div>
        <div><label className="label">{t("password")} (min 8)</label><input className="input" type="password" required minLength={8} value={form.password} onChange={(e) => set("password", e.target.value)} /></div>
        {err && <ErrorBox text={err} />}
        <button className="btn-primary w-full justify-center" disabled={busy}>{busy ? "…" : t("register")}</button>
      </form>
      <p className="text-sm mt-4"><Link className="text-teal-brand font-semibold" to="/login">{t("login")}</Link></p>
    </Shell>
  );
}
