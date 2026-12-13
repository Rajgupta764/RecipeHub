/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: '#183D32',
        'forest-dark': '#0F2C24',
        cream: '#F8F5ED',
        terracotta: '#D97745',
        'terracotta-dark': '#C4663A',
        sage: '#E9EDE3',
        sand: '#D8C9AE',
        ink: '#24352D',
        muted: '#77796F',
        card: '#FFFFFF',
        line: '#E8E5D9',
        veg: '#4A7C59',
      },
      fontFamily: {
        heading: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '14px',
        panel: '18px',
      },
      boxShadow: {
        soft: '0 4px 20px rgba(36, 53, 45, 0.06)',
      },
      maxWidth: {
        content: '1200px',
      },
    },
  },
  plugins: [],
};
