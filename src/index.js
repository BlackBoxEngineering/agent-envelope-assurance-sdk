import { contentHash, seedAddress, signAction, verifyAction } from 'agent-envelope-sdk';

const ENTRY_TYPE = 'agentenvelope.assurance.chainEntry';
const CHAIN_ID = /^[a-zA-Z0-9_-]{1,80}$/u;
const HASH = /^[a-f0-9]{64}$/u;
const RECORD_DIGEST = /^0x[a-f0-9]{64}$/u;
const ENTRY_FIELDS = ['type', 'version', 'chainId', 'height', 'prev', 'recordDigest'];
const CHECKPOINT_FIELDS = ['chainId', 'height', 'tip'];
const EVENT_TYPE = 'agentenvelope.assurance.event';
const EVENT_TOKEN = /^[a-zA-Z0-9_.:-]{1,128}$/u;
const ADDRESS = /^0x[a-f0-9]{40}$/u;
const SIGNATURE = /^0x[a-f0-9]{130}$/u;
const EVENT_FIELDS = ['type', 'version', 'chainId', 'eventId', 'kind', 'observedAt',
  'correlationId', 'subjectDigest', 'reasonCode', 'reporterAddress'];

export const RECEIPT_HASH_SCHEME = 'agentenvelope.assurance.receipt.sha256.v1';

function hasFields(value, fields) {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return (prototype === Object.prototype || prototype === null) &&
    Object.keys(value).length === fields.length && fields.every((field) => {
      const descriptor = Object.getOwnPropertyDescriptor(value, field);
      return descriptor?.enumerable && Object.hasOwn(descriptor, 'value');
    });
}

function isHeight(value) {
  return Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0);
}

function matches(value, pattern) {
  // Matching the whole value also excludes a final newline accepted by `$`.
  return typeof value === 'string' && pattern.exec(value)?.[0] === value;
}

function isEntry(entry) {
  if (!hasFields(entry, ENTRY_FIELDS) || entry.type !== ENTRY_TYPE || entry.version !== 1 ||
      !matches(entry.chainId, CHAIN_ID) || !isHeight(entry.height)) return false;

  return entry.height === 0
    ? entry.prev === null && entry.recordDigest === null
    : matches(entry.prev, HASH) && matches(entry.recordDigest, RECORD_DIGEST);
}

function isCheckpoint(checkpoint) {
  return hasFields(checkpoint, CHECKPOINT_FIELDS) && matches(checkpoint.chainId, CHAIN_ID) &&
    isHeight(checkpoint.height) && matches(checkpoint.tip, HASH);
}

function entryHash(entry) {
  return contentHash(entry).slice(2);
}

function entryFor(chainId, height, prev, recordDigest) {
  return Object.freeze({ type: ENTRY_TYPE, version: 1, chainId, height, prev, recordDigest });
}

/** Create height zero for an opaque, host-assigned boundary chain ID. */
export function createGenesis(chainId) {
  if (!matches(chainId, CHAIN_ID)) throw new TypeError('Invalid chain ID');
  return entryFor(chainId, 0, null, null);
}

/** Construct the next entry from a validated head and an AE-format record digest. */
export function createNextEntry(previous, recordDigest) {
  if (!isEntry(previous)) throw new TypeError('Invalid previous entry');
  if (!matches(recordDigest, RECORD_DIGEST)) throw new TypeError('Invalid record digest');
  if (previous.height === Number.MAX_SAFE_INTEGER) throw new RangeError('Chain height exhausted');
  return entryFor(previous.chainId, previous.height + 1, entryHash(previous), recordDigest);
}

/** Produce the chain ID, height and bare SHA-256 tip for a selected entry. */
export function checkpointFor(entry) {
  if (!isEntry(entry)) throw new TypeError('Invalid chain entry');
  return Object.freeze({ chainId: entry.chainId, height: entry.height, tip: entryHash(entry) });
}

/** Verify a chain from genesis, optionally matching an independently retained checkpoint. */
export function verifyChain(entries, expectedCheckpoint) {
  if (!Array.isArray(entries) || entries.length === 0) return false;
  if (expectedCheckpoint !== undefined && !isCheckpoint(expectedCheckpoint)) return false;

  let previousHash = null;
  let chainId;
  let matchedCheckpoint = expectedCheckpoint === undefined;
  for (const [height, entry] of entries.entries()) {
    if (!isEntry(entry) || entry.height !== height || entry.prev !== previousHash) return false;
    if (height === 0) chainId = entry.chainId;
    if (entry.chainId !== chainId) return false;

    previousHash = entryHash(entry);
    if (expectedCheckpoint?.height === height) {
      matchedCheckpoint = expectedCheckpoint.chainId === chainId && expectedCheckpoint.tip === previousHash;
    }
  }
  return matchedCheckpoint;
}

function isEvent(event) {
  return hasFields(event, EVENT_FIELDS) && event.type === EVENT_TYPE && event.version === 1 &&
    matches(event.chainId, CHAIN_ID) && matches(event.eventId, EVENT_TOKEN) &&
    matches(event.kind, EVENT_TOKEN) && isHeight(event.observedAt) &&
    (event.correlationId === null || matches(event.correlationId, EVENT_TOKEN)) &&
    (event.subjectDigest === null || matches(event.subjectDigest, RECORD_DIGEST)) &&
    (event.reasonCode === null || matches(event.reasonCode, EVENT_TOKEN)) &&
    matches(event.reporterAddress, ADDRESS);
}

/** Verify a reporter's statement against the boundary and address trusted by the caller. */
export function verifyEvent(record, { chainId, reporterAddress } = {}) {
  return matches(reporterAddress, ADDRESS) && hasFields(record, ['event', 'signature']) &&
    isEvent(record.event) && record.event.chainId === chainId &&
    record.event.reporterAddress === reporterAddress && matches(record.signature, SIGNATURE) &&
    verifyAction({ message: record.event, signature: record.signature, expectedAddress: reporterAddress }).valid;
}

/** Bind the complete signed record directly, using caller-supplied reporter trust. */
export function createReceiptBinding(record, trust) {
  if (!verifyEvent(record, trust)) throw new TypeError('Invalid or untrusted Assurance receipt');
  return Object.freeze({ scheme: RECEIPT_HASH_SCHEME, digest: contentHash(record) });
}

/** Check receipt identity and provenance only; this does not establish registry inclusion. */
export function verifyReceiptBinding(record, binding, trust) {
  return hasFields(binding, ['scheme', 'digest']) && binding.scheme === RECEIPT_HASH_SCHEME &&
    matches(binding.digest, RECORD_DIGEST) && verifyEvent(record, trust) &&
    contentHash(record) === binding.digest;
}

/** Verify the chain, the signed records it commits and any independently retained checkpoint. */
export function verifyEventJournal(journal, { chainId, reporterAddress, checkpoint } = {}) {
  if (!matches(reporterAddress, ADDRESS) || !hasFields(journal, ['entries', 'records']) ||
      !Array.isArray(journal.records) || !verifyChain(journal.entries, checkpoint) ||
      journal.entries[0].chainId !== chainId || journal.entries.length !== journal.records.length + 1) return false;

  const eventIds = new Set();
  for (const [index, record] of journal.records.entries()) {
    if (!verifyEvent(record, { chainId, reporterAddress }) || eventIds.has(record.event.eventId) ||
        contentHash(record) !== journal.entries[index + 1].recordDigest) return false;
    eventIds.add(record.event.eventId);
  }
  return true;
}

/** Adapt a synchronous Storage-like object with a host-supplied exclusive lock for writers. */
export function createStorageEventStore({ storage, key, withLock }) {
  if (typeof storage?.getItem !== 'function' || typeof storage?.setItem !== 'function' ||
      typeof key !== 'string' || key.length === 0 || typeof withLock !== 'function') {
    throw new TypeError('Storage, key and an exclusive writer lock are required');
  }
  const read = () => {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    const journal = JSON.parse(raw);
    if (journal === null) throw new Error('Invalid stored Assurance journal');
    return journal;
  };
  return {
    read,
    update(change) {
      return withLock(() => {
        const journal = change(read());
        storage.setItem(key, JSON.stringify(journal));
        return journal;
      });
    },
  };
}

/** Create a recorder with a dedicated, host-controlled reporting seed and persistent store. */
export function createEventRecorder({ chainId, reporterSeed, store }) {
  const genesis = createGenesis(chainId);
  if (!(reporterSeed instanceof Uint8Array) || reporterSeed.length !== 32) {
    throw new TypeError('Reporter seed must be a 32-byte Uint8Array');
  }
  if (typeof store?.read !== 'function' || typeof store?.update !== 'function') {
    throw new TypeError('An Assurance event store is required');
  }

  const seed = Uint8Array.from(reporterSeed);
  const reporterAddress = seedAddress(seed);
  function verifiedJournal(stored, checkpoint) {
    const journal = stored === null ? { entries: [genesis], records: [] } : stored;
    if (!verifyEventJournal(journal, { chainId, reporterAddress, checkpoint })) {
      throw new Error('Assurance journal verification failed');
    }
    return journal;
  }

  return {
    reporterAddress,
    async record({ eventId, kind, observedAt, correlationId = null, subjectDigest = null, reasonCode = null }) {
      const event = { type: EVENT_TYPE, version: 1, chainId, eventId, kind, observedAt,
        correlationId, subjectDigest, reasonCode, reporterAddress };
      if (!isEvent(event)) throw new TypeError('Invalid Assurance event fields');
      const record = { event, signature: signAction(seed, event) };

      const updated = await store.update(stored => {
        const { entries, records } = verifiedJournal(stored);
        if (records.some(existing => existing.event.eventId === eventId)) throw new Error('Assurance event ID already recorded');
        const entry = createNextEntry(entries.at(-1), contentHash(record));
        return { entries: [...entries, entry], records: [...records, record] };
      });
      return { record, checkpoint: checkpointFor(updated.entries.at(-1)) };
    },
    async read({ checkpoint } = {}) {
      return verifiedJournal(await store.read(), checkpoint);
    },
  };
}
