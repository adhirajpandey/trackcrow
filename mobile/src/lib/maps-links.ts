const COORDINATES = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

/** True for bare coordinates, which mean nothing to a reader. */
export const isPin = (locationRaw: string) => COORDINATES.test(locationRaw);

/** Links for a transaction location, in the order to try: the Maps app first, then the web. */
export function mapsLinks(locationRaw: string | null | undefined): string[] {
  const location = locationRaw?.trim();
  if (!location) return [];
  const match = location.match(COORDINATES);
  const latitude = Number(match?.[1]);
  const longitude = Number(match?.[2]);
  const pin = Boolean(match) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  const query = pin ? `${latitude},${longitude}` : location;
  const encoded = encodeURIComponent(query);
  // A geo: link opens the default maps app; text searches from 0,0 per the Android geo URI convention.
  const geo = `geo:${pin ? query : '0,0'}?q=${encoded}`;
  return [geo, `https://www.google.com/maps/search/?api=1&query=${encoded}`];
}

export function placeLabel(location: string | null) {
  return location && isPin(location) ? 'Saved location' : location;
}

/** Keep URLs and provider errors private, including when neither app can open the pin. */
export async function openMap(location: string | null, open: (url: string) => Promise<unknown>) {
  for (const url of mapsLinks(location)) {
    try {
      await open(url);
      return true;
    } catch {
      // Try the web link if there is no map app.
    }
  }
  return false;
}
