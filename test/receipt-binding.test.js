import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { canonicalJSON, signAction } from 'agent-envelope-sdk';
import {
  RECEIPT_HASH_SCHEME, createEventRecorder, createReceiptBinding,
  verifyReceiptBinding, verifyEventJournal,
} from 'agent-envelope-assurance-sdk';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/receipt-binding-v1.json', import.meta.url), 'utf8'));
const { record, trust, binding } = fixture;
const publicTestSeed = new Uint8Array(32).fill(19);
const sha256 = text => `0x${createHash('sha256').update(text, 'utf8').digest('hex')}`;

test('fixed receipt matches independent SHA-256 and the existing journal commitment', () => {
  assert.equal(binding.scheme, RECEIPT_HASH_SCHEME);
  assert.equal(canonicalJSON(record), fixture.canonicalRecord);
  assert.equal(sha256(fixture.canonicalRecord), binding.digest);
  assert.deepEqual(createReceiptBinding(record, trust), binding);
  assert.equal(verifyReceiptBinding(record, binding, trust), true);
  assert.equal(fixture.entry.recordDigest, binding.digest);
  assert.equal(verifyEventJournal({ entries: [fixture.genesis, fixture.entry], records: [record] },
    { ...trust, checkpoint: fixture.checkpoint }), true);
  assert.notEqual(sha256(canonicalJSON(record.event)), binding.digest);
  assert.notEqual(sha256(JSON.stringify(record, null, 2)), binding.digest);
});

test('fresh recording reproduces the fixed fixture without changing the journal format', async () => {
  let journal = null;
  const recorder = createEventRecorder({
    chainId: trust.chainId, reporterSeed: publicTestSeed,
    store: { read: () => journal, update: change => (journal = change(journal)) },
  });
  const result = await recorder.record(record.event);
  assert.deepEqual(result.record, record);
  assert.deepEqual(result.checkpoint, fixture.checkpoint);
  assert.deepEqual(journal.entries, [fixture.genesis, fixture.entry]);
  assert.deepEqual(createReceiptBinding(result.record, trust), binding);
});

test('object key order and transport whitespace do not change the receipt binding', () => {
  const reordered = { signature: record.signature,
    event: Object.fromEntries(Object.entries(record.event).reverse()) };
  const transported = JSON.parse(JSON.stringify(reordered, null, 4));
  assert.deepEqual(createReceiptBinding(transported, trust), binding);
  assert.equal(verifyReceiptBinding(transported, binding, trust), true);
});

test('rejects substituted receipts, forged signatures and wrong trust even with matching hashes', () => {
  const changed = { ...record.event, eventId: 'receipt-002' };
  const validOtherReceipt = { event: changed, signature: signAction(publicTestSeed, changed) };
  assert.notEqual(createReceiptBinding(validOtherReceipt, trust).digest, binding.digest);
  assert.equal(verifyReceiptBinding(validOtherReceipt, binding, trust), false);

  for (const invalid of [
    { event: changed, signature: record.signature },
    { event: record.event, signature: `0x${'00'.repeat(65)}` },
    { ...record, extra: 'not in schema' },
  ]) {
    const recomputed = { scheme: RECEIPT_HASH_SCHEME, digest: sha256(canonicalJSON(invalid)) };
    assert.equal(verifyReceiptBinding(invalid, recomputed, trust), false);
    assert.throws(() => createReceiptBinding(invalid, trust), /Invalid or untrusted/);
  }
  for (const wrongTrust of [undefined, { ...trust, chainId: 'another_boundary' },
    { ...trust, reporterAddress: `0x${'00'.repeat(20)}` }]) {
    assert.equal(verifyReceiptBinding(record, binding, wrongTrust), false);
    assert.throws(() => createReceiptBinding(record, wrongTrust), /Invalid or untrusted/);
  }
});

test('requires the exact supported scheme and lowercase prefixed digest', () => {
  for (const invalid of [null, {}, { ...binding, scheme: 'unknown.v1' },
    { ...binding, digest: binding.digest.slice(2) }, { ...binding, digest: binding.digest.toUpperCase() },
    { ...binding, digest: `${binding.digest}\n` }, { ...binding, salt: 'extra' },
    { ...binding, digest: `0x${'00'.repeat(32)}` }]) {
    assert.equal(verifyReceiptBinding(record, invalid, trust), false);
  }
  for (const invalid of [null, {}, { ...record, event: { ...record.event, version: 2 } }]) {
    assert.equal(verifyReceiptBinding(invalid, binding, trust), false);
    assert.throws(() => createReceiptBinding(invalid, trust), /Invalid or untrusted/);
  }
});
