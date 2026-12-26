import { Appearance } from 'react-native';

import { categoryVisual as themedVisual } from './lib/category-visuals';

/** Read once at launch, so `colors` can stay a plain object. `FollowTheme` restarts the app when the phone switches. */
export const dark = Appearance.getColorScheme() === 'dark';

// Brand colors match src/app/globals.css and DESIGN.md in the web app. The quieter Android
// surfaces (line, well, field) are described in DESIGN.md under "Android app".
const light = {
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
  /** Text and icons on the bright yellow and mint, which stay bright in the dark theme. */
  onBright: '#171714',
  /** The dark strip that confirms an action. */
  toast: '#171714',
  onToast: '#fffdf7',
  /** Behind a dialog. */
  scrim: '#17171473',
  shadow: '#171714',
  thumb: '#fffdf7',
  /** Chart bars and switches that are on. Mint alone is too pale to see against the canvas. */
  active: '#2e9a65',
};

const night: typeof light = {
  background: '#1b1a16',
  foreground: '#f6f0e3',
  card: '#27251f',
  shell: '#211f1a',
  primary: '#69d89d',
  primaryForeground: '#102319',
  primaryInk: '#7fe0ad',
  secondary: '#36332b',
  secondaryForeground: '#d9d1c1',
  muted: '#2d2b24',
  mutedForeground: '#b9b1a1',
  accent: '#f6c84a',
  info: '#8fbfee',
  destructive: '#ff7a70',
  destructiveInk: '#ff9d94',
  destructiveSurface: '#402522',
  border: '#f0e8d8',
  input: '#b9b1a1',
  paperMint: '#1f3a2d',
  paperBlush: '#402522',
  paperLilac: '#302a44',
  paperYellow: '#ffd34f',
  uncategorized: '#40350f',
  reviewInk: '#ffdc7d',
  line: '#3a372e',
  well: '#36332b',
  field: '#8f8674',
  onBright: '#171714',
  toast: '#454136',
  onToast: '#f6f0e3',
  scrim: '#000000a6',
  shadow: '#79705d',
  thumb: '#fffdf7',
  active: '#2b8f5e',
};

export const colors = dark ? night : light;

/** A category's icon and colors in the current theme. */
export const categoryVisual = (name: string | null | undefined) => themedVisual(name, dark ? 'dark' : 'light');

export const fonts = {
  regular: 'BricolageGrotesque_400Regular',
  medium: 'BricolageGrotesque_500Medium',
  semibold: 'BricolageGrotesque_600SemiBold',
  bold: 'BricolageGrotesque_700Bold',
  extrabold: 'BricolageGrotesque_800ExtraBold',
};

/** Ink outlines and solid shadows mark the one thing to press next. Everything else stays flat. */
export const shadows = {
  panel: `3px 4px 0 ${colors.shadow}`,
  control: `2px 3px 0 ${colors.shadow}`,
  // A pressed control sinks onto its shadow. It keeps a shadow because Android clips one that is
  // added back to a mounted view.
  pressed: `0px 0px 0 ${colors.shadow}`,
};

export const radii = { sm: 8, md: 12, lg: 16, pill: 999 };

/** Screen side margin and the gap between a screen's sections. */
export const space = { screen: 20, section: 28 };

export const minTarget = 48;
