/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: '#183D32',
        'forest-dark': '#0F2C24',
        'forest-deep': '#153D2B',
        'forest-night': '#0E2E20',
        cream: '#F8F5ED',
        'cream-warm': '#FBF9F1',
        terracotta: '#D97745',
        'terracotta-dark': '#C4663A',
        sage: '#E9EDE3',
        sand: '#D8C9AE',
        ink: '#24352D',
        'ink-deep': '#14281E',
        muted: '#77796F',
        'muted-grey': '#3F4A43',
        'accent-green': '#5B8C2A',
        card: '#FFFFFF',
        line: '#E8E5D9',
        veg: '#4A7C59',
        tint: '#F3F6EC',
      },
      fontFamily: {
        heading: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', '"DM Sans"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '24px',
        panel: '28px',
      },
      boxShadow: {
        soft: '0 8px 24px rgba(0, 0, 0, 0.08)',
        chip: '0 8px 24px rgba(0, 0, 0, 0.08)',
      },
      maxWidth: {
        content: '1200px',
      },
    },
  },
  plugins: [],
};
