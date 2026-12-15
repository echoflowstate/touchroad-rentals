/** @type {import('tailwindcss').Config} */

/**
 * Touch Road design tokens: the coast road at dusk.
 * Owner: SYSTEM. Names are a contract: other agents use them.
 *
 * Contrast ratios (WCAG 2.x relative luminance, measured, two decimals) are
 * recorded beside every value that carries text or a UI edge. AA needs 4.5
 * for body text, 3.0 for large text (24px, or 18.66px bold) and UI edges.
 *
 * Rules:
 *  - On asphalt and black, text is line white or silver.
 *  - The logo blue is a FILL on dark (white text on it 10.16). It is never
 *    small text on black (2.07, fails); links and focus on dark use blue.tint.
 *    On sand, blue text is fine (9.12).
 *  - Sign green is for guide signs, sign yellow is for DEAL only, sunset is
 *    for small accents only.
 *
 * Text pairs (fg on bg = ratio):
 *   line     on asphalt 17.84 | black 19.05 | asphalt.800 16.69 | asphalt.700 15.42 | blue 9.22 | sign.green 5.89
 *   silver   on asphalt  8.42 | black  8.99 | asphalt.800  7.87 | asphalt.700  7.28
 *   silver.light on asphalt 12.23 | black 13.06
 *   silver.deep  on asphalt  6.12 | black  6.54 | asphalt.800  5.73
 *   blue.tint on asphalt 8.13 | black 8.68 | asphalt.800 7.61
 *   blue.glow on asphalt 5.83 | black 6.22
 *   sunset   on asphalt 7.57 | black 8.08 | asphalt.800 7.08
 *   white    on blue 10.16 | blue.press 12.70 | sign.green 6.50 | sign.greenDeep 9.22
 *   asphalt  on sign.yellow 13.10 | sign.white 19.67 | sand 17.64 | sand.50 18.56 | sand.200 15.72
 *   blue     on sand 9.12 | sand.50 9.59 | sign.white 10.16
 *   sand.ink on sand 6.65 | sand.50 7.00 | sand.200 5.93 | sign.white 7.42
 *   sunset.ink on sand 4.89
 *   sign.green on sand 5.83 (text and edges)
 * Phone hero, words on the dusk sky (measured against the brightest pixel behind them, live scene with the
 * glow at its brightest breath and the poster, at 390x664, 390x844 and 360x640, scrim included):
 *   line headline 17.60 at worst | silver price promise (its darkest fill) 7.99 at worst
 * UI edges (non-text, 3.0 needed where they are the only cue):
 *   sign.green on asphalt 3.03 | asphalt.500 on asphalt 3.72 | blue.tint ring on asphalt 8.13 | blue ring on sand 9.12
 *   asphalt.600 on asphalt 1.38 and sand.300 on sand 1.34: decorative hairlines only, never the only cue.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        asphalt: {
          DEFAULT: '#0B0B0C', // page dark; line 17.84, silver 8.42
          900: '#000000', // header and footer only; line 19.05
          800: '#141416', // raised dark surface (cards, sheets on asphalt); line 16.69, silver 7.87
          700: '#1C1C1F', // dark wells, inputs on dark; line 15.42, silver 7.28
          600: '#2A2A2E', // dark hairlines (1.38 on asphalt: decorative only)
          500: '#6B6C68', // disabled marks on dark (3.72: large text or non-text only)
        },
        line: {
          DEFAULT: '#F4F4F0', // road-paint white; 17.84 on asphalt, 19.05 on black
          dim: '#CCCCCA', // logo silver light; 12.23 on asphalt
        },
        silver: {
          DEFAULT: '#A9AAA6', // logo silver; 8.42 on asphalt, 8.99 on black
          light: '#CCCCCA', // 12.23 on asphalt, 13.06 on black
          deep: '#8F908C', // 6.12 on asphalt, 6.54 on black: smallest secondary text on dark
        },
        blue: {
          DEFAULT: '#0506DC', // the one action colour. Fill on dark (white on it 10.16); text on sand 9.12
          press: '#0405B0', // pressed fill; white on it 12.70
          tint: '#9C9DFF', // links and focus on dark: 8.13 on asphalt, 8.68 on black
          glow: '#7B7DFF', // reflector glint, focus halo: 5.83 on asphalt, 6.22 on black
        },
        sign: {
          green: '#006B54', // guide signs; white on it 6.50, line 5.89; as an edge on asphalt 3.03
          greenDeep: '#00523F', // pressed sign, deep panel; white on it 9.22
          yellow: '#FFCD00', // DEAL only; asphalt on it 13.10
          white: '#FFFFFF', // regulatory plates; asphalt on it 19.67, sand.ink 7.42
        },
        sunset: {
          DEFAULT: '#FF7A2F', // small accents on dark; 7.57 on asphalt, 8.08 on black
          ink: '#B4470F', // the orange as text on sand: 4.89
        },
        sand: {
          DEFAULT: '#F7F2E9', // light sections; asphalt 17.64, sand.ink 6.65, blue 9.12
          50: '#FBF8F2', // raised light surface; asphalt 18.56, sand.ink 7.00
          200: '#EDE5D6', // light hairlines and wells; asphalt 15.72, sand.ink 5.93
          300: '#DDD2BF', // light borders (1.34 on sand: decorative only)
          ink: '#55564F', // secondary text on sand: 6.65
        },
      },
      fontFamily: {
        display: ['"Overpass Variable"', 'Overpass', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      letterSpacing: {
        sign: '0.06em',
        plate: '0.04em',
      },
      borderRadius: {
        sign: '0.6rem',
        plate: '0.45rem',
      },
      spacing: {
        // Height of the phone tab bar (0 from md up). SHOP's request bar sits at bottom-tabbar.
        tabbar: 'var(--tabbar-h)',
      },
      boxShadow: {
        // A plate or sign hung on a light surface: a thin edge and a short drop.
        plate: '0 1px 0 rgba(11, 11, 12, 0.12), 0 10px 24px -14px rgba(11, 11, 12, 0.45)',
        sheet: '0 -18px 48px -12px rgba(0, 0, 0, 0.55)',
      },
      transitionTimingFunction: {
        // Plates settle like metal: quick out, firm stop, no bounce.
        metal: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        road: 'cubic-bezier(0.33, 1, 0.68, 1)',
      },
      transitionDuration: {
        150: '150ms',
        200: '200ms',
        250: '250ms',
        300: '300ms',
      },
      keyframes: {
        settle: {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'none' },
        },
        'sheet-up': {
          from: { transform: 'translateY(100%)' },
          to: { transform: 'none' },
        },
        'panel-in': {
          from: { opacity: '0', transform: 'translateY(10px) scale(0.975)' },
          to: { opacity: '1', transform: 'none' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
      },
      animation: {
        settle: 'settle 200ms cubic-bezier(0.2, 0.8, 0.2, 1) both',
        'sheet-up': 'sheet-up 300ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'panel-in': 'panel-in 240ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 200ms cubic-bezier(0.2, 0.8, 0.2, 1) both',
      },
      screens: {
        xs: '380px',
      },
    },
  },
  plugins: [],
}
