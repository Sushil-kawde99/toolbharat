/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [
    "./app/templates/**/*.html",
    "./app/static/js/**/*.js",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: "#0f172a",
          saffron: "#f97316",
          emerald: "#10b981",
        },
      },
    },
  },
  plugins: [],
};
