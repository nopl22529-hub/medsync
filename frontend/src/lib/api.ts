import axios from "axios";

export const api = axios.create({
  // Default to a relative path so the Vite dev proxy (and nginx in Docker)
  // forwards /api to the backend — works locally and in Codespaces with no CORS/env setup.
  baseURL: import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api/v1` : "/api/v1",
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

/** Download an authenticated file (e.g. CSV report) via fetch + blob. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const base = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api/v1` : "/api/v1";
  const token = localStorage.getItem("medsync-token");
  const resp = await fetch(`${base}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!resp.ok) {
    let detail = `Download failed (${resp.status})`;
    try { detail = ((await resp.json()) as { detail?: string }).detail || detail; } catch { /* keep default */ }
    throw new Error(detail);
  }
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export type Role = "super_admin" | "hospital_admin" | "pharmacy_manager" | "pharma_manager" | "supplier_manager" | "bloodbank_admin";
export interface User { id: number; email: string; full_name: string; role: Role; organization_id: number | null; org_role: string; is_demo: boolean }
