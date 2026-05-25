import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv } from './csv';

test('serialises basic rows with a BOM and CRLF', () => {
  const csv = toCsv(
    [{ name: 'Alice', age: 30 }, { name: 'Bob', age: 25 }],
    [
      { key: 'name', header: 'Name' },
      { key: 'age', header: 'Age' },
    ],
  );
  assert.equal(csv, '\uFEFFName,Age\r\nAlice,30\r\nBob,25\r\n');
});

test('quotes fields containing commas, quotes, or newlines', () => {
  const csv = toCsv(
    [{ note: 'hello, world' }, { note: 'she said "hi"' }, { note: 'line1\nline2' }],
    [{ key: 'note', header: 'Note' }],
  );
  assert.match(csv, /"hello, world"/);
  assert.match(csv, /"she said ""hi"""/);
  assert.match(csv, /"line1\nline2"/);
});

test('handles null and undefined as empty', () => {
  const csv = toCsv(
    [{ a: null, b: undefined }],
    [{ key: 'a', header: 'A' }, { key: 'b', header: 'B' }],
  );
  assert.equal(csv, '\uFEFFA,B\r\n,\r\n');
});
