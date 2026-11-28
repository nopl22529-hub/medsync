import axios from "axios";

export const api = axios.create({
  baseURL: (import.meta.env.VITE_API_URL || "http://localhost:8000") + "/api/v1",
});

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem("medsync-token");
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

export function apiError(e: unknown): string {
  if (axios.isAxiosError(e)) return (e.response?.data as { detail?: string })?.detail || e.message;
  return "Unexpected error";
}

export type Role = "super_admin" | "hospital_admin" | "pharmacy_manager" | "pharma_manager" | "supplier_manager" | "bloodbank_admin";
export interface User { id: number; email: string; full_name: string; role: Role; organization_id: number | null; is_demo: boolean }
