/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // MedSync cinematic dark-luxury palette
        ink: "#071A1D",        // Deep Black Green — page base
        deep: "#0D3033",       // Dark Teal — raised surfaces
        mint: "#B2E4D5",       // Mint Accent
        paper: "#F5FAF9",      // White
        teal: {
          brand: "#14676A",    // Primary Teal (legacy name)
          light: "#20B8B0",    // Bright Teal (legacy name)
          primary: "#14676A",
          bright: "#20B8B0",
        },
        cyan: { brand: "#20B8B0" }, // legacy name -> Bright Teal
        // Legacy navy remapped onto the new palette so old classes never break
        navy: { 900: "#071A1D", 800: "#0D3033", 700: "#14676A" },
      },
      fontFamily: {
        sans: ["Inter", "IBM Plex Sans Arabic", "system-ui", "sans-serif"],
        display: ["Space Grotesk", "IBM Plex Sans Arabic", "Inter", "sans-serif"],
      },
      boxShadow: {
        glass: "0 18px 50px -18px rgba(0,0,0,0.65), inset 0 1px 0 rgba(178,228,213,0.08)",
        "glass-sm": "0 8px 28px -10px rgba(0,0,0,0.55), inset 0 1px 0 rgba(178,228,213,0.07)",
        lift: "0 24px 60px -20px rgba(0,0,0,0.7)",
      },
      maxWidth: { shell: "1400px" },
    },
  },
  plugins: [],
};
