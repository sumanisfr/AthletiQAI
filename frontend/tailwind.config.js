/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: "#000000",
        surfaceDark: "#000000",
        borderDark: "#2C4057",
        emeraldAccent: "#6F9076",
        emeraldLight: "#56735A",
        electricBlue: "#5D778F",
        lightBg: "#EAF0F6",
        textPrimary: "#15283B",
        textDarkPrimary: "#EAF1FA",
        textDarkMuted: "#A4B7CE",
        textSecondary: "#64748B",
        warningAmber: "#997444",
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
