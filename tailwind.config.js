/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Noto Sans Thai"', '"Sarabun"', 'system-ui', 'sans-serif'],
        sarabun: ['"Sarabun"', '"Noto Sans Thai"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
