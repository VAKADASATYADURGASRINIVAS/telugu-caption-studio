/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        studio: {
          bg: "#0E1013",
          panel: "#16191F",
          surface: "#1D2129",
          text: "#F3F4F6",
          muted: "#9CA3AF",
          amber: "#EAB308",
          amberHover: "#F59E0B",
          emerald: "#10B981",
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
