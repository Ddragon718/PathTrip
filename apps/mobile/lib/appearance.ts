// Shared surfaces, text and controls for iOS and the Expo browser preview.
// Map paths, the location marker and warnings keep their semantic colors.
export const colors = {
  paper: '#FFFFFF',
  ink: '#121313',
  text: '#35393A',
  muted: '#686D6E',
  line: '#DDE0E1',
  subtle: '#F4F5F5',
  selected: '#E7E9EA',
  danger: '#B42C22',
  dangerSurface: '#FFF1EF',
} as const;
export const textStyle = {
  wordmark: {
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -1.1,
    color: colors.ink,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.85,
    color: colors.ink,
  },
  heading: {
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: -0.5,
    color: colors.ink,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: colors.ink,
  },
  meta: {
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: -0.2,
    color: colors.muted,
  },
} as const;
export const field = {
  minHeight: 50,
  paddingHorizontal: 14,
  borderRadius: 10,
  backgroundColor: colors.subtle,
  color: colors.ink,
  fontSize: 16,
} as const;
