import assert from 'node:assert/strict';
import test from 'node:test';
import { fieldErrors } from '../src/sign-in-fields';

test('sign in never requires the registration fields or a new password', () => {
  assert.deepEqual(fieldErrors(false, '', '  demo@example.com  ', 'x'), {});
  assert.deepEqual(Object.keys(fieldErrors(false, 'ignored', '', '')), ['email', 'password']);
});
test('invalid or partial addresses are caught before submission', () => {
  for (const invalid of ['abc', 'a@@example.com', 'a@b', 'a b@c.com', 'a@b.']) {
    assert.ok(fieldErrors(false, '', invalid, 'x').email);
  }
  assert.deepEqual(fieldErrors(false, '', 'mai+mixi@example.com', 'x'), {});
});
test('registration accepts Vietnamese names and requires at least six characters', () => {
  assert.deepEqual(Object.keys(fieldErrors(true, '   ', 'a@b.co', '12345')), ['name', 'password']);
  assert.deepEqual(fieldErrors(true, 'Hà An', 'a@b.co', '123456'), {});
});
