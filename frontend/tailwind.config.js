/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // MedSync v1.0 identity — navy + vivid teal, derived from the logo
        ink: "#04122B",        // Page base (deep navy)
        deep: "#071A3D",       // Surface
        raised: "#0A2F6B",     // Raised surface / logo navy
        mint: "#7FE7DC",       // Mint highlight
        paper: "#F2F7FF",      // Primary text
        muted: "#9FB3D9",      // Muted text
        teal: {
          brand: "#00B4A6",    // Primary vivid teal (legacy name)
          light: "#14C8CC",    // Bright accent (legacy name)
          primary: "#00B4A6",
          bright: "#14C8CC",
        },
        cyan: { brand: "#14C8CC" }, // legacy name -> Bright accent
        // Legacy navy names mapped onto the v1.0 navy scale
        navy: { 900: "#04122B", 800: "#071A3D", 700: "#0A2F6B" },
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
