/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        felt: {
          700: '#0f5c35',
          800: '#0b4628',
          900: '#072e1b',
          950: '#041c10',
        },
      },
      keyframes: {
        cardPop: {
          '0%': { transform: 'scale(0.82) translateY(16px)', opacity: '0' },
          '100%': { transform: 'scale(1) translateY(0)', opacity: '1' },
        },
        bannerSlide: {
          '0%': { transform: 'translateY(-12px) scale(0.95)', opacity: '0' },
          '100%': { transform: 'translateY(0) scale(1)', opacity: '1' },
        },
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(250, 204, 21, 0.55)' },
          '50%': { boxShadow: '0 0 0 8px rgba(250, 204, 21, 0)' },
        },
      },
      animation: {
        'card-pop': 'cardPop 220ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'banner-slide': 'bannerSlide 250ms ease-out forwards',
        'pulse-glow': 'pulseGlow 1.5s infinite',
      },
    },
  },
  plugins: [],
};
