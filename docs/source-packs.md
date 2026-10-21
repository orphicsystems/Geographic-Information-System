# Additional source-pack profiles

These profiles extend the existing fixed collector, normalization worker and native
Ledger/NCP path. They do not add an evidence store, journal, execution authority or
production rights grant. Original normalizers and their retained rows are unchanged.

| Profile | Retained input and implemented behavior | Remaining qualification |
|---|---|---|
| `stb-service` | Three CN reports from the official EP 724 portal, with original/analytics values, missing markers, reported and analytics periods, scale and coverage kept separate | Carrier methodology, scale/unit interpretation, route/terminal mapping, pagination and action rights |
| `seaway-notices` | Thirty entries from the English general-notice index, exact per-entry byte spans, season/notice IDs, displayed dates and PDF references | Notice bodies, regional shipping/radio coverage, reviewed revision links and effective restrictions |
| `echo-facilities` | Forty-eight EPA facility query results with FRS IDs, reported addresses/codes and exact per-facility JSON byte spans | Legal-entity/ownership/material relationships, code editions, geospatial/temporal interpretation and action rights |
| `ted-notice-documents` | Additive eForms 1.13 lot-level document references with original-language declarations, restrictions, exact source locators and inert URI handling | Actual authorized attachment acquisition, hostile PDF/archive extraction, genuine amendment pairs and decisions |
| `statcan-series` review | Exact retained metadata joins the fixed series coordinate to four dimension members, unit/classification codes and scoped footnotes | Reviewed unit codeset/scalar conversion, classification edition/material crosswalk, partner breakdown, rights and admission |

All new rows remain candidates until existing Ledger admission. A title is not a
restriction, weekly carrier context is not a shipment delay, and an EPA name hit
is not a qualified supplier. Date-only periods remain date-only; no timezone,
midnight, source-publication instant or WLS availability is invented. EPA query IDs
remain transient query metadata, separate from FRS facility identity.

The draft [retained attachment inspection](attachment-inspection.md) adds a
separate owner-only NCP operation for already admitted UTF-8 text and bounded ZIP
members. Existing normalizer outputs and reference-only TED identities are
unchanged. PDF extraction and actual attachment acquisition remain unqualified.

The TED extension uses a separate source/profile and candidate namespace. Existing
`ted-notice` outputs are unchanged, so historical normalization replay does not gain
new fields or change hashes. References are not downloaded. Credentials, query
strings, fragments, unsupported schemes and local-address references do not become
display links. Embedded attachment data is quarantined. Missing bytes are explicit;
there is no inferred attachment digest or claim that its requirements were read.

`tools/prepare_source_review.py` creates a private, create-only review draft from
exact retained captures and source evidence. Its six action gates, product/purpose
scope and reviewer fields remain unqualified. It cannot authorize collection,
commercial use, redistribution, ACL access or admission. The STB metadata currently
has null licence fields. The retained `seaway-terms` capture is the publisher privacy policy at
`https://greatlakes-seaway.com/en/privacy-policy/`. The endpoint id is unchanged
so the capture binding still matches. Reuse terms are UNVERIFIED. An ownership
paragraph inside that privacy policy is not a reviewed reuse instrument. EPA service documentation was captured; the separate terms transport
returned HTTP 503 and its failure receipt is retained. Official terms were also
inspected through the linked primary page, without substituting that browser
representation for a successful exact-byte collector receipt.

Primary references inspected on 19 October 2026:

- [STB rail service reports](https://www.stb.gov/reports-data/rail-service-data/)
  and [EP 724 portal metadata](https://opendata.stb.gov/api/explore/v2.1/catalog/datasets/ep724-public-data).
- [Seaway notices](https://greatlakes-seaway.com/en/news-and-information/notices/seaway-notices/)
  and the [privacy policy](https://greatlakes-seaway.com/en/privacy-policy/) captured under the id `seaway-terms`. Reuse terms remain UNVERIFIED.
- [EPA ECHO services](https://echo.epa.gov/tools/web-services)
  and [EPA disclaimers](https://www.epa.gov/web-policies-and-procedures/epa-disclaimers).
- [TED eForms 1.13 schema, procurement documents §8.3.12](https://docs.ted.europa.eu/eforms/1.13/schema/all-in-one.html).

Tests combine genuine response bytes with expressly authored adversarial mutations.
The persistent integration uses isolated technical-fixture reviewers/rights, not an
owner acceptance or production admission. It checks replay tampering, purpose
denial, restart, immutable NCP reopening and revocation. None of these closes T19,
T20, T21 or a genuine product dossier.

## Static PDF and binary capture continuation

The additive pinned PDF profile and three fixed Seaway reference-to-binary-DAF
capture bindings are implemented separately from the original text/ZIP profile.
Exact index references and current source/action/product/purpose qualifications are
required; original binary identity is distinct from the lossless DAF envelope.
No actual source rights, notice predecessor/effectivity or canonical admission is
implied. Bounded attempts retain retry/cancellation outcomes. EPA terms research
still returns HTTP 503. See `attachment-inspection.md` and the full-continuation
report; the whole genuine source packs remain unaccepted.

## StatCan coordinate review

The create-only `statcan-series` review profile binds the original series and
metadata capture digests, source clocks and fixed endpoints. Dimension position IDs
resolve `7.1.6.1.0.0.0.0.0.0` to Ontario, Import, Basic and industrial chemical,
plastic and rubber products, and All countries. Structural JSON locators preserve
exact UTF-8 byte spans, including French labels. Conflicting dimension/member IDs,
terminated selections, frequency mismatches and ambiguous footnote links refuse.
The same footnote ID in different table/dimension scopes remains distinct.

The retained metadata declares unit code 81, classification C15 and NAPCS 2022
footnotes. These are source declarations, not a reviewed unit map or material
crosswalk. Scalar code 3 and decimal precision 0 remain unapplied. The original
import footnote distinguishes province of clearance from consumption. HTML in
footnotes is inert text; links are not fetched. Offsetless release text stays a
representation, and all-country totals remain ineligible for concentration analysis.
The existing normalizer output and canonical identities are unchanged. No review
draft grants any of the six rights actions, ACL access or admission.
