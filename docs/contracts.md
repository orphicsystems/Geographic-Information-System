# WLS contract profile 1.0.0

The initial JSON Schema 2020-12 files define the original record/envelope contracts.
Python validates schemas and cross-field identities and clocks. The synthetic
query service and Rust client originally implemented a bounded synthetic subset.
The separate recorded v2 integration below now reads native documented admissions. A schema pass
does not verify any source, rights grant or admission reference.

UTF-8 JSON inputs reject duplicate keys at every depth, unpaired surrogates,
non-finite numbers, underflow to zero, unsafe integral binary64 values, trailing
bytes, input sizes above 1 MiB and nesting beyond 32. Unicode code points and
array order are preserved; no Unicode normalization occurs. Null differs from
omission. Booleans remain booleans and cannot satisfy a numeric schema.

The new outer digest uses **wls-canonical-v1**, not JCS and not an upstream native
serializer. Hash SHA-256 over ASCII `wls-canonical-v1` followed by a NUL byte and
the following unambiguous recursive encoding:

| Value | Encoding |
|---|---|
| null / true / false | ASCII `n` / `t` / `f` |
| number | ASCII `d` followed by 16 lowercase hex digits of big-endian IEEE binary64 bits |
| string | ASCII `s`, decimal UTF-8 byte length, colon, exact UTF-8 bytes |
| array | ASCII `a`, decimal element count, colon, concatenated encoded elements |
| object | ASCII `o`, decimal member count, colon, encoded key/value pairs sorted by unsigned UTF-8 key bytes |

Negative zero is retained. Large integers travel as schema-typed decimal strings;
exact rational values require decimal numerator and positive denominator strings
in an operation-specific contract. The generic codec does not itself establish
rational reduction or numerical applicability. Money likewise needs explicit
decimal/unit semantics. Native Bench and Recompiler payloads and their digests
must be retained separately; this new encoding never reissues a native identity.

Clock records retain original representation, precision, uncertainty and basis.
Unknown clocks use null, not a substituted publication/retrieval time. The fixture
query accepts millisecond-or-coarser RFC3339 cutoffs and refuses finer precision.
Projection construction can occur after its historical cutoff: that is a present
reconstruction of an earlier available information set, not evidence the output
was itself available at the cutoff. Rows and all future analysis dependencies
must satisfy the cutoff independently. Production derivation checks remain T13.

The fixture query supports current-retained, system-available-as-of and
valid-at-system-as-of. Source-publication-as-of and WHAT_THE_SOURCE_KNEW refuse.
Intervals are half-open at an explicit effective end. Unknown effective starts
are excluded from a valid-at query. A fixture with no effective end only declares
an open interval; it does not establish an indefinitely active real restriction.

Only exact schema v1/version 1.0.0 is accepted. Unknown versions fail explicitly.
No old contract is silently rewritten. There is no deprecated-version migration
yet because no earlier WLS version is supported. Provider namespaces remain
unchanged; WLP is not used as a replacement for any existing ID.

## Explicit exact-number transport and native migration

`exact-numbers.json` adds shared Rust/Python/TypeScript rational and decimal vectors.
Rationals preserve the received numerator/denominator representation, including
unreduced forms; callers may compute with a reduced internal Fraction but may not
replace or rehash the retained input. Numerators use canonical signed integer
strings, denominators canonical positive integer strings. Negative integer zero,
leading zeros, zero/negative denominators and floating/boolean fields refuse.
Decimal strings have an explicit sign and optional fractional digits, no exponent
or implicit float conversion. Units and applicability remain operation-specific.

`native_loads` first enforces shared JSON limits, then preserves Python integer
fields for native upstream validators. The outer codec's binary64 representation
is a separate scope. The worker host retains exact output bytes, their independent
SHA-256 and the parsed native receipt. Native Bench and Recompiler digest fields
are never replaced by the outer digest. Reopening verifies retained seals/packet
bytes; it does not select a current provider or execute the historical request.

The pure historical projection now enforces transitive dependency availability
and pins only eligible records at a cutoff. Appending future data cannot change
a prior projection identity. This is tested separately from the current synthetic
HTTP reader; it is not a claim that a genuine Ledger query service is connected.

## Native recorded integration profiles

The initial v1 fixture profile above remains supported. Separately negotiated
recorded projection v2 requires native documented admissions; it does not establish
physical truth. Shared D1 request/result and manifest profiles are specified under
`contracts/retrieval/` and `docs/data-system/design-inputs/`.

Review documents are exact-field `wls.review-decision.v1` or classification-only
`wls.review-decision.v2`. The latter retains a namespaced source edition/code,
multiple namespaced target editions/codes with individual quantity bases, and
`not-suppressed`, `suppressed` or `unknown` suppression. There is no inferred
allocation/share. Supersession references must precede the declared input cutoff;
effective intervals remain distinct from availability/admission. Document kind,
author, clocks and dependency metadata bind typed review readback.

`wls.retained-frame-projection.v1` is a headless candidate/read projection over
admitted normalized rows, review resolutions and an optional exact NCP occurrence.
Provider identifiers survive reviewed grouping. Conflicting reviews or provider
values are not selected by order; an accepted identity map is not a capability or
quantity decision. The unchanged upstream industrial quality validator remains a
separate limited rule migration, not the complete upstream economy engine.

`wls.retained-verification.v1` has a separate content-addressed verification ID,
all seven scoped dimensions, explicit evidence references and bounded native
lineage. Automatically passed integrity/availability findings explicitly exclude
publisher identity, trusted timestamp and truth claims. Manual findings must name
the actual admitting author as verifier. Reviewed dependency groups count declared
underlying sources only; independent corroboration remains unestablished.

`wls.recorded-evidence-packet.v1` is distinct from the synthetic packet v1 profile.
It holds at most 128 native records and 1 MiB wire bytes, a WLS outer digest, exact
native artifact digests/hex where qualified, reference-only exclusion dispositions,
corrections, findings and original native execution/result IDs. Export permissions
propagate through all declared source dependencies. An explicit authored
qualification separately scopes references and byte inclusion. Reopening compares
native membership/digests/access bindings and current permissions without analysis.
Python offline verification cannot grant current rights or authenticate a publisher.
No route sends a packet externally.

Native NCP JSON is retained byte for byte, including integral floating point
representations, Unicode and original native seals. The WLS numeric codec is a
separate scope. A newly produced occurrence must fit the native reopen request's
size/depth envelope before admission; parsing and serializing native numbers again
is not an admissible way to repair a native seal.

`wls.retained-geometry-input.v1` and `wls:lonlat-linear-e7.v1` define the bounded
intersection profile documented in `docs/operations.md`. Geographic degrees,
longitude/latitude axis order, E7 lattice, inclusive boundaries and a selected
longitude branch are mandatory. Unsupported datum transformations, polar or invalid
geometry, oversized extents and unit ambiguity produce explicit refusals.
