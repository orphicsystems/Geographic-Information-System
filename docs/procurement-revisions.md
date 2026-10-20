# Reviewed procurement revision execution

The TED parser now retains eForms 1.13 BT-758, change reason, original-language
change descriptions, affected sections and procurement-document change declarations.
The inspected primary reference is
https://docs.ted.europa.eu/eforms/1.13/schema/change-notice.html . The supported
document structure and notice categories were checked against
https://docs.ted.europa.eu/eforms/1.13/schema/schemas.html . These references are
parser design evidence, not an access grant or complete XSD validation.

Duplicate scalar identities/versions, duplicate lots, misplaced/multiple Changes
blocks and an asserted document change without its date refuse. Declared source
notice identifiers stay separate from canonical row IDs. A cancellation or intent
to cancel cannot become an actionable open lot. An award remains an award.

`analyzeRetained` accepts an optional bounded `reviewScopes` list for procurement.
The existing Ledger review resolver independently resolves those scopes at the
input cutoff. Only one accepted head can supply a revision edge. Provider,
procedure, lot and both exact normalized row IDs must agree; the review and its
predecessors must cite source documents inside the operation's qualified inputs.
Conflicting/missing reviews refuse. No source string or provider order becomes a
review automatically.

The NCP input closure now includes selected decision records. Derived rows retain
`sourceAvailableAt`, their later usable clock, decision dependencies and
`revisionDecisionRefs`; original normalized bytes are unchanged. The product
operator detects missing predecessors, cycles, disconnected chains and forks and
marks those groups nonactionable. It still groups demand by procedure and lot.

Reviewed projections use `wls.recorded-projection.v3`, retaining exact decision
membership and scopes. Readers reopen those same reviews at the original input
cutoff. Existing v2 projections remain supported. Browser/native details preserve
the source's `noticeVersion` and `originalLanguage`, and comparisons include status
changes even when reported wording did not change.

`tests/procurement-retention.test.mjs` runs actual persistent Ledger and NCP over
authored structural notices, checks original bytes, reviewed cancellation,
projection restart and computation-free reopen. The genuine retained TED award
fixture is a separate parser check. Neither is an accepted genuine amendment-chain
dossier; CanadaBuys access, qualified genuine revision pairs, attachment processing
and decision usefulness remain open.

The additive `ted-notice-documents` profile now retains explicit lot-level
CallForTendersDocumentReference metadata under a distinct candidate namespace.
It keeps official/unofficial language declarations and source restriction flags,
quarantines embedded payloads and withholds unsafe or query-bearing display URIs.
It performs no fetching or attachment-text inference. Existing `ted-notice`
normalization and native hashes are unchanged. See `source-packs.md` for the exact
profile and tests; retained attachment bodies and genuine revision acceptance
remain required.
