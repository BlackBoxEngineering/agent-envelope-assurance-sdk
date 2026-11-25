# AgentEnvelope Assurance SDK: concept and plan

Status: design note. The alpha implements signed event recording, a host-backed JSON journal, checkpoint verification and the cold-chain rejection example.

## Purpose

`agent-envelope-assurance-sdk` is a narrow, application-neutral layer for recording and reconciling attempts to cause effects.

AgentEnvelope answers a cryptographic authority question:

> Was this actor authorised to issue this exact action within these signed bounds?

That answer is deliberately insufficient to describe the operational lifecycle. AgentEnvelope cannot, by authority verification alone, determine that:

- an authorised action was never attempted;
- execution started but failed;
- execution may have occurred after a timeout;
- an expected outcome or observation never arrived;
- the same action was attempted or executed more than once;
- several individually authorised actions form a harmful sequence;
- malformed, forged or out-of-scope attempts reached a host boundary but failed before they could become AgentEnvelope records.

The Assurance SDK fills that narrow gap. It provides a neutral handle for anything in a host system that does something, or tries to do something, to report the attempt and its observable outcome.

## Foundational rule

The unit of assurance is an **attempt**, not a business operation and not an AgentEnvelope authority record.

An attempt is an observed effort to cause an effect. It may ultimately be:

- rejected before authority verification;
- denied by AgentEnvelope verification;
- admitted but never started;
- started and completed successfully;
- started and failed;
- duplicated;
- missing an expected outcome;
- uncertain because execution may have occurred;
- reconciled later using additional evidence.

The Assurance SDK records these states without deciding what a factory, refrigerator, payment system, robot or other application ought to do.

## Architectural separation

```text
Untrusted request, tool call, event or scheduled obligation
                         |
                         v
Host boundary observes an attempt
                         |
                         v
Assurance records the reported observation before policy checks
                         |
                         v
AgentEnvelope verifies signed authority
                         |
                         v
Trusted evaluator checks current legitimacy when required
                         |
                         v
Host enforces admission, reservation and execution policy
                         |
                         v
Assurance records the reported decision, outcome and any later observations
```

The responsibilities remain distinct:

| Layer | Responsibility |
|---|---|
| AgentEnvelope SDK | Derivation, signatures, immutable scope and deterministic authority verification |
| Legitimacy evaluator | Resolves the AgentEnvelope legitimacy reference and assesses current policy, evidence and time |
| Assurance SDK | Signed event recording, correlation, tamper-evident history and later reconciliation against expectations |
| Host application | Supplies domain policy and enforces the admission requirements at the execution boundary |
| Independent witness | Retains attestations over selected Assurance checkpoints |
| External receipt registry | Provides verifiable inclusion and history for receipts submitted to it |
| Optional hosted services | Storage, visibility, governance operations and shared infrastructure |
| Application adapters | Translation between domain events and generic assurance records |

Assurance reuses AgentEnvelope's canonical encoding, hashing and signatures. The recorder's signature identifies who reported an event. Scope and permission for the original operation are evaluated by the host.

Derivation creates a scoped capability. The relying boundary verifies that authority and enforces required legitimacy before the side effect. `legitimacyRef` is the open handle for present-tense admissibility, evaluated by a trusted local or hosted implementation. Assurance findings can serve as evidence under that policy. The host records authority, legitimacy and execution outcome separately and withholds execution when a required check is denied or unavailable.

## Lifecycle

The intended baseline sequence is:

```text
observe attempt
-> record observation with a correlation identifier
-> host verifies AgentEnvelope authority and required legitimacy
-> record the host's admission or rejection decision
-> host reserves and dispatches if its policy admits the request
-> record the reporter's account of what happened
-> reconcile against expectations when the host has declared them
```

Recording begins before AgentEnvelope verification. This is important because malformed commands, invalid signatures, unknown signers, expired authority, scope breakouts and replay attempts may never produce a normal AgentEnvelope action record.

For rejected input, the untrusted caller does not sign the assurance fact. A trusted boundary records a bounded digest of what it observed and the verification result it received.

## Minimal record model

The core should remain small. Initial record families are:

### 1. Observed attempt

States that a trusted boundary observed an attempt.

Minimum information:

- globally unique attempt/correlation identifier;
- record type and schema version;
- boundary identity;
- observed time;
- bounded input digest;
- optional operation and resource hints, explicitly marked as untrusted until verified;
- transport or adapter class;
- links to predecessor or parent attempts when applicable.

Raw untrusted payload retention is not required by the core and should be avoided by default.

### 2. Expected attempt

States that the host expects one operational attempt and defines the conditions required to reconcile it.

Minimum information:

- attempt identifier;
- command or intent digest;
- relevant deadline;
- expected outcome class;
- idempotency or uniqueness key;
- application-defined policy reference, if any.

### 3. Authority decision reference

Links the attempt to an AgentEnvelope verification result without changing its meaning.

It should preserve:

- the exact Action Envelope or record digest;
- the signed command digest;
- verifier identity;
- decision and reason code;
- evaluation time;
- any hosted or offline verification reference.

An authority decision is not an execution outcome.

### 4. Reservation

The host can report acquiring, releasing or consuming an operational reservation. These events represent the host's statement about the corresponding attempt or use allowance.

The host owns:

- single-consumer admission;
- duplicate and concurrent-attempt detection;
- durable use consumption;
- restart-safe ownership;
- explicit expiry, release or reconciliation rules.

The recorder persists the resulting events so the host can correlate the operation with its own reservation history.

### 5. Execution transition

Records whether the host crossed the side-effect boundary.

At minimum, the lifecycle must distinguish:

- not started;
- starting or dispatched;
- started;
- completed;
- failed;
- outcome unknown.

After dispatch, a missing `started` record can still leave the effect uncertain. A retry requires positive evidence that execution never began or reconciliation under explicit host policy. Recovering an evidence receipt is a separate operation from retrying the effect.

### 6. Outcome

Records an executor or observer's statement about what happened.

An outcome should include:

- attempt identifier;
- command digest;
- reporter identity and role;
- outcome class;
- observation time;
- optional evidence digests or references;
- signature or AgentEnvelope-verifiable provenance.

Outcome classes should be generic, for example `succeeded`, `failed`, `denied`, `not_started` and `unknown`. Applications can attach versioned domain details without adding them to the generic SDK.

### 7. Expected observation

Declares that an observation, heartbeat, receipt or other report is expected by a deadline.

This makes a later absence assessable. A non-event has no payload or signature of its own, so the assurance claim must be precise:

> The designated observer did not receive the declared observation by the declared deadline.

It must not claim that the event did not occur anywhere.

### 8. Reconciliation finding

Compares expected and observed lifecycle records and produces findings such as:

- `MISSING`: a declared outcome or observation did not arrive by its deadline;
- `DUPLICATED`: more than one incompatible attempt or outcome exists;
- `UNCERTAIN`: execution may have started but no conclusive result is available;
- `ORPHANED`: execution evidence exists without a matching expected and admitted attempt;
- `CONFLICTING`: authoritative reporters disagree;
- `LATE`: a required record arrived after its reconciliation deadline;
- `RECONCILED`: later evidence resolved an earlier finding.

Findings are assurance evidence, not AgentEnvelope authority decisions.

## Using AgentEnvelope for provenance

The Assurance SDK should compose with `agent-envelope-sdk` rather than inventing a second identity or signing system.

Trusted host components use a dedicated reporting seed with AgentEnvelope's signing primitive. The alpha signs a distinct versioned event type and verifies the signature against the expected reporter address and chain. Example event names include:

- `assurance.attempt.observe`;
- `assurance.expectation.record`;
- `assurance.admission.record`;
- `assurance.execution.start`;
- `assurance.outcome.record`;
- `assurance.finding.issue`;
- `assurance.finding.reconcile`.

The host provisions and trusts reporting keys per boundary. It keeps reporting seeds separate from its operational keys and configures the verifier with independently trusted reporter addresses.

For an invalid or malicious request, the boundary signs a statement equivalent to:

> I observed an input with this digest at this boundary and AgentEnvelope verification produced this result.

The attacker's asserted identity, operation and resources remain untrusted data.

Hosted AgentEnvelope services are optional. The same provenance model must work with sovereign offline derivation and verification.

## Portable integration model

The core must not depend on a particular transport, runtime, database or application framework.

Adapters should translate different environments into the same lifecycle records. Likely adapters include:

- HTTP/API middleware;
- MCP tool-call wrappers;
- queues and event consumers;
- agent and tool runtimes;
- scheduled jobs;
- telemetry and heartbeat monitors;
- local processes and command handlers;
- device and industrial controllers;
- human approval workflows.

Replaceable ports should cover:

- durable record storage;
- exclusive journal writer locking;
- clocks and deadline scheduling;
- identifier generation;
- AgentEnvelope verification and signing;
- evidence storage;
- references to application policy decisions;
- external history or evidence providers;
- publication and witnessing.

The SDK should define contracts and deterministic state transitions. It should not require one database, cloud, portal or process topology.

## Cross-attempt assurance

Some harm is visible only across multiple individually authorised commands. For example, eight valid one-hour defrost commands may collectively create an unsafe condition even though each command is independently in scope.

The core should preserve queryable, tamper-evident attempt history and support application-supplied evaluators over that history. It should not embed generic risk scores or domain rules.

This separation allows applications to define rules such as:

- no more than two equivalent operations per day;
- require an observation between two state-changing commands;
- halt when the preceding attempt is uncertain;
- escalate an unusual credential history for review.

The resulting assessment is an assurance decision. It does not revoke or invalidate otherwise valid AgentEnvelope authority.

## External evidence

Assurance retains and reconciles the expected set against received evidence. The executor or designated observer authors the outcome. A registry such as MIR can establish that the corresponding signed receipt was included at a particular checkpoint, and can supply separately scoped cross-boundary history. An independent witness such as Sebbi can attest to an Assurance chain checkpoint. The host retains the records needed to open those commitments and can give an independent archive a scoped evidence pack under its retention policy.

Each evidence type carries its source, time, digest and verification status. A registry lookup, an ingest acknowledgement and a verified inclusion proof are distinct results. A missing outcome at the boundary and a missing expected registry inclusion are distinct findings. Read the [evidence-pack contract draft](evidence-pack-contract.md) for the verification rules and provider boundaries.

## Explicit non-goals

The Assurance SDK must not:

- hold or derive a customer's AgentEnvelope vault root as a platform service;
- mint, alter, broaden or revoke AgentEnvelope authority;
- replace AgentEnvelope verification;
- treat an unverified caller's claims as trusted facts;
- execute physical or digital side effects;
- contain factory, refrigeration, payment or other domain assumptions;
- become a general intrusion-detection product;
- require AI;
- require the AgentEnvelope hosted backend or portal;
- require MIR or any other evidence provider;
- claim absolute knowledge of events outside its instrumented boundaries;
- claim that a missing event never occurred anywhere;
- promise exactly-once physical effects from database state alone.

## Security and truthfulness requirements

1. **Instrumented-boundary honesty**
   
   The SDK can report only attempts and observations presented to an integrated boundary. It must never imply visibility into traffic blocked or diverted elsewhere.

2. **Bounded hostile input**
   
   Pre-verification recording must cap sizes, canonicalise safely, hash before retention where appropriate and avoid placing attacker-controlled text into trusted labels.

3. **Host execution and reporting**
   
   The host owns execution policy and any pre-dispatch checks. The recorder returns storage errors so the host can apply its configured reporting policy.

4. **Atomic journal updates**
   
   Concurrent reporters using the same journal serialize appends or use a store that atomically updates the head and signed records.

5. **Uncertain-outcome barrier**
   
   The host handles retries and recovery. Reporter events distinguish a confirmed outcome, a confirmed lack of dispatch, and an unknown outcome.

6. **Independent state semantics**
   
   Authority validity, operational assurance and execution outcome must remain separate fields. One must never be inferred from another.

7. **Evidence provenance**
   
   Every trusted assertion must identify its reporter, signature or verification basis, time and schema version.

8. **Privacy by default**
   
   Prefer digests and bounded metadata. Raw payloads and domain evidence should remain under application-controlled retention policy.

9. **Checkpoint custody**

   Keep a hash chain per instrumented boundary from Phase 1. A required witness profile verifies and retains a receipt for a checkpoint covering the declared expectation before dispatch. Independent checkpoints make changes to the committed prefix detectable. A verifier needs the underlying records or a proof to inspect the covered data, and can only assess completeness against a retained expected set.

## First release scope

The recorder alpha includes a versioned event schema, AgentEnvelope signature creation and verification, a persistent storage interface with a Storage-like adapter, and per-boundary checkpoint verification. The first end-to-end example captures the cold-chain request that stops before hosted verification.

The host keeps control of admission, use reservation, retry barriers and execution recovery. Later releases can add expected-record tracking, reconciliation and external evidence adapters.

## Proposed implementation phases

### Phase 0: contract and threat model

- Fix terminology and state transitions.
- Define canonical record schemas and versioning.
- Define trust levels for unverified input, boundary assertions, AgentEnvelope decisions and outcome evidence.
- Define crash points and restart behaviour.
- Define storage atomicity requirements.
- Document what can and cannot be concluded from each record.

### Phase 1: event recorder

- Sign and correlate bounded host events with AgentEnvelope.
- Add deterministic record hashing, per-boundary chains and checkpoint verification.
- Persist the records and chain head atomically through the store interface.
- Verify the persisted chain and reporter signatures on reload.
- Exercise a locally rejected request and its reported outcome in cold-chain.

### Phase 2: host adapters

- Implement a generic function/tool wrapper.
- Implement an MCP adapter.
- Implement an HTTP middleware adapter if justified by a real integration.
- Keep storage and signing behind replaceable interfaces.
- Test optional host-managed witness requirements with a controlled witness implementation before connecting external services.

### Phase 3: expected observations

- Add schedules, deadlines and grace periods.
- Add received, late, duplicated and missed-observation records.
- Model observer health and observer outage separately from a missing application event.

### Phase 4: history and external evidence

- Add application-supplied cross-attempt evaluators.
- Add provider-neutral external evidence interfaces.
- Review the evidence-pack draft with MIR and witness operators before implementing the live adapters.
- Use MIR for verifiable receipt inclusion and cross-boundary history. Use independent witnesses for checkpoint anchoring and document each deployment's retention policy.
- Preserve the difference between authority, assurance and final host admission.

## Factory validation

The Factory is a useful execution-attempt test bed because it has commands, independent roles and visible effects.

It should validate:

- malformed and unknown-signer attempts are observed before verification;
- expired, out-of-scope and invalid-signature commands are recorded as rejected attempts;
- one valid command receives one durable reservation;
- duplicate and concurrent submissions do not execute twice;
- the executed command is bound to the verified digest;
- a crash before execution is distinguishable from a crash after execution may have started;
- an uncertain outcome blocks blind retry;
- a separately signed outcome closes the attempt;
- restart recovery does not repeat a completed action;
- orphaned or conflicting outcome records produce findings.

No Factory operation names or robot semantics belong in the core package.

## Cold-chain validation

Cold-chain is a useful observation and cumulative-behaviour test bed.

It should validate:

- invalid attack attempts are retained as observed rejections even when AgentEnvelope cannot verify them;
- expected temperature readings are declared with cadence, deadline and observer identity;
- missing, late and duplicate readings produce distinct findings;
- an observer outage is not misreported as proof that a sensor event did not occur;
- engineer dispatch, arrival, repair and departure can be correlated as one recovery lifecycle;
- an authorised recovery action receives a conclusive outcome;
- repeated individually authorised defrost commands are available to an application-supplied history rule;
- uncertain recovery execution blocks unsafe automatic retry.

No temperature thresholds, engineer workflow or refrigeration policy belongs in the core package.

## Initial success criteria

The first release demonstrates the cold-chain rejection lifecycle using a recorder that accepts host-defined events. Subsequent Factory and cold-chain tests can verify which questions the records and expected set can answer:

- What attempt was observed?
- What was expected?
- What authority decision was linked to it?
- Was a unique operational reservation acquired?
- Did execution begin?
- What outcome was reported, by whom and with what evidence?
- Is any required record missing, duplicated, conflicting or uncertain?
- Is retry currently safe according to the host's explicit policy?

The concise architectural statement is:

> AgentEnvelope verifies scoped authority and provides the legitimacy mechanism. Assurance records and reconciles the attempt lifecycle. The host enforces admission and performs the effect.
