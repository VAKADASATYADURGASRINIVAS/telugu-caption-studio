/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        studio: {
          bg: "#0B0D10",
          panel: "#12151B",
          surface: "#171B22",
          text: "#F4F6F8",
          muted: "#9AA3B2",
          amber: "#EAB308",
          amberHover: "#F59E0B",
          emerald: "#10B981",
        },
      },
      fontFamily: {
        sans: ['"Inter"', '"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
