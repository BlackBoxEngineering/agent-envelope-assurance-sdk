import assert from 'node:assert/strict';
import test from 'node:test';
import { contentHash } from 'agent-envelope-sdk';
import {
  createEventRecorder, createNextEntry, createStorageEventStore, verifyEvent, verifyEventJournal,
} from 'agent-envelope-assurance-sdk';

const chainId = 'boundary_123';
const reporterSeed = new Uint8Array(32).fill(19);
const event = {
  eventId: 'event-1', kind: 'attempt.observed', observedAt: 1_800_000_000_000,
  correlationId: 'command-1', subjectDigest: contentHash('test command'),
};

function fixture() {
  let value = null;
  let pending = Promise.resolve();
  const storage = { getItem: () => value, setItem: (_, next) => { value = next; } };
  const withLock = work => {
    const operation = pending.then(work);
    pending = operation.catch(() => {});
    return operation;
  };
  const open = (seed = reporterSeed) => createEventRecorder({
    chainId, reporterSeed: seed, store: createStorageEventStore({ storage, key: 'journal', withLock }),
  });
  return { open, storage };
}

test('signs, correlates and persists boundary events across recorder instances', async () => {
  const { open, storage } = fixture();
  const recorder = open();
  const { record, checkpoint } = await recorder.record(event);
  const trust = { chainId, reporterAddress: recorder.reporterAddress, checkpoint };
  assert.equal(verifyEvent(record, trust), true);
  assert.equal(verifyEventJournal(JSON.parse(storage.getItem()), trust), true);
  assert.deepEqual((await open().read({ checkpoint })).records, [record]);
  assert.equal(record.event.correlationId, event.correlationId);
  assert.ok(!storage.getItem().includes('test command'));
});

test('serializes concurrent appends and rejects repeated event IDs', async () => {
  const { open } = fixture();
  const [, second] = await Promise.all([
    open().record(event),
    open().record({ ...event, eventId: 'event-2', kind: 'attempt.rejected', reasonCode: 'authority.denied' }),
  ]);
  await assert.rejects(open().record(event), /already recorded/);
  assert.deepEqual((await open().read({ checkpoint: second.checkpoint })).records.map(record => record.event.kind),
    ['attempt.observed', 'attempt.rejected']);
});

test('rejects forged records even when their local chain was rebuilt', async () => {
  const { open, storage } = fixture();
  const recorder = open();
  const { checkpoint } = await recorder.record(event);
  const journal = JSON.parse(storage.getItem());
  const trust = { chainId, reporterAddress: recorder.reporterAddress };
  assert.equal(verifyEventJournal(journal, { ...trust, chainId: 'other' }), false);
  assert.equal(verifyEventJournal(journal, { ...trust, reporterAddress: open(new Uint8Array(32).fill(20)).reporterAddress }), false);
  assert.equal(verifyEventJournal({ entries: [journal.entries[0]], records: [] }, { ...trust, checkpoint }), false);

  journal.records[0].event.kind = 'execution.completed';
  journal.entries[1] = createNextEntry(journal.entries[0], contentHash(journal.records[0]));
  assert.equal(verifyEventJournal(journal, trust), false);
  storage.setItem('journal', JSON.stringify(journal));
  await assert.rejects(open().record({ ...event, eventId: 'next' }), /verification failed/);
  assert.deepEqual(JSON.parse(storage.getItem()), journal);
});

test('reports storage errors and rejects invalid event fields before persisting', async () => {
  const { open, storage } = fixture();
  await assert.rejects(open().record({ ...event, observedAt: -1 }), /Invalid Assurance event/);
  assert.equal(storage.getItem(), null);
  storage.setItem = () => { throw new Error('storage unavailable'); };
  await assert.rejects(open().record(event), /storage unavailable/);
  assert.deepEqual((await open().read()).records, []);
});
