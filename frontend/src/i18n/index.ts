import i18n from "i18next";
import { initReactI18next } from "react-i18next";

const en = {
  app: "MedSync", tagline: "Better Care, In Sync",
  login: "Sign in", register: "Register organization", email: "Email", password: "Password",
  fullName: "Full name", orgName: "Organization name", orgType: "Organization type",
  dashboard: "Dashboard", inventory: "Inventory", marketplace: "Marketplace", orders: "Orders",
  blood: "Blood Bank", ai: "AI Insights", notifications: "Notifications", admin: "Approvals",
  products: "Products & Offers", profile: "Profile", logout: "Sign out",
  lowStock: "Low stock", expiring: "Expiring soon", activeOrders: "Active orders",
  inventoryValue: "Inventory value", demo: "Demo (simulated data)",
  simulatedNote: "Baseline estimate on demo history — not clinically validated. Human approval required.",
  search: "Search medicines…", compare: "Compare suppliers", bestMatch: "Best match",
  pendingApproval: "Your organization is awaiting Super Admin approval.",
};
const ar = {
  app: "MedSync", tagline: "رعاية أفضل، بتناغم",
  login: "تسجيل الدخول", register: "تسجيل منظمة", email: "البريد الإلكتروني", password: "كلمة المرور",
  fullName: "الاسم الكامل", orgName: "اسم المنظمة", orgType: "نوع المنظمة",
  dashboard: "لوحة التحكم", inventory: "المخزون", marketplace: "السوق", orders: "الطلبات",
  blood: "بنك الدم", ai: "تحليلات الذكاء الاصطناعي", notifications: "الإشعارات", admin: "الاعتمادات",
  products: "المنتجات والعروض", profile: "الملف", logout: "تسجيل الخروج",
  lowStock: "مخزون منخفض", expiring: "ينتهي قريبًا", activeOrders: "طلبات نشطة",
  inventoryValue: "قيمة المخزون", demo: "تجريبي (بيانات محاكاة)",
  simulatedNote: "تقدير أساسي على بيانات تجريبية — غير معتمد سريريًا. يلزم اعتماد بشري.",
  search: "ابحث عن أدوية…", compare: "قارن الموردين", bestMatch: "أفضل تطابق",
  pendingApproval: "منظمتك بانتظار اعتماد المشرف العام.",
};

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng: localStorage.getItem("medsync-lang") || "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export function setLanguage(lang: string) {
  i18n.changeLanguage(lang);
  localStorage.setItem("medsync-lang", lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
}
setLanguage(i18n.language);
export default i18n;
