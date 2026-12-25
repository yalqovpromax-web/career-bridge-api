/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        ink: "#14213d",
        brand: {
          50: "#eff4ff",
          100: "#dce7ff",
          200: "#c5d5ff",
          300: "#9bb6ff",
          400: "#6f8cf5",
          500: "#4667ed",
          600: "#3655d6",
          700: "#2d45b5",
        },
      },
      boxShadow: {
        card: "0 16px 45px rgba(27, 47, 105, 0.08)",
      },
    },
  },
  plugins: [],
};
