/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Muted palette: looks sober in screenshots, easy on the eyes for
        // staff who live in the app for hours at a time.
        ink: {
          50:  '#f7f7f8',
          100: '#eeeef1',
          200: '#d9d9e0',
          300: '#b8b8c4',
          500: '#6b6b7a',
          700: '#3d3d49',
          900: '#1a1a22',
        },
        accent: {
          500: '#3a6df0',
          600: '#2f57c4',
          700: '#274aa8',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
