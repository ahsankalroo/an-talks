// AN TALKS design system: black, white and subtle grey only.
export const colors = {
  black: '#000000',
  bg: '#000000',
  surface: '#0E0E0E',
  surfaceRaised: '#171717',
  border: '#262626',
  borderStrong: '#3A3A3A',
  textMuted: '#8A8A8A',
  textSecondary: '#B5B5B5',
  text: '#FFFFFF',
  white: '#FFFFFF',
  // Inverse (white) elements
  onWhite: '#000000',
  // Feedback uses greys/white only, state is conveyed by icon + text, not colour.
  overlay: 'rgba(0,0,0,0.7)',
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
