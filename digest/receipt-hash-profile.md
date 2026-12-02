# Assurance receipt hash profile v1

Scheme: `agentenvelope.assurance.receipt.sha256.v1`.

This profile binds an existing version 1 Assurance `EventRecord` directly. It does not change event signatures, journal hashes or provider tree rules.

## Exact bytes

The input is the complete `{ event, signature }` record. The event must satisfy the SDK's version 1 schema, including explicit nulls for absent `correlationId`, `subjectDigest` and `reasonCode`. Verify its signature against an independently configured chain ID and reporter address.

1. Canonicalize the record with AgentEnvelope `canonicalJSON`: recursively sort object keys lexicographically, preserve array order, encode strings with JSON string escaping and no Unicode normalization, and emit no whitespace. Numbers in this record are safe integers; negative zero is rejected. Unknown fields are rejected by the record schema.
2. Encode the canonical string as UTF-8, with no BOM or trailing newline.
3. Compute SHA-256 over those bytes.
4. Encode the 32-byte result as lowercase hexadecimal prefixed with `0x`.

```text
digest = "0x" + lowercaseHex(SHA256(UTF8(canonicalJSON(record))))
binding = { scheme: "agentenvelope.assurance.receipt.sha256.v1", digest }
```

The signature is included. Hashing only the event, a command, the formatted JSON file, or the digest text again does not implement this scheme. The scheme identifier labels the algorithm; it is not prepended to the hash input. The result is exactly the journal's existing `recordDigest`.

## Provider boundary

The host retains the signed receipt. A provider receives the binding, not the receipt body, through a separately defined submission interface. A receipt-bearing provider leaf must bind both the digest and its scheme, explicitly or through a fixed, versioned leaf profile. The provider profile must specify whether the digest enters its preimage as text or decoded bytes.

There is no additional receipt salt or salted commitment. MIR's own leaf salt is a separate input to its leaf scheme. A receipt digest alone is not a blanket privacy guarantee.

`verifyReceiptBinding` checks the receipt signature, trusted identity, supported scheme and digest equality. It does not verify a Merkle path or prove registry inclusion, completeness, execution, witnessing or anchoring. Unsupported schemes fail verification. Evidence retrieval does not change local arrival state or authorize execution.

## Conformance fixture

[`fixtures/receipt-binding-v1.json`](../fixtures/receipt-binding-v1.json) contains a synthetic signed record, test trust settings, its exact canonical string, expected digest and journal entry/checkpoint. Its reporter key is a public test key, never a production identity. Production verifiers obtain trust independently; values bundled with a receipt do not establish trust.

To reproduce without MIR or Assurance code, UTF-8 encode `canonicalRecord` and hash it with any SHA-256 implementation. Prefix the lowercase hexadecimal result with `0x` and compare it with `binding.digest` and `entry.recordDigest`. Independently canonicalizing `record` must produce that exact string. Signature verification uses AgentEnvelope's event-signing rules.

This is a host-side receipt fixture, not a MIR inclusion fixture. MIR still needs to supply the exact receipt-bearing leaf scheme, submission format, path, checkpoint and external proofs. Existing non-receipt leaves must retain their exact original preimages; adding even an empty delimited field changes those bytes.
