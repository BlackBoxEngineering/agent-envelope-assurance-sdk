import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { contentHash, seedAddress, signAction } from 'agent-envelope-sdk';
import {
  checkpointFor, createEventRecorder, createGenesis, createNextEntry,
  createReceiptBinding, createStorageEventStore, verifyChain, verifyEvent,
  verifyEventJournal, verifyReceiptBinding,
} from 'agent-envelope-assurance-sdk';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/receipt-binding-v1.json', import.meta.url), 'utf8'));
const { record, trust, binding, checkpoint } = fixture;
const seed = new Uint8Array(32).fill(19); // Public fixture key only.
const clone = value => structuredClone(value);
const signed = event => ({ event, signature: signAction(seed, event) });
function journalFor(records) {
  const entries = [createGenesis(trust.chainId)];
  for (const receipt of records) entries.push(createNextEntry(entries.at(-1), contentHash(receipt)));
  return { entries, records };
}
const journal = journalFor([record]);
const pinned = { ...trust, checkpoint };

function rejectsReceipt(receipt) {
  assert.equal(verifyEvent(receipt, trust), false);
  assert.equal(verifyReceiptBinding(receipt, binding, trust), false);
  assert.throws(() => createReceiptBinding(receipt, trust), /Invalid or untrusted/);
}

// Sign malformed but JSON-encodable events as well as changing signed bytes.
// A valid reporter signature must never bypass the schema boundary.
const invalidFields = {
  type: ['', null, 'agentenvelope.actionEnvelope'],
  version: [0, 2, '1', null],
  chainId: ['', 'x'.repeat(81), 'boundary\n', 'boundary\u0000', 'boundary/other', 'bоundary'],
  eventId: ['', 'x'.repeat(129), 'event\r\n', 'event\u0000', 'event id', 'évent'],
  kind: ['', 'x'.repeat(129), 'attempt.rejected\n', '\u202eattempt'],
  observedAt: [-1, 0.5, '1796169600000', null, -0, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1],
  correlationId: ['', 'x'.repeat(129), 'command\n', 12],
  subjectDigest: ['', 'ab'.repeat(32), `0X${'ab'.repeat(32)}`, `0x${'AB'.repeat(32)}`, `${binding.digest}\n`, 12],
  reasonCode: ['', 'x'.repeat(129), 'denied\n', false],
  reporterAddress: ['', `0x${'AB'.repeat(20)}`, `${trust.reporterAddress}\n`, '0x1234'],
};
for (const [field, values] of Object.entries(invalidFields)) {
  for (const [index, value] of values.entries()) {
    test(`hostile schema: ${field} invalid variant ${index + 1}`, () => {
      const event = { ...record.event, [field]: value };
      rejectsReceipt({ ...record, event });
      if (typeof value !== 'number' || (Number.isSafeInteger(value) && !Object.is(value, -0))) {
        const malformed = signed(event);
        rejectsReceipt(malformed);
        assert.equal(verifyEventJournal(journalFor([malformed]), trust), false);
      }
    });
  }
}

test('hostile schema: every required record and event field must be present', () => {
  for (const key of Object.keys(record)) {
    const altered = clone(record);
    delete altered[key];
    rejectsReceipt(altered);
  }
  for (const key of Object.keys(record.event)) {
    const event = { ...record.event };
    delete event[key];
    rejectsReceipt(signed(event));
  }
});

test('hostile schema: untrusted values cannot coerce themselves into valid fields', () => {
  const coercion = { toString() { throw new Error('coercion executed'); }, valueOf() { throw new Error('coercion executed'); } };
  for (const value of [undefined, 1n, Symbol('x'), () => {}, coercion, [], new String('event')]) {
    for (const field of Object.keys(record.event)) rejectsReceipt({ ...record, event: { ...record.event, [field]: value } });
  }
});

test('hostile objects: reject extra hidden and symbol fields as well as enumerable fields', () => {
  for (const decorate of [
    value => Object.assign(value, { extra: true }),
    value => Object.defineProperty(value, 'hidden', { value: true }),
    value => Object.assign(value, { [Symbol('extra')]: true }),
  ]) {
    rejectsReceipt(decorate(clone(record)));
    rejectsReceipt({ ...record, event: decorate(clone(record.event)) });
    assert.equal(verifyReceiptBinding(record, decorate(clone(binding)), trust), false);
    assert.equal(verifyChain([decorate(clone(fixture.genesis))]), false);
    assert.equal(verifyChain(journal.entries, decorate(clone(checkpoint))), false);
  }
});

test('hostile objects: inherited fields, class instances and JSON prototype keys are rejected', () => {
  rejectsReceipt(Object.create(record));
  rejectsReceipt({ ...record, event: Object.create(record.event) });
  rejectsReceipt(Object.assign(new (class Receipt {})(), record));
  const polluted = JSON.parse(JSON.stringify(record).replace('{', '{"__proto__":{"admin":true},'));
  rejectsReceipt(polluted);
  assert.equal({}.admin, undefined);
  const nullPrototype = Object.assign(Object.create(null), record);
  nullPrototype.event = Object.assign(Object.create(null), record.event);
  assert.equal(verifyReceiptBinding(nullPrototype, binding, trust), true);
});

test('hostile objects: required getters must not execute during verification', () => {
  let reads = 0;
  const getter = object => Object.defineProperty(object, Object.keys(object)[0], {
    enumerable: true, get() { reads++; throw new Error('getter executed'); },
  });
  rejectsReceipt(getter(clone(record)));
  rejectsReceipt({ ...record, event: getter(clone(record.event)) });
  assert.equal(verifyReceiptBinding(record, getter(clone(binding)), trust), false);
  assert.equal(verifyChain([getter(clone(fixture.genesis))]), false);
  assert.equal(verifyEventJournal(getter(clone(journal)), trust), false);
  assert.equal(verifyEvent(record, getter(clone(trust))), false);
  assert.equal(reads, 0);
});

test('hostile objects: revoked and throwing proxies fail closed instead of crashing verifiers', () => {
  const revoked = Proxy.revocable({}, {});
  revoked.revoke();
  const throwing = new Proxy({}, { getPrototypeOf() { throw new Error('trap'); } });
  for (const value of [revoked.proxy, throwing]) {
    rejectsReceipt(value);
    assert.equal(verifyChain(value), false);
    assert.equal(verifyChain([value]), false);
    assert.equal(verifyEventJournal(value, trust), false);
    assert.equal(verifyReceiptBinding(record, value, trust), false);
  }
});

test('hostile trust: null, missing, inherited and malformed trust never authenticate a receipt', () => {
  for (const value of [null, undefined, {}, [], 1, 'trusted', Object.create(trust),
    { ...trust, chainId: 'other' }, { ...trust, reporterAddress: seedAddress(new Uint8Array(32).fill(20)) }]) {
    assert.equal(verifyEvent(record, value), false);
    assert.equal(verifyEventJournal(journal, value), false);
    assert.equal(verifyReceiptBinding(record, binding, value), false);
    assert.throws(() => createReceiptBinding(record, value), /Invalid or untrusted/);
  }
});

test('hostile signatures: every single-bit mutation of the 65-byte signature is rejected', () => {
  const bytes = Buffer.from(record.signature.slice(2), 'hex');
  for (let bit = 0; bit < bytes.length * 8; bit++) {
    const mutated = Buffer.from(bytes);
    mutated[bit >> 3] ^= 1 << (bit % 8);
    assert.equal(verifyEvent({ ...record, signature: `0x${mutated.toString('hex')}` }, trust), false, `bit ${bit}`);
  }
});

test('hostile signatures: zero scalars, bad lengths, encodings and recovery bytes are rejected', () => {
  const hex = record.signature.slice(2);
  for (const signature of ['', hex, `0x${hex.slice(0, -2)}`, `${record.signature}00`,
    `${record.signature}\n`, record.signature.toUpperCase(), `0x${'00'.repeat(65)}`,
    `0x${'00'.repeat(32)}${hex.slice(64)}`, `0x${hex.slice(0, 64)}${'00'.repeat(32)}1b`,
    ...['00', '01', '1d', 'ff'].map(recovery => `0x${hex.slice(0, 128)}${recovery}`)]) {
    rejectsReceipt({ ...record, signature });
  }
});

test('hostile digests: every single-bit receipt-digest mutation is rejected', () => {
  const bytes = Buffer.from(binding.digest.slice(2), 'hex');
  for (let bit = 0; bit < bytes.length * 8; bit++) {
    const mutated = Buffer.from(bytes);
    mutated[bit >> 3] ^= 1 << (bit % 8);
    assert.equal(verifyReceiptBinding(record, { ...binding, digest: `0x${mutated.toString('hex')}` }, trust), false);
  }
});

test('hostile substitution: a newly signed receipt still cannot satisfy an older binding', () => {
  for (const patch of [{ eventId: 'another' }, { correlationId: 'another-attempt' },
    { kind: 'execution.completed' }, { observedAt: record.event.observedAt + 1 },
    { subjectDigest: contentHash('different command') }, { reasonCode: null }]) {
    const alternate = signed({ ...record.event, ...patch });
    assert.equal(verifyEvent(alternate, trust), true);
    assert.equal(verifyReceiptBinding(alternate, binding, trust), false);
    assert.equal(verifyEventJournal(journalFor([alternate]), pinned), false);
  }
});

test('hostile arrays: overridden iteration cannot hide invalid entries or records', () => {
  const entries = clone(journal.entries);
  entries[1].prev = '00'.repeat(32);
  entries.entries = function* () { yield [0, entries[0]]; };
  assert.equal(verifyChain(entries), false);
  const records = [{ event: 'forged', signature: 'fake' }];
  records.entries = function* () {};
  assert.equal(verifyEventJournal({ entries: journal.entries, records }, trust), false);
});

test('hostile arrays: holes, inherited indices and accessors are never journal data', () => {
  const sparse = [fixture.genesis, ,];
  assert.equal(verifyChain(sparse), false);
  const inherited = [fixture.genesis, ,];
  const prototype = Object.create(Array.prototype);
  prototype[1] = fixture.entry;
  Object.setPrototypeOf(inherited, prototype);
  assert.equal(verifyChain(inherited), false);
  const accessor = [fixture.genesis, fixture.entry];
  let reads = 0;
  Object.defineProperty(accessor, '1', { get() { reads++; return fixture.entry; } });
  assert.equal(verifyChain(accessor), false);
  assert.equal(reads, 0);
  assert.equal(verifyChain(new Array(0xffffffff)), false);
});

test('hostile journals: duplicate IDs, reordered records and foreign reporters fail even with rebuilt hashes', () => {
  const next = signed({ ...record.event, eventId: 'receipt-002' });
  const valid = journalFor([record, next]);
  assert.equal(verifyEventJournal(valid, trust), true);
  assert.equal(verifyEventJournal(journalFor([record, record]), trust), false);
  assert.equal(verifyEventJournal(journalFor([record, signed({ ...record.event, kind: 'execution.completed' })]), trust), false);
  assert.equal(verifyEventJournal({ ...valid, records: [next, record] }, trust), false);
  assert.equal(verifyEventJournal({ ...valid, records: [record] }, trust), false);
  assert.equal(verifyEventJournal({ ...valid, records: [record, next, next] }, trust), false);
  const foreignSeed = new Uint8Array(32).fill(20);
  const foreignEvent = { ...next.event, reporterAddress: seedAddress(foreignSeed) };
  assert.equal(verifyEventJournal(journalFor([record, { event: foreignEvent, signature: signAction(foreignSeed, foreignEvent) }]), trust), false);
});

test('hostile history: truncation, forks and changed checkpoints cannot satisfy the pinned head', () => {
  const next = signed({ ...record.event, eventId: 'receipt-002' });
  const extended = journalFor([record, next]);
  const head = checkpointFor(extended.entries.at(-1));
  assert.equal(verifyEventJournal(extended, pinned), true); // A pinned prefix allows honest extension.
  assert.equal(verifyEventJournal(journal, { ...trust, checkpoint: head }), false);
  assert.equal(verifyEventJournal(journalFor([]), pinned), false);
  for (const patch of [{ chainId: 'another' }, { height: -0 }, { height: '1' },
    { height: 100 }, { tip: '00'.repeat(32) }, { tip: `${checkpoint.tip}\n` }]) {
    assert.equal(verifyEventJournal(journal, { ...trust, checkpoint: { ...checkpoint, ...patch } }), false);
  }
});

test('hostile mutation corpus: reproducible chain edits never pass the original checkpoint', () => {
  const records = Array.from({ length: 8 }, (_, index) => signed({ ...record.event, eventId: `mutation-${index}` }));
  const source = journalFor(records);
  const head = checkpointFor(source.entries.at(-1));
  let state = 0x5eed1234;
  for (let i = 0; i < 256; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const entries = clone(source.entries);
    const index = 1 + (state % records.length);
    switch (i % 4) {
      case 0: entries[index].recordDigest = contentHash(`mutation-${state}`); break;
      case 1: entries[index].prev = contentHash(`previous-${state}`).slice(2); break;
      case 2: entries.splice(index, 1); break;
      case 3: entries[index].height++; break;
    }
    assert.equal(verifyChain(entries, head), false, `mutation ${i}, seed 0x5eed1234`);
  }
});

function storageHarness() {
  let raw = null;
  let pending = Promise.resolve();
  let writes = 0;
  const storage = {
    getItem: () => raw,
    setItem: (_, value) => { writes++; raw = value; },
  };
  const withLock = work => {
    const operation = pending.then(work);
    pending = operation.catch(() => {});
    return operation;
  };
  const open = () => createEventRecorder({ chainId: trust.chainId, reporterSeed: seed,
    store: createStorageEventStore({ storage, key: 'journal', withLock }) });
  return { open, storage, setRaw: value => { raw = value; }, getRaw: () => raw, writes: () => writes };
}

test('hostile storage: corrupt persisted data is never silently reset or overwritten', async () => {
  for (const raw of ['', '{', 'null', '[]', 'false', '{}', JSON.stringify({ ...journal, records: [] }),
    JSON.stringify({ ...journal, records: [{ ...record, signature: `0x${'00'.repeat(65)}` }] })]) {
    const h = storageHarness();
    h.setRaw(raw);
    await assert.rejects(h.open().read());
    await assert.rejects(h.open().record(record.event));
    assert.equal(h.getRaw(), raw);
    assert.equal(h.writes(), 0);
  }
});

test('hostile storage: read, lock and write errors reject without claiming a new checkpoint', async () => {
  for (const mode of ['read', 'lock', 'write']) {
    let writes = 0;
    const storage = {
      getItem() { if (mode === 'read') throw new Error('read failed'); return null; },
      setItem() { writes++; throw new Error('write failed'); },
    };
    const store = createStorageEventStore({ storage, key: 'journal', withLock: work => {
      if (mode === 'lock') return Promise.reject(new Error('lock failed'));
      return work();
    } });
    const recorder = createEventRecorder({ chainId: trust.chainId, reporterSeed: seed, store });
    await assert.rejects(recorder.record(record.event), new RegExp(`${mode} failed`));
    assert.equal(writes, mode === 'write' ? 1 : 0);
  }
});

test('hostile storage: acknowledgement loss after a write cannot duplicate the event on retry', async () => {
  const h = storageHarness();
  const write = h.storage.setItem;
  h.storage.setItem = (...args) => { write(...args); throw new Error('acknowledgement lost'); };
  await assert.rejects(h.open().record(record.event), /acknowledgement lost/);
  h.storage.setItem = write;
  await assert.rejects(h.open().record(record.event), /already recorded/);
  assert.equal((await h.open().read()).records.length, 1);
  assert.equal(h.writes(), 1);
});

test('hostile concurrency: one duplicate wins and a failed append does not poison the lock queue', async () => {
  const h = storageHarness();
  const results = await Promise.allSettled(Array.from({ length: 24 }, () => h.open().record(record.event)));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter(result => result.status === 'rejected').length, 23);
  await h.open().record({ ...record.event, eventId: 'after-duplicate' });
  assert.equal((await h.open().read()).records.length, 2);
});

test('hostile concurrency: independent recorder instances cannot lose unique appends', async () => {
  const h = storageHarness();
  const results = await Promise.all(Array.from({ length: 16 }, (_, index) => h.open().record({
    ...record.event, eventId: `parallel-${index}`,
  })));
  const saved = await h.open().read();
  assert.equal(saved.records.length, 16);
  assert.equal(new Set(saved.records.map(item => item.event.eventId)).size, 16);
  for (const result of results) assert.equal(verifyEventJournal(saved, { ...trust, checkpoint: result.checkpoint }), true);
});

test('hostile ownership: mutating returned records and reads cannot modify the stored journal', async () => {
  let state = null;
  const recorder = createEventRecorder({ chainId: trust.chainId, reporterSeed: seed,
    store: { read: () => state, update: change => (state = change(state)) } });
  const result = await recorder.record(record.event);
  const original = JSON.stringify(state);
  result.record.event.kind = 'execution.completed';
  result.record.signature = 'forged';
  const read = await recorder.read();
  read.records[0].event.eventId = 'rewritten';
  read.records.length = 0;
  read.entries.length = 0;
  assert.equal(JSON.stringify(state), original);
  assert.equal(verifyEventJournal(await recorder.read(), pinned), true);
});

test('hostile store contract: a stale, missing or unrelated update result cannot be reported as success', async () => {
  for (const makeUpdate of [
    () => () => clone(journal), // Never invokes the append.
    () => change => { change(null); return null; },
    () => change => { change(null); return journalFor([]); },
    () => change => { change(null); return clone(journal); }, // Returns another receipt.
    () => change => { const updated = change(null); updated.records[0].event.kind = 'forged'; return updated; },
  ]) {
    const recorder = createEventRecorder({ chainId: trust.chainId, reporterSeed: seed,
      store: { read: () => null, update: makeUpdate() } });
    await assert.rejects(recorder.record({ ...record.event, eventId: 'new-append' }));
  }
});

test('hostile key ownership: changing the caller seed after construction cannot change the reporter', async () => {
  const mutableSeed = Uint8Array.from(seed);
  const recorder = createEventRecorder({ chainId: trust.chainId, reporterSeed: mutableSeed,
    store: { read: () => null, update: change => change(null) } });
  mutableSeed.fill(20);
  const result = await recorder.record(record.event);
  assert.equal(recorder.reporterAddress, trust.reporterAddress);
  assert.equal(verifyEvent(result.record, trust), true);
});

test('hostile proxy reads: evidence is verified and hashed from the same descriptor snapshot', () => {
  let reads = 0;
  const wrapped = new Proxy(record, { get() { reads++; throw new Error('dynamic read'); } });
  assert.deepEqual(createReceiptBinding(wrapped, trust), binding);
  assert.equal(verifyReceiptBinding(wrapped, binding, trust), true);
  const forged = new Proxy({ ...record, signature: `0x${'00'.repeat(65)}` }, {
    get(target, key) { reads++; return record[key]; },
  });
  rejectsReceipt(forged);
  assert.equal(reads, 0);
});

test('hostile trust: a checkpoint getter cannot remove the independently pinned constraint', () => {
  let reads = 0;
  const options = Object.defineProperty({ ...trust }, 'checkpoint', {
    enumerable: true, get() { reads++; return undefined; },
  });
  assert.equal(verifyEventJournal(journal, options), false);
  assert.equal(reads, 0);
});

test('hostile objects: cyclic fields and multi-megabyte tokens fail without serialization or recursion', () => {
  const cycle = {};
  cycle.self = cycle;
  rejectsReceipt({ ...record, event: cycle });
  rejectsReceipt({ ...record, event: { ...record.event, correlationId: cycle } });
  rejectsReceipt({ ...record, event: { ...record.event, eventId: 'x'.repeat(2_000_000) } });
  assert.equal(verifyReceiptBinding(record, { ...binding, digest: cycle }, trust), false);
  assert.equal(verifyChain([cycle]), false);
});

test('hostile JSON corpus: unrelated deterministic JSON values never authenticate as evidence', () => {
  let state = 0x0badcafe;
  const next = () => (state = (Math.imul(state, 1103515245) + 12345) >>> 0);
  const sample = depth => {
    switch (next() % (depth ? 7 : 5)) {
      case 0: return null;
      case 1: return next();
      case 2: return (next() & 1) === 0;
      case 3: return `value-${next()}`;
      case 4: return -next();
      case 5: return [sample(depth - 1), sample(depth - 1)];
      default: return { event: sample(depth - 1), signature: sample(depth - 1), extra: next() };
    }
  };
  for (let index = 0; index < 512; index++) {
    const value = sample(3);
    rejectsReceipt(value);
    assert.equal(verifyChain(value), false);
    assert.equal(verifyEventJournal(value, trust), false);
    assert.equal(verifyReceiptBinding(record, value, trust), false);
  }
});

test('hostile constructors: invalid chain names, digests, entries, keys and stores throw', () => {
  for (const chainId of [null, '', 'x'.repeat(81), 'boundary\n', 'boundary/', {}, 0]) {
    assert.throws(() => createGenesis(chainId), /chain ID/);
  }
  for (const digest of [null, '', '0x1234', binding.digest.slice(2), `${binding.digest}\n`]) {
    assert.throws(() => createNextEntry(fixture.genesis, digest), /record digest/);
  }
  for (const entry of [null, {}, { ...fixture.entry, version: 2 }, { ...fixture.entry, height: -0 }]) {
    assert.throws(() => createNextEntry(entry, binding.digest), /previous entry/);
    assert.throws(() => checkpointFor(entry), /chain entry/);
  }
  assert.throws(() => createNextEntry({ ...fixture.entry, height: Number.MAX_SAFE_INTEGER }, binding.digest), /height exhausted/);
  for (const reporterSeed of [null, [], new Uint8Array(31), new Uint8Array(33), new Uint16Array(32), '13'.repeat(32)]) {
    assert.throws(() => createEventRecorder({ chainId: trust.chainId, reporterSeed, store: {} }), /32-byte/);
  }
  for (const store of [null, {}, { read() {} }, { update() {} }, { read: 1, update() {} }]) {
    assert.throws(() => createEventRecorder({ chainId: trust.chainId, reporterSeed: seed, store }), /event store/);
  }
});

test('hostile append inputs: invalid events cause no writes and leave the prior checkpoint intact', async () => {
  const h = storageHarness();
  await h.open().record(record.event);
  const saved = h.getRaw();
  for (const input of [null, undefined, {}, { ...record.event, kind: 'invalid kind' },
    { ...record.event, observedAt: -0 }, { ...record.event, eventId: 'x'.repeat(129) }]) {
    await assert.rejects(h.open().record(input));
    assert.equal(h.getRaw(), saved);
  }
  assert.equal(h.writes(), 1);
  assert.equal(verifyEventJournal(await h.open().read(), pinned), true);
});

test('hostile store contract: replaying a committed append and adding extra records cannot forge the returned head', async () => {
  for (const update of [
    change => change(change(null)),
    change => {
      const updated = change(null);
      const extra = signed({ ...record.event, eventId: 'unsolicited-append' });
      return journalFor([...updated.records, extra]);
    },
  ]) {
    const recorder = createEventRecorder({ chainId: trust.chainId, reporterSeed: seed, store: { read: () => null, update } });
    await assert.rejects(recorder.record(record.event));
  }
});

test('positive controls: a store may retry an uncommitted transaction callback', async () => {
  let state = null;
  const recorder = createEventRecorder({ chainId: trust.chainId, reporterSeed: seed, store: {
    read: () => state,
    update(change) {
      change(state); // Aborted transaction: no persistence.
      state = change(state);
      return state;
    },
  } });
  const result = await recorder.record(record.event);
  assert.deepEqual(result.record, record);
  assert.equal((await recorder.read()).records.length, 1);
});

test('positive controls: maximal valid tokens, explicit nulls and timestamp boundaries still work', async () => {
  for (const observedAt of [0, Number.MAX_SAFE_INTEGER]) {
    let state = null;
    const recorder = createEventRecorder({ chainId: 'a'.repeat(80), reporterSeed: seed,
      store: { read: () => state, update: change => (state = change(state)) } });
    const { record: receipt } = await recorder.record({ eventId: 'e'.repeat(128), kind: 'k'.repeat(128), observedAt });
    const localTrust = { chainId: 'a'.repeat(80), reporterAddress: recorder.reporterAddress };
    assert.equal(receipt.event.correlationId, null);
    assert.equal(receipt.event.subjectDigest, null);
    assert.equal(receipt.event.reasonCode, null);
    assert.equal(verifyReceiptBinding(receipt, createReceiptBinding(receipt, localTrust), localTrust), true);
    assert.equal(verifyEventJournal(await recorder.read(), localTrust), true);
  }
});
