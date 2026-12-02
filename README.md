# AgentEnvelope Assurance SDK

The Assurance SDK records events reported by a host system. It can capture a request at the boundary, including requests rejected before hosted AgentEnvelope sees them. The host makes permission, legitimacy and execution decisions and can report each one as a separate event. AgentEnvelope's signing and hashing primitives give the recorder verifiable provenance for those reports.

## Record and verify an event

Use a dedicated 32-byte reporting seed kept by the host. Assign an opaque chain ID to the boundary and distribute its reporter address to verifiers through a trusted channel. The host supplies a persistent store and an exclusive writer lock. The browser example below uses Web Locks for tabs on the same origin.

```js
import { contentHash } from 'agent-envelope-sdk';
import { createEventRecorder, createStorageEventStore, verifyEventJournal } from 'agent-envelope-assurance-sdk';

const chainId = 'boundary_8f16c4';
const key = `assurance:${chainId}`;
const store = createStorageEventStore({
  storage: localStorage,
  key,
  withLock: work => navigator.locks.request(key, work),
});
const recorder = createEventRecorder({ chainId, reporterSeed, store });
const { record, checkpoint } = await recorder.record({
  eventId: crypto.randomUUID(),
  kind: 'attempt.observed',
  observedAt: Date.now(),
  correlationId: commandId,
  subjectDigest: contentHash(receivedCommand),
});

const verified = verifyEventJournal(store.read(), {
  chainId,
  reporterAddress: trustedReporterAddress,
  checkpoint, // retain this independently if you need to detect local rollback
});
```

`kind` is a host-defined event name. `observedAt` is the reporter's timestamp in Unix milliseconds. `correlationId`, `subjectDigest` and `reasonCode` are optional. Pass bounded digests of raw input and use event names and reason codes controlled by the reporting boundary. The journal stores signed event records and their chain, and checks both when reloaded. The same trust settings can verify one record via `verifyEvent` without reading a chain.

The alpha storage adapter reads, verifies and replaces a whole JSON snapshot, suited to small journals with one reporter key per chain. Persistent data stays with the configured store. An independently retained checkpoint lets a verifier detect a rewrite or truncation through that height. Each signature attests to a reporter's statement within the instrumented boundary.

## Bind a receipt for external evidence

```js
import { createReceiptBinding, verifyReceiptBinding } from 'agent-envelope-assurance-sdk';

const trust = { chainId, reporterAddress: trustedReporterAddress };
const binding = createReceiptBinding(record, trust);
// binding = { scheme: 'agentenvelope.assurance.receipt.sha256.v1', digest: '0x…' }
// Retain record with the host; a registry adapter can submit the binding.
const matchesReceipt = verifyReceiptBinding(record, binding, trust);
```

The binding hashes the complete canonical signed record, including its signature, and equals the journal's `recordDigest`. It adds no salt or second commitment. Both helpers verify the reporter signature against the caller's trusted chain and address. Binding verification establishes receipt identity and provenance; registry inclusion, witnessing and anchoring require their own evidence.

The [receipt hash profile](digest/receipt-hash-profile.md) defines the bytes and includes a fixed fixture for independent reproduction. This implements the host-side binding. MIR's receipt-bearing leaf encoding and end-to-end fixture remain required before the adapter can verify inclusion.

## Cold-chain example

From this repository, run `npm ci` and `npm test`. With [`agent-envelope-cold-chain`](https://github.com/BlackBoxEngineering/agent-envelope-cold-chain) checked out beside this repository and its dependencies installed, run `npm run demo:cold-chain` on Node 22. Pass `-- <path-to-cold-chain-checkout>` for a checkout elsewhere.

The [example](examples/cold-chain.js) wraps the existing demo executor and uses an isolated local journal. It records `attempt.observed`, `attempt.rejected` and `execution.not_started` for the simulator's rejected 50°C request. It reopens the journal and verifies all three events. The output reports the journal path, verification checkpoint, and counts for hosted calls and simulated effects.

The [concept plan](https://github.com/BlackBoxEngineering/agent-envelope-assurance-sdk/blob/main/digest/assurance-sdk-concept-and-plan.md) and [evidence-pack draft](https://github.com/BlackBoxEngineering/agent-envelope-assurance-sdk/blob/main/digest/evidence-pack-contract.md) describe later work on reconciliation and external evidence.

The [MIR integration contract](digest/mir-evidence-pack-contract.md) is a working draft for the provider integration. It identifies the proof formats and interfaces still to be agreed; the adapters and pack verifier are not implemented in this alpha.

Run `npm ci` and `npm test` to check the prototype.
