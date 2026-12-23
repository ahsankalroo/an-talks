import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeUsername, validateUsername, validateEmail, validatePassword,
  validateDisplayName, validateBio, validateMessageBody, sanitizeQuery,
} from './validation';

test('normalizeUsername trims, strips @, lowercases', () => {
  assert.equal(normalizeUsername('  @Ali_99 '), 'ali_99');
});

test('validateUsername', () => {
  assert.equal(validateUsername('ab'), 'Username must be at least 3 characters.');
  assert.equal(validateUsername('a'.repeat(21)), 'Username must be 20 characters or fewer.');
  assert.ok(validateUsername('bad name'));
  assert.ok(validateUsername('bad-name'));
  assert.ok(validateUsername('émile'));
  assert.equal(validateUsername('good_name1'), null);
  assert.equal(validateUsername('@Good_Name1'), null);
});

test('validateEmail', () => {
  assert.ok(validateEmail(''));
  assert.ok(validateEmail('nope'));
  assert.ok(validateEmail('a@b'));
  assert.equal(validateEmail(' a@b.co '), null);
});

test('validatePassword', () => {
  assert.ok(validatePassword('short1'));
  assert.ok(validatePassword('allletters'));
  assert.ok(validatePassword('12345678'));
  assert.ok(validatePassword('a1'.repeat(40)));
  assert.equal(validatePassword('goodpass1'), null);
});

test('display name, bio and message body limits', () => {
  assert.ok(validateDisplayName('   '));
  assert.ok(validateDisplayName('x'.repeat(41)));
  assert.equal(validateDisplayName('Ali'), null);
  assert.equal(validateBio('x'.repeat(160)), null);
  assert.ok(validateBio('x'.repeat(161)));
  assert.ok(validateMessageBody('   '));
  assert.ok(validateMessageBody('x'.repeat(4001)));
  assert.equal(validateMessageBody('hi'), null);
});

test('sanitizeQuery removes PostgREST/LIKE metacharacters', () => {
  assert.equal(sanitizeQuery('  @ali '), 'ali');
  assert.equal(sanitizeQuery('a,b(c)%d*e'), 'abcde');
  assert.equal(sanitizeQuery('x),username.eq.admin'), 'xusername.eq.admin');
  assert.equal(sanitizeQuery('y'.repeat(50)).length, 30);
});
