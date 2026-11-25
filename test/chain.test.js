import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { contentHash } from 'agent-envelope-sdk';
import { checkpointFor, createGenesis, createNextEntry, verifyChain } from '../src/index.js';

const genesis = createGenesis('boundary_123');
const expectedDigest = contentHash({ type: 'attempt.expected', id: 'a-1' });
const outcomeDigest = contentHash({ type: 'attempt.outcome', id: 'a-1', status: 'succeeded' });
const expectation = createNextEntry(genesis, expectedDigest);
const outcome = createNextEntry(expectation, outcomeDigest);
const chain = [genesis, expectation, outcome];

test('creates stable canonical SHA-256 links and bare checkpoints', () => {
  const canonicalGenesis = '{"chainId":"boundary_123","height":0,"prev":null,"recordDigest":null,"type":"agentenvelope.assurance.chainEntry","version":1}';
  const tip = createHash('sha256').update(canonicalGenesis, 'utf8').digest('hex');
  assert.equal(expectation.prev, tip);
  assert.deepEqual(checkpointFor(genesis), { chainId: 'boundary_123', height: 0, tip });
  assert.equal(verifyChain(JSON.parse(JSON.stringify(chain)), checkpointFor(outcome)), true);
});

test('accepts an extension of a pinned checkpoint and detects truncation before it', () => {
  assert.equal(verifyChain(chain, checkpointFor(expectation)), true);
  assert.equal(verifyChain([genesis], checkpointFor(expectation)), false);
  assert.equal(verifyChain([genesis, expectation], checkpointFor(outcome)), false);
});

test('detects edits, missing entries, forks and boundary substitution', () => {
  assert.equal(verifyChain([genesis, { ...expectation, recordDigest: outcomeDigest }, outcome]), false);
  assert.equal(verifyChain([genesis, outcome]), false);
  assert.equal(verifyChain([genesis, { ...expectation, chainId: 'other' }]), false);
  const fork = [genesis, createNextEntry(genesis, outcomeDigest)];
  assert.equal(verifyChain(fork), true);
  assert.equal(verifyChain(fork, checkpointFor(expectation)), false);
  assert.equal(verifyChain(chain, checkpointFor(createGenesis('other'))), false);
});

test('rejects malformed entries, checkpoints and noncanonical identifiers', () => {
  assert.throws(() => createGenesis('boundary\n'), /chain ID/);
  assert.throws(() => createNextEntry(genesis, `${expectedDigest}\n`), /record digest/);
  assert.throws(() => createNextEntry({ ...outcome, height: Number.MAX_SAFE_INTEGER }, outcomeDigest), /height/);
  assert.equal(verifyChain([]), false);
  assert.equal(verifyChain([genesis, , outcome]), false);
  assert.equal(verifyChain([{ ...genesis, height: -0 }]), false);
  assert.equal(verifyChain([genesis, { ...expectation, privatePayload: 'extra' }]), false);
  assert.equal(verifyChain([Object.assign([], genesis)]), false);
  const hiddenDigest = Object.defineProperty({ ...expectation, extra: true }, 'recordDigest', { enumerable: false });
  assert.equal(verifyChain([genesis, hiddenDigest]), false);
  assert.equal(verifyChain(chain, { ...checkpointFor(outcome), height: '2' }), false);
});
