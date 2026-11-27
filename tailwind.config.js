module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}'],
  theme: { extend: {
    colors: { base: '#08080a', surface: '#0e0e11', raised: '#141418', fg: '#f5f5f5', muted: '#a1a1aa' },
    fontFamily: {
      display: ['var(--font-display)', 'var(--font-ar)', 'sans-serif'],
      body: ['var(--font-body)', 'var(--font-ar)', 'sans-serif'],
      mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
    },
    boxShadow: {
      lift: '0 0 0 1px rgba(239,68,68,.35), 0 18px 40px -16px rgba(220,38,38,.45)',
      glow: '0 0 22px -4px rgba(220,38,38,.65)',
    },
  } },
  plugins: [],
};
