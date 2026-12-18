/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        institutional: {
          primary: '#2075CC',
          secondary: '#115AA4',
          surface: '#FFFFFF',
          subtle: '#F8FAFC',
          text: '#000000',
          muted: '#5B6472',
          border: '#E5E7EB',
          overlay: '#0B1A2F',
          error: '#C62828',
        },
        brand: {
          primary: '#2075CC',
          secondary: '#115AA4',
          navy: '#0B1A2F',
        },
      },
      fontFamily: {
        sans: [
          '"Inter"',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
        serif: ['"Times New Roman"', 'Georgia', 'serif'],
        mono: ['"IBM Plex Mono"', '"JetBrains Mono"', 'monospace'],
      },
      borderRadius: {
        none: '0px',
        sm: '4px',
        DEFAULT: '4px',
        md: '8px',
        lg: '12px',
        xl: '16px',
        full: '9999px',
      },
      spacing: {
        18: '4.5rem',
        38: '9.5rem',
      },
    },
  },
  plugins: [],
};
