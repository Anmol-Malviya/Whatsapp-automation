import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        primary: '#0B1F3A',
        secondary: '#123B63',
        accent: '#0EA5E9',
        canvas: '#F5F8FC',
        darkbg: '#071426',
        ink: '#172B45',
        muted: '#64748B',
      },
      fontFamily: {
        sans: ['var(--font-poppins)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
