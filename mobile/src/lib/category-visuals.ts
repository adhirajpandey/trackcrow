// Categories are user-defined text, so their icon and color come from the name. The same name
// always looks the same. Yellow, mint, and red stay out: they mean "to file", "press", and "danger".
export const categoryHues = {
  orange: { background: '#ffe6cf', ink: '#8f4a0c', bar: '#f2a15c' },
  teal: { background: '#d6f0ee', ink: '#17646a', bar: '#5fc0bc' },
  blue: { background: '#dfecfa', ink: '#235f9e', bar: '#79afe7' },
  lilac: { background: '#e9e3fa', ink: '#5b3fa8', bar: '#a592e6' },
  pink: { background: '#fbe0ee', ink: '#96296a', bar: '#e58abb' },
  olive: { background: '#e9edd0', ink: '#55601a', bar: '#adb95c' },
  brown: { background: '#eee0d0', ink: '#6d4a2a', bar: '#bb9470' },
  slate: { background: '#e2e5ea', ink: '#465164', bar: '#94a1b5' },
} as const;
export type CategoryHue = keyof typeof categoryHues;
export type CategoryIcon =
  | 'food' | 'essentials' | 'transport' | 'shopping' | 'health' | 'bills' | 'fun' | 'travel' | 'home'
  | 'education' | 'fitness' | 'money' | 'gift' | 'personal' | 'subscription' | 'fuel' | 'pets' | 'work' | 'other';

export const uncategorizedVisual = { background: '#fff1bd', ink: '#6b4c00', bar: '#f6c84a' };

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

export function categoryVisual(name: string | null | undefined) {
  if (!name || name === 'Uncategorized') return { icon: 'uncategorized' as const, ...uncategorizedVisual };
  const text = name.toLocaleLowerCase();
  const match = known.find(([pattern]) => pattern.test(text));
  if (match) return { icon: match[1], ...categoryHues[match[2]] };
  let hash = 0;
  for (const letter of text) hash = (hash * 31 + letter.codePointAt(0)!) % 9973;
  return { icon: 'other' as const, ...categoryHues[hueNames[hash % hueNames.length]] };
}

/** "Food, Lunch", "Food", or null when nothing is chosen. */
export function categoryPath(category?: string | null, subcategory?: string | null) {
  return category ? (subcategory ? `${category}, ${subcategory}` : category) : null;
}
