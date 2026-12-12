/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#fdf6ec',
          100: '#f9ead1',
          200: '#f2d1a2',
          300: '#e9b26e',
          400: '#e09343',
          500: '#d87926',
          600: '#c25f1c',
          700: '#a1471a',
          800: '#823a1c',
          900: '#6b3119',
          950: '#3a160b',
        },
        surface: {
          50: '#fafaf9',
          100: '#f4f4f2',
          200: '#e7e6e2',
          300: '#d3d1cb',
          400: '#a8a49b',
          500: '#6f6b63',
          600: '#524f49',
          700: '#413f3a',
          800: '#2a2926',
          900: '#1c1b19',
          950: '#121110',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['"Sora"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(18,17,16,0.05), 0 4px 16px rgba(18,17,16,0.06)',
        'card-hover': '0 2px 4px rgba(18,17,16,0.06), 0 12px 28px rgba(18,17,16,0.10)',
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.25rem',
      },
    },
  },
  plugins: [],
};
