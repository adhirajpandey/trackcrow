// Categories are user-defined text, so their icon and color come from the name. The same name
// always looks the same. Yellow, mint, and red stay out: they mean "to file", "press", and "danger".
// The bars vary in lightness as well as hue so neighbors stay apart for color-blind readers.
export const categoryHues = {
  orange: { background: '#ffe6cf', ink: '#8f4a0c', bar: '#994d0e' },
  teal: { background: '#d6f0ee', ink: '#17646a', bar: '#148e83' },
  blue: { background: '#dfecfa', ink: '#235f9e', bar: '#1f56a2' },
  lilac: { background: '#e9e3fa', ink: '#5b3fa8', bar: '#9063cf' },
  pink: { background: '#fbe0ee', ink: '#96296a', bar: '#9a1c70' },
  olive: { background: '#e9edd0', ink: '#55601a', bar: '#7c8523' },
  brown: { background: '#eee0d0', ink: '#6d4a2a', bar: '#77532c' },
  slate: { background: '#e2e5ea', ink: '#465164', bar: '#6b7a90' },
};
export type CategoryHue = keyof typeof categoryHues;
export const darkCategoryHues: typeof categoryHues = {
  orange: { background: '#452c16', ink: '#ffbe85', bar: '#d58837' },
  teal: { background: '#173b3a', ink: '#86dcd6', bar: '#45d8d2' },
  blue: { background: '#1d3350', ink: '#a5cdf7', bar: '#5489e6' },
  lilac: { background: '#352a55', ink: '#cbbcff', bar: '#bb8bff' },
  pink: { background: '#472038', ink: '#ffb0d8', bar: '#d55f9f' },
  olive: { background: '#33381a', ink: '#d2de91', bar: '#b9d57a' },
  brown: { background: '#3e2e1f', ink: '#e4c09b', bar: '#b38a64' },
  slate: { background: '#30363f', ink: '#c5cedb', bar: '#aebcd4' },
};
export type CategoryIcon =
  | 'food' | 'essentials' | 'transport' | 'shopping' | 'health' | 'bills' | 'fun' | 'travel' | 'home'
  | 'education' | 'fitness' | 'money' | 'gift' | 'personal' | 'subscription' | 'fuel' | 'pets' | 'work' | 'other';

export const uncategorizedVisual = { background: '#fff1bd', ink: '#6b4c00', bar: '#997109' };
export const darkUncategorizedVisual: typeof uncategorizedVisual = { background: '#40350f', ink: '#ffdc7d', bar: '#f6c84a' };

// Each entry matches the start of a word, so "rent" finds "Rent" but not "Parents".
const words: [string, CategoryIcon, CategoryHue][] = [
  ['food|dining|restaurant|eat|snack|cafe|coffee', 'food', 'orange'],
  ['essential|grocer|household', 'essentials', 'teal'],
  ['fuel|petrol|diesel', 'fuel', 'brown'],
  ['transport|commute|cab|taxi|vehicle|bike|car\\b', 'transport', 'blue'],
  ['shop|cloth|apparel|fashion', 'shopping', 'lilac'],
  ['health|medic|pharma|doctor|hospital', 'health', 'pink'],
  ['subscri|membership', 'subscription', 'slate'],
  ['bill|utilit|electric|recharge|internet|phone', 'bills', 'olive'],
  ['entertain|movie|fun|game|leisure|music|party', 'fun', 'pink'],
  ['travel|trip|holiday|flight|hotel', 'travel', 'blue'],
  ['rent|home|house|furnit', 'home', 'brown'],
  ['educat|course|book|learn|school|college', 'education', 'slate'],
  ['sport|gym|fitness|badminton|football', 'fitness', 'olive'],
  ['invest|saving|loan|emi|tax|insur|fee|transfer', 'money', 'slate'],
  ['gift|donat|charit', 'gift', 'pink'],
  ['personal|self|care|groom|family|friend', 'personal', 'orange'],
  ['pet|dog|cat\\b', 'pets', 'brown'],
  ['work|office|business', 'work', 'slate'],
];
const known = words.map(([start, icon, hue]) => [new RegExp(`\\b(?:${start})`), icon, hue] as const);
const hueNames = Object.keys(categoryHues) as CategoryHue[];

export function categoryVisual(name: string | null | undefined, theme: 'light' | 'dark' = 'light') {
  const hues = theme === 'dark' ? darkCategoryHues : categoryHues;
  if (!name || name === 'Uncategorized') {
    return { icon: 'uncategorized' as const, ...(theme === 'dark' ? darkUncategorizedVisual : uncategorizedVisual) };
  }
  const text = name.toLocaleLowerCase();
  const match = known.find(([pattern]) => pattern.test(text));
  if (match) return { icon: match[1], ...hues[match[2]] };
  let hash = 0;
  for (const letter of text) hash = (hash * 31 + letter.codePointAt(0)!) % 9973;
  return { icon: 'other' as const, ...hues[hueNames[hash % hueNames.length]] };
}

/** "Food, Lunch", "Food", or null when nothing is chosen. */
export function categoryPath(category?: string | null, subcategory?: string | null) {
  return category ? (subcategory ? `${category}, ${subcategory}` : category) : null;
}
