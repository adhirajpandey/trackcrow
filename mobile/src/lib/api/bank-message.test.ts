import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { prepareBankImport } from '../bank-message';
import type { Credentials } from './client';
import { importBankMessage } from './bank-message';

const c: Credentials = { apiUrl: 'https://192.0.2.1', method: 'token', token: 'test' };
const original = globalThis.fetch;
afterEach(() => { globalThis.fetch = original; });

const message = 'Paid ₹12.50 on 01/01/25 via UPI Ref 000000000099';
const key = '00000000-0000-5000-8000-000000000001';
const prepared = prepareBankImport(`  ${message}\n`, (value) => {
  assert.equal(value, message);
  return key;
});
assert.ok(typeof prepared !== 'string');
const attempt = prepared;

test('only a plausible spend gets a key', () => {
  for (const text of ['Received INR 31', 'Paid ₹10 OTP', 'Hello', 'Paid ₹25'.padEnd(4001)]) {
    assert.equal(typeof prepareBankImport(text, () => assert.fail()), 'string');
  }
});

test('checks every page in the three-day IST window and never posts on a reference match', async () => {
  const calls: string[] = [];
  globalThis.fetch = async (url) => {
    const { pathname, searchParams } = new URL(String(url));
    calls.push(pathname);
    assert.equal(searchParams.get('startDate'), '2024-12-31');
    assert.equal(searchParams.get('endDate'), '2025-01-02');
    assert.equal(searchParams.get('page'), String(calls.length));
    return Response.json({
      transactions: [{ reference: calls.length === 1 ? '99' : ' 000000000099 ', uuid: 'existing' }],
      hasNext: calls.length === 1,
    });
  };
  assert.deepEqual(await importBankMessage(c, attempt), { status: 'DUPLICATE', uuid: 'existing' });
  assert.deepEqual(calls, ['/api/transactions', '/api/transactions']);
});

test('a failed lookup blocks upload', async () => {
  const methods: string[] = [];
  globalThis.fetch = async (_, init) => {
    methods.push(init!.method!);
    throw new Error();
  };
  await assert.rejects(importBankMessage(c, attempt), { code: 'NETWORK' });
  assert.deepEqual(methods, ['GET']);
});

test('sends trimmed text without location or storage and keeps the key after a timeout', async () => {
  const bodies: string[] = [];
  globalThis.fetch = async (url, init) => {
    if (init?.method === 'GET') return Response.json({ transactions: [], hasNext: false });
    assert.equal(new URL(String(url)).pathname, '/api/imports/sms');
    bodies.push(String(init?.body));
    if (bodies.length === 1) throw new Error();
    return Response.json({ status: 'CREATED', uuid: 'new' }, { status: 201 });
  };
  await assert.rejects(importBankMessage(c, attempt), { code: 'NETWORK' });
  assert.deepEqual(await importBankMessage(c, attempt), { status: 'CREATED', uuid: 'new' });
  assert.equal(bodies[0], bodies[1]);
  assert.deepEqual(JSON.parse(bodies[0]), {
    data: { message, timestamp: '2025-01-01T06:30:00.000Z', idempotencyKey: key },
    metadata: { storeMessageBody: false },
  });
});

test('explicit repeat skips the matching reference and reuses its new key on retry', async () => {
  const repeat = { ...attempt, repeat: true, idempotencyKey: '00000000-0000-4000-8000-000000000002' };
  for (const result of [{ status: 'IGNORED' }, { status: 'DUPLICATE', uuid: 'old' }, { status: 'DUPLICATE', uuid: null }]) {
    globalThis.fetch = async (_, init) => {
      assert.equal(init?.method, 'POST');
      assert.equal(JSON.parse(String(init.body)).data.idempotencyKey, repeat.idempotencyKey);
      return Response.json(result);
    };
    assert.deepEqual(await importBankMessage(c, repeat), result);
  }
});

test('a payment without a reference goes straight to the parser, 422 enables manual entry', async () => {
  globalThis.fetch = async (_, init) => {
    assert.equal(init?.method, 'POST');
    return Response.json({ missing: { recipient: true } }, { status: 422 });
  };
  const noRef = prepareBankImport('Paid ₹45', () => key);
  assert.ok(typeof noRef !== 'string');
  assert.deepEqual(await importBankMessage(c, noRef), { status: 'UNREADABLE' });
});
