/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: "#0B1322",
        surfaceDark: "#142235",
        borderDark: "#2C4057",
        emeraldAccent: "#44E6B3",
        emeraldLight: "#087E59",
        electricBlue: "#3B82F6",
        lightBg: "#EAF0F6",
        textPrimary: "#15283B",
        textDarkPrimary: "#EAF1FA",
        textDarkMuted: "#A4B7CE",
        textSecondary: "#64748B",
        warningAmber: "#F59E0B",
        errorRed: "#EF4444",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Manrope", "Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
