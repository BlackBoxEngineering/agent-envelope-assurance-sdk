# MIR interface and fixture spec -- evidence-pack seam (v0.1)

1 December 2026. Companion to the evidence-pack contract. For Matthew McPhillips and Justin Dobson. This is a draft for discussion, not an agreement, and every field below is traced to live code in `src/services/checkpointCrypto.ts`, `src/services/exportService.ts`, and `src/routes/transparency.ts` rather than described from memory. Where a value should be pinned from the running system instead of this document, the section says so.

## 0. Orientation

- **API base:** `https://mir.events`, transparency routes under `/v1/transparency`.
- **The governing rule, unchanged:** a field is PROVEN only if a verifier can recompute it from public inputs with no MIR code in the loop (inclusion, chain, witness-origin, anchor, recomputed tier). Everything else is ASSERTED. In doubt, ASSERTED.
- **What a verifier needs from us is three things:** the exact preimages (sections 1, 7), the signed bundle that carries the per-receipt proofs (sections 2-3), and honest labels on the two completeness mechanisms that are assertions, not proofs (sections 4-5).

## 1. The event leaf -- exact preimage (receipt binding)

Current scheme is `mir.leaf.v3` under chain `mir.chain.v3` (`SEALING_SCHEME`). A leaf is RFC 6962, salted, domain-tagged:

```
leafHash = SHA-256( 0x00 || UTF8( tag : salt : core ) )
```

`core` is the immutable fields in this fixed order, joined by `:` --

```
id, partnerId, subject, eventType, String(weight),
occurredAt(ISO-8601), createdAt(ISO-8601), isSandbox("1"|"0"),
actorType, agentId("" if null), batchId(""), batchType("")
```

- `tag` = `"mir.leaf.v3"`. `salt` = the per-event `leafSalt`. The salt is why a published leaf hash leaks nothing about the tuple behind it.
- `subject` = `originalUserId ?? userId` -- the identity the event was RECORDED under, so a later account merge cannot rewrite sealed history. Both values travel in the export, so a remap is visible.
- `isProvisional` is EXCLUDED from v3 on purpose (promotion on linking is a counting change, not a change to what happened). `status`, `quarantine*`, `dispute*` are excluded for the same reason.
- Internal node (v2/v3, RFC 6962 over raw bytes): `SHA-256( 0x01 || leftBytes || rightBytes )`, children hex-decoded first.

**Receipt binding -- the one genuinely open piece on ingestion.** An assurance receipt today has no first-class leaf. Two candidate bindings, and we should pick one in v0.1:

1. Submit the receipt as a normal event whose immutable core carries the receipt identifiers above, and bind the signed-receipt digest with the D8 sealed-description pattern: the registry holds a commitment `C = SHA-256(salt || D)` where `D` is the canonical signed receipt, folded into the leaf beside `leafSalt`, never the plaintext. The holder keeps `(D, salt)` and reveals offline. This keeps no-PII intact and makes "this exact signed receipt was sealed at T" provable without the registry holding the receipt.
2. A dedicated receipt event type with the digest in a committed field. Simpler, but puts a receipt-shaped identifier in the core and needs its own no-PII review.

I lean (1) -- it reuses a mechanism already specified and keeps the receipt bytes host-side. What this spec still owes you: the exact preimage for the commitment field and its position in the `core` join. That is the single ingestion item to close before a fixture is meaningful.

## 2. Inclusion proof -- shape and where it lives

The per-receipt leaf and its Merkle path are NOT on the checkpoint route. `/checkpoints/:seq` and `/tip` return checkpoint metadata only. You were right about that. The per-receipt path ships inside the signed export (section 3), one proof per event.

A proof is an ordered list of sibling steps:

```
MerkleProofStep = { hash: <hex>, side: "left" | "right" }
```

`side` is the SIBLING's position. Recompute from the leaf:

```
acc = leafHash
for step in proof:
    acc = combine(step.hash, acc)  if step.side == "left"
    acc = combine(acc, step.hash)  if step.side == "right"
assert acc == checkpoint.merkleRoot
```

`combine` is the node rule from section 1. A lone odd node is duplicated Bitcoin-style, and the step is still emitted, so a verifier that knows nothing about tree width recomputes the same root. There is no public per-receipt lookup by design: you prove your own record (partner or entity auth), and an anonymous per-leaf endpoint would be a re-identification surface the no-PII rule forbids.

## 3. The signed export bundle (`mir.export.v4`)

`GET /v1/transparency/export` (partner auth) and `GET /v1/transparency/export/me` (entity auth). Both take `fromSeq` and `maxCheckpoints` and page over the chain. Shape:

```
SignedExport = { manifest, signature }

manifest = {
  scheme: "mir.export.v4",
  generatedAt: ISO,
  subject: { type: "partner"|"entity", id },
  range:   { fromSeq, toSeq } | null,
  checkpoints: ExportedCheckpoint[],
  events:      ExportedEvent[],
  evaluations: ExportedEvaluation[],
  asOfSeq, entitySealedEventCount, skippedUnproven,   // v4 completeness, section 4
  contentHash, notes: string[]
}

ExportedEvent      = { ...core fields, originalUserId, leafSalt,
                       leafScheme, leafHash, checkpointSeq, proof[] }
ExportedCheckpoint = { seq, tip, prevTip, merkleRoot, eventCount,
                       rangeStart, rangeEnd, sealedAt, otsStatus, otsProofUrl,
                       chainScheme, reconstructable, evaluationRoot, evaluationCount }
signature = { scheme: "mir.export.sig.v1", algorithm: "Ed25519",
              keyFingerprint, contentHash, signature(base64), signedAt }
```

**Content hash (what the signature covers), exact order, joined by `:` then SHA-256:**

```
scheme, generatedAt, subject.type, subject.id,
String(fromSeq ?? -1), String(toSeq ?? -1),
String(checkpoints.length), ...checkpoints.map(c => c.tip),
String(events.length),      ...events.map(e => e.leafHash),
String(evaluations.length), ...evaluations.map(ev => ev.leafHash),   // v3+
String(asOfSeq), String(entitySealedEventCount), String(skippedUnproven)  // v4 only
```

- **Signature:** Ed25519 over the UTF-8 bytes of the `contentHash` string directly (no pre-hash). Verify against the pinned key.
- **Inclusion proofs are deliberately NOT in the content hash.** A proof either reconstructs the root or it does not, so a tampered proof fails on its own merits; signing it would add nothing and invite confusion.
- `reconstructable: false` on a checkpoint means its sealed root no longer reproduces from the events in its range, so no inclusion proof is emitted against it and none should be trusted. That is honest exposure, not a gap to paper over.

**Key and versions.** `GET /v1/transparency/export/key` returns `{ algorithm: "Ed25519", publicKeyPem, publicKeySpkiBase64, fingerprint }`, public and unauthenticated so you can pin it out of band. `fingerprint = SHA-256(DER SPKI)` hex, derivable by anyone holding the public key. Pin the fingerprint, compare it against the one in `signature.keyFingerprint`, and never trust a bundle whose key you did not pin. Historical key IDs and rotation are section 10.

**Offline verifier.** `https://mirregistry.com/mir-verify-export.mjs`; every bundle pins the exact verifier version and digest it was issued against (`notes`), and the v4 completeness ordering above is byte-locked with the MIR Solo offline verifier. A fixture ships with the verifier version and digest so you reproduce against the same build.

## 4. Completeness -- the MISSING input (asserted, by construction)

Two mechanisms, both labeled as what they are.

**(a) The v4 bundle completeness claim.** Three fields, folded into the content hash:

- `asOfSeq` -- the latest sealed checkpoint the bundle commits to covering.
- `entitySealedEventCount` -- how many of the subject's events were sealed at or before `asOfSeq`, by the SAME predicate the events were selected with.
- `skippedUnproven` -- how many of those cannot be proven here (an unreconstructable checkpoint, or a backfill present-in-hour-but-not-in-tree), counted over `[..asOfSeq]`, identical on every page.

Holder's completeness check:

```
union(events across all pages, deduped by leafHash) + skippedUnproven == entitySealedEventCount
AND pages cover every seq from first page range.fromSeq to asOfSeq with no gap
AND the asOfSeq checkpoint is present
```

This proves the bundle withheld nothing of **the registry's own sealed set** for that subject, as of a dated, anchored checkpoint. It is NOT a proof that the world's events are all here. A post-seal backfill raises `entitySealedEventCount` AND `skippedUnproven` together, never only one, so it cannot hide.

**(b) The coverage declaration.** `POST /v1/coverage` (partner auth). Body: `{ eventTypes[], eventPatterns[], sources[], method: "SELF_DECLARED"|"CONTRACTUAL", note }` (`note` required for CONTRACTUAL). `effectiveFrom` is server-set, never client-set -- a backdatable declaration carries no weight. Declarations are append-only. **`VERIFIED` is refused outright**: a partner asserting its own independent confirmation is not independence. So a coverage declaration is an ASSERTION about what the partner undertakes to submit, coarse (event types, not your fine expected-set), and the registry already forbids it from posing as verified.

**So the MISSING answer, stated once:** the registry provides no mathematical non-inclusion proof over the world and will not grow one. It provides positive inclusion proofs (PROVEN, section 2), a dated same-set completeness claim (4a, checkable for internal consistency), and a coarse coverage declaration (4b, asserted). MISSING is YOUR expected-set minus the registry's proven inclusions, with 4a and 4b carried as the assertions they are. Registry absence never comes out of the registry alone.

## 5. The witness lane -- not held/tips

`/held/tips` returns peers the registry observed -- the reverse direction -- and the endpoint says so itself: its `what_this_does_not_establish` field states these observations are not sealed in the registry's Merkle root and that sebbi.pro seals the tips it holds into its own chain, which is stronger. Do not read held/tips as witness evidence.

The witness-origin proof is the witness's OWN published record of the registry's tip, on the witness's clock, which the registry cannot choose, alter, or withdraw:

- the registry's `/tip` carries `witness: { status, witnessedAt, acceptedBy[] }`, where `acceptedBy` lists the witness endpoints that accepted the tip. Those endpoints are pointers, not the proof.
- The proof is fetched FROM the witness: sebbi.pro (Justin) and Public Contract each hold their own chain showing they saw the registry tip `T` at their time. The pack carries the witness's record of the registry, not the registry's record of the witness.
- **For Justin:** we need the exact witness-origin artifact for a named the registry tip -- the target seq/tip, the witness's signed or sealed bytes, and verification instructions. This is the lane to pin together.

## 6. External anchor

- `GET /v1/transparency/checkpoints/:seq/proof` serves the raw OpenTimestamps `.ots` for a checkpoint tip; verify with standard `ots verify`, trusting neither the registry nor the calendars. 404 until a proof is stamped.
- Status lives on `/tip` and `/checkpoints/:seq` as `ots: { status, anchoredAt, upgradedAt, proofAvailable, proofUrl }`. Status values seen in the sealing job: `pending`, `upgraded`, `failed`. `upgraded` is the state where the Bitcoin attestation has been attached (the verified anchor); `pending` is submitted-but-not-yet-confirmed. The pack MUST treat a reported `pending` as not-yet-anchored and only a verified `.ots` as proof. Pin the exact enum from the live `/tip` response in the fixture rather than from this sentence.
- Ethereum stays a separate anchor profile to design alongside Bitcoin/OTS. A second anchor is additive (an external commitment of the tip); the host configures one or both, and the pack verifies whichever is present. No semantics in sections 1-5 change.

## 7. Standing

- `tierAtEvent` / the subject's tier is deterministic: event count + history age (+ partner diversity for cross-platform tiers 2-3). Recomputable from the sealed events, so PROVEN-derived, never a score.
- The policy evaluation itself is sealed under chain v3 against a SEPARATE evaluation root. Eval leaf `mir.leaf.eval.v1`: `SHA-256(0x00 || UTF8("mir.leaf.eval.v1" : id : partnerId : subjectRef("") : createdAt(ISO) : purpose : decision : historyTier : String(confidence) : auditRef("") : finalDecision("")))`. The export carries `ExportedEvaluation` with its own inclusion proof against `evaluationRoot`.
- `factors` is deliberately NOT committed (no canonical-JSON dependency in the registry by design), so a v3 checkpoint proves WHAT was recommended, to whom, under which tier, at what time -- not that the reasoning payload was unaltered. Say so in the pack.
- Subject is explicit: `subject.type` is `partner` or `entity`, and the evaluation names `subjectRef`. The pack records the evaluation time and the tier as-of that time; reproducing the tier needs enough sealed history to recompute, else the pack carries the registry's authenticated assertion of the tier rather than a recomputation.

## 8. The fixture pack (what the registry ships you)

An anonymized bundle whose signatures and proofs stand on their own:

1. A `mir.export.v4` bundle for one synthetic entity, with one **signed-receipt-to-leaf** example end to end: the receipt, its digest, the commitment binding (section 1), the `leafHash`, the `proof[]`, the covering `checkpoint` (tip, merkleRoot, chainScheme), and the chain back to an anchored tip.
2. The `.ots` for that tip, in `upgraded` state, plus the `ots` status block.
3. The export public key (`/export/key` response) and the verifier version + digest to reproduce against.
4. The v4 completeness block (`asOfSeq`, `entitySealedEventCount`, `skippedUnproven`) exercising a `skippedUnproven` case, so the MISSING arithmetic is demonstrated.
5. A coverage declaration (SELF_DECLARED) for the entity's event types, shown as an assertion.
6. A witness-origin sample for the tip, coordinated with Justin (section 5).
7. Offline reproduce steps: recompute the leaf (1), the root (2), the tip (3), verify the signature against the pinned key, run the completeness check (4), verify the `.ots` with `ots verify`, and verify the witness artifact at the witness. No MIR code in the loop.

## 9. The four questions -- agreed positions

- **Keys:** dedicated host-controlled reporting keys, separate from action authority and from the Ed25519 witness-submission key. The alpha trusts one reporter address per chain. Historical trust and rotation defined explicitly before rotation is supported. The export key id travels in `signature.keyFingerprint`; resolve it as-of-T.
- **Expected sets:** start with full bounded sets and commitments, matching rules and deadlines. Selective disclosure is a later addition with its own coverage guarantees, not the v0.1 default.
- **Granularity:** a bounded incident window with per-attempt inclusion proofs inside it; one attempt is a valid small window. Include the selected local chain prefix.
- **Schemes:** provider-neutral outer semantics, an explicit MIR profile version, and supported proof versions backed by fixtures. A numeric range or a null-parity promise does not establish hash compatibility -- explicit known versions plus fixtures, so a registry upgrade can never silently change what a pack means.

## 10. Acceptance checks the fixture must clear (from your first-integration list)

1. Verify the retained pack with the registry unavailable: signature, local chain, receipt-to-leaf binding, Merkle path, checkpoint chain, each configured external proof.
2. Fail the affected claim when a receipt is substituted, a signature or path is altered, a witness names another tip, or a mandatory scheme is unsupported.
3. Preserve local arrival when inclusion evidence is pending or unavailable; produce local MISSING only against a declared expectation and deadline; leave registry absence unresolved without coverage evidence.
4. Distinguish a pending anchor from a verified one; apply the host's one-or-both policy if a second anchor is configured.
5. Append late evidence and a new finding without rewriting history; confirm evidence retry never re-executes a command.

## 11. Status -- live vs. to build

- **Live now:** the v3 leaf/tip preimages, the signed `mir.export.v4` bundle with per-event inclusion proofs, `/export/key` and the offline verifier, the v4 completeness claim, the coverage declaration (with VERIFIED refused), the `.ots` route and status, and the evaluation seal.
- **To build or pin for v0.1:** the exact receipt-commitment binding and its preimage position (section 1), the witness-origin artifact format with Justin (section 5), historical key-id/rotation fixtures (section 9), and the explicit scheme-version fixtures (section 9). None changes the governing rule; each is a format to pin, not a property to invent.
