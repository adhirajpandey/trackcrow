import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import {
  ApiError,
  FALLBACK_ERROR_MESSAGE,
  OFFLINE_CONNECTION_MESSAGE,
  OFFLINE_MESSAGE,
  TIMEOUT_CONNECTION_MESSAGE,
  TIMEOUT_MESSAGE,
  deleteJson,
  formatApiError,
  getJson,
  isNetworkError,
  isTimeoutError,
  normalizeApiUrl,
  patchJson,
  postJson,
  send,
  subscribeUnauthorized,
  type Credentials,
} from './client';
import { fetchTransactions, createTransaction, categorizeTransaction } from './transactions';
import { addRecipientAlias } from './recipients';
import { fetchPeriodSpending } from './dashboard';

const credentials: Credentials = { apiUrl: 'https://example.com', token: 'test-token', method: 'token' };
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('JSON methods send bearer auth without browser credentials and accept a bodyless 204', async () => {
  const requests: RequestInit[] = [];
  globalThis.fetch = async (_url, init) => {
    requests.push(init!);
    return init?.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ uuid: 'result' });
  };
  await getJson(credentials, '/api/accounts');
  await postJson(credentials, '/api/accounts', { name: 'Bank' });
  await patchJson(credentials, '/api/accounts/id', { name: 'Renamed' });
  assert.equal(await deleteJson(credentials, '/api/accounts/id'), undefined);
  assert.deepEqual(
    requests.map((request) => request.method),
    ['GET', 'POST', 'PATCH', 'DELETE'],
  );
  for (const request of requests) {
    assert.equal(request.credentials, 'omit');
    assert.equal((request.headers as Record<string, string>).Authorization, 'Bearer test-token');
  }
  assert.equal(requests[1].body, JSON.stringify({ name: 'Bank' }));
});

for (const code of ['RULE_RECIPIENT_CONFLICT', 'TRANSACTION_SUGGESTION_CONFLICT']) {
  test(`preserves ${code}, validation issues and conflict details`, async () => {
    globalThis.fetch = async () =>
      Response.json(
        { message: 'Conflict', code, issues: [{ path: ['name'] }], details: { existingRule: { uuid: 'rule' } } },
        { status: 409 },
      );
    await assert.rejects(patchJson(credentials, '/api/rules/id', {}), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 409);
      assert.equal(error.message, 'Conflict');
      assert.equal(error.code, code);
      assert.deepEqual(error.issues, [{ path: ['name'] }]);
      assert.deepEqual(error.details, { existingRule: { uuid: 'rule' } });
      return true;
    });
  });
}

test('401 notifies the app with the rejected session and can unsubscribe', async () => {
  globalThis.fetch = async () => Response.json({ message: 'Unauthorized' }, { status: 401 });
  const rejected: Credentials[] = [];
  const unsubscribe = subscribeUnauthorized((session) => rejected.push(session));
  try {
    await assert.rejects(getJson(credentials, '/api/me'), { status: 401 });
    assert.deepEqual(rejected, [credentials]);
  } finally {
    unsubscribe();
  }
  await assert.rejects(getJson(credentials, '/api/me'), { status: 401 });
  assert.equal(rejected.length, 1);
});

test('403 uses action-neutral wording and tolerates a non-JSON error', async () => {
  globalThis.fetch = async () => new Response('Forbidden', { status: 403 });
  await assert.rejects(postJson(credentials, '/api/rules', {}), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 403);
    assert.match(error.message, /permission for this action/);
    assert.doesNotMatch(error.message, /transactions:read/);
    return true;
  });
});

test('caller cancellation remains an abort rather than a connection error', async () => {
  globalThis.fetch = async (_url, init) => {
    assert.equal(init?.signal?.aborted, true);
    throw new DOMException('Aborted', 'AbortError');
  };
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(getJson(credentials, '/api/me', controller.signal), { name: 'AbortError' });
});

test('read wrappers encode repeated filters and exact dashboard date boundaries', async () => {
  const urls: string[] = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    return Response.json({});
  };
  await fetchTransactions(credentials, {
    q: 'food & travel',
    category: ['one', 'two'],
    classificationSource: ['RULE', 'MANUAL'],
    page: 2,
  });
  const query = new URL(urls[0]).searchParams;
  assert.deepEqual(query.getAll('category'), ['one', 'two']);
  assert.deepEqual(query.getAll('classificationSource'), ['RULE', 'MANUAL']);
  assert.equal(query.get('q'), 'food & travel');
  const range = { startDate: new Date('2026-09-01T00:00:00Z'), endDate: new Date('2026-09-30T23:59:59Z') };
  await fetchPeriodSpending(credentials, range, 'day');
  assert.equal(new URL(urls[1]).searchParams.get('startDate'), range.startDate.toISOString());
  assert.equal(new URL(urls[1]).searchParams.get('granularity'), 'day');
});

test('mutations use individual existing endpoints and never retry an uncertain creation', async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), init });
    return Response.json({ uuid: 'result' });
  };
  await categorizeTransaction(credentials, 'txn', { categoryUuid: 'food', subcategoryUuid: null });
  await addRecipientAlias(credentials, 'recipient', { value: 'merchant@upi', transfer: true });
  assert.equal(requests[0].url, 'https://example.com/api/transactions/txn/category');
  assert.equal(requests[0].init?.method, 'PATCH');
  assert.equal(requests[1].url, 'https://example.com/api/recipients/recipient/aliases');
  assert.equal(requests[1].init?.method, 'POST');
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error('Network lost after sending');
  };
  await assert.rejects(
    createTransaction(credentials, {
      amount: 120,
      recipientUuid: 'recipient',
      type: 'UPI',
      timestamp: '2026-09-01T00:00:00Z',
    }),
    { status: null },
  );
  assert.equal(calls, 1);
});

test('connection failures use plain words without server URL by default', async () => {
  globalThis.fetch = async () => {
    throw new TypeError('Network request failed');
  };
  await assert.rejects(getJson(credentials, '/api/me'), (error: unknown) => {
    assert.ok(isNetworkError(error));
    assert.equal(isTimeoutError(error), false);
    assert.equal(error.message, OFFLINE_MESSAGE);
    assert.doesNotMatch(error.message, /server URL/i);
    assert.equal(formatApiError(error), OFFLINE_MESSAGE);
    assert.equal(formatApiError(error, { serverUrlHint: true }), OFFLINE_CONNECTION_MESSAGE);
    return true;
  });
});

test('timeouts report a plain timeout error distinct from offline failures', async () => {
  globalThis.fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    });
  await assert.rejects(send('https://example.com/api/me', {}, undefined, 5), (error: unknown) => {
    assert.ok(isTimeoutError(error));
    assert.equal(isNetworkError(error), false);
    assert.equal(error.message, TIMEOUT_MESSAGE);
    assert.equal(formatApiError(error), TIMEOUT_MESSAGE);
    assert.equal(formatApiError(error, { serverUrlHint: true }), TIMEOUT_CONNECTION_MESSAGE);
    return true;
  });
});

test('401, 429, 5xx, unreadable replies, and non-JSON errors use plain messages', async () => {
  globalThis.fetch = async () => Response.json({ message: 'Unauthorized' }, { status: 401 });
  await assert.rejects(getJson(credentials, '/api/me'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.message, 'Your sign-in expired. Sign in again.');
    assert.equal(formatApiError(error, { serverUrlHint: true }), 'Your sign-in expired. Sign in again.');
    return true;
  });

  globalThis.fetch = async () => new Response('Rate limited', { status: 429 });
  await assert.rejects(getJson(credentials, '/api/me'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.message, 'Too many requests. Wait a moment and try again.');
    return true;
  });

  globalThis.fetch = async () => Response.json({ message: 'Internal Server Error' }, { status: 500 });
  await assert.rejects(getJson(credentials, '/api/me'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.message, 'TrackCrow is having trouble right now. Try again in a moment.');
    assert.doesNotMatch(error.message, /HTTP/i);
    return true;
  });

  globalThis.fetch = async () => new Response('Bad Gateway', { status: 502 });
  await assert.rejects(getJson(credentials, '/api/me'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.message, 'TrackCrow is having trouble right now. Try again in a moment.');
    return true;
  });

  globalThis.fetch = async () => new Response('Unavailable', { status: 503 });
  await assert.rejects(getJson(credentials, '/api/me'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.message, 'TrackCrow is unavailable right now. Try again in a moment.');
    return true;
  });

  globalThis.fetch = async () => new Response('not json', { status: 200 });
  await assert.rejects(getJson(credentials, '/api/me'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.message, 'TrackCrow sent a reply this app couldn’t read. Try again.');
    return true;
  });

  globalThis.fetch = async () => new Response('', { status: 400 });
  await assert.rejects(getJson(credentials, '/api/me'), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.message, FALLBACK_ERROR_MESSAGE);
    assert.doesNotMatch(error.message, /HTTP/i);
    return true;
  });

  assert.equal(formatApiError(null), FALLBACK_ERROR_MESSAGE);
  assert.equal(formatApiError(new Error('   ')), FALLBACK_ERROR_MESSAGE);
});

test('release connections require HTTPS outside loopback', () => {
  for (const host of ['localhost', '127.0.0.1', '127.1.2.3', '[::1]']) {
    assert.equal(normalizeApiUrl(`http://${host}:3000/`), `http://${host}:3000`);
  }
  for (const host of ['192.168.1.1', '10.0.2.2', 'localhost.example', '127.0.0.1.example', 'server.example']) {
    assert.throws(() => normalizeApiUrl(`http://${host}`), /Use an https:/);
    assert.equal(normalizeApiUrl(`https://${host}`), `https://${host}`);
  }
});
