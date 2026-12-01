# Evidence pack review response to Richard

1 December 2026. Companion to the [revised contract](../evidence-pack-contract.md), based on Richard Whitney's first cut uploaded in commit `8a5353b5c10b3be43c7981b3591480e999aaf6ea`. Prepared for discussion with Richard and Justin Dobson; not yet sent or agreed.

Richard, the revision keeps your central rule: inclusion must never promote a reported outcome into an independently established physical fact. We have amended the Assurance boundaries and verification requirements directly. The questions below concern MIR's actual proof formats and interfaces, so they remain explicit rather than assuming an implementation.

## Changes made

| Area | Change |
|---|---|
| Responsibilities | Hosts/executors/observers report effects; Assurance records them. Reconciliation and pack support remain planned. MIR operates its registry; the verifier checks evidence locally. |
| ASSERTED versus PROVEN | Separate statements from properties verified about them. Producer labels and API status strings are not proof validation. |
| MISSING | Separate local non-arrival, registry inclusion and unavailable evidence. Define matching rules, deadlines, cutoff and sufficient coverage before claiming registry absence. |
| Exact receipt binding | Require the original signed record, its digest and the binding into the MIR leaf. Correlation alone cannot establish receipt inclusion. |
| Local evidence | Include the existing Assurance journal and checkpoint evidence in the proposed pack. |
| Time | Separate event, registry, witness and anchor times. Correct the example committing a 09:21 recovery statement at 09:14. |
| Checkpoints | Include complete scheme-specific inputs, particularly the v3 evaluation fields. Tip verification does not authenticate the excluded `sealedAt` field. |
| Witnessing | Require the witness's evidence about the target MIR tip. MIR's held-peer list reports the reverse direction. |
| Offline verification | Separate collection from verification and retain actual artifacts, required chain material and configured trust. |
| Standing and privacy | Require enough history to recompute a tier. Remove the blanket claim that a disclosed salt makes low-entropy inputs unguessable. |
| Schemes and anchors | Support explicit known versions and encoding rules. Allow distinct anchor profiles; Ethereum remains an option to design alongside Bitcoin/OpenTimestamps. |

## The MISSING case to agree first

We propose two independent answers: did the report arrive at the designated boundary, and can its inclusion in the required registry set be verified?

If a temperature report arrived locally but MIR's proof is unavailable, local arrival is satisfied and registry inclusion remains unresolved. If no matching report arrived by the deadline, the host can record a scoped local MISSING finding without requiring MIR. Neither conclusion establishes whether the physical event occurred.

For independently checkable registry absence, what does MIR provide beyond positive inclusion proofs? Please specify set coverage, selection, cutoff, pagination and the completeness mechanism. If an export carries a signed completeness declaration, identify that as a registry assertion and explain what further evidence, if any, establishes that no matching item was withheld. A narrower signed claim is useful without presenting it as a mathematical non-inclusion proof.

## MIR interfaces and artifacts needed

| Request | What we need | Purpose |
|---|---|---|
| Receipt ingestion and binding | Request schema, canonical signed-receipt digest, exact leaf field/preimage, authorization, deduplication and lookup identifier | Establish inclusion of the original signed receipt. Clarify who submits before a reader adapter collects evidence. |
| Receipt proof or signed export | Route and example response, leaf inputs, path ordering, checkpoint, signature coverage and limits | The checked checkpoint route gives metadata, not a receipt's path. Internal `checkpointCrypto` code is not the adapter's public interface. |
| Registry coverage | Complete bounded export or other coverage artifact, verification rules and limits | Reproduce MISSING without equating a failed lookup with absence. |
| Keys and versions | Signature algorithm, exact signed bytes, historical key IDs/rotation and version fixtures | Verify retained packs using independently pinned trust material. |
| Independent witness | Witness-origin evidence for an exact MIR tip, target IDs, signed/sealed bytes and verification instructions | MIR's held-peer list is not that proof. Coordinate the selected lane with Justin. |
| External anchor | Exact stamped bytes, completed `.ots` artifact, binding, verification instructions and current status enums | Distinguish reported status from a verified anchor. Agree whether Ethereum or dual anchoring is useful and what policy applies. |
| Standing | Versioned algorithm, partner-versus-actor subject, evaluation time and required history/proofs | Establish when a pack can reproduce the tier and when it carries only MIR's authenticated assertion. |

An anonymized fixture pack is sufficient if its signatures and proofs remain valid. Include one exact signed-receipt-to-leaf example and instructions to reproduce verification without MIR implementation code.

## Evidence behind the review

- The [walk spec](https://mir.events/v1/transparency/walk/spec) includes `evaluationCount` and `evaluationRoot` in the v3 preimage and excludes `sealedAt`. Checkpoints 6490 and 6491 matched that formula; 6490 had one evaluation.
- The [held tips endpoint](https://mir.events/v1/transparency/held/tips) identified `holder: mirregistry.com`, returned peer tips observed by MIR, and stated these observations are not sealed inside its Merkle root.
- The sampled [checkpoint](https://mir.events/v1/transparency/checkpoints/6491) returned metadata without a receipt-specific leaf/path. Its later reported OTS status was `upgraded`; that alone was not treated as proof verification.

These are interface and claim-boundary observations, not a conclusion that MIR's underlying service is broken. No individual receipt inclusion, witness proof, Bitcoin anchor or export completeness proof was verified in this review.

## Answers proposed for your four questions

1. **Keys:** retain dedicated host-controlled Assurance reporting keys, separate from action authority and Ed25519 witness-submission keys. The alpha trusts one reporter address per chain. Define historical trust and rotation explicitly before adding rotation support.
2. **Expected sets:** start with full bounded sets, commitments, provenance, matching rules and deadlines. Selective disclosure needs its own coverage guarantees.
3. **Granularity:** a bounded incident window containing named attempts works; one attempt is a valid small window. Include the selected local chain prefix. Wider standing history may need additional artifacts.
4. **Schemes:** provider-neutral outer semantics, explicit MIR profile version and supported proof versions backed by fixtures. A numeric range or general null-parity promise does not establish hash compatibility.

## Proposed first integration checks

These are future acceptance cases, not tests already implemented or passed:

1. Record the eight-hour defrost request under one-hour authority: observation, rejection and execution not started. Bind the exact signed records into the registry evidence.
2. Verify the retained pack with MIR unavailable: signatures, local chain, receipt-to-leaf binding, Merkle path, checkpoint chain and each configured external proof.
3. Fail the affected claim when a receipt is substituted, a signature/path is altered, a witness names another tip or a mandatory scheme is unsupported.
4. Preserve local arrival when inclusion evidence is pending or unavailable. Produce local MISSING only against a declared expectation/deadline; leave registry absence unresolved without coverage evidence.
5. Append late evidence and a new finding without rewriting history. Confirm evidence retry never re-executes a command.
6. Distinguish pending anchors from verified anchors. If a second anchor is configured, verify its exact target and apply the host's one-or-both policy.
7. With Justin, exercise lowercase names, stale/monotonic timestamps, uncertain-acceptance recovery and exact-target witness verification. Re-signing must preserve the checkpoint and original events.

## Covering message for Richard

Richard, I've revised the draft in place and added a review response. The main changes keep local MISSING separate from unavailable registry evidence, make the exact signed-receipt binding explicit, and distinguish reported timestamps from verified witness and anchor evidence. I've also retained the local Assurance journal in the pack and left room for separate Bitcoin and Ethereum anchor profiles.

The response lists the MIR details we still need: receipt submission/proof interfaces, completeness guarantees, signed-export/key formats and witness-origin evidence. Your asserted-versus-proven principle stays intact. Once we've agreed those interfaces and have a valid fixture pack, we can build against the cold-chain cases with Justin.
