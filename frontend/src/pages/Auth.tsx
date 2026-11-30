import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion } from "framer-motion";
import { Building2, CheckCircle2, Droplets, Eye, EyeOff, Factory, Info, Languages, Pill, ShieldCheck, Truck, type LucideIcon } from "lucide-react";
import { api, apiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ErrorBox, Logo } from "../components/Layout";
import { setLanguage } from "../i18n";

const AUTH_VIDEO = "https://videos.pexels.com/video-files/6997951/6997951-hd_1920_1080_25fps.mp4";
const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || "719808289976-tik2rg1pbgv22u2l6v9h9a7ovm0i5oaj.apps.googleusercontent.com";

/** "Continue with Google" via Google Identity Services. Hidden unless configured. */
export function GoogleButton({ onError }: { onError: (msg: string) => void }) {
  const { t } = useTranslation();
  const { loginWithTokens } = useAuth();
  const nav = useNavigate();
  const btnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    const render = () => {
      if (!window.google || !btnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (resp: { credential?: string }) => {
          if (!resp.credential) { onError(t("googleFailed")); return; }
          try {
            const r = await api.post("/auth/google", { id_token: resp.credential });
            await loginWithTokens(r.data.access_token, r.data.refresh_token);
            nav(r.data.needs_org ? "/complete-registration" : "/dashboard");
          } catch (ex) {
            onError(apiError(ex));
          }
        },
      });
      window.google.accounts.id.renderButton(btnRef.current, {
        theme: "filled_black",
        size: "large",
        width: 320,
        text: "continue_with",
      });
    };
    if (window.google) { render(); return; }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = render;
    document.head.appendChild(script);
  }, [loginWithTokens, nav, onError, t]);

  if (!GOOGLE_CLIENT_ID) return null;
  return (
    <div className="mt-6">
      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="flex-1 h-px bg-mint/15" />
        <span className="text-xs text-paper/45">{t("orDivider")}</span>
        <span className="flex-1 h-px bg-mint/15" />
      </div>
      <div ref={btnRef} className="mt-4 flex justify-center" aria-label={t("continueGoogle")} />
    </div>
  );
}
const AUTH_POSTER = "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?q=80&w=1920&auto=format&fit=crop";

function Shell({ children }: { children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const reduce = useReducedMotion();
  const bullets = [t("authBullet1"), t("authBullet2"), t("authBullet3"), t("authBullet4")];
  return (
    <div className="force-dark bg-ink text-paper min-h-screen lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Cinematic visual panel (desktop) */}
      <div className="relative hidden lg:block overflow-hidden" aria-hidden="true">
        <video className="absolute inset-0 w-full h-full object-cover video-vivid" src={AUTH_VIDEO} poster={AUTH_POSTER} autoPlay muted loop playsInline preload="metadata" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/55 to-ink/25" />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-ink/40 rtl:bg-gradient-to-l" />
        <div className="relative h-full flex flex-col justify-between p-10 xl:p-14">
          <Link to="/" aria-label={t("home")}><Logo /></Link>
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="glass rounded-[1.75rem] p-8 max-w-lg"
          >
            <h1 className="font-display text-3xl xl:text-4xl font-bold leading-tight">{t("authVisualHeadline")}</h1>
            <p className="text-paper/65 mt-3 leading-relaxed">{t("authVisualSub")}</p>
            <ul className="mt-6 space-y-2.5 text-sm text-paper/80">
              {bullets.map((b) => (
                <li key={b} className="flex items-start gap-2.5">
                  <ShieldCheck size={16} className="text-teal-bright mt-0.5 shrink-0" /> {b}
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      </div>

      {/* Form column */}
      <div className="relative flex flex-col min-h-screen lg:min-h-0">
        {/* Compact mobile banner */}
        <div className="relative lg:hidden h-36 overflow-hidden" aria-hidden="true">
          <img src={AUTH_POSTER} alt="" className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-ink/50 to-ink" />
          <div className="relative h-full flex items-end p-5">
            <Logo />
          </div>
        </div>
        <div className="flex-1 flex items-start lg:items-center justify-center px-4 sm:px-8 py-8 lg:py-12">
          <motion.div
            className="w-full max-w-md"
            initial={reduce ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-center justify-between mb-6">
              <Link to="/" className="hidden lg:inline-flex text-sm text-paper/50 hover:text-teal-bright transition">← {t("backHome")}</Link>
              <span className="lg:hidden" />
              <button
                type="button"
                aria-label={t("language")}
                className="btn-ghost !px-3 !py-2 text-xs"
                onClick={() => setLanguage(i18n.language === "ar" ? "en" : "ar")}
              >
                <Languages size={14} aria-hidden="true" /> {i18n.language === "ar" ? "English" : "العربية"}
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      </div>
    </div>
  );
}

function PasswordField({ label, value, onChange, minLength }: { label: string; value: string; onChange: (v: string) => void; minLength?: number }) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="label" htmlFor={label}>{label}</label>
      <div className="relative">
        <input
          id={label}
          className="input pe-11"
          type={show ? "text" : "password"}
          required
          minLength={minLength}
          autoComplete={minLength ? "new-password" : "current-password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="absolute inset-y-0 end-0 grid place-items-center w-11 text-paper/50 hover:text-teal-bright transition"
          aria-label={show ? t("hidePassword") : t("showPassword")}
          onClick={() => setShow((v) => !v)}
        >
          {show ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await login(email, password); nav("/dashboard"); } catch (ex) { setErr(apiError(ex)); } finally { setBusy(false); }
  }
  return (
    <Shell>
      <p className="eyebrow">{t("app")}</p>
      <h2 className="font-display text-3xl font-bold mt-2">{t("authWelcome")}</h2>
      <p className="text-sm text-paper/55 mt-1.5">{t("authWelcomeSub")}</p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label className="label" htmlFor="login-email">{t("email")}</label>
          <input id="login-email" className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <PasswordField label={t("password")} value={password} onChange={setPassword} />
        {err && <ErrorBox text={err} />}
        <button className="btn-primary w-full justify-center !py-3" disabled={busy}>{busy ? "…" : t("login")}</button>
      </form>

      <GoogleButton onError={setErr} />

      <button type="button" className="text-sm text-teal-bright font-medium mt-4 hover:underline" onClick={() => setShowForgot((v) => !v)} aria-expanded={showForgot}>
        {t("forgotPassword")}
      </button>
      {showForgot && (
        <div className="glass-quiet rounded-2xl px-4 py-3 mt-3 flex items-start gap-2.5" role="note">
          <Info size={15} className="text-teal-bright mt-0.5 shrink-0" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-paper/70">{t("forgotInfo")}</p>
        </div>
      )}

      <p className="text-sm mt-6 text-paper/55">
        {t("noAccount")}{" "}
        <Link className="text-teal-bright font-semibold hover:underline" to="/register">{t("register")}</Link>
      </p>
    </Shell>
  );
}

const ORG_TYPES: { value: string; icon: LucideIcon; label: string; desc: string }[] = [
  { value: "hospital", icon: Building2, label: "orgTypeHospital", desc: "orgTypeHospitalDesc" },
  { value: "pharmacy", icon: Pill, label: "orgTypePharmacy", desc: "orgTypePharmacyDesc" },
  { value: "pharma_company", icon: Factory, label: "orgTypePharma", desc: "orgTypePharmaDesc" },
  { value: "supplier", icon: Truck, label: "orgTypeSupplier", desc: "orgTypeSupplierDesc" },
  { value: "blood_bank", icon: Droplets, label: "orgTypeBloodBank", desc: "orgTypeBloodBankDesc" },
];

export function RegisterPage() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [form, setForm] = useState({ organization_name: "", organization_type: "pharmacy", license_no: "", city: "", phone: "", full_name: "", email: "", password: "" });
  const [err, setErr] = useState(""); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    // Send null (not "") for blank optional fields: "" in the unique
    // license_no column made later blank-license registrations fail.
    const payload = { ...form, license_no: form.license_no.trim() || null, city: form.city.trim() || null, phone: form.phone.trim() || null };
    try { await api.post("/auth/register", payload); setDone(true); } catch (ex) { setErr(apiError(ex)); } finally { setBusy(false); }
  }
  if (done)
    return (
      <Shell>
        <div className="card text-center !py-10">
          <CheckCircle2 size={40} className="mx-auto text-teal-bright" aria-hidden="true" />
          <h2 className="font-display text-2xl font-bold mt-4">{t("registeredTitle")}</h2>
          <p className="text-sm text-paper/60 mt-2 leading-relaxed">{t("pendingApproval")}</p>
          <button className="btn-primary mt-6" onClick={() => nav("/login")}>{t("login")}</button>
        </div>
      </Shell>
    );
  return (
    <Shell>
      <p className="eyebrow">{t("app")}</p>
      <h2 className="font-display text-3xl font-bold mt-2">{t("register")}</h2>
      <p className="text-sm text-paper/55 mt-1.5">{t("authRegisterSub")}</p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label className="label" htmlFor="reg-org">{t("orgName")}</label>
          <input id="reg-org" className="input" required minLength={2} value={form.organization_name} onChange={(e) => set("organization_name", e.target.value)} />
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
            <label className="label" htmlFor="reg-license">{t("licenseNo")}</label>
            <input id="reg-license" className="input" value={form.license_no} onChange={(e) => set("license_no", e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="reg-city">{t("city")}</label>
            <input id="reg-city" className="input" value={form.city} onChange={(e) => set("city", e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="reg-phone">{t("phone")}</label>
          <input id="reg-phone" className="input" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="reg-name">{t("fullName")}</label>
          <input id="reg-name" className="input" required autoComplete="name" value={form.full_name} onChange={(e) => set("full_name", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="reg-email">{t("email")}</label>
          <input id="reg-email" className="input" type="email" required autoComplete="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
        </div>
        <PasswordField label={`${t("password")} (min 8)`} value={form.password} onChange={(v) => set("password", v)} minLength={8} />
        {err && <ErrorBox text={err} />}
        <button className="btn-primary w-full justify-center !py-3" disabled={busy}>{busy ? "…" : t("register")}</button>
      </form>

      <GoogleButton onError={setErr} />

      <p className="text-sm mt-6 text-paper/55">
        {t("haveAccount")}{" "}
        <Link className="text-teal-bright font-semibold hover:underline" to="/login">{t("login")}</Link>
      </p>
    </Shell>
  );
}
