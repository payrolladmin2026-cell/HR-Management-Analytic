/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        emeraldGlow: '#10B981',
        orangeAccent: '#F97316',
        surfaceLight: '#F3F7F5',
        surfaceDark: '#0A1114',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        glass: '0 8px 32px rgba(16, 185, 129, 0.08), 0 2px 8px rgba(0, 0, 0, 0.04)',
        glassDark: '0 8px 36px rgba(0, 0, 0, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.06)',
        emeraldGlow: '0 0 24px rgba(16, 185, 129, 0.28)',
        orangeGlow: '0 0 22px rgba(249, 115, 22, 0.28)',
      },
    },
  },
  plugins: [],
};
