import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapsLinks, openMap, placeLabel } from './maps-links';

test('coordinates open a pin in the maps app, then fall back to the web', () => {
  assert.deepEqual(mapsLinks('12.971599,77.594566'), [
    'geo:12.971599,77.594566?q=12.971599%2C77.594566',
    'https://www.google.com/maps/search/?api=1&query=12.971599%2C77.594566',
  ]);
  assert.equal(mapsLinks(' -33.8688 , 151.2093 ')[0], 'geo:-33.8688,151.2093?q=-33.8688%2C151.2093');
});

test('typed places and out-of-range numbers search by text', () => {
  assert.equal(mapsLinks('Phoenix Mall')[0], 'geo:0,0?q=Phoenix%20Mall');
  assert.equal(mapsLinks('95,200')[0], 'geo:0,0?q=95%2C200');
});

test('an empty location has no links', () => {
  assert.deepEqual(mapsLinks(null), []);
  assert.deepEqual(mapsLinks('  '), []);
});

test('place labels hide bare pins and preserve names and empty values', () => {
  assert.equal(placeLabel(' -12.34, 56.78 '), 'Saved location');
  assert.equal(placeLabel('Market Road'), 'Market Road');
  assert.equal(placeLabel(null), null);
});

test('open map tries the web only after an app failure and keeps provider errors private', async () => {
  const schemes: string[] = [];
  const opened = await openMap('1,2', async (url) => {
    schemes.push(url.split(':')[0]);
    if (schemes.length === 1) throw new Error('No handler');
  });
  assert.equal(opened, true);
  assert.deepEqual(schemes, ['geo', 'https']);
  assert.equal(await openMap('1,2', async () => { throw new Error('Unavailable'); }), false);
});
