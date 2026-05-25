import { test } from 'node:test';
import assert from 'node:assert/strict';
// Import the pure helpers directly. Bypassing audit.ts means the test
// doesn't transitively pull in the DB pool and config loader, so it runs
// without env.
import { redact, targetFromPath } from './auditUtils';

test('redacts top-level sensitive keys', () => {
  const out = redact({ password: 'p', email: 'e@example.test' }) as Record<string, unknown>;
  assert.equal(out.password, '[redacted]');
  assert.equal(out.email, 'e@example.test');
});

test('redacts nested sensitive keys', () => {
  const out = redact({ user: { token: 'abc', name: 'Alex' } }) as { user: Record<string, unknown> };
  assert.equal(out.user.token, '[redacted]');
  assert.equal(out.user.name, 'Alex');
});

test('redacts the wider key set', () => {
  const out = redact({
    new_password: 'x',
    current_password: 'y',
    access_token: 'z',
    api_key: 'k',
  }) as Record<string, unknown>;
  assert.equal(out.new_password, '[redacted]');
  assert.equal(out.current_password, '[redacted]');
  assert.equal(out.access_token, '[redacted]');
  assert.equal(out.api_key, '[redacted]');
});

test('handles arrays of objects', () => {
  const out = redact([{ password: 'a' }, { password: 'b' }]) as Array<Record<string, unknown>>;
  assert.equal(out[0]!.password, '[redacted]');
  assert.equal(out[1]!.password, '[redacted]');
});

test('targetFromPath extracts numeric ids only', () => {
  assert.deepEqual(targetFromPath('/clients/42', {}), { type: 'clients', id: '42' });
  assert.deepEqual(targetFromPath('/clients', {}),    { type: 'clients', id: null });
  // /auth/login should not produce target_id='login'
  assert.deepEqual(targetFromPath('/auth/login', {}), { type: 'auth', id: null });
});

test('targetFromPath honours route params for nested routes', () => {
  assert.deepEqual(
    targetFromPath('/clients/42', { id: '42' }),
    { type: 'clients', id: '42' },
  );
});
