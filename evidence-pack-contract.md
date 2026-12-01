# Evidence-Pack Contract v0.1 (first cut)
## MIR witnessing adapter <-> AgentEnvelope Assurance SDK

Drafted 2026-11-27 (Phoenix), for Matthew McPhillips. Design work, not a build. Pre-validation, mine to revise with you.

Scheme tag proposed: `mir.evpack.v1`.

---

## 0. One line

An evidence pack is a portable, offline-verifiable bundle that lets a third party -- an insurer, counsel, a regulator, a counterparty -- check what an agent did, without trusting either of us. This contract fixes, field by field, what each entry may **assert** (a sealed claim) versus what it can only **prove was included** (a mathematical fact about the record). The rule the whole thing serves, and your rule first: the pack never claims more than the registry runs.

---

## 1. The three layers, and who owns what

- **AgentEnvelope** -- proves permission, before the act. Out of this contract's scope except as a referenced input (an envelope id the pack can carry but does not re-derive).
- **Assurance SDK (yours)** -- owns the attempt lifecycle and reconciliation: the expected-set, the arrived-set, and the MATCH / MISSING / EXTRA verdict. It observes effects and signs outcomes.
- **MIR, the registry (mine)** -- owns inclusion, witnessing, external anchoring, and standing over time. It proves a signed receipt made it into a committed set, witnesses its own chain independently, anchors that chain outside itself, and carries the actor's standing. It never authors a receipt and never custodies your logs.

The adapter calls the registry; the registry's logic stays registry-side. The evidence pack is the wire format between your layer and mine.

---

## 2. The governing distinction: ASSERTED vs PROVEN

Every field in the pack carries exactly one **truth type** and declares it inline. There are two, and one has two forms.

**ASSERTED** -- a claim made by a party (the operator, the executor, your assurance layer, the member). The registry *seals* it: it binds the exact bytes to a timestamp and a committed set, so the claim becomes tamper-evident and cannot be backdated. The registry does **not** vouch for the claim's truth.
- Guarantee: *this exact statement existed at time T and has not changed since.*
- Non-guarantee: *this statement is true.*

**PROVEN** -- a fact about the record itself, checkable by anyone against public tips with no trust in the registry or the operator. Two forms:
- **Inclusion / witness / anchor** -- Merkle inclusion in a committed root, an independent witness co-signing that root, an external timestamp anchoring it. Pure math and third-party attestation.
- **Derived** -- the registry's deterministic computation over the included events (standing / tier, from event count + history age). Reproducible from the record by anyone. It is evidence of what happened over time, never a judgment that the entity is trustworthy.

**The hard rule: the registry never promotes an ASSERTED field into a PROVEN one.** An observed effect, a reconciliation verdict, a description, an identity -- these stay assertions no matter how perfectly they are sealed. Sealing proves *when it was said and that it is unchanged*, never *that it is so*.

---

## 3. The MISSING problem -- why neither layer finds the omission alone

This is the part the whole collaboration turns on, so the pack represents it explicitly.

- Your assurance layer **declares what was expected** (the expected-set for an attempt, a session, a window).
- The registry **proves what was included, and when** (an inclusion proof per receipt, bound to a checkpoint time).
- A **MISSING** finding is: *expected by assurance* AND *no inclusion proof in the registry*.

Why neither side can author it alone:
- The **registry alone cannot declare MISSING.** It does not hold your expected-set, and absence of a record is not evidence that an action happened and went unrecorded. (Absence of history is never, by itself, a finding -- the same neutrality rule the registry sells.)
- The **assurance layer alone cannot make the negative durable.** Its attempt log is a single instrumented boundary; "we have no record" from the party being questioned is the exact evidence an outsider discounts.

So **MISSING is your verdict, resolved against my inclusion proofs.** The pack must carry both halves and label them: the expected-set (ASSERTED, yours), the inclusion proofs for what did land (PROVEN, mine), and the verdict computed from the gap (ASSERTED-derived, yours). Neither of us finds the omission alone, and the pack shows exactly that.

---

## 4. The pack (fields)

Grouped by source layer. Each field names its truth type, what the registry guarantees, and -- just as load-bearing -- what it does not.

### 4.1 Envelope / meta
| Field | Source | Truth type | Registry guarantees | Registry does NOT |
|---|---|---|---|---|
| `pack.scheme` | contract | meta | `mir.evpack.v1`; unknown schemes rejected | -- |
| `pack.subject` | operator | ASSERTED | the hashed subject ref was the one recorded at T | that the hash maps to a real-world entity (identity integrity is the operator's) |
| `pack.actorType` | operator | ASSERTED | the declared actor type was recorded at T | the classification is correct |
| `pack.envelopeId` | AgentEnvelope | ASSERTED (ref) | this envelope id was carried alongside the receipt | that permission was validly granted (that is AgentEnvelope's proof, not mine) |

### 4.2 Action / receipt (executor, via your SDK)
| Field | Source | Truth type | Registry guarantees | Registry does NOT |
|---|---|---|---|---|
| `receipt.payloadHash` | executor | ASSERTED + PROVEN-inclusion | these exact receipt bytes were committed at T | that the described effect actually occurred |
| `receipt.signature` | executor | ASSERTED | the executor signed these bytes | that the signer is who they claim (key custody is the executor's) |
| `receipt.observedEffect` | executor | ASSERTED | the effect-description existed and is unchanged | that the world matched the description |

### 4.3 Attempt lifecycle / reconciliation (your assurance layer)
| Field | Source | Truth type | Registry guarantees | Registry does NOT |
|---|---|---|---|---|
| `attempt.expectedSetCommitment` | assurance | ASSERTED | this expected-set existed at T | that the set was complete or correct |
| `attempt.arrivedSetCommitment` | assurance | ASSERTED | this arrived-set existed at T | -- |
| `attempt.verdict` (`MATCH`/`MISSING`/`EXTRA`) | assurance | ASSERTED-derived | the verdict was recorded at T | that the verdict is correct -- it is resolved against my inclusion proofs (sec. 3) |

### 4.4 Inclusion (registry)
| Field | Source | Truth type | Registry guarantees | Registry does NOT |
|---|---|---|---|---|
| `inclusion.leafScheme` | registry | PROVEN | which leaf rule recomputes the leaf (`mir.leaf.v2`/`v3`) | -- |
| `inclusion.leafSalt` | registry | PROVEN | the per-leaf salt, so the leaf recomputes but the tuple stays unbrute-forceable | -- |
| `inclusion.merklePath` | registry | PROVEN | the leaf is in committed `merkleRoot` R | anything about content truth |
| `checkpoint` (`seq`,`tip`,`prevTip`,`merkleRoot`,`rangeStart/End`,`sealedAt`) | registry | PROVEN | R was sealed into checkpoint `seq` at `sealedAt`, chained from `prevTip` | -- |

### 4.5 Witness (registry)
| Field | Source | Truth type | Registry guarantees | Registry does NOT |
|---|---|---|---|---|
| `witness.*` (witnessView: peer chain id, held tip, peer_ts) | independent witness | PROVEN | an independent witness recorded this `tip` at `peer_ts` | -- |

### 4.6 External anchor (registry)
| Field | Source | Truth type | Registry guarantees | Registry does NOT |
|---|---|---|---|---|
| `anchor.ots` (`status`,`anchoredAt`,`upgradedAt`,`proofUrl`) | OpenTimestamps / Bitcoin | PROVEN | `tip` was externally time-anchored; once `status: bitcoin`, it cannot be backdated past the attestation | -- |

### 4.7 Standing (registry)
| Field | Source | Truth type | Registry guarantees | Registry does NOT |
|---|---|---|---|---|
| `standing.tierAtEvent` | registry | PROVEN-derived | the deterministic tier at T, reproducible from count + age | that the actor "is trustworthy" -- it is what they did, not what they are |
| `standing.claimStatus` (`clean`/`flagged`/`elevated`) | registry | ASSERTED | the claim status recorded at T | what the claim means (recorded, never judged; never affects tier) |

### 4.8 Member narrative -- PLANNED, not shipped
| Field | Source | Truth type | Registry guarantees | Registry does NOT |
|---|---|---|---|---|
| `description.commitment` = `SHA-256(salt \|\| D)` | member | ASSERTED | **[PLANNED -- design D8, not yet built]** the member's sealed narrative existed at T; member reveals `(D,salt)` offline | ever hold or read `D`; ever vouch for it |

---

## 5. How the adapter assembles a pack (all live endpoints)

The adapter is a thin reader. For a receipt your SDK hands it, it pulls:

1. The committed **leaf + inclusion path** and its **checkpoint** -- `GET /v1/transparency/checkpoints/:seq` and the inclusion machinery in `checkpointCrypto` (`leafScheme`, `leafSalt`, `merklePath`, `merkleRoot`).
2. The **external anchor** -- `otsStatus` / `proofUrl` on the checkpoint; the `.ots` file at `GET /v1/transparency/checkpoints/:seq/proof`.
3. The **witness** co-record -- `GET /v1/transparency/held/tips` (the witness's own copy of the tip).
4. The **chain tip** to bound it all -- `GET /v1/transparency/tip` (`seq`,`tip`,`merkleRoot`,`sealedAt`,`ots`,`witness`).
5. The **standing** at T -- `partnerTierAtEvent` and `claimStatus` carried on the event.
6. The **pinnable signing key** -- `GET /v1/transparency/export/key`, so the pack's provenance is checkable against a key the verifier pinned out of band.

Your SDK supplies 4.1-4.3 (envelope ref, receipt, reconciliation). The adapter never authors those; it carries them, and seals a commitment to them.

---

## 6. Offline verification (no trust in MIR or the operator)

A verifier holding only the pack plus public tips runs:

1. **Recompute the leaf** from `leafScheme` + `leafSalt` + the sealed core fields; confirm it equals the committed leaf.
2. **Walk `merklePath`** to `checkpoint.merkleRoot`.
3. **Confirm the checkpoint is on the public chain** -- fetch `GET /v1/transparency/tip` and page `GET /v1/transparency/checkpoints?beforeSeq=` back to `checkpoint.seq`; confirm `tip`/`prevTip` chain through it. (The walk is self-describing at `GET /v1/transparency/walk/spec`.)
4. **Verify the witness** -- confirm the independent witness holds the same `tip` at `GET /v1/transparency/held/tips`.
5. **Verify the external anchor** -- check the `.ots` proof against the OpenTimestamps calendars / Bitcoin.
6. **Reproduce standing** -- recompute `tierAtEvent` from the included events (count + age); confirm it matches.
7. **If a description was revealed** (once shipped) -- recompute `SHA-256(salt || D)`; confirm it equals `description.commitment`.

Every step is checkable math or a third party's attestation. None of them asks the verifier to trust me or the operator. That is the whole product.

---

## 7. What stays ASSERTED forever (so the contract can't drift)

A blunt list, on purpose: **observed effects, reconciliation verdicts, member descriptions, and identities are sealed, never certified.** The registry proves when they were said and that they are unchanged; it never certifies that they are so. If a future field would need the registry to vouch for *content*, it does not belong in MIR -- it belongs in whichever layer is willing to be the author.

---

## 8. Boundary clauses

1. The adapter calls the registry; the registry's logic is not embedded in the SDK.
2. The registry never authors a receipt or a verdict.
3. The registry never receives plaintext it was not meant to hold -- descriptions enter as commitments only, and a raw-text field is rejected, not stored "to be helpful."
4. Absence of a registry record is never, by itself, a MISSING finding (sec. 3).
5. No field's truth type may be promoted (sec. 2).
6. Schemes are versioned and pinned; unknown schemes are rejected; an absent optional field hashes identically to its omission, so old packs and events verify unchanged (the `leafSalt` null-parity pattern).

---

## 9. Worked example: the cold-chain demo

An agent monitors a reefer unit, logs temperature reads on a schedule, and on an excursion fires an alert and a corrective action.

- `receipt.observedEffect` = `"excursion 09:14Z, 8.2C, alert fired, setpoint restored 09:21Z"` -- **ASSERTED** by the executor. The registry proves this exact line was committed at 09:14, witnessed, and anchored. It does **not** prove the unit was actually 8.2C -- that is the sensor's and executor's claim.
- `attempt.expectedSetCommitment` = the reads the schedule required that hour -- **ASSERTED** by your assurance layer.
- A **MISSING** read = your layer expected it, the registry has no inclusion proof for it. The verdict is yours, resolved against my proofs; the pack carries both.
- `standing.tierAtEvent` = the agent's tier at 09:14, from its own accumulated history -- **PROVEN-derived**.

In a contested loss -- a spoiled shipment, an insurer asking what the monitoring agent actually did -- the pack hands over a record that is contemporaneous (sealed at 09:14, not written after the claim), independently witnessed, externally anchored, and controlled by no party to the dispute. The insurer still decides. The pack just takes "whose log is this, and when was it really written" off the table.

---

## 10. Open questions for you

1. **Executor key model** -- who holds the signing key, how it rotates, and how the pack names a key id so a verifier resolves the right key as of T.
2. **Expected-set representation** -- full set in the pack, or a commitment to it with selective disclosure (the same hide-then-reveal pattern as the description commitment)? The latter keeps the pack small and private; the former is simpler to verify.
3. **Granularity** -- one pack per attempt, per session, or per incident window? I lean per-incident-window for disputes, with per-attempt inclusion proofs inside it.
4. **Scheme governance** -- do we co-version `mir.evpack.vN`, or does the SDK pin a MIR scheme *range* and reject outside it? I lean on pinning a range, so a registry upgrade can't silently change what a pack means.

---

## 11. Status (shipped vs planned, honest as of 2026-11-27)

**Live and relied on by this contract:** Merkle inclusion proofs against an hourly checkpoint chain (RFC-6962 salted leaves `mir.leaf.v2/v3`, chain `mir.chain.v3`); external Bitcoin anchoring via OpenTimestamps (`otsStatus` pending -> bitcoin, one stamp per tip transitively anchoring history); independent peer witnessing (`/v1/transparency/held/tips`); signed exports with a pinnable public key; a self-describing verifier/walk spec; `tierAtEvent` and `claimStatus` on the record.

**Planned, not built:** the member `description.commitment` (design D8). It is flagged PLANNED wherever it appears and nothing in the live verification path depends on it.

The contract claims only what the registry runs. When D8 ships, section 4.8 moves from PLANNED to live with no other change, because its commitment folds into the leaf the same null-parity way everything else does.
