// Brand colors match src/app/globals.css and DESIGN.md in the web app. The quieter Android
// surfaces (line, well, field) are described in DESIGN.md under "Android app".
export const colors = {
  background: '#f8f2e7',
  foreground: '#171714',
  card: '#fffdf7',
  shell: '#fffaf0',
  primary: '#69d89d',
  primaryForeground: '#102319',
  primaryInk: '#1f7a4f',
  secondary: '#eee7d9',
  secondaryForeground: '#49463f',
  muted: '#f2ebdf',
  mutedForeground: '#68645c',
  accent: '#f6c84a',
  info: '#79afe7',
  destructive: '#f04444',
  destructiveInk: '#c62f2f',
  destructiveSurface: '#fff1ef',
  border: '#1f201d',
  input: '#625f58',
  paperMint: '#e7f8ef',
  paperBlush: '#fff0ef',
  paperLilac: '#f4f0fb',
  paperYellow: '#ffd34f',
  uncategorized: '#fff1bd',
  /** Text on the pale review yellow. */
  reviewInk: '#6b4c00',
  /** Hairline between rows of a group. */
  line: '#e6dccb',
  /** Pressed rows, bar tracks, and quiet buttons on the canvas. */
  well: '#ede4d3',
  /** Input outline, dark enough to find the field without shouting. */
  field: '#8f8674',
};

export const fonts = {
  regular: 'BricolageGrotesque_400Regular',
  medium: 'BricolageGrotesque_500Medium',
  semibold: 'BricolageGrotesque_600SemiBold',
  bold: 'BricolageGrotesque_700Bold',
  extrabold: 'BricolageGrotesque_800ExtraBold',
};

/** Ink outlines and solid shadows mark the one thing to press next. Everything else stays flat. */
export const shadows = {
  panel: '3px 4px 0 #171714',
  control: '2px 3px 0 #171714',
  // A pressed control sinks onto its shadow. It keeps a shadow because Android clips one that is
  // added back to a mounted view.
  pressed: '0px 0px 0 #171714',
};

export const radii = { sm: 8, md: 12, lg: 16, pill: 999 };

/** Screen side margin and the gap between a screen's sections. */
export const space = { screen: 20, section: 28 };

export const minTarget = 44;
