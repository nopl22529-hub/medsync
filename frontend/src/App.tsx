import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { useAuth } from "./lib/auth";
import { LoginPage, RegisterPage } from "./pages/Auth";
import { DashboardPage, InventoryPage, MarketplacePage, OrdersPage, ProductsPage } from "./pages/Core";
import { AdminPage, AiPage, BloodPage, NotificationsPage, ProfilePage } from "./pages/Extra";

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-10 text-slate-500">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<DashboardPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/marketplace" element={<MarketplacePage />} />
        <Route path="/orders" element={<OrdersPage />} />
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
