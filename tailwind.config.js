/** @type {import('tailwindcss').Config} */
// Tema "ARENA": hijau padang (pitch), hijau limau elektrik (volt), oren trek (flame).
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        pitch: {
          50: '#effcf4', 100: '#d6f5e2', 200: '#a9e9c4', 300: '#6fd39e', 400: '#3bb377',
          500: '#1f9a5e', 600: '#137a49', 700: '#0f5f3a', 800: '#0c4a2e', 900: '#0a3323', 950: '#04170f',
        },
        volt: {
          50: '#f9fee7', 100: '#f0fcc6', 200: '#e3f993', 300: '#d4f55a', 400: '#c3ea2f',
          500: '#a8d11a', 600: '#84a811', 700: '#5f7a10', 800: '#4b5f13', 900: '#3e4f15',
        },
        flame: {
          50: '#fff3ed', 100: '#ffe3d4', 200: '#ffc3a8', 300: '#ff9a70', 400: '#ff7a45',
          500: '#ff5a1f', 600: '#e8430b', 700: '#c0330c', 800: '#982b12', 900: '#7a2612',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Saira"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(255,255,255,.6) inset, 0 10px 40px -10px rgba(0,0,0,.45)',
        glow: '0 0 0 1px rgba(195,234,47,.35), 0 8px 30px -6px rgba(195,234,47,.55)',
        flame: '0 8px 30px -6px rgba(255,90,31,.6)',
      },
      keyframes: {
        float: { '0%,100%': { transform: 'translateY(0) rotate(var(--r,0deg))' }, '50%': { transform: 'translateY(-18px) rotate(var(--r,0deg))' } },
        drift: { '0%,100%': { transform: 'translate(0,0) scale(1)' }, '50%': { transform: 'translate(60px,-40px) scale(1.15)' } },
        sweep: { '0%': { transform: 'translateX(-30%) skewX(-18deg)', opacity: '0' }, '20%,60%': { opacity: '1' }, '100%': { transform: 'translateX(130%) skewX(-18deg)', opacity: '0' } },
      },
      animation: {
        float: 'float 9s ease-in-out infinite',
        drift: 'drift 22s ease-in-out infinite',
        sweep: 'sweep 7s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
