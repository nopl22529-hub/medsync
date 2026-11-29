/** @type {import('tailwindcss').Config} */
// Colors resolve through CSS variables (RGB triplets in index.css) so the
// whole app can switch dark/light by flipping html[data-theme]. Token names
// are unchanged; opacity modifiers (bg-paper/10 etc.) keep working.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // MedSync v1.0 identity — navy + vivid teal, derived from the logo
        ink: v("ink"),            // Page base (deep navy / light gray-blue)
        deep: v("deep"),          // Surface
        raised: v("raised"),      // Raised surface / logo navy
        mint: v("mint"),          // Mint highlight (deep teal in light mode)
        paper: v("paper"),        // Primary text
        muted: v("muted"),        // Muted text
        onaccent: v("on-accent"), // Text on solid teal fills
        teal: {
          brand: v("teal"),          // Primary vivid teal (legacy name)
          light: v("teal-bright"),   // Bright accent (legacy name)
          primary: v("teal"),
          bright: v("teal-bright"),
        },
        cyan: { brand: v("teal-bright") }, // legacy name -> Bright accent
        // Legacy navy names mapped onto the v1.0 navy scale
        navy: { 900: v("ink"), 800: v("deep"), 700: v("raised") },
      },
      fontFamily: {
        sans: ["Inter", "IBM Plex Sans Arabic", "system-ui", "sans-serif"],
        display: ["Space Grotesk", "IBM Plex Sans Arabic", "Inter", "sans-serif"],
      },
      boxShadow: {
        glass: "0 12px 36px -16px rgba(0,0,0,0.55)",
        "glass-sm": "0 6px 20px -8px rgba(0,0,0,0.5)",
        lift: "0 20px 48px -20px rgba(0,0,0,0.6)",
      },
      maxWidth: { shell: "1400px" },
    },
  },
  plugins: [],
};
