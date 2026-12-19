/** @type {import('tailwindcss').Config} */
// Every colour is a CSS variable (see src/index.css): `bg-surface`, `text-home`, etc.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        surface: v('surface'),
        raised: v('raised'),
        line: v('line'),
        ink: v('ink'),
        muted: v('muted'),
        accent: { DEFAULT: v('accent'), soft: v('accent-soft'), on: v('on-accent') },
        home: { DEFAULT: v('home'), soft: v('home-soft') },
        away: { DEFAULT: v('away'), soft: v('away-soft') },
        live: { DEFAULT: v('live'), soft: v('live-soft') },
        success: { DEFAULT: v('success'), soft: v('success-soft') },
        gold: { DEFAULT: v('gold'), soft: v('gold-soft') },
        silver: { DEFAULT: v('silver'), soft: v('silver-soft') },
        bronze: { DEFAULT: v('bronze'), soft: v('bronze-soft') },
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      borderRadius: { card: '16px', control: '12px' },
      minHeight: { tap: '44px' },
    },
  },
  plugins: [],
};
