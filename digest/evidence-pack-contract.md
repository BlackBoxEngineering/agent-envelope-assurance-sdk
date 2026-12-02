# Assurance evidence pack and provider contract

Draft for technical review. The alpha implements signed events, their journal, version 1 chain entries and checkpoints. The pack and provider interfaces are proposed.

This is the provider-neutral design. The [MIR integration profile](mir-evidence-pack-contract.md) develops its provider-specific requirements and remains a draft for agreement.

## Who supplies each fact

| Source | Evidence it supplies | Verification scope |
|---|---|---|
| Instrumented host boundary | Observed attempt, expected record or outcome, deadline, admission, and dispatch state | The scoped reporter made the statement. The verifier checks its signature or other configured trust basis. |
| AgentEnvelope verifier and required legitimacy evaluator | Authority verdict and current admissibility for the bound action | The exact command, scope and evaluation context were checked by the configured verifier and evaluator. |
| Executor or designated observer | Signed outcome or observation record | The identified reporter attests to the described effect. Independence and observation quality depend on the deployment. |
| Assurance reconciler | Finding derived from a specific expected set and evidence available by a stated cutoff | A reviewer can recompute the scoped finding from the retained inputs. |
| Independent witness, for example Sebbi | Receipt for an Assurance checkpoint | The checked commitment was witnessed under the selected receipt profile. Verifying record inclusion also requires the corresponding chain evidence. |
| Receipt registry, for example MIR | Inclusion proof for a submitted receipt, with optional cross-boundary history | The given receipt or digest was included in the identified committed set. History has separate source, scope and freshness. |

The host retains the expected set, original signed records and reconciliation inputs. Independent archives can retain approved records or packs under a separate retention policy. A checkpoint receipt preserves a commitment even when the originating host disappears. Recovering or inspecting committed records requires a retained copy of the data or a disclosed proof.

## Chain and checkpoint

The host assigns each instrumented boundary a stable, opaque `chainId`. The SDK creates height-zero genesis and links later entries by hashing the canonical bytes of the previous entry. Heights increase by one. A storage adapter must atomically commit the underlying record, its entry and the updated journal head. Concurrent writers must compare the prior head or serialize appends in a transaction. The host separately owns its operational state and dispatch policy.

```text
entry = { type: "agentenvelope.assurance.chainEntry", version: 1,
          chainId, height, prev, recordDigest }
checkpoint = { chainId, height, tip }
tip = lowercaseHex(SHA256(UTF8(AE.canonicalJSON(entry))))
```

`prev` is the previous entry's bare SHA-256 tip. `recordDigest` is a `0x`-prefixed lowercase SHA-256 digest of the canonical, versioned record, including the signature where the record format carries one. Both fields are `null` at genesis. The checkpoint covers its height and every earlier linked entry. The implemented verifier walks from genesis, validates the presented links, and optionally checks an independently retained checkpoint at its declared height.

An operator with control of local storage can rewrite an unwitnessed suffix, or build an entirely different history if nobody retained a checkpoint. An independently retained checkpoint detects edits or truncation through the pinned height when the verifier compares the disclosed chain against it. Unobserved events and omissions before recording remain outside that guarantee. Local timestamps are reporter assertions. A verified witness or time-anchor proof supplies a separate observation of when a commitment was available.

## Pack contents

Use a versioned manifest that binds each included artifact by digest. The exact encoding, signature profile and provider proof schemas are open for review. The proposed manifest carries the following evidence.

| Field group | Required meaning |
|---|---|
| Pack scope | Version, pack ID, boundary and chain IDs, attempt ID or explicitly bounded set of attempts, evidence cutoff and applicable reconciliation policy version. |
| Expectations | Retained expected records or a manifest that commits to the expected identifiers and digests, including match criteria, deadlines and the responsible observer. |
| Observed records | The original signed records or permitted disclosures, with record digests, reporter identities, command binding and references to authority and legitimacy evidence. |
| Chain evidence | The checkpoint and chain prefix through it, or a versioned record-to-checkpoint proof with equivalent coverage. Use the full prefix for the initial format. |
| External evidence | Provider and protocol version, proof kind, target chain or registry, target digest or tip, checkpoint identifier, proof bytes or their digest and retrieval reference, and the applicable trust material. |
| Reconciliation | Findings scoped to the expected set, observation boundary, deadline and evidence cutoff, plus the exact inputs and policy needed to recompute them. |

Keep provider status separate from local lifecycle state. An ingest acknowledgement confirms provider acceptance. A verified inclusion proof establishes inclusion under the checked checkpoint. Timeout, lookup failure, and an unverified proof leave inclusion unresolved. For a `MISSING` finding, identify what was expected, who was meant to observe it, the cutoff, and the records actually available for comparison. A missing provider commitment needs an independently retained expected set and appropriate evidence about the provider's covered set. A failed point lookup alone leaves it unresolved.

Local non-arrival and registry absence are distinct findings. A report received locally remains received even if its inclusion proof is unavailable. A signed provider completeness declaration authenticates that declaration; define any additional coverage evidence before treating it as a mathematical absence proof. Keep the underlying statements separate from the verifier's results for signatures, inclusion, witnessing and anchoring.

The MIR profile supports positive inclusion proofs plus asserted event-type coverage, with no mathematical non-inclusion proof. The declaration is not the host's fine expected set or a complete registry inventory. Expected items not matched by verified inclusions remain unresolved on the registry dimension; local non-arrival is evaluated separately. Receipt-specific inclusion evidence is to be collected from an authenticated signed export. Its exact format and valid fixture remain outstanding. These are design boundaries; adapter guarantees require verified conformance artifacts.

External anchor profiles identify the exact target bytes, network, proof scheme and confirmation/finality rules. The host may require one approved anchor or several. Bitcoin/OpenTimestamps and a potential Ethereum profile are separate verification mechanisms; neither is required by the core. Ethereum support is proposed, not implemented.

The verifier checks disclosed record digests and signatures, chain linkage and the retained checkpoint, and each provider proof under locally configured trust material. It then computes the reconciled result for the specified scope. If a required record is unavailable or the pack covers only part of the expected set, the reviewer reports the missing verification inputs and limits the conclusion to the available scope.

## Witness policies

The core supports local verification. A host may choose an independent checkpoint policy with one of two timings.

- **Asynchronous.** The host may run after normal admission. A later witness receipt covers the checkpoint it actually attests to. A periodic tip publication is useful for liveness and anchoring a batch.
- **Required before execution.** The host can require a verified and retained witness receipt covering the recorded expectation before dispatch, alongside its own admission and reservation checks. The host owns the response to an unavailable receipt and any recovery decisions. The recorder supplies the checkpoint and records what the host reports.

For Sebbi, the signed lane accepts an Ed25519 statement binding chain name, bare tip and epoch seconds to the enrolled key. Use a separately scoped, host-controlled key and verify the trust binding for the chain name. The statement signs the tip directly. To verify height, inspect the chain entry committed by that tip. The submitted timestamp remains the publisher's claim. The adapter must verify the returned witness evidence for the exact tip, and distinguish provider receipt time from a later independently verified time anchor. Its per-chain sequence counts accepted witness submissions. Strictly increasing integer seconds limit one chain name to one submitted checkpoint per timestamp, so a required profile must account for queueing or batching compatible expectations into a checkpoint before any of them dispatches. See the [signed submission specification](https://sebbi.pro/x/signed/spec).

A host that opts in to publish a current tip can expose `{ tip, height, time }` under an opaque chain alias. A public tip discloses update timing and height, even when it carries no record payloads. Peer polling, reciprocal witnessing, roster publication and Bitcoin proof confirmation are deployment choices with their own trust and verification requirements. Open-lane endpoint observations and confirmed Bitcoin anchoring are distinct evidence types. See the [witness specification](https://sebbi.pro/x/witness/spec).

Justin's signed-lane clarification requires the exact lowercase enrolled name and a submission timestamp within 900 seconds behind and 120 seconds ahead of the provider clock, strictly greater than the last accepted timestamp for that name. Sign UTF-8 `aileash-signed-v1`, chain name, bare lowercase tip and integer Unix seconds as four LF-separated lines with no trailing newline. Re-sign stale submissions without changing the original events or checkpoint. Bind the provider alias explicitly rather than changing an existing Assurance chain ID. The publisher's signature does not replace verification of returned witness evidence; see the integration profile for the proposed retry and proof requirements.

## MIR adapter review

Use MIR at the boundary between systems. A receipt producer signs its outcome, and the host retains the expected receipt identity. The MIR adapter retrieves the correlated registry proof and verifies the exact receipted digest against the target checkpoint. Assurance uses that result alongside the local expectation and observed outcome when it reconciles. MIR history or standing may inform a later legitimacy or assurance evaluation under the host's evidence policy.

The current optional hosted AgentEnvelope path submits a completion event after verifying a signed outcome. Assurance now exposes a [versioned direct receipt binding](receipt-hash-profile.md), with a fixed host-side fixture, for the proposed adapter. MIR must bind that digest in its leaf under a specified scheme. Retain and verify the complete receipt-to-leaf path before making any claim about inclusion of the signed receipt itself.

Before implementing the adapter, agree on **which bytes or digest the registry commits**, how it binds the correlation identifier, the proof and checkpoint formats, how trust keys are pinned and rotated, and what retention or proof export the registry provides. Define checkpoint coverage, cutoff and pagination for any completeness check. Treat custody of the original signed receipt, its inclusion in MIR, and a witness's observation of a checkpoint as three separately verifiable claims.
