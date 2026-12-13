// Design tokens for Campus+ (Phase U). Every colour, radius and font on the web comes from here.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        swiggy: '#FC8019',        // brand orange: the one primary action, selection, live status. Never text on white (2.5:1).
        'swiggy-dark': '#EE7410', // hover and pressed state of the orange
        ink: '#B45309',           // orange for text on light surfaces (5:1)
        charcoal: '#282C3F',      // primary text, selected chips, dark fills (13.8:1 on white, 5.4:1 on orange)
        subtle: '#4B4F5E',        // secondary text
        muted: '#686B78',         // labels and meta (5:1 on the page colour)
        page: '#FAFAFA',          // page background
        raised: '#F4F4F5',        // hover rows, inset boxes
        line: 'rgba(40,44,63,0.10)', // hairlines
        ok: '#15803D',
        bad: '#DC2626',
        warn: '#A16207',
        tint: '#FFF3E8',          // legacy: only Slips.jsx may still use it; delete once the slips are restyled
      },
      fontFamily: {
        sans: ['Figtree', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'Consolas', 'monospace'],
      },
      borderRadius: { control: '10px', card: '14px' },
      transitionTimingFunction: { ui: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    },
  },
  plugins: [],
};
