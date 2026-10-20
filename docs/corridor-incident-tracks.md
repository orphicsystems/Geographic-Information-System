# Original corridor incident tracks

Both workbenches display the original admitted `wls.corridor-evidence.v1`
result. They do not rerun its analysis or infer current route clearance.
The original dispatch time, direction and mode remain separate from the
input and display cutoffs. The existing exact projection and result identities,
coverage disclosure, original JSON and source permission checks remain in use.

The shared presentation contract accepts at most 2,048 original events within
the existing 1 MiB strict JSON wire bound. IDs and optional clock strings are
limited to 256 UTF-8 bytes, source summary and wait strings to 16 KiB,
route nodes to 256, modes to 64, and limitations to 16 bounded strings.
IDs use the same explicit whitespace semantics in TypeScript and Rust.
Duplicate IDs, conflicting or foreign applicability references, malformed
consumed fields and contradictory cutoff/dispatch membership refuse the result.
The original lists are validated, not reconstructed from the displayed input
page. Supersession can involve original eligible records outside that page.

Event time, availability and effective start are separate ordering choices.
Known instants sort chronologically, with original UTF-8 record IDs breaking
ties. Missing and unsupported clocks follow known clocks. Calendar-invalid,
unsupported-precision or otherwise unrecognized optional source clocks retain
their original text and an explicit unsupported label. No clock substitutes
for another. Exact milliseconds and offset strings remain intact.

Each record exposes its separate event, publisher publication, receipt,
availability, admission, effective-start and effective-end clocks. Original
end kind, reported/projected/evidence status, source ID, explicit predecessor,
summary and wait text remain separately labeled. A null or absent end is
unknown; it never creates a continuous interval or an ongoing-event claim.
`No Delay` stays the publisher-shaped text, not a numerical zero.

The three classification labels describe only the original result:
“Listed by original analysis”, “Original possible match”, and
“Not in original applicability lists”. They do not establish physical
applicability, a supersession chain that was not recorded, or source clearance.
Legacy results without an end-kind field retain their original classification
and show that the end kind was not recorded.

Browser tracks use finite 24-record windows, ordinary keyboard controls and
a keyboard-scrollable table region. Paging, clock ordering and the separate
input table's text search preserve the exact global selection and original
analysis denominator. A reveal control returns to the selected record's
window. Evidence controls select only the identical original ID in the
current input page; absent records receive an explicit unavailable label.
The native production widget virtualizes its record list and shows the
selected original record's clocks and source fields below it. It also refuses
substitute selection when the exact ID is absent from the input page.

Existing request, view and access generations fence late replies. Cutoff intent
clears the browser tracks immediately. Native reads use the existing bounded
background worker and five-second permission refresh. Source revocation clears
the retained result. Existing saved investigations retain the exact selected
input ID and cutoff; reopening reads the original result under current access.
Presentation ordering is local and is not an additional saved authority.

The shared 46-case corpus covers differing clock order, offsets, milliseconds,
missing/unsupported clocks, explicit original lists, finite and unknown ends,
supersession, UTF-8 ties, malformed fields and the 2,048-event bound. Rust runs
the same cases through both Serde and the strict HTTP codec. A real Egui
pointer test checks virtualized rendering and exact selection. Browser and
native walkthroughs use authored CBSA-shaped reports through original
normalization, Ledger admission and NCP. Their source and permission fixtures
do not establish genuine publisher rights, physical incidents, production,
physical hardware or named assistive-technology acceptance.
