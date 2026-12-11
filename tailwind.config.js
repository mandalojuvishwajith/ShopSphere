/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        sky: {
          primary: '#F7FCFF',
          secondary: '#EDF6FA',
          frozen: '#D6EAF5',
          glacier: '#A5D3E8',
        },
        teal: {
          electric: '#24B8B5',
          deep: '#164D59',
        },
        ink: {
          primary: '#18313F',
          secondary: '#607987',
          muted: '#91A6B2',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        mono: ['"JetBrains Mono"', '"SF Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        glass: '0 20px 50px rgba(22, 77, 89, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.85)',
        'glass-sm': '0 10px 26px rgba(22, 77, 89, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.8)',
        glow: '0 10px 34px rgba(36, 184, 181, 0.24)',
      },
    },
  },
  plugins: [],
};
