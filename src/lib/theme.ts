export const color = {
  brand: '#00664F',
  brandPressed: '#00513F',
  brandTint: '#E2F1EC',
  ink: '#10201C',
  inkSoft: '#54655F',
  line: '#E2E9E6',
  page: '#F5F8F7',
  surface: '#FFFFFF',
  track: '#E4ECE9',
  // Day statuses. Checked for colour-blind separation; always shown with a shape and a label.
  full: '#007F63',
  half: '#CF8600',
  absent: '#B9283A',
  wfh: '#2B6CC4',
  neutral: '#6B7B76',
  warnTint: '#FDF3DF',
  warnInk: '#6E4700',
} as const;

/** Today's state. `fill` colours the ring and button, `on` sits on top of it, `text` is readable on the page. */
export const tone = {
  wfh: { fill: '#2B6CC4', pressed: '#1F559E', on: '#FFFFFF', text: '#1F559E' },
  idle: { fill: '#5F6F6A', pressed: '#4E5D58', on: '#FFFFFF', text: '#54655F' },
  working: { fill: '#F5BD1F', pressed: '#E0A90C', on: '#10201C', text: '#765300' },
  short: { fill: '#C9303C', pressed: '#AB2430', on: '#FFFFFF', text: '#B9283A' },
  done: { fill: '#007F63', pressed: '#00664F', on: '#FFFFFF', text: '#00664F' },
} as const;

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 32, xxl: 48 } as const;
export const radius = { s: 10, m: 14, l: 20, pill: 999 } as const;

export const font = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_600SemiBold',
} as const;
