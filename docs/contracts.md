# WLS contract profile 1.0.0

The eleven JSON Schema 2020-12 files are the initial record/envelope contracts.
Python validates schemas and cross-field identities and clocks. The synthetic
query service and Rust client implement a bounded subset, explicitly refusing
genuine/admitted payloads until authority integration is qualified. A schema pass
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
