import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError, OFFLINE_MESSAGE, TIMEOUT_MESSAGE } from './api/client';
import { collapseOverviewErrors, reviewSplit } from './overview';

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
  assert.equal(reviewSplit({ count: 140 }, { count: 76 }), '76 this month, 64 earlier');
  assert.equal(reviewSplit({ count: 140 }, { count: 140 }), 'All from this month');
  assert.equal(reviewSplit({ count: 1 }, { count: 1 }), 'All from this month');
  assert.equal(reviewSplit({ count: 140 }, { count: 0 }), 'All from earlier months');
  assert.equal(reviewSplit({ count: 1 }, { count: 0 }), 'All from earlier months');
});

test('withholds the review split while either summary is loading, failed out of step, or inconsistent', () => {
  assert.equal(reviewSplit({ count: 140 }, { count: undefined, isPending: true }), null);
  assert.equal(reviewSplit({ count: undefined, isPending: true }, { count: 76 }), null);
  assert.equal(reviewSplit({ count: 140 }, { count: undefined, isError: true }), null);
  assert.equal(reviewSplit({ count: 140, isError: false }, { count: 76, isError: true }), null);
  assert.equal(reviewSplit({ count: 140, isError: true }, { count: 76, isError: false }), null);
  assert.equal(reviewSplit({ count: 139, isFetching: false }, { count: 76, isFetching: true }), null);
  assert.equal(reviewSplit({ count: 140, isFetching: true }, { count: 75, isFetching: false }), null);
  assert.equal(reviewSplit({ count: 140 }, { count: 141 }), null);
  assert.equal(reviewSplit({ count: 0 }, { count: 0 }), null);
  assert.equal(reviewSplit({ count: 10 }, { count: -1 }), null);
  assert.equal(reviewSplit({ count: 10.5 }, { count: 5 }), null);
});

test('keeps a previously loaded review split when both summaries stay in sync', () => {
  assert.equal(
    reviewSplit({ count: 140, isError: true }, { count: 76, isError: true }),
    '76 this month, 64 earlier',
  );
  assert.equal(
    reviewSplit({ count: 140, isFetching: true }, { count: 76, isFetching: true }),
    '76 this month, 64 earlier',
  );
});
