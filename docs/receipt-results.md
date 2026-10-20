# Receipt ages and bounded result tables

Both clients prepare display order over one original projection page of at most
100 records. Sorting and filtering do not mutate the page, replace its selected
record, expand source authority, or recompute retained analytical denominators.
Filtering applies to this table and its receipt-age counts; the map and retained
analyses keep their original scope.

Receipt age is the committed display cutoff minus the original
`assertion.clocks.received.value`. Publication, event, admission and usable clocks
never fill a missing receipt clock. Supported instants use Gregorian years
0001–9999, explicit UTC `Z`, and either whole seconds or exactly three fractional
digits. Original offset, finer-precision, malformed and non-string values remain
unsupported. Missing values remain unknown. Negative ages are labeled after
cutoff. Milliseconds are preserved in age labels. These are receipt ages, without
claims about publisher age, freshness, source truth or physical validity.

Seven structured count groups separate ages below one hour, one hour to below one
day, one day to below seven days, at least seven days, unknown, unsupported and
after cutoff. Counts cover all matching records in the loaded page, including
rows outside the current visible window. They do not count independent sources.
The browser explicitly discloses a next cursor when more records exist; the
existing native bridge refuses paginated projections instead of silently
truncating them.

Record/version, recorded status, usable time and receipt age can be sorted in
either direction. Unsupported or unknown keys, including negative receipt ages,
remain last in either direction. Original UTF-8 record IDs break ties in ascending
order. Labels fall back from nonempty title to summary to original ID; status
falls back to evidence status. Both clients use the explicit ECMAScript
WhiteSpace/LineTerminator set when testing whether a label or ID is blank:
BOM is blank and NEL is not. Original text is otherwise preserved.
Duplicate or malformed IDs, more than 100 rows,
unsupported cutoffs and queries exceeding 4096 UTF-8 bytes are refused. Filtering
uses lowercase label/ID matching and does not create new identity relationships.

The browser uses ordinary table rows and buttons in finite windows of 24, with
previous/next controls, row indexes, total matching row count, sort semantics and
an exact selected-record reveal control. This is explicit windowing rather than
scroll virtualization. The horizontal scroll region is keyboard-focusable.
Selection outside a filter or window is disclosed and preserved. Callback guards
require the original projection object and access generation. Replaced or
revoked pages cannot be selected through an old row callback. Access loss clears
rows, counts and scope text through the existing lifecycle.

The native workbench uses the production egui virtualized row table and the same
display preparation for arrow-key navigation. Filtering cannot cause an empty
list to select a substitute record. The shared corpus runs through TypeScript,
Serde and the production strict native HTTP parser. A widget-level pointer test
checks exact selection and verifies that a 100-row page does not render all rows.

Software walkthroughs use authored three-product 100-row pages with deliberately
unknown, unsupported and after-cutoff receipt clocks. Browser checks include
keyboard row windows and horizontal scrolling, exact support, preserved
selection, changed cutoffs, delayed responses, mobile forced colors and access
loss. Native checks use the actual HTTP bridge and production widget under
llvmpipe, then explicitly refresh after permission denial and require page and
selection clearing. This fixture does not exercise Ledger/NCP admission, genuine
source clocks, physical GPUs, named assistive technology or production. Earlier
retained graph and product-analysis evidence retains its own provenance.
