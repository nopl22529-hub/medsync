import { useEffect, useState } from "react";

/** MedSync theme: dark (default, navy+teal identity) or light (dashboard). */
export type Theme = "dark" | "light";

export const THEME_KEY = "medsync-theme";

/** Categorical palette for multi-series charts (distinct hues, not teal shades). */
export const CHART_COLORS = ["#00B4A6", "#38BDF8", "#FFB020", "#FF6B81", "#34D399", "#F472B6"] as const;

/** Recharts chrome (grid/ticks/tooltip) per theme — SVG props can't read CSS vars. */
export const chartTheme: Record<Theme, { grid: string; tick: string; axis: string; tooltipBg: string; tooltipBorder: string; tooltipColor: string; tooltipLabel: string; cursor: string }> = {
  dark: {
    grid: "rgba(127,231,220,0.08)",
    tick: "rgba(242,247,255,0.55)",
    axis: "rgba(127,231,220,0.15)",
    tooltipBg: "#071A3D",
    tooltipBorder: "rgba(127,231,220,0.25)",
    tooltipColor: "#F2F7FF",
    tooltipLabel: "#7FE7DC",
    cursor: "rgba(0,180,166,0.07)",
  },
  light: {
    grid: "rgba(10,31,68,0.08)",
    tick: "rgba(10,31,68,0.6)",
    axis: "rgba(10,31,68,0.15)",
    tooltipBg: "#FFFFFF",
    tooltipBorder: "rgba(10,31,68,0.15)",
    tooltipColor: "#0A1F44",
    tooltipLabel: "#00917F",
    cursor: "rgba(0,145,127,0.07)",
  },
};

export function getStoredTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* storage unavailable — theme still applies for the session */
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "light" ? "#F4F7FC" : "#04122B");
}

/** Sync <html data-theme> + meta with storage. The inline script in
 * index.html already set it pre-paint; this keeps everything consistent. */
export function initTheme() {
  applyTheme(getStoredTheme());
}

/** Reactive theme value — updates when the toggle flips data-theme. */
export function useTheme(): Theme {
  const [theme, setTheme] = useState<Theme>(() => getTheme());
  useEffect(() => {
    const obs = new MutationObserver(() => setTheme(getTheme()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);
  return theme;
}
