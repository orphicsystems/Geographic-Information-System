# Retained attachment inspection

The fixed `wls.attachment.inspect.v1` operation inspects an already admitted
`wls:source-attachment` through the existing native NCP worker. It does not fetch
documents or interpret a URI as acquisition permission. This is a bounded draft
contribution to T12/T15/T21; it does not complete a source pack or genuine dossier.

The owner command is:

```
node tools/inspect_attachment.mjs LEDGER_ROOT OWNER_REQUEST_JSON
```

The request has exactly `inputRef`, `product`, `purpose`, `cutoff`, `authority`,
and `conditions`, with optional `profile` selecting the original text/ZIP operation
or the separately registered `wls.attachment.inspect-pdf.v1` operation. There is no
default reviewer, caller-selected executable, raw payload or URL. The command is not exposed through HTTP,
browser credentials or MCP.

The retained attachment contains its original bytes. Metadata binds `mediaType`,
`purpose` and `accessBinding: {qualificationRef, sourceId}`; `inputRefs` can retain
its source/notice dependencies. Every non-policy dependency must independently
carry the same explicit purpose and a record-scoped qualification. All access,
retention, transformation and internal-display permissions must hold at the
requested cutoff and now. Original bytes, qualification and reviewed terms must
already be admitted by the cutoff. Test reviewers are not operational grants.

The initial profile accepts UTF-8 `text/plain` and `application/zip` containers
with regular `.txt`/`.md` members. It preserves original text, Unicode and line
endings; content is inert text. Container digest, member index/path, decoded member
digest and byte-space declaration are separate. Decoded ZIP offsets are never
presented as offsets into compressed source bytes. No translation, requirement
judgment, revision relation, effective restriction or canonical assertion is inferred.

Limits are 32 KiB input, 16 ZIP entries, 16 KiB combined decoded text, eight path
segments, 192 characters per member name and 100:1 maximum declared expansion.
ZIP supports only stored/deflate methods, bounded reads, CRC checks and complete
deflate streams. A forged short size and prefix CRC cannot hide trailing decoded
content. File/directory conflicts, case-fold duplicates, traversal, absolute paths,
backslashes, special files, encryption, ZIP extra features, nested binary/archive
content, unsafe control characters, malformed UTF-8 and unsupported members
quarantine the whole attachment without partial extracted output. No member is
written to disk. The standard CPU process/time/memory/cancellation limits apply;
the process host is trusted-code isolation, not an OS network sandbox.

The original profile continues to quarantine PDF as `attachment-pdf-not-enabled`.
The explicit PDF profile uses pypdf 6.21.1, with its wheel hash locked and every
installed Python source file checked against `source-registry/pdf-runtime.json`.
The native process loads no cached bytecode. The BSD-3-Clause notice is retained in
`docs/qualification/pypdf-LICENSE.txt`.

PDF input is limited to 32 KiB, 16 pages, 1,024 objects, 8,192 traversal nodes,
128 KiB per decoded stream, 256 KiB combined decoded streams and 16 KiB page text.
Only unfiltered or FlateDecode streams are supported. Parser warnings, encryption,
incremental updates, compressed object streams, forms, actions, external references,
embedded files, malformed structures and exceeded limits quarantine the whole input.
Orphaned objects are checked too. Empty/image-only PDFs refuse text extraction.
Page locators explicitly address `derived-pdf-page-text`, with one-based page
numbers and separate original-PDF and derived-text digests. Extraction is not OCR,
translation, visual-layout fidelity or a judgment of requirements/restrictions.

`tools/capture_attachment.py` supplies a separate fixed-source capture boundary
for three Seaway notice references. It verifies an exact retained index entry and
requires current source-specific action/product/purpose qualification before
fetching and again after the response. Native DAF retains a lossless base64 envelope;
the envelope identity is not the original PDF identity. Capture does not admit or
parse the attachment. Retry/backoff and process-local origin scheduling preserve
individual attempts, cancellation and partial outcomes. No source document can
expand the fixed endpoint registry. Genuine notice/revision qualification, larger
documents, OCR and additional archive/PDF formats remain open.

The command retains the exact native execution/result bytes, including quarantine
or cancellation, in the existing Ledger occurrence path. A policy change during
retention prevents delivery while preserving the outcome. The owner-library
`reopenAttachmentRetained(ledger, {id, product, purpose})` verifies the original
payload binding and current rights, and reopens the same native IDs without a
new parser run or admission. Explicit new inspection creates a distinct occurrence.

Validation uses authored text/ZIP adversarial fixtures, actual process execution,
native Ledger retention/restart, purpose and temporal refusals, expiry/revocation,
retention-time revocation, cancellation and the maximum escaped-text transport.
No genuine-source rights, publisher attestation or operational acceptance is claimed.
