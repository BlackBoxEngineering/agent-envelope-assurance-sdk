import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { contentHash } from 'agent-envelope-sdk';
import { createEventRecorder, createStorageEventStore, verifyEventJournal } from 'agent-envelope-assurance-sdk';

const coldChain = process.argv[2] ?? fileURLToPath(new URL('../../agent-envelope-cold-chain/', import.meta.url));
const { createExecutor } = await import(pathToFileURL(resolve(coldChain, 'src/coldChainExecutor.js')));
const directory = mkdtempSync(join(tmpdir(), 'ae-assurance-cold-chain-'));

function fileStorage() {
  return {
    getItem(key) {
      try { return readFileSync(join(directory, encodeURIComponent(key)), 'utf8'); }
      catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    },
    setItem(key, value) {
      const path = join(directory, encodeURIComponent(key));
      const temporary = `${path}.tmp`;
      writeFileSync(temporary, value, { mode: 0o600 });
      renameSync(temporary, path);
    },
  };
}

// A single process owns this isolated demo directory.
let pending = Promise.resolve();
const withLock = work => {
  const operation = pending.then(work);
  pending = operation.catch(() => {});
  return operation;
};

let hostedCalls = 0;
const executor = createExecutor({ storage: fileStorage(), withLock, hosted: {
  prepare() { hostedCalls += 1; throw new Error('The demo must complete without reaching hosted minting'); },
} });

const chainId = `cold_chain_${randomUUID()}`;
const key = 'assurance.json';
const openStore = () => createStorageEventStore({ storage: fileStorage(), key, withLock });
const recorder = createEventRecorder({ chainId, reporterSeed: randomBytes(32), store: openStore() });

const correlationId = await executor.queue('attack', { mode: 'hosted' });
const { packet } = executor.snapshot().commands[correlationId];
const subjectDigest = contentHash({ payload: packet.payload, signature: packet.signature, record: packet.record });
const report = (kind, reasonCode) => recorder.record({
  eventId: randomUUID(), kind, observedAt: Date.now(), correlationId, subjectDigest, reasonCode,
});

await report('attempt.observed');
const result = await executor.run(correlationId);
assert.equal(result.decision, 'denied');
assert.notEqual(result.evidence.reasonCode, 'hosted.admission_failed');
assert.equal(executor.snapshot().commands[correlationId].effectCount, 0);
assert.equal(hostedCalls, 0);
await report('attempt.rejected', result.evidence.reasonCode);
const { checkpoint } = await report('execution.not_started');

const reloaded = openStore().read();
const { reporterAddress } = recorder;
assert.equal(verifyEventJournal(reloaded, { chainId, reporterAddress, checkpoint }), true);
assert.deepEqual(reloaded.records.map(({ event }) => event.kind), [
  'attempt.observed', 'attempt.rejected', 'execution.not_started',
]);
console.log(JSON.stringify({
  journal: join(directory, key), reporterAddress, checkpoint, hostedCalls,
  decision: result.evidence.reasonCode, effects: 0,
  verifiedEvents: reloaded.records.map(({ event }) => event.kind),
}, null, 2));
