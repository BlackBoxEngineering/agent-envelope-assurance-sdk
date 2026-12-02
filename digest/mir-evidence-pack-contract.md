# Evidence-Pack Contract v0.1 (review draft)
## MIR witnessing adapter <-> AgentEnvelope Assurance SDK

Initial draft by Richard Whitney / MIR, 2026-11-27. Amended on the AgentEnvelope side on 2026-12-01 for joint review with Richard and Justin Dobson. Design work: this is not an implemented wire format or an agreed release specification. Provider proof schemas and conformance fixtures remain outstanding.

The [provider-neutral contract](evidence-pack-contract.md) defines the wider Assurance boundary. This document proposes the MIR integration profile. `mir.evpack.v1` remains a proposed identifier; encoding, proof schemas and conformance fixtures must be agreed before freezing it. Sections 9 and 10 define acceptance examples and outstanding integration requirements.

## 0. Purpose

An evidence pack lets a reviewer verify identified reporters' statements, the commitments that bind them, and supplied inclusion, witness and anchor evidence. Physical outcomes remain reports from executors or observers. A reconciliation finding is reproducible only within its declared scope and from sufficient disclosed inputs.

Inclusion must never promote a reported effect into an independently established physical fact. Verification depends on explicit trust material, supported cryptographic schemes and retained evidence.

## 1. Responsibilities

| Component | Responsibility |
|---|---|
| AgentEnvelope verifier and required legitimacy evaluator | Check signed authority and current admissibility for a bound action. An envelope identifier alone is a reference, not evidence that these checks passed. |
| Host application | Declare expectations, instrument the boundary, enforce admission and execution policy, and retain operational state and evidence. |
| Executor or designated observer | Report outcomes under its configured reporting identity. Observation quality and independence depend on deployment. |
| Assurance SDK | Record host-supplied events with signed provenance and linked journal entries. Proposed reconciliation compares declared expectations with evidence under a versioned policy. |
| MIR | Supply registry inclusion evidence and associated history, and artifacts or references for external witnessing and anchoring. It does not author host outcome statements or make execution decisions. |
| Independent witness, including Sebbi where configured | Attest to a specified commitment under a defined profile. Custody covers only artifacts actually retained; retaining a tip does not imply custody of the underlying journal. |

Registry operations stay with MIR. The adapter collects evidence and the verifier checks it locally. A successful API response is not proof verification.

The Assurance core remains usable without MIR, a witness or a blockchain. A host may require external evidence under its policy. Direct witnessing of an Assurance checkpoint and external witnessing of a MIR checkpoint have different targets and must be identified separately.

## 2. Asserted statements and verified properties

Keep ASSERTED versus PROVEN at the level of a specific claim. Do not give an entire compound field a blanket truth label. The producer supplies statements and artifacts; the verifier determines which properties those artifacts establish.

| Claim or property | Meaning after the required checks |
|---|---|
| Reported outcome, identity description or event time | An assertion by its author. Inclusion does not establish its real-world truth. |
| Signature validity | The signed bytes verify under a specified key and scheme. Attribution to a trusted reporter requires an independently configured key binding. |
| Digest or chain binding | Disclosed bytes match a digest, or entries form the specified chain. This alone does not establish that others received the same history. |
| Registry inclusion | The exact bound leaf belongs to a particular root under the verified leaf/path rules. Root authenticity and external anchoring are separate checks. |
| Witness evidence | The specified witness attested to the exact target under the checked profile and trust binding. Its clock supplies a distinct source of time evidence. |
| External anchor | A verified proof links the target to an identified external chain position under the applicable confirmation or finality policy. |
| Derived result | The result follows from disclosed inputs and an identified algorithm. This does not certify the reports' physical truth or completeness. |

Provider labels such as `announced`, `pending` or `upgraded` are reported state, not verifier conclusions. Distinguish verified, invalid, unavailable and unsupported evidence. Missing optional evidence does not invalidate a valid local journal; unmet required evidence prevents the corresponding policy from passing.

Separate event time, receipt time, seal time, witness time and anchor evidence. Reporter/registry timestamps remain assertions unless a selected proof authenticates them. An anchor establishes a bound under its own time model, not an exact physical event time. A later anchor cannot retrospectively establish pre-dispatch witnessing.

## 3. Reconciliation and MISSING

An expectation names the expected item, matching criteria, responsible boundary or observer, deadline and applicable policy. A finding names the expected set, evidence available by a declared cutoff, and that evidence's coverage.

Local arrival and registry inclusion are separate dimensions:

| Situation | Permitted conclusion |
|---|---|
| A matching report arrived at the designated boundary by its deadline | The local expectation is satisfied under its matching policy; physical content remains asserted. |
| The boundary reports no matching arrival by the deadline | A scoped local MISSING finding may be recorded. Its provenance and disclosed inputs can be checked; it does not establish that no event occurred elsewhere. |
| The exact receipt has a valid inclusion proof under the required registry checkpoint | Inclusion is verified for that receipt and checkpoint. |
| A receipt arrived locally but its proof is pending, unavailable or invalid | Preserve local arrival. Registry inclusion is unresolved or its supplied evidence is invalid; the local report is not missing. |
| Registry evidence covers only part of the required set | Registry absence remains unresolved. Inclusion proofs for other items do not establish this item's absence. |
| MIR supplies positive inclusion proofs plus its event-type coverage declaration | Verify the supplied inclusions. Carry coverage as a registry assertion; this combination does not establish absence of other items. |

The MIR profile supplies positive inclusion proofs and an asserted coverage declaration; it does not supply or plan a mathematical non-inclusion proof. Coverage describes the event types the declaring party undertakes to submit, not the host's fine-grained expected set or a complete inventory of registry entries. Any export completeness claim remains a registry assertion. Authentication of such a declaration, where supplied, does not establish that nothing was withheld.

The host owns the expected set and local arrival evidence. Subtracting expectations matched by verified inclusions from that expected set produces items whose inclusion has not been verified at the cutoff. It must not silently become either local MISSING or proven registry absence. A report can have arrived locally, and even be included in MIR, while its proof is unavailable to the verifier. Retain the declared matching rules, cutoff, proof-collection scope and unresolved items alongside the result.

Coverage declarations remain ASSERTED; signature verification does not promote their content to VERIFIED: declaration authenticity, completeness and independent witnessing are different claims. The route, declaration author, exact schema and signature coverage require conformance fixtures. This MIR profile does not support cryptographic registry-absence verification.

Set commitments require the underlying sets or sufficient disclosures for comparison. Preserve when and by whom an expectation was declared. If policy requires evidence that it preceded dispatch, independently retain or witness that commitment before dispatch; a later pack cannot establish this retroactively.

`MATCH`, `MISSING` and `EXTRA` are scoped comparison findings, not a complete execution lifecycle. Preserve late arrivals, duplicates, conflicting reports and uncertain execution where relevant. Later evidence produces a new finding with a new cutoff referencing the earlier finding, without rewriting the journal.

Assurance can reconcile locally without MIR. External evidence can strengthen a disclosed finding. A missing report or unresolved proof must never by itself authorize retrying the physical action.

## 4. Proposed pack contents

These tables specify meanings, not a finalized JSON schema. Use a versioned manifest binding every artifact by digest, type and role. Agree canonical encoding, digest domains, signature coverage, field types and size limits before implementation. Cross-check references so a valid proof for one receipt cannot be substituted for another.

### 4.1 Scope and authority references

| Field group | Required meaning and boundary |
|---|---|
| Pack identity and schemes | Pack ID, profile/version and explicit proof schemes. Unsupported mandatory schemes prevent verification of the corresponding claim. |
| Scope | Boundary/chain IDs, identified attempts or bounded incident window, evidence cutoff and reconciliation policy version. |
| Subject and actor | Opaque or hashed references with binding rules. Hashes do not establish identity or inherently hide predictable identifiers. |
| Authority and legitimacy references | Exact record/envelope and command digests, and available verifier/evaluator evidence. A bare ID does not establish permission. Rejected attempts may have no valid authority record. |

### 4.2 Reports and signatures

| Field group | Required meaning and boundary |
|---|---|
| Original signed record | Exact versioned event/receipt, signature and sufficient disclosed content. Preserve reports of rejected attempts as well as admitted actions. |
| Reporter identity | Address/key ID, scheme, boundary role and historical trust binding. A key supplied only by the pack is not automatically trusted. |
| Receipt digest | Canonicalization and digest algorithm identifying the signed record, including its signature where required. A command digest is distinct from an outcome-record digest. |
| Attempt binding | Correlation ID, boundary, command digest and related references needed to prevent substitution across attempts. |
| Reported content and time | Boundary-controlled kind, outcome/reason and observation time. Private content can remain with the host, provided disclosures suffice for the claim being verified. |

For existing Assurance records, retain the `EventRecord` and verify it against trusted `chainId` and `reporterAddress` values. The journal commits `contentHash(record)`, including its signature. The [receipt hash profile](receipt-hash-profile.md) implements direct binding under `agentenvelope.assurance.receipt.sha256.v1` and supplies a fixed host-side fixture. MIR receives this digest and scheme without the receipt body or an additional salted receipt commitment. The exact MIR leaf preimage and inclusion fixture remain outstanding.

### 4.3 Expectations, findings and local journal

| Field group | Required meaning and boundary |
|---|---|
| Expectations | Full bounded expected set initially, its commitment, declaration provenance, matching rules, deadlines and designated observers. Selective disclosure needs separate coverage guarantees. |
| Observed/arrived set | Original signed records or sufficient disclosures, selection criteria and observation coverage. A hash alone cannot reproduce a finding. |
| Finding | Author, expected/observed set digests, scope, cutoff, policy/algorithm version, result and unresolved inputs. Keep local lifecycle separate from provider status. |
| Registry coverage declaration | Original declaration and its author, event-type scope, applicable interval/cutoff if provided, provenance and any signature. Carry as ASSERTED. It is neither the expected set nor a complete registry inventory. Its exact MIR schema remains to be supplied. |
| Inclusion reconciliation | Expectations matched by verified inclusion evidence and expectations still unresolved at the cutoff, under explicit matching rules. Do not relabel the latter as proven registry absence. |
| Assurance chain evidence | Entries and records from genesis through the selected checkpoint initially, including any independently retained/witnessed checkpoint. A compact alternative needs equivalent, versioned guarantees. |

### 4.4 MIR inclusion and checkpoints

| Field group | Required meaning and boundary |
|---|---|
| Receipt-to-leaf binding | Exact schema, canonical preimage and record-digest field. Correlation alone is insufficient. |
| Leaf and Merkle path | Supported scheme, salt, disclosed leaf inputs, leaf hash and path ordering/index data required by that scheme. |
| Checkpoint | Complete hash inputs for its declared scheme and required chain evidence to an explicitly trusted or independently anchored position. |
| Export provenance | Receipt-specific leaf/path evidence is delivered inside an authenticated signed export under the proposed MIR profile. Retain exact signed bytes, signature scheme/signature and pinned key binding; verify which artifacts the signature covers. Export authentication does not establish completeness. |

The [MIR walk spec](https://mir.events/v1/transparency/walk/spec) publishes these ordered tip fields, joined with `:` and hashed as SHA-256 over UTF-8:

- `mir.chain.v1` and `mir.chain.v2`: `seq, rangeStart, rangeEnd, eventCount, merkleRoot, prevTip`.
- `mir.chain.v3`: the same fields followed by `evaluationCount, evaluationRoot`.

Apply the exact decimal, timestamp and hex encodings for the selected `chainScheme`. Reject unsupported rules. `sealedAt` is not in those preimages, so tip verification alone does not authenticate it. A self-consistent chain still needs a separately trusted commitment to establish agreement with externally retained history.

A disclosed salt enables recomputation but does not guarantee resistance to guessing low-entropy inputs once the salt is known. State privacy guarantees in terms of actual disclosure.

### 4.5 Independent witness evidence

Retain provider/profile version, target chain and exact tip, witness identity, original proof artifact, signature/inclusion material where applicable, and distinct submission/witness times. Verify under independently configured trust material. Do not describe a witness as co-signing a root unless its actual protocol does so.

MIR's [held tips endpoint](https://mir.events/v1/transparency/held/tips) reports peer tips held by MIR. It is not the independent witness's proof of a MIR tip. Its response also says those observations are not sealed into MIR's Merkle root. Obtain witness-origin evidence for the exact target. Public Contract and Sebbi are candidate sources. Each supported witness profile must define target binding, witness identity, clock semantics, retained bytes and verification method. The source must be independent of MIR; a provider assertion alone does not establish immutability or independent control.

For Sebbi's signed lane, use a separately scoped Ed25519 key. Justin's clarification and the [signed-lane spec](https://sebbi.pro/x/signed/spec) require UTF-8 with LF separators and no trailing newline:

    aileash-signed-v1
    <exact lowercase enrolled chain name>
    <tip: 64 lowercase hex characters, without 0x>
    <ts: integer Unix seconds>

The timestamp must be within 900 seconds behind and 120 seconds ahead of the provider clock, and strictly greater than the last accepted timestamp for that name. Serialize submissions per name. Check existing evidence after uncertain acceptance before retrying; duplicate signatures are refused. Re-sign stale submissions with a fresh acceptable timestamp, preserving the target checkpoint and original events. Do not manufacture increasingly future timestamps to bypass throughput limits.

Bind the lowercase provider alias explicitly to the local chain ID; do not lowercase an already signed Assurance chain ID. Publisher timestamp, witness receipt time and later anchor time are distinct. The publisher's signed submission is not itself a witness attestation: agree the returned evidence's verification profile with Justin. Witness receipt sequence is distinct from journal height.

### 4.6 External anchors

Use an extensible collection of anchors. Each identifies proof type/version, network, exact target and byte encoding, proof artifact, chain position and verification policy. Host policy states whether anchoring is optional, one approved anchor suffices, or multiple specified anchors are required.

MIR currently exposes an OpenTimestamps/Bitcoin path. Retain the detached proof and verify its target binding under a defined confirmation policy and trusted Bitcoin chain data. Calendar acceptance, pending proofs and reported `upgraded` status differ from successful verification. The MIR walk spec currently lists `pending | upgraded | failed`; the former draft's `bitcoin` token must not be assumed to be the API contract.

Ethereum remains an option for joint design, not an implemented capability. Its profile must specify chain ID, commitment placement/encoding, transaction/receipt or state proof as appropriate, block identity and finality verification. Different anchor types may bind the same commitment without changing the Assurance journal. Neither type authenticates a physical outcome or an unbound event timestamp.

### 4.7 Registry standing

Standing is optional registry history. Recomputing a tier requires algorithm/version, evaluation time, subject binding and sufficient covered historical inputs or an agreed proof of the required aggregates. An incident-window export may be insufficient.

Without those inputs, carry the tier as MIR's authenticated assertion if its signature verifies, not independently recomputed standing. Claim status remains a reported classification. Standing and absence of history do not themselves grant authority or establish safety; the host owns policy.

### 4.8 Member narrative

MIR's narrative commitment remains planned and is not required initially. Before adoption, specify commitment encoding, salt requirements, disclosure rules and scheme compatibility. Raw narrative stays with its chosen custodian. Adding hashed fields requires version rules and conformance fixtures; a commitment does not establish narrative truth.

## 5. Collection and submission

Separate ingestion, proof collection and pack assembly. A read-only collector cannot cause a new receipt to be included by fetching a checkpoint. Specify who submits which commitment, deduplication, resulting-event lookup and proof retrieval after sealing. These MIR interfaces remain to be confirmed.

| Interface or artifact | Use or outstanding requirement |
|---|---|
| `/v1/transparency/checkpoints/:seq` | Checkpoint metadata. The response checked on 2026-12-01 did not include a receipt-specific leaf/path. |
| MIR receipt proof/export interface | Per-receipt leaf/path evidence is collected through an authenticated signed export. The MIR profile does not provide anonymous per-receipt lookup. Exact route, authorization, record selection, binding, schema and signature coverage remain outstanding. Internal `checkpointCrypto` machinery is not a public adapter interface. |
| `/v1/transparency/checkpoints/:seq/proof` | Anchor artifact where available. Missing/pending artifacts do not establish anchoring. |
| `/v1/transparency/tip`, checkpoint pagination and `/walk/spec` | Collect chain metadata and apply supported rules. A fetched head is not automatically an independent trust anchor. |
| Witness-origin proof interface | Agree lane, exact-target lookup, proof format and trust binding with Justin/Richard. MIR's held-peer list cannot replace it. |
| `/v1/transparency/export/key` | Key discovery. Pin independently and define historical rotation; do not automatically trust a key supplied with an export. |

Keep raw reports and operational data with the host unless explicitly permitted by disclosure policy. Retain actual artifacts required for verification. URLs support retrieval but do not replace evidence.

## 6. Verification of a retained pack

Offline verification operates on retained artifacts plus configured trust material. Network retrieval and proof upgrades belong to collection. A run requiring fresh external state must identify that dependency.

1. Validate schemas, limits, manifest digests and references. Reject ambiguous signed/hashed encodings.
2. Verify reporter signatures under configured historical key bindings and check boundary/attempt/command bindings.
3. Verify the Assurance journal, selected checkpoint and any independently retained checkpoint constraint.
4. Verify export signatures where used; recompute the receipt-to-leaf binding and path to the MIR root.
5. Recompute checkpoints by their declared schemes and verify chain linkage to the required trusted or independently evidenced position.
6. Verify witness artifacts for the exact target, distinguishing publisher signatures from witness evidence.
7. Verify anchors under network-specific rules and the host's policy. Retain necessary chain verification material or state the external dependency.
8. Recompute reconciliation only with sufficient expectations, observations and coverage under the declared policy/cutoff. Report unresolved inputs separately from MISSING.
9. Recompute standing only with sufficient history and a supported algorithm; verify narrative disclosures only under supported commitment rules.

Return individual claim results and an explicit policy assessment. Do not collapse a valid local signature, unavailable inclusion proof and pending anchor into an unexplained single flag. Missing or unsupported evidence never silently passes a required check.

## 7. Limits of the evidence

Observations, identities, reported times and narratives retain their authorship and limits. Reconciliation and standing can be recomputed without certifying the inputs as complete accounts of the world.

Inclusion does not establish execution. Missing outcomes do not establish non-execution. Later witnessing does not establish pre-execution availability. Unobserved/unrecorded events remain outside the commitment unless an independently retained expectation makes their absence assessable within a defined scope.

## 8. Compatibility and operational boundaries

1. Keep the core and general pack model provider-neutral; this MIR profile does not make MIR or Bitcoin mandatory locally.
2. The host controls admission, reservations, execution and recovery. Findings and history are policy inputs.
3. Separate reporting, inclusion, witnessing and anchoring, including their authors, keys and clocks.
4. Support explicit versions and exact hash/signature rules. A numeric version range alone does not establish compatibility.
5. Define absent-versus-null semantics per scheme. Current Assurance records require exact fields and explicit nulls; MIR null-parity rules cannot silently change their encoding.
6. Evidence recovery/submission retry must not replay the physical effect. Preserve uncertain outcomes and prior findings.
7. A pre-execution witness requirement must be verified and retained before dispatch. Later hourly registry sealing cannot establish it retroactively.

## 9. Cold-chain acceptance examples

Use the simulator's signed eight-hour defrost request under one-hour authority first. The host reports `attempt.observed`, `attempt.rejected` and `execution.not_started` under one correlation ID. Assurance signs these reports. Verified MIR inclusion binds those exact records; it does not independently establish the equipment's physical state.

Retain a pack and verify its records, local chain, registry bindings and configured external proofs. Verify again with MIR unavailable to exercise retained evidence. Later anchoring must not change event timestamps.

For a separate expectation case, declare observation X due at 09:15, omit its local arrival and reconcile at an explicit cutoff. Record scoped local MISSING. Positive inclusion proofs and asserted event-type coverage do not prove registry absence. Also exercise a report that arrived locally but whose inclusion proof is unavailable: preserve arrival and report inclusion as unresolved. A later arrival creates a late/reconciliation event and new finding, not a rewritten history.

For an illustrative recovery timeline, record the 09:14 excursion and 09:21 recovery separately. Sealing, witness observations and confirmed anchoring occur at their actual later times. A statement describing 09:21 recovery cannot honestly be a contemporaneous 09:14 observation.

## 10. Decisions and provider questions

These are AgentEnvelope-side proposals for agreement:

| Decision | Starting point |
|---|---|
| Reporter keys | Dedicated host-controlled keys, distinct from operational and Ed25519 witness-submission keys. The alpha uses one reporter key per chain. Define historical trust and rotation before adding rotation support. |
| Expected sets | Full bounded disclosures with commitments and provenance initially; selective-disclosure coverage separately. |
| Granularity | Bounded incident windows containing named attempts; a single-attempt pack is a special case. |
| Schemes | Provider-neutral outer semantics, explicit MIR profile and independently versioned proof schemes, accepted through known versions and fixtures. |
| Anchors | Optional typed evidence with host-selected requirements. Preserve Bitcoin/OpenTimestamps support as the existing provider path; design Ethereum verification separately. |

Before implementing the MIR adapter, the following artifacts and details remain outstanding:

1. Exact MIR leaf preimage binding the [defined receipt digest](receipt-hash-profile.md), submission/lookup/proof interfaces, authorization and deduplication.
2. Event-type coverage declaration route/schema, declaring identity, scope, validity interval and any signature. Preserve unresolved inclusion findings separately from local MISSING; mathematical non-inclusion proofs are outside this profile.
3. Authenticated signed-export route/format, historical key bindings, signature coverage and a valid anonymized fixture mapping one original signed receipt through its digest, leaf and path to a checkpoint, with reproducible verification steps.
4. Witness-origin proof route/format for MIR checkpoints, separately from direct Assurance witnessing; define the selected witness provider profile.
5. Exact anchor target bytes, status schema and a completed OpenTimestamps fixture with verification instructions; whether Ethereum support is desired.
6. Standing algorithm, subject semantics (`partnerTierAtEvent` versus actor tier), history and export coverage.

## 11. Implementation status and review evidence

The Assurance alpha implements signed events, host-backed persistent journals, chain entries and checkpoint verification. Expected-set reconciliation, this pack format, MIR proof verification, a Sebbi adapter and Ethereum anchoring are not implemented.

Read-only checks on 2026-12-01 covered MIR's walk spec, checkpoint metadata and held-peer response. Checkpoints 6490 and 6491 recomputed under `mir.chain.v3`; 6490 had a nonzero evaluation count. This establishes sampled hash calculations, not receipt inclusion, witness-proof validity, Bitcoin confirmation or export completeness.

The bindings and proof formats in section 10 require retained conformance artifacts before becoming adapter guarantees. Narrative commitments remain planned.
