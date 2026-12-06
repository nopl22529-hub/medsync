import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Layout from "./components/Layout";
import { useAuth } from "./lib/auth";
import { LoginPage, RegisterPage } from "./pages/Auth";
import CompleteRegistrationPage from "./pages/CompleteRegistration";
import LandingPage from "./pages/Landing";
import { DashboardPage, InventoryPage, MarketplacePage, OrdersPage, ProductsPage } from "./pages/Core";
import { AdminPage, AiPage, BloodPage, NotificationsPage, ProfilePage } from "./pages/Extra";
import MessagesPage from "./pages/Messages";
import StockBoardPage from "./pages/StockBoard";

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading)
    return (
      <div className="min-h-screen grid place-items-center bg-ink text-paper/60" role="status" aria-live="polite">
        <span className="font-display text-sm tracking-[0.2em] uppercase">MedSync</span>
      </div>
    );
  if (!user) return <Navigate to="/login" replace />;
  // Google sign-in users without an organization must finish onboarding first.
  if (user.role !== "super_admin" && user.organization_id === null && location.pathname !== "/complete-registration")
    return <Navigate to="/complete-registration" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/complete-registration" element={<Protected><CompleteRegistrationPage /></Protected>} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/marketplace" element={<MarketplacePage />} />
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/messages" element={<MessagesPage />} />
        <Route path="/stock-board" element={<StockBoardPage />} />
        <Route path="/blood" element={<BloodPage />} />
        <Route path="/ai" element={<AiPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
