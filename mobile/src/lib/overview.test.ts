import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError, OFFLINE_MESSAGE, TIMEOUT_MESSAGE } from './api/client';
import { collapseOverviewErrors, reviewCounts, reviewSplit } from './overview';

const offline = () => new ApiError(OFFLINE_MESSAGE, null, 'NETWORK');
const timeout = () => new ApiError(TIMEOUT_MESSAGE, null, 'TIMEOUT');
const server500 = () => new ApiError('TrackCrow is having trouble right now. Try again in a moment.', 500);
const server502 = () => new ApiError('TrackCrow is having trouble right now. Try again in a moment.', 502);
const server503 = () => new ApiError('TrackCrow is unavailable right now. Try again in a moment.', 503);
const badRequest = (message = 'Invalid date range') => new ApiError(message, 400);

test('returns no banner and no section errors when nothing failed', () => {
  assert.deepEqual(collapseOverviewErrors({ summary: null, categories: null, recent: null }), {
    banner: null,
    sections: {},
    collapsedSections: [],
  });
});

test('collapses offline errors across all Overview sections into one banner', () => {
  assert.deepEqual(
    collapseOverviewErrors({ summary: offline(), categories: offline(), recent: offline() }),
    {
      banner: OFFLINE_MESSAGE,
      sections: {},
      collapsedSections: ['summary', 'categories', 'recent'],
    },
  );
});

test('collapses a single section or background offline error into the top banner', () => {
  assert.deepEqual(
    collapseOverviewErrors({ summary: null, categories: null, recent: offline() }),
    {
      banner: OFFLINE_MESSAGE,
      sections: {},
      collapsedSections: ['recent'],
    },
  );

  assert.deepEqual(
    collapseOverviewErrors({ summary: null, categories: null, recent: null }, [offline()]),
    {
      banner: OFFLINE_MESSAGE,
      sections: {},
      collapsedSections: [],
    },
  );
});

test('keeps a single non-offline failure on its own section', () => {
  assert.deepEqual(
    collapseOverviewErrors({ summary: null, categories: server500(), recent: null }),
    {
      banner: null,
      sections: { categories: 'TrackCrow is having trouble right now. Try again in a moment.' },
      collapsedSections: [],
    },
  );

  assert.deepEqual(
    collapseOverviewErrors({ summary: null, categories: timeout(), recent: null }),
    {
      banner: null,
      sections: { categories: TIMEOUT_MESSAGE },
      collapsedSections: [],
    },
  );
});

test('collapses repeated timeouts and 5xx outages when two or more sections share them', () => {
  assert.deepEqual(
    collapseOverviewErrors({ summary: timeout(), categories: timeout(), recent: null }),
    {
      banner: TIMEOUT_MESSAGE,
      sections: {},
      collapsedSections: ['summary', 'categories'],
    },
  );

  assert.deepEqual(
    collapseOverviewErrors({ summary: server500(), categories: server502(), recent: null }),
    {
      banner: 'TrackCrow is having trouble right now. Try again in a moment.',
      sections: {},
      collapsedSections: ['summary', 'categories'],
    },
  );

  assert.deepEqual(
    collapseOverviewErrors({ summary: server503(), categories: server503(), recent: server503() }),
    {
      banner: 'TrackCrow is unavailable right now. Try again in a moment.',
      sections: {},
      collapsedSections: ['summary', 'categories', 'recent'],
    },
  );
});

test('keeps unrelated section errors visible alongside a collapsed banner or each other', () => {
  assert.deepEqual(
    collapseOverviewErrors({ summary: offline(), categories: offline(), recent: badRequest('Bad filter') }),
    {
      banner: OFFLINE_MESSAGE,
      sections: { recent: 'Bad filter' },
      collapsedSections: ['summary', 'categories'],
    },
  );

  assert.deepEqual(
    collapseOverviewErrors({ summary: server500(), categories: badRequest('Bad range'), recent: null }),
    {
      banner: null,
      sections: {
        summary: 'TrackCrow is having trouble right now. Try again in a moment.',
        categories: 'Bad range',
      },
      collapsedSections: [],
    },
  );

  assert.deepEqual(
    collapseOverviewErrors({ summary: badRequest('One'), categories: badRequest('Two'), recent: null }),
    {
      banner: null,
      sections: { summary: 'One', categories: 'Two' },
      collapsedSections: [],
    },
  );
});

test('formats the monthly review split for mixed, current-only, and earlier-only counts', () => {
  assert.equal(reviewSplit({ total: 140, month: 76 }), '76 this month, 64 earlier');
  assert.equal(reviewSplit({ total: 140, month: 140 }), 'All from this month');
  assert.equal(reviewSplit({ total: 1, month: 0 }), 'All from earlier months');
  assert.equal(reviewSplit({ total: 140 }), null);
  assert.equal(reviewSplit({ total: 0, month: 0 }), null);
});

test('the review card shows the total first and adds the split once both figures belong together', () => {
  assert.equal(reviewCounts(null, { count: undefined, isPending: true }, { count: 76 }), null);
  const first = reviewCounts(null, { count: 140 }, { count: undefined, isPending: true, isFetching: true });
  assert.deepEqual(first, { total: 140, month: undefined });
  const both = reviewCounts(first, { count: 140 }, { count: 76 });
  assert.deepEqual(both, { total: 140, month: 76 });
  assert.equal(reviewCounts(both, { count: 140 }, { count: 76 }), both, 'same figures keep the same object');
});

test('a refresh keeps the last matching pair until both new figures are in', () => {
  const shown = { total: 140, month: 76 };
  assert.equal(reviewCounts(shown, { count: 140, isFetching: true }, { count: 76, isFetching: true }), shown);
  assert.equal(reviewCounts(shown, { count: 139 }, { count: 76, isFetching: true }), shown);
  assert.deepEqual(reviewCounts(shown, { count: 139 }, { count: 75 }), { total: 139, month: 75 });
  assert.equal(reviewCounts(shown, { count: 139 }, { count: 76, isError: true }), shown);
  assert.equal(reviewCounts(shown, { count: 140, isError: true }, { count: 76, isError: true }), shown);
});

test('a split that cannot be right is left out', () => {
  assert.deepEqual(reviewCounts(null, { count: 3 }, { count: 4 }), { total: 3, month: undefined });
  assert.deepEqual(reviewCounts(null, { count: 3 }, { count: 2, isError: true }), { total: 3, month: undefined });
});

test('a new month drops the old split at once', () => {
  const shown = { total: 140, month: 76 };
  assert.deepEqual(
    reviewCounts(shown, { count: 140 }, { count: undefined, isPending: true, isFetching: true }),
    { total: 140, month: undefined },
  );
});
