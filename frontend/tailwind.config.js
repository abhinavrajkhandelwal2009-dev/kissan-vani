/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paddy: {
          DEFAULT: '#1B5E20',
          light: '#2E7D32',
          soft: '#E8F5E9',
        },
        harvest: {
          DEFAULT: '#D97706',
          bright: '#F59E0B',
          soft: '#FEF3C7',
        },
        ivory: '#FAF8F3',
        stoneborder: '#E5E1D8',
      },
      fontFamily: {
        sans: [
          'Inter',
          'Noto Sans Oriya',
          'Noto Sans Devanagari',
          'Noto Sans Telugu',
          'Noto Sans Tamil',
          'Noto Sans Malayalam',
          'Noto Sans Kannada',
          'system-ui',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};

