import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ApiError, OFFLINE_MESSAGE, TIMEOUT_MESSAGE } from './api/client';
import { collapseOverviewErrors } from './overview';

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
