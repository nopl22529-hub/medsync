import { Bell, Boxes, BrainCircuit, ClipboardList, Droplets, Languages, LayoutDashboard, LogOut, Package, ShieldCheck, Store, UserCircle } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../lib/auth";
import { setLanguage } from "../i18n";

const NAV: { to: string; key: string; icon: typeof LayoutDashboard; roles: string[] }[] = [
  { to: "/", key: "dashboard", icon: LayoutDashboard, roles: ["*"] },
  { to: "/inventory", key: "inventory", icon: Boxes, roles: ["hospital_admin", "pharmacy_manager", "pharma_manager", "supplier_manager"] },
  { to: "/products", key: "products", icon: Package, roles: ["pharma_manager", "supplier_manager"] },
  { to: "/marketplace", key: "marketplace", icon: Store, roles: ["hospital_admin", "pharmacy_manager"] },
  { to: "/orders", key: "orders", icon: ClipboardList, roles: ["hospital_admin", "pharmacy_manager", "pharma_manager", "supplier_manager"] },
  { to: "/blood", key: "blood", icon: Droplets, roles: ["hospital_admin", "bloodbank_admin"] },
  { to: "/ai", key: "ai", icon: BrainCircuit, roles: ["hospital_admin", "pharmacy_manager", "pharma_manager", "supplier_manager", "bloodbank_admin"] },
  { to: "/notifications", key: "notifications", icon: Bell, roles: ["*"] },
  { to: "/admin", key: "admin", icon: ShieldCheck, roles: ["super_admin"] },
  { to: "/profile", key: "profile", icon: UserCircle, roles: ["*"] },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { t, i18n } = useTranslation();
  const items = NAV.filter((n) => n.roles.includes("*") || (user && n.roles.includes(user.role)));
  return (
    <div className="flex min-h-screen">
      <aside className="w-64 shrink-0 bg-navy-900 text-white flex flex-col max-md:w-16">
        <div className="p-5">
          <div className="text-xl font-extrabold tracking-tight">Med<span className="text-cyan-brand">Sync</span></div>
          <div className="text-xs text-slate-300 max-md:hidden">{t("tagline")}</div>
          {user?.is_demo && <span className="badge bg-amber-400/20 text-amber-200 mt-2 max-md:hidden">{t("demo")}</span>}
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {items.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === "/"}
              className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${isActive ? "bg-teal-brand text-white" : "text-slate-200 hover:bg-navy-700"}`}>
              <n.icon size={18} /><span className="max-md:hidden">{t(n.key)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-white/10 space-y-2">
          <button className="flex items-center gap-2 text-sm text-slate-200 hover:text-white" onClick={() => setLanguage(i18n.language === "ar" ? "en" : "ar")}>
            <Languages size={16} /><span className="max-md:hidden">{i18n.language === "ar" ? "English" : "العربية"}</span>
          </button>
          <div className="text-xs text-slate-300 max-md:hidden">{user?.full_name}<br />{user?.email}</div>
          <button className="flex items-center gap-2 text-sm text-slate-200 hover:text-white" onClick={logout}>
            <LogOut size={16} /><span className="max-md:hidden">{t("logout")}</span>
          </button>
        </div>
      </aside>
      <main className="flex-1 p-6 max-w-[1400px] mx-auto w-full"><Outlet /></main>
    </div>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="card">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="text-3xl font-extrabold text-navy-900 mt-1">{value}</div>
      {hint && <div className="text-xs text-slate-400 mt-1">{hint}</div>}
    </div>
  );
}

export function Loading() { return <div className="card text-slate-500">Loading…</div>; }
export function Empty({ text }: { text: string }) { return <div className="card text-slate-500 text-center py-10">{text}</div>; }
export function ErrorBox({ text }: { text: string }) { return <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm">{text}</div>; }
