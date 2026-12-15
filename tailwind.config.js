/** @type {import('tailwindcss').Config} */

/**
 * Touch Road design tokens: the coast road at dusk.
 *
 * Contrast ratios (WCAG 2.x) were measured for every pair that carries text and
 * are recorded beside the value. AA needs 4.5 for body text and 3.0 for large
 * text and UI edges. Rules:
 *  - On asphalt and black, text is line white or silver.
 *  - The pure logo blue is a fill (white text on it 10.16). It is never small
 *    text on black (1.94); links and focus on dark use blue.tint.
 *  - Sign yellow is for deals only.
 * Owner: SYSTEM. Names are a contract: other agents use them.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        asphalt: {
          DEFAULT: '#0B0B0C', // page dark; line white on it 17.84, silver 8.42
          900: '#000000', // header and footer only
          800: '#141416', // raised dark surface (cards on asphalt)
          700: '#1C1C1F', // dark hairline fill, inputs on dark
          600: '#2A2A2E', // dark borders (1.38 on asphalt: decorative only)
          500: '#6B6C68', // disabled marks on dark (3.72: large or non-text only)
        },
        line: {
          DEFAULT: '#F4F4F0', // road-paint white; 17.84 on asphalt
          dim: '#CCCCCA', // logo silver light; 12.23 on asphalt
        },
        silver: {
          DEFAULT: '#A9AAA6', // logo silver; 8.42 on asphalt, 8.99 on black
          light: '#CCCCCA', // 12.23 on asphalt
          deep: '#8F908C', // 6.12 on asphalt: smallest secondary text on dark
        },
        blue: {
          DEFAULT: '#0506DC', // the one action colour. Fill only on dark. White on it 10.16; as text on sand 9.12
          press: '#0405B0', // pressed fill
          tint: '#9C9DFF', // links and focus on dark: 8.13 on asphalt
          glow: '#7B7DFF', // reflector glint, focus halo on black (6.22)
        },
        sign: {
          green: '#006B54', // guide signs; white on it 6.50, line white 5.89
          greenDeep: '#00523F', // inset border and pressed
          yellow: '#FFCD00', // DEAL only; asphalt on it 13.10
          white: '#FFFFFF', // regulatory plates; asphalt on it 19.67
        },
        sunset: {
          DEFAULT: '#FF7A2F', // small accents on dark; 7.57 on asphalt
          ink: '#B4470F', // the orange as text on sand: 4.89
        },
        sand: {
          DEFAULT: '#F7F2E9', // light sections; asphalt text 17.64
          50: '#FBF8F2', // raised light surface
          200: '#EDE5D6', // light hairlines and wells
          300: '#DDD2BF', // light borders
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
      screens: {
        xs: '380px',
      },
    },
  },
  plugins: [],
}
