import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion } from "framer-motion";
import { Building2, CheckCircle2, Droplets, Factory, Pill, Truck, type LucideIcon } from "lucide-react";
import { api, apiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import Logo from "../components/Logo";
import { ErrorBox } from "../components/Layout";

const ORG_TYPES: { value: string; icon: LucideIcon; label: string; desc: string }[] = [
  { value: "hospital", icon: Building2, label: "orgTypeHospital", desc: "orgTypeHospitalDesc" },
  { value: "pharmacy", icon: Pill, label: "orgTypePharmacy", desc: "orgTypePharmacyDesc" },
  { value: "pharma_company", icon: Factory, label: "orgTypePharma", desc: "orgTypePharmaDesc" },
  { value: "supplier", icon: Truck, label: "orgTypeSupplier", desc: "orgTypeSupplierDesc" },
  { value: "blood_bank", icon: Droplets, label: "orgTypeBloodBank", desc: "orgTypeBloodBankDesc" },
];

/** Onboarding step for Google sign-in users who have no organization yet. */
export default function CompleteRegistrationPage() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const reduce = useReducedMotion();
  const [form, setForm] = useState({ organization_name: "", organization_type: "pharmacy", license_no: "", city: "", phone: "" });
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    if (user && (user.role === "super_admin" || user.organization_id !== null)) nav("/dashboard", { replace: true });
  }, [user, nav]);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const payload = { ...form, license_no: form.license_no.trim() || null, city: form.city.trim() || null, phone: form.phone.trim() || null };
    try { await api.post("/auth/complete-registration", payload); setDone(true); }
    catch (ex) { setErr(apiError(ex)); } finally { setBusy(false); }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      <motion.div
        className="w-full max-w-md"
        initial={reduce ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex justify-center mb-8"><Logo size={44} /></div>
        {done ? (
          <div className="card text-center !py-10">
            <CheckCircle2 size={40} className="mx-auto text-teal-bright" aria-hidden="true" />
            <h2 className="font-display text-2xl font-bold mt-4">{t("registeredTitle")}</h2>
            <p className="text-sm text-paper/60 mt-2 leading-relaxed">{t("pendingApproval")}</p>
            <button className="btn-primary mt-6" onClick={() => { logout(); nav("/login"); }}>{t("login")}</button>
          </div>
        ) : (
          <>
            <p className="eyebrow">{t("completeRegEyebrow")}</p>
            <h2 className="font-display text-3xl font-bold mt-2">{t("completeRegTitle")}</h2>
            <p className="text-sm text-paper/55 mt-1.5">{t("completeRegSub")}</p>
            <form onSubmit={submit} className="mt-6 space-y-4">
              <div>
                <label className="label" htmlFor="cr-org">{t("orgName")}</label>
                <input id="cr-org" className="input" required minLength={2} value={form.organization_name} onChange={(e) => set("organization_name", e.target.value)} />
              </div>
              <fieldset>
                <legend className="label">{t("orgType")}</legend>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("orgType")}>
                  {ORG_TYPES.map((o) => {
                    const active = form.organization_type === o.value;
                    return (
                      <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => set("organization_type", o.value)}
                        className={`text-start rounded-2xl border px-3.5 py-3 transition ${
                          active
                            ? "border-teal-bright/60 bg-teal-bright/10 shadow-glass-sm"
                            : "border-mint/15 bg-paper/[0.03] hover:border-mint/35"
                        } ${o.value === "blood_bank" ? "col-span-2" : ""}`}
                      >
                        <span className="flex items-center gap-2 font-semibold text-sm text-paper">
                          <o.icon size={16} className="text-teal-bright" aria-hidden="true" /> {t(o.label)}
                        </span>
                        <span className="block text-xs text-paper/50 mt-1">{t(o.desc)}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="cr-license">{t("licenseNo")}</label>
                  <input id="cr-license" className="input" value={form.license_no} onChange={(e) => set("license_no", e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="cr-city">{t("city")}</label>
                  <input id="cr-city" className="input" value={form.city} onChange={(e) => set("city", e.target.value)} />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="cr-phone">{t("phone")}</label>
                <input id="cr-phone" className="input" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
              </div>
              {err && <ErrorBox text={err} />}
              <button className="btn-primary w-full justify-center !py-3" disabled={busy}>{busy ? "…" : t("completeRegButton")}</button>
            </form>
            <button type="button" className="text-sm text-paper/50 mt-5 hover:text-teal-bright transition" onClick={() => { logout(); nav("/login"); }}>
              {t("logout")}
            </button>
          </>
        )}
      </motion.div>
    </div>
  );
}
