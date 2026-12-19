import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Plus Jakarta Sans',
          'PingFang TC',
          'Microsoft JhengHei',
          'Noto Sans TC',
          'system-ui',
          'sans-serif',
        ],
      },
      colors: {
        cream: {
          50: '#FDFCFA',
          100: '#F8F5F0',
          200: '#F0EAE0',
          300: '#E5DCCD',
        },
        espresso: {
          900: '#2C221E',
          700: '#4A3B34',
          500: '#78665C',
          400: '#9B8A80',
        },
        amberwarm: {
          50: '#FEF7EC',
          100: '#FDE8C8',
          500: '#C27803',
          600: '#A16207',
          700: '#854D0E',
        },
      },
      borderRadius: {
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
      boxShadow: {
        soft: '0 8px 30px -6px rgba(44, 34, 30, 0.07), 0 2px 8px -2px rgba(44, 34, 30, 0.04)',
        glass: '0 12px 40px -10px rgba(44, 34, 30, 0.12)',
      },
    },
  },
  plugins: [],
};

export default config;
