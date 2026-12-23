// AN TALKS design system: midnight black with a clear electric-blue identity.
export const colors = {
  black: '#020503',
  bg: '#030805',
  surface: '#09120B',
  surfaceRaised: '#111D13',
  border: '#1B3320',
  borderStrong: '#285333',
  textMuted: '#8BA18F',
  textSecondary: '#BBD0BE',
  text: '#F7FBFF',
  white: '#12E344', // primary brand fill used by buttons and outgoing bubbles
  blue: '#058FEA',
  blueBright: '#28F05A',
  blueDeep: '#07952D',
  onWhite: '#FFFFFF',
  onBlue: '#FFFFFF',
  overlay: 'rgba(0,0,0,0.76)',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;

export const type = {
  display: { fontSize: 32, fontWeight: '700' as const, letterSpacing: 1.5 },
  title: { fontSize: 22, fontWeight: '700' as const, letterSpacing: 0.3 },
  heading: { fontSize: 17, fontWeight: '600' as const },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 21 },
  small: { fontSize: 13, fontWeight: '400' as const },
  tiny: { fontSize: 11, fontWeight: '400' as const, letterSpacing: 0.3 },
  label: { fontSize: 12, fontWeight: '600' as const, letterSpacing: 1.2, textTransform: 'uppercase' as const },
};
