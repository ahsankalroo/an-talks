// AN TALKS design system: monochrome black and white.
export const colors = {
  black: '#020503',
  bg: '#030805',
  surface: '#101010',
  surfaceRaised: '#1A1A1A',
  border: '#303030',
  borderStrong: '#454545',
  textMuted: '#929292',
  textSecondary: '#C2C2C2',
  text: '#FFFFFF',
  white: '#F2F2F2', // monochrome primary fill
  blue: '#BDBDBD',
  blueBright: '#FFFFFF',
  blueDeep: '#777777',
  onWhite: '#050505',
  onBlue: '#050505',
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
