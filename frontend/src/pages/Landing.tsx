import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { animate, motion, useInView, useReducedMotion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight, ArrowDown, BarChart3, Boxes, Building2, ClipboardList, Droplets, Factory,
  HeartPulse, Languages, Menu, Pill, ShieldCheck, Store, Truck, X,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { setLanguage } from "../i18n";
import { Logo } from "../components/Layout";

const HERO_VIDEO = "https://videos.pexels.com/video-files/6997951/6997951-hd_1920_1080_25fps.mp4";
const HOLO_VIDEO = "https://videos.pexels.com/video-files/3192916/3192916-hd_1920_1080_24fps.mp4";
const CTA_VIDEO = "https://videos.pexels.com/video-files/9244192/9244192-hd_1920_1080_25fps.mp4";
const IMG_HERO_POSTER = "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?q=80&w=1920&auto=format&fit=crop";
const IMG_INTRO = "https://images.unsplash.com/photo-1579684385127-1ef15d508118?q=80&w=1920&auto=format&fit=crop";
const IMG_SURGERY = "https://images.unsplash.com/photo-1551601651-2a8555f1a136?q=80&w=1920&auto=format&fit=crop";
const IMG_BLOOD = "https://images.unsplash.com/photo-1584982751601-97dcc096659c?q=80&w=1920&auto=format&fit=crop";

const EASE = [0.22, 1, 0.36, 1] as const;

function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.7, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

function Counter({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduce = useReducedMotion();
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!inView) return;
    if (reduce) { setVal(to); return; }
    const controls = animate(0, to, { duration: 1.2, ease: "easeOut", onUpdate: (v) => setVal(Math.round(v)) });
    return () => controls.stop();
  }, [inView, to, reduce]);
  return <span ref={ref}>{val}</span>;
}

function SectionHead({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  return (
    <Reveal className="max-w-3xl">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="headline text-[clamp(1.7rem,4vw,2.75rem)] leading-[1.12] mt-3">{title}</h2>
      {sub && <p className="text-paper/55 mt-4 leading-relaxed">{sub}</p>}
    </Reveal>
  );
}

/* Role -> modules, mirroring Layout NAV role lists */
const ROLE_MODULES: Record<string, string[]> = {
  super_admin: ["dashboard", "admin", "notifications", "profile"],
  hospital_admin: ["dashboard", "inventory", "marketplace", "orders", "blood", "ai", "notifications", "profile"],
  pharmacy_manager: ["dashboard", "inventory", "marketplace", "orders", "ai", "notifications", "profile"],
  pharma_manager: ["dashboard", "inventory", "products", "orders", "ai", "notifications", "profile"],
  supplier_manager: ["dashboard", "inventory", "products", "orders", "ai", "notifications", "profile"],
  bloodbank_admin: ["dashboard", "blood", "ai", "notifications", "profile"],
};
const ROLE_KEYS = ["super_admin", "hospital_admin", "pharmacy_manager", "pharma_manager", "supplier_manager", "bloodbank_admin"] as const;
const ROLE_LABEL: Record<string, string> = {
  super_admin: "roleSuperAdmin", hospital_admin: "roleHospital", pharmacy_manager: "rolePharmacy",
  pharma_manager: "rolePharma", supplier_manager: "roleSupplier", bloodbank_admin: "roleBloodBank",
};
const ROLE_BODY: Record<string, string> = {
  super_admin: "roleSuperAdminBody", hospital_admin: "roleHospitalBody", pharmacy_manager: "rolePharmacyBody",
  pharma_manager: "rolePharmaBody", supplier_manager: "roleSupplierBody", bloodbank_admin: "roleBloodBankBody",
};

export default function LandingPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const [role, setRole] = useState<string>("hospital_admin");

  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroY = useTransform(scrollYProgress, [0, 1], ["0%", reduce ? "0%" : "18%"]);
  const heroFade = useTransform(scrollYProgress, [0, 0.85], [1, 0.25]);

  const navLinks = [
    { href: "#ecosystem", label: t("navEcosystem") },
    { href: "#features", label: t("navFeatures") },
    { href: "#how", label: t("navHow") },
    { href: "#roles", label: t("navRoles") },
  ];

  const ecosystem: { icon: LucideIcon; title: string; body: string; span: string }[] = [
    { icon: Building2, title: t("ecoHospital"), body: t("ecoHospitalBody"), span: "md:col-span-2" },
    { icon: Pill, title: t("ecoPharmacy"), body: t("ecoPharmacyBody"), span: "" },
    { icon: Factory, title: t("ecoPharma"), body: t("ecoPharmaBody"), span: "" },
    { icon: Truck, title: t("ecoSupplier"), body: t("ecoSupplierBody"), span: "" },
    { icon: Droplets, title: t("ecoBloodBank"), body: t("ecoBloodBankBody"), span: "md:col-span-2" },
  ];

  const stats = [
    { value: 5, label: t("statOrgTypes") },
    { value: 6, label: t("statRoles") },
    { value: 9, label: t("statModules") },
    { value: 4, label: t("statScore") },
  ];

  const steps = [
    { title: t("how1Title"), body: t("how1Body") },
    { title: t("how2Title"), body: t("how2Body") },
    { title: t("how3Title"), body: t("how3Body") },
    { title: t("how4Title"), body: t("how4Body") },
  ];

  const line = (delay: number) => ({
    initial: reduce ? false : { y: "110%" },
    animate: { y: "0%" },
    transition: { duration: 0.9, delay, ease: EASE },
  });

  return (
    <div className="force-dark bg-ink text-paper overflow-x-clip min-h-screen">
      {/* ================= NAV ================= */}
      <header className="fixed top-0 inset-x-0 z-50">
        <div className="mx-auto max-w-shell px-4 sm:px-6 lg:px-8">
          <div className="glass mt-3 sm:mt-4 rounded-2xl px-4 sm:px-5 h-14 flex items-center gap-4">
            <Link to="/" aria-label={t("home")} className="shrink-0"><Logo /></Link>
            <nav className="hidden md:flex items-center gap-1 flex-1 justify-center" aria-label={t("menu")}>
              {navLinks.map((l) => (
                <a key={l.href} href={l.href} className="px-3 py-2 rounded-lg text-sm text-paper/70 hover:text-paper hover:bg-paper/[0.06] transition">
                  {l.label}
                </a>
              ))}
            </nav>
            <div className="flex items-center gap-2 ms-auto md:ms-0">
              <button
                type="button"
                aria-label={t("language")}
                className="btn-ghost !px-3 !py-2 text-xs"
                onClick={() => setLanguage(i18n.language === "ar" ? "en" : "ar")}
              >
                <Languages size={15} aria-hidden="true" />
                <span className="hidden sm:inline">{i18n.language === "ar" ? "English" : "العربية"}</span>
              </button>
              {user ? (
                <Link to="/dashboard" className="btn-primary !py-2">
                  {t("openDashboard")} <ArrowRight size={15} className="rtl:rotate-180" aria-hidden="true" />
                </Link>
              ) : (
                <>
                  <Link to="/login" className="hidden sm:inline-flex btn-ghost !py-2">{t("signIn")}</Link>
                  <Link to="/register" className="btn-primary !py-2">{t("getStarted")}</Link>
                </>
              )}
              <button
                type="button"
                className="md:hidden grid place-items-center w-10 h-10 rounded-xl glass-quiet"
                aria-label={menuOpen ? t("close") : t("menu")}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
              >
                {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
              </button>
            </div>
          </div>
          {menuOpen && (
            <nav className="md:hidden glass-strong rounded-2xl mt-2 p-3 space-y-1" aria-label={t("menu")}>
              {navLinks.map((l) => (
                <a key={l.href} href={l.href} onClick={() => setMenuOpen(false)} className="block px-3 py-2.5 rounded-lg text-sm text-paper/80 hover:bg-paper/[0.06]">
                  {l.label}
                </a>
              ))}
              {!user && (
                <Link to="/login" onClick={() => setMenuOpen(false)} className="block px-3 py-2.5 rounded-lg text-sm text-teal-bright font-semibold">
                  {t("signIn")}
                </Link>
              )}
            </nav>
          )}
        </div>
      </header>

      {/* ================= HERO ================= */}
      <section ref={heroRef} className="relative min-h-[100svh] flex items-end sm:items-center overflow-hidden" aria-label={t("heroEyebrow")}>
        <motion.div className="absolute inset-0" style={{ y: heroY }} aria-hidden="true">
          <video
            className="w-full h-full object-cover video-vivid"
            src={HERO_VIDEO}
            poster={IMG_HERO_POSTER}
            autoPlay muted loop playsInline preload="metadata"
          />
        </motion.div>
        <div className="absolute inset-0 bg-gradient-to-b from-ink/70 via-ink/45 to-ink" aria-hidden="true" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink/60 via-transparent to-transparent rtl:bg-gradient-to-l" aria-hidden="true" />

        <motion.div className="relative w-full max-w-shell mx-auto px-4 sm:px-6 lg:px-8 pt-32 pb-20 sm:py-40" style={{ opacity: heroFade }}>
          <motion.p
            className="eyebrow flex items-center gap-2"
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE }}
          >
            <span className="w-2 h-2 rounded-full bg-teal-bright pulse-dot" aria-hidden="true" />
            {t("heroEyebrow")}
          </motion.p>

          <h1 className="headline mt-5 text-[clamp(2.4rem,7.5vw,5.2rem)] leading-[1.04] max-w-4xl">
            <span className="block overflow-hidden pb-1">
              <motion.span className="block" {...line(0.1)}>{t("heroLine1")}</motion.span>
            </span>
            <span className="block overflow-hidden pb-2">
              <motion.span className="block text-transparent bg-clip-text bg-gradient-to-r from-teal-bright via-mint to-teal-bright" {...line(0.25)}>
                {t("heroLine2")}
              </motion.span>
            </span>
          </h1>

          <motion.p
            className="mt-5 text-base sm:text-lg text-paper/70 leading-relaxed max-w-2xl"
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.45, ease: EASE }}
          >
            {t("heroSub")}
          </motion.p>

          <motion.div
            className="mt-8 flex flex-wrap gap-3"
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.6, ease: EASE }}
          >
            <a href="#ecosystem" className="btn-primary !px-6 !py-3.5 text-base">
              {t("explore")} <ArrowDown size={17} aria-hidden="true" />
            </a>
            <Link to={user ? "/dashboard" : "/register"} className="btn-ghost !px-6 !py-3.5 text-base">
              {user ? t("openDashboard") : t("getStarted")} <ArrowRight size={17} className="rtl:rotate-180" aria-hidden="true" />
            </Link>
          </motion.div>

          <motion.ul
            className="mt-12 flex flex-wrap gap-2.5"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.9, delay: 0.85 }}
            aria-label={t("heroEyebrow")}
          >
            {[t("heroChip1"), t("heroChip2"), t("heroChip3"), t("heroChip4")].map((c) => (
              <li key={c} className="glass-quiet rounded-full px-4 py-2 text-xs sm:text-sm text-mint/90 flex items-center gap-2">
                <ShieldCheck size={14} className="text-teal-bright shrink-0" aria-hidden="true" /> {c}
              </li>
            ))}
          </motion.ul>
        </motion.div>
      </section>

      {/* ================= INTRO ================= */}
      <section className="relative py-20 sm:py-28" aria-label={t("introEyebrow")}>
        <div className="max-w-shell mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <div>
            <SectionHead eyebrow={t("introEyebrow")} title={t("introTitle")} sub={t("introBody")} />
            <div className="mt-10 space-y-6">
              {[
                { icon: Boxes, title: t("introPoint1Title"), body: t("introPoint1Body") },
                { icon: BarChart3, title: t("introPoint2Title"), body: t("introPoint2Body") },
                { icon: HeartPulse, title: t("introPoint3Title"), body: t("introPoint3Body") },
              ].map((p, i) => (
                <Reveal key={p.title} delay={i * 0.08} className="flex gap-4">
                  <span className="grid place-items-center w-11 h-11 rounded-xl bg-teal-brand/30 border border-teal-bright/25 shrink-0" aria-hidden="true">
                    <p.icon size={19} className="text-teal-bright" />
                  </span>
                  <div>
                    <h3 className="font-display font-semibold text-paper">{p.title}</h3>
                    <p className="text-sm text-paper/55 mt-1 leading-relaxed">{p.body}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
          <Reveal className="relative">
            <div className="relative rounded-[1.75rem] overflow-hidden border border-mint/15 shadow-lift aspect-[4/5] sm:aspect-[5/5]">
              <img src={IMG_INTRO} alt={t("introTitle")} className="w-full h-full object-cover" loading="lazy" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-transparent to-ink/10" aria-hidden="true" />
              <div className="absolute bottom-4 inset-x-4 glass rounded-2xl p-4 flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-bright pulse-dot shrink-0" aria-hidden="true" />
                <p className="text-sm text-paper/85">{t("ecoCoreBody")}</p>
              </div>
            </div>
            <div className="hidden sm:block absolute -bottom-6 -start-6 glass rounded-2xl px-5 py-4 shadow-lift">
              <div className="font-display text-2xl font-bold text-paper"><Counter to={9} /></div>
              <div className="text-xs text-mint/70 mt-0.5">{t("statModules")}</div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ================= ECOSYSTEM ================= */}
      <section id="ecosystem" className="relative py-20 sm:py-28 scroll-mt-24" aria-label={t("ecoEyebrow")}>
        <div className="max-w-shell mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHead eyebrow={t("ecoEyebrow")} title={t("ecoTitle")} sub={t("ecoSub")} />
          <div className="mt-12 grid md:grid-cols-3 gap-4">
            {ecosystem.map((e, i) => (
              <Reveal key={e.title} delay={i * 0.07} className={e.span}>
                <article className="card h-full group hover:border-teal-bright/40 transition-colors">
                  <span className="grid place-items-center w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-bright/25 to-teal-brand/20 border border-teal-bright/25" aria-hidden="true">
                    <e.icon size={21} className="text-teal-bright" />
                  </span>
                  <h3 className="font-display text-lg font-semibold text-paper mt-4">{e.title}</h3>
                  <p className="text-sm text-paper/55 mt-2 leading-relaxed">{e.body}</p>
                </article>
              </Reveal>
            ))}
            <Reveal delay={0.35}>
              <article className="h-full rounded-2xl p-5 bg-gradient-to-br from-teal-brand/45 to-deep border border-teal-bright/30 shadow-glass-sm">
                <span className="grid place-items-center w-12 h-12 rounded-2xl bg-ink/40 border border-mint/25" aria-hidden="true">
                  <HeartPulse size={21} className="text-mint" />
                </span>
                <h3 className="font-display text-lg font-semibold text-paper mt-4">{t("ecoCore")}</h3>
                <p className="text-sm text-paper/70 mt-2 leading-relaxed">{t("ecoCoreBody")}</p>
              </article>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ================= FEATURES (bento) ================= */}
      <section id="features" className="relative py-20 sm:py-28 scroll-mt-24" aria-label={t("featEyebrow")}>
        <div className="max-w-shell mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHead eyebrow={t("featEyebrow")} title={t("featTitle")} />
          <div className="mt-12 grid md:grid-cols-3 gap-4">
            {/* Inventory — wide tile with image */}
            <Reveal className="md:col-span-2">
              <article className="card h-full !p-0 overflow-hidden grid sm:grid-cols-2">
                <div className="p-6 sm:p-7">
                  <Boxes size={22} className="text-teal-bright" aria-hidden="true" />
                  <h3 className="font-display text-xl font-semibold mt-4">{t("feat1Title")}</h3>
                  <p className="text-sm text-paper/55 mt-2 leading-relaxed">{t("feat1Body")}</p>
                </div>
                <div className="relative min-h-44">
                  <img src={IMG_SURGERY} alt={t("feat1Title")} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                  <div className="absolute inset-0 bg-gradient-to-r from-deep/60 to-transparent rtl:bg-gradient-to-l" aria-hidden="true" />
                </div>
              </article>
            </Reveal>
            {/* Marketplace scoring */}
            <Reveal delay={0.08}>
              <article className="card h-full">
                <Store size={22} className="text-teal-bright" aria-hidden="true" />
                <h3 className="font-display text-xl font-semibold mt-4">{t("feat2Title")}</h3>
                <p className="text-sm text-paper/55 mt-2 leading-relaxed">{t("feat2Body")}</p>
                <div className="mt-5 space-y-2.5" aria-hidden="true">
                  {[["40", "Price"], ["25", "Availability"], ["20", "Delivery"], ["15", "Reliability"]].map(([v, l]) => (
                    <div key={l} className="flex items-center gap-3 text-xs">
                      <span className="w-24 text-mint/70">{l}</span>
                      <span className="flex-1 h-1.5 rounded-full bg-paper/10 overflow-hidden">
                        <span className="block h-full rounded-full bg-gradient-to-r from-teal-brand to-teal-bright" style={{ width: `${Number(v) * 2.2}%` }} />
                      </span>
                      <span className="font-display font-semibold text-paper/80 w-6 text-end">{v}</span>
                    </div>
                  ))}
                </div>
              </article>
            </Reveal>
            {/* AI — video-backed tile */}
            <Reveal delay={0.05}>
              <article className="relative h-full rounded-2xl overflow-hidden border border-mint/15 min-h-64">
                <video className="absolute inset-0 w-full h-full object-cover video-vivid" src={HOLO_VIDEO} poster={IMG_HERO_POSTER} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/55 to-ink/20" aria-hidden="true" />
                <div className="relative p-6 sm:p-7 flex flex-col justify-end h-full">
                  <BarChart3 size={22} className="text-teal-bright" aria-hidden="true" />
                  <h3 className="font-display text-xl font-semibold mt-3">{t("feat5Title")}</h3>
                  <p className="text-sm text-paper/65 mt-2 leading-relaxed">{t("feat5Body")}</p>
                </div>
              </article>
            </Reveal>
            {/* Orders lifecycle */}
            <Reveal delay={0.1}>
              <article className="card h-full">
                <ClipboardList size={22} className="text-teal-bright" aria-hidden="true" />
                <h3 className="font-display text-xl font-semibold mt-4">{t("feat3Title")}</h3>
                <p className="text-sm text-paper/55 mt-2 leading-relaxed">{t("feat3Body")}</p>
                <div className="mt-5 flex flex-wrap items-center gap-1.5" aria-hidden="true">
                  {["Pending", "Accepted", "Shipped", "Delivered", "Confirmed"].map((s, i) => (
                    <span key={s} className="flex items-center gap-1.5">
                      <span className={`badge ${i === 4 ? "bg-teal-bright text-onaccent" : "bg-paper/[0.07] text-mint/85 border border-mint/15"}`}>{s}</span>
                      {i < 4 && <ArrowRight size={12} className="text-mint/40 rtl:rotate-180" />}
                    </span>
                  ))}
                </div>
              </article>
            </Reveal>
            {/* Blood — image tile */}
            <Reveal delay={0.15}>
              <article className="relative h-full rounded-2xl overflow-hidden border border-mint/15 min-h-64">
                <img src={IMG_BLOOD} alt={t("feat4Title")} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/95 via-ink/60 to-ink/25" aria-hidden="true" />
                <div className="relative p-6 sm:p-7 flex flex-col justify-end h-full">
                  <Droplets size={22} className="text-teal-bright" aria-hidden="true" />
                  <h3 className="font-display text-xl font-semibold mt-3">{t("feat4Title")}</h3>
                  <p className="text-sm text-paper/65 mt-2 leading-relaxed">{t("feat4Body")}</p>
                </div>
              </article>
            </Reveal>
          </div>
          {/* Analytics strip */}
          <Reveal delay={0.1} className="mt-4">
            <article className="card flex flex-col sm:flex-row sm:items-center gap-4">
              <span className="grid place-items-center w-12 h-12 rounded-2xl bg-teal-brand/30 border border-teal-bright/25 shrink-0" aria-hidden="true">
                <BarChart3 size={21} className="text-teal-bright" />
              </span>
              <div>
                <h3 className="font-display text-lg font-semibold">{t("feat6Title")}</h3>
                <p className="text-sm text-paper/55 mt-1 leading-relaxed">{t("feat6Body")}</p>
              </div>
            </article>
          </Reveal>
        </div>
      </section>

      {/* ================= HOW IT WORKS ================= */}
      <section id="how" className="relative py-20 sm:py-28 scroll-mt-24" aria-label={t("howEyebrow")}>
        <div className="max-w-shell mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHead eyebrow={t("howEyebrow")} title={t("howTitle")} />
          <ol className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-6 relative">
            <span className="hidden lg:block absolute top-6 inset-x-10 h-px bg-gradient-to-r from-transparent via-teal-bright/30 to-transparent" aria-hidden="true" />
            {steps.map((s, i) => (
              <Reveal key={s.title} delay={i * 0.1}>
                <li className="relative">
                  <span className="relative z-10 grid place-items-center w-12 h-12 rounded-full glass-strong font-display font-bold text-teal-bright" aria-hidden="true">
                    {i + 1}
                  </span>
                  <h3 className="font-display text-lg font-semibold mt-5">{s.title}</h3>
                  <p className="text-sm text-paper/55 mt-2 leading-relaxed">{s.body}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* ================= STATS BAND ================= */}
      <section className="py-14" aria-label={t("statModules")}>
        <div className="max-w-shell mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="glass rounded-[1.75rem] px-6 py-10 grid grid-cols-2 lg:grid-cols-4 gap-8">
              {stats.map((s) => (
                <div key={s.label} className="text-center">
                  <div className="font-display text-4xl sm:text-5xl font-bold text-paper"><Counter to={s.value} /></div>
                  <div className="text-xs sm:text-sm text-mint/70 mt-2">{s.label}</div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ================= ROLES ================= */}
      <section id="roles" className="relative py-20 sm:py-28 scroll-mt-24" aria-label={t("rolesEyebrow")}>
        <div className="max-w-shell mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHead eyebrow={t("rolesEyebrow")} title={t("rolesTitle")} sub={t("rolesSub")} />
          <div className="mt-10 flex flex-wrap gap-2" role="tablist" aria-label={t("rolesEyebrow")}>
            {ROLE_KEYS.map((r) => (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={role === r}
                onClick={() => setRole(r)}
                className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                  role === r
                    ? "bg-gradient-to-r from-teal-brand to-teal-bright text-paper shadow-glass-sm"
                    : "glass-quiet text-paper/65 hover:text-paper"
                }`}
              >
                {t(ROLE_LABEL[r])}
              </button>
            ))}
          </div>
          <motion.div
            key={role}
            initial={reduce ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="card mt-6 grid lg:grid-cols-[1fr_1.2fr] gap-8"
            role="tabpanel"
          >
            <div>
              <h3 className="font-display text-2xl font-semibold">{t(ROLE_LABEL[role])}</h3>
              <p className="text-paper/60 mt-3 leading-relaxed">{t(ROLE_BODY[role])}</p>
              <Link to={user ? "/dashboard" : "/register"} className="btn-primary mt-6">
                {user ? t("openDashboard") : t("getStarted")} <ArrowRight size={15} className="rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
            <div>
              <p className="eyebrow">{t("roleModules")}</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {ROLE_MODULES[role].map((m) => (
                  <li key={m} className="badge !px-3.5 !py-1.5 !text-sm bg-teal-brand/25 text-mint border border-teal-bright/25">{t(m)}</li>
                ))}
              </ul>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ================= FINAL CTA ================= */}
      <section className="relative py-24 sm:py-32 overflow-hidden" aria-label={t("ctaTitle")}>
        <video className="absolute inset-0 w-full h-full object-cover video-vivid" src={CTA_VIDEO} poster={IMG_INTRO} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />
        <div className="absolute inset-0 bg-gradient-to-b from-ink via-ink/70 to-ink" aria-hidden="true" />
        <div className="relative max-w-shell mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <Reveal>
            <h2 className="headline text-[clamp(2rem,5.5vw,3.6rem)] leading-[1.1] max-w-3xl mx-auto">{t("ctaTitle")}</h2>
            <p className="text-paper/65 mt-5 max-w-xl mx-auto leading-relaxed">{t("ctaBody")}</p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Link to={user ? "/dashboard" : "/register"} className="btn-primary !px-7 !py-3.5 text-base">
                {user ? t("openDashboard") : t("ctaButton")} <ArrowRight size={17} className="rtl:rotate-180" aria-hidden="true" />
              </Link>
              {!user && <Link to="/login" className="btn-ghost !px-7 !py-3.5 text-base">{t("signIn")}</Link>}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ================= FOOTER ================= */}
      <footer className="border-t border-mint/10 py-12">
        <div className="max-w-shell mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-[1.4fr_1fr_1fr] gap-10">
          <div>
            <Logo />
            <p className="text-sm text-paper/50 mt-4 max-w-sm leading-relaxed">{t("footerTagline")}</p>
            <p className="text-xs text-paper/35 mt-3 max-w-sm leading-relaxed">{t("footerNote")}</p>
          </div>
          <nav aria-label={t("menu")}>
            <p className="eyebrow">{t("explore")}</p>
            <ul className="mt-4 space-y-2.5 text-sm text-paper/60">
              {navLinks.map((l) => (
                <li key={l.href}><a href={l.href} className="hover:text-teal-bright transition">{l.label}</a></li>
              ))}
            </ul>
          </nav>
          <nav aria-label={t("signIn")}>
            <p className="eyebrow">{t("getStarted")}</p>
            <ul className="mt-4 space-y-2.5 text-sm text-paper/60">
              <li><Link to="/login" className="hover:text-teal-bright transition">{t("signIn")}</Link></li>
              <li><Link to="/register" className="hover:text-teal-bright transition">{t("register")}</Link></li>
              {user && <li><Link to="/dashboard" className="hover:text-teal-bright transition">{t("openDashboard")}</Link></li>}
            </ul>
          </nav>
        </div>
        <div className="max-w-shell mx-auto px-4 sm:px-6 lg:px-8 mt-10 pt-6 border-t border-mint/[0.07] flex flex-wrap gap-3 items-center justify-between text-xs text-paper/35">
          <span>© {new Date().getFullYear()} {t("footerRights")}</span>
          <button type="button" className="inline-flex items-center gap-1.5 hover:text-teal-bright transition" onClick={() => setLanguage(i18n.language === "ar" ? "en" : "ar")} aria-label={t("language")}>
            <Languages size={13} aria-hidden="true" /> {i18n.language === "ar" ? "English" : "العربية"}
          </button>
        </div>
      </footer>
    </div>
  );
}
