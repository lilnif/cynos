module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}'],
  theme: { extend: {
    colors: { concrete: '#d6d7d2', paper: '#f4f4f1', ink: '#111111', cobalt: '#2a3bff' },
    fontFamily: {
      display: ['var(--font-display)', 'var(--font-ar)', 'sans-serif'],
      body: ['var(--font-body)', 'var(--font-ar)', 'sans-serif'],
      mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
    },
    boxShadow: { lift: '0 1px 0 rgba(17,17,17,.04), 0 14px 32px -14px rgba(17,17,17,.3)' },
  } },
  plugins: [],
};
