let twelveHour = false;

/** Set once at start from the phone's own setting. */
export const setTwelveHour = (value: boolean) => {
  twelveHour = value;
};
export const isTwelveHour = () => twelveHour;

/** `14:05`, or `2:05 pm` on a phone with a 12-hour clock. */
export function clockTime(hours: number, minutes: number) {
  const padded = String(minutes).padStart(2, '0');
  if (!twelveHour) return `${String(hours).padStart(2, '0')}:${padded}`;
  return `${hours % 12 || 12}:${padded} ${hours < 12 ? 'am' : 'pm'}`;
}
