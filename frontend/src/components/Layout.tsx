import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeftRight, Bell, Boxes, BrainCircuit, ClipboardList, Droplets, Inbox, Languages, LayoutDashboard, Loader2, LogOut, MessageCircle, Moon, Package, ShieldCheck, Store, Sun, UserCircle } from "lucide-react";
import Logo from "./Logo";

export { default as Logo } from "./Logo";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion } from "framer-motion";
import { useAuth } from "../lib/auth";
import { api } from "../lib/api";
import { setLanguage } from "../i18n";
import { applyTheme, useTheme } from "../lib/theme";

const NAV: { to: string; key: string; icon: typeof LayoutDashboard; roles: string[] }[] = [
  { to: "/dashboard", key: "dashboard", icon: LayoutDashboard, roles: ["*"] },
  { to: "/inventory", key: "inventory", icon: Boxes, roles: ["hospital_admin", "pharmacy_manager", "pharma_manager", "supplier_manager"] },
  { to: "/products", key: "products", icon: Package, roles: ["pharma_manager", "supplier_manager"] },
  { to: "/marketplace", key: "marketplace", icon: Store, roles: ["hospital_admin", "pharmacy_manager"] },
  { to: "/orders", key: "orders", icon: ClipboardList, roles: ["hospital_admin", "pharmacy_manager", "pharma_manager", "supplier_manager"] },
  { to: "/stock-board", key: "stockBoard", icon: ArrowLeftRight, roles: ["*"] },
  { to: "/messages", key: "messages", icon: MessageCircle, roles: ["hospital_admin", "pharmacy_manager", "pharma_manager", "supplier_manager", "bloodbank_admin"] },
  { to: "/blood", key: "blood", icon: Droplets, roles: ["hospital_admin", "bloodbank_admin"] },
  { to: "/ai", key: "ai", icon: BrainCircuit, roles: ["hospital_admin", "pharmacy_manager", "pharma_manager", "supplier_manager", "bloodbank_admin"] },
  { to: "/notifications", key: "notifications", icon: Bell, roles: ["*"] },
  { to: "/admin", key: "admin", icon: ShieldCheck, roles: ["super_admin"] },
  { to: "/profile", key: "profile", icon: UserCircle, roles: ["*"] },
];

function BrandLogo({ compact = false }: { compact?: boolean }) {
  return <Logo size={36} showWordmark={!compact} />;
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const reduce = useReducedMotion();
  const theme = useTheme();
  const [unread, setUnread] = useState(0);
  const [msgUnread, setMsgUnread] = useState(0);

  useEffect(() => {
    api.get("/notifications")
      .then((r) => setUnread((r.data as { is_read?: boolean }[]).filter((n) => !n.is_read).length))
      .catch(() => {});
  }, [location.pathname]);

  useEffect(() => {
    if (!user?.organization_id) return; // super_admin has no org inbox
    const load = () => api.get("/messages/unread-count")
      .then((r) => setMsgUnread(Number((r.data as { count?: number }).count ?? 0)))
      .catch(() => {});
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, [user?.organization_id, location.pathname]);

  const items = NAV.filter((n) => n.roles.includes("*") || (user && n.roles.includes(user.role)));
  const current = NAV.find((n) => n.to === location.pathname);
  const pageTitle = current ? t(current.key) : t("dashboard");
  const roleLabel = String(user?.role ?? "").replaceAll("_", " ");

  const langBtn = (
    <button
      type="button"
      aria-label={t("language")}
      className="btn-ghost !px-3 !py-2 text-xs"
      onClick={() => setLanguage(i18n.language === "ar" ? "en" : "ar")}
    >
      <Languages size={15} aria-hidden="true" />
      {i18n.language === "ar" ? "English" : "العربية"}
    </button>
  );

  const themeBtn = (
    <button
      type="button"
      aria-label={theme === "dark" ? t("lightMode") : t("darkMode")}
      title={theme === "dark" ? t("lightMode") : t("darkMode")}
      className="grid place-items-center w-10 h-10 rounded-xl glass-quiet text-paper/85 hover:text-teal-bright transition"
      onClick={() => applyTheme(theme === "dark" ? "light" : "dark")}
    >
      {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  );

  const bell = (
    <Link
      to="/notifications"
      aria-label={`${t("notifications")}${unread ? ` — ${unread} ${t("unreadNotifications")}` : ""}`}
      className="relative grid place-items-center w-10 h-10 rounded-xl glass-quiet text-paper/85 hover:text-teal-bright transition"
    >
      <Bell size={18} aria-hidden="true" />
      {unread > 0 && (
        <span className="absolute -top-1 -end-1 min-w-5 h-5 px-1 grid place-items-center rounded-full bg-teal-bright text-onaccent text-[11px] font-bold" aria-hidden="true">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );

  return (
    <div className="min-h-screen lg:flex">
      {/* ---------- Desktop sidebar ---------- */}
      <aside className="hidden lg:flex w-72 shrink-0 flex-col sticky top-0 h-screen glass-strong !border-y-0 !border-s-0 rounded-none z-20" aria-label={t("menu")}>
        <div className="p-6 pb-4">
          <Link to="/" aria-label={t("home")}><BrandLogo /></Link>
          <p className="text-xs text-paper/45 mt-2">{t("tagline")}</p>
        </div>
        <nav className="flex-1 px-4 space-y-1 overflow-y-auto" aria-label={t("menu")}>
          {items.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === "/dashboard"}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-gradient-to-r from-teal-brand/70 to-teal-bright/25 text-paper border border-teal-bright/30 shadow-glass-sm"
                    : "text-paper/65 hover:text-paper hover:bg-paper/[0.05] border border-transparent"
                }`
              }
            >
              <n.icon size={18} aria-hidden="true" />
              <span className="flex-1">{t(n.key)}</span>
              {n.key === "notifications" && unread > 0 && (
                <span className="min-w-5 h-5 px-1 grid place-items-center rounded-full bg-teal-bright text-onaccent text-[11px] font-bold">{unread}</span>
              )}
              {n.key === "messages" && msgUnread > 0 && (
                <span className="min-w-5 h-5 px-1 grid place-items-center rounded-full bg-teal-bright text-onaccent text-[11px] font-bold">{msgUnread > 99 ? "99+" : msgUnread}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="p-5 border-t border-mint/10 space-y-4">
          <div className="flex items-center gap-3">
            <span className="grid place-items-center w-10 h-10 rounded-full bg-teal-brand/40 border border-teal-bright/30 font-display font-bold text-mint" aria-hidden="true">
              {(user?.full_name ?? "?").slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-paper truncate">{user?.full_name}</div>
              <div className="text-xs text-paper/50 truncate">{roleLabel} · {user?.email}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {langBtn}
            <button type="button" className="btn-ghost !px-3 !py-2 text-xs flex-1 justify-center" onClick={logout}>
              <LogOut size={15} aria-hidden="true" /> {t("logout")}
            </button>
          </div>
        </div>
      </aside>

      {/* ---------- Main column ---------- */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Topbar */}
        <header className="sticky top-0 z-30 glass-strong !border-x-0 !border-t-0">
          <div className="flex items-center gap-3 px-4 sm:px-6 lg:px-8 h-16 max-w-shell mx-auto w-full">
            <span className="lg:hidden"><Link to="/" aria-label={t("home")}><BrandLogo compact /></Link></span>
            <h1 className="font-display text-base sm:text-lg font-semibold text-paper truncate flex-1">{pageTitle}</h1>
            <span className="hidden sm:inline-flex">{langBtn}</span>
            {themeBtn}
            {bell}
            <div className="hidden md:flex items-center gap-2.5 ps-1">
              <span className="grid place-items-center w-9 h-9 rounded-full bg-teal-brand/40 border border-teal-bright/30 font-display text-sm font-bold text-mint" aria-hidden="true">
                {(user?.full_name ?? "?").slice(0, 1).toUpperCase()}
              </span>
              <div className="leading-tight">
                <div className="text-sm font-semibold text-paper">{user?.full_name}</div>
                <div className="text-[11px] text-paper/50 capitalize">{roleLabel}</div>
              </div>
            </div>
            <button type="button" aria-label={t("logout")} className="lg:hidden grid place-items-center w-10 h-10 rounded-xl glass-quiet text-paper/85" onClick={logout}>
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-shell mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-28 lg:pb-10">
          <motion.div
            key={location.pathname}
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      {/* ---------- Mobile bottom navigation ---------- */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 glass-strong !border-x-0 !border-b-0" aria-label={t("menu")}>
        <div className="flex overflow-x-auto px-2 py-2 gap-1" style={{ scrollbarWidth: "none" }}>
          {items.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === "/dashboard"}
              className={({ isActive }) =>
                `relative flex flex-col items-center gap-1 rounded-xl px-3 py-2 text-[10px] font-medium whitespace-nowrap min-w-[64px] transition ${
                  isActive ? "text-teal-bright bg-teal-bright/10" : "text-paper/55"
                }`
              }
            >
              <n.icon size={19} aria-hidden="true" />
              <span>{t(n.key)}</span>
              {n.key === "notifications" && unread > 0 && (
                <span className="absolute top-1 end-2 w-2 h-2 rounded-full bg-teal-bright pulse-dot" aria-hidden="true" />
              )}
              {n.key === "messages" && msgUnread > 0 && (
                <span className="absolute top-1 end-2 w-2 h-2 rounded-full bg-teal-bright pulse-dot" aria-hidden="true" />
              )}
            </NavLink>
          ))}
          <button
            type="button"
            aria-label={t("language")}
            className="flex flex-col items-center gap-1 rounded-xl px-3 py-2 text-[10px] font-medium text-paper/55 whitespace-nowrap min-w-[64px]"
            onClick={() => setLanguage(i18n.language === "ar" ? "en" : "ar")}
          >
            <Languages size={19} aria-hidden="true" />
            <span>{i18n.language === "ar" ? "English" : "العربية"}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="card relative overflow-hidden">
      <span className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-teal-bright/50 to-transparent" aria-hidden="true" />
      <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-mint/60">{label}</div>
      <div className="font-display text-3xl font-bold text-paper mt-2">{value}</div>
      {hint && <div className="text-xs text-teal-bright mt-1">{hint}</div>}
    </div>
  );
}

export function Loading() {
  const { t } = useTranslation();
  return (
    <div className="card flex items-center gap-3 text-paper/60" role="status" aria-live="polite">
      <Loader2 size={18} className="animate-spin text-teal-bright" aria-hidden="true" />
      <span className="text-sm">{t("loading")}</span>
      <span className="skeleton h-2 flex-1 rounded-full" aria-hidden="true" />
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <div className="card text-center py-12">
      <Inbox size={28} className="mx-auto text-mint/40" aria-hidden="true" />
      <p className="text-sm text-paper/55 mt-3">{text}</p>
    </div>
  );
}

export function ErrorBox({ text }: { text: string }) {
  return (
    <div className="rounded-2xl bg-red-500/10 border border-red-400/30 text-red-200 px-4 py-3 text-sm flex items-start gap-2.5" role="alert">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}
