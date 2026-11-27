module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}'],
  theme: { extend: {
    colors: { concrete: '#d6d7d2', paper: '#f4f4f1', ink: '#111111', cobalt: '#2a3bff' },
    fontFamily: { display: ['var(--font-display)', 'sans-serif'], body: ['var(--font-body)', 'sans-serif'] },
  } },
  plugins: [],
};
