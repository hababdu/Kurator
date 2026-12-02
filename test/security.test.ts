import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { signSessionToken, verifySessionToken, verifyTelegramInitData } from '../server/security.ts';

const token = '123456:TEST_TOKEN';
function signedInitData(authDate: number, userId = 42): string {
  const values = { auth_date: String(authDate), user: JSON.stringify({ id: userId, first_name: 'Ali' }) };
  const dataCheck = Object.entries(values).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = crypto.createHmac('sha256', secret).update(dataCheck).digest('hex');
  return new URLSearchParams({ ...values, hash }).toString();
}

test('Telegram initData valid signature accepted', () => {
  const now = 1_800_000_000;
  assert.equal(verifyTelegramInitData(signedInitData(now), token, now), 42);
});

test('Telegram initData rejects tampering and invalid signature', () => {
  const now = 1_800_000_000;
  const valid = signedInitData(now);
  assert.equal(verifyTelegramInitData(valid.replace('first_name', 'last_name'), token, now), null);
  assert.equal(verifyTelegramInitData(valid.replace(/hash=[^&]+/, `hash=${'0'.repeat(64)}`), token, now), null);
});

test('Telegram initData rejects stale and future auth_date', () => {
  const now = 1_800_000_000;
  assert.equal(verifyTelegramInitData(signedInitData(now - 86401), token, now), null);
  assert.equal(verifyTelegramInitData(signedInitData(now + 61), token, now), null);
});

test('session tokens are signed and expire after seven days', () => {
  const now = 1_800_000_000_000;
  const signed = signSessionToken('user-1', 'strong-test-secret', now);
  assert.equal(verifySessionToken(signed, 'strong-test-secret', now + 1000), 'user-1');
  assert.equal(verifySessionToken(signed, 'wrong-secret', now + 1000), null);
  assert.equal(verifySessionToken(signed, 'strong-test-secret', now + 7 * 86400000 + 1), null);
});
