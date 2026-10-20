"""Authored adversarial PDFs, not genuine procurement or rights evidence."""
import hashlib
import io
import json
from pathlib import Path
import sys
import threading
import zlib
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'python'))
from wls.pdf_attachments import inspect_pdf, MAX_STREAM


def pdf(text=b'Original 2 mm', *, content=None, catalog=b'', extras=(), filter_name=b'', pages=1):
    if content is None:
        content = b'BT /F1 12 Tf 72 720 Td (' + text + b') Tj ET'
    objects = [b'<< /Type /Catalog /Pages 2 0 R ' + catalog + b' >>',
        b'<< /Type /Pages /Count ' + str(pages).encode() + b' /Kids [' + b'3 0 R ' * pages + b'] >>',
        b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
        b'<< /Length ' + str(len(content)).encode() + filter_name + b' >>\nstream\n' + content + b'\nendstream', *extras]
    output = bytearray(b'%PDF-1.7\n'); offsets = [0]
    for i, obj in enumerate(objects, 1):
        offsets.append(len(output)); output.extend(str(i).encode() + b' 0 obj\n' + obj + b'\nendobj\n')
    xref = len(output); output.extend(b'xref\n0 ' + str(len(offsets)).encode() + b'\n0000000000 65535 f \n')
    for offset in offsets[1:]: output.extend(f'{offset:010} 00000 n \n'.encode())
    output.extend(b'trailer\n<< /Size ' + str(len(offsets)).encode() + b' /Root 1 0 R >>\nstartxref\n' + str(xref).encode() + b'\n%%EOF\n')
    return bytes(output)


def payload(raw):
    return {'inputRef': 'fixture:pdf', 'mediaType': 'application/pdf',
        'sourceDigest': 'sha256:' + hashlib.sha256(raw).hexdigest(), 'rawBytesHex': raw.hex()}


def refused(raw, reason=None):
    result = inspect_pdf(payload(raw))
    assert result['status'] == 'quarantined' and result['members'] == []
    if reason: assert result['reason'] == reason


def test_exact_derived_page_text_and_original_digest_are_distinct():
    raw = pdf(b'\xc9paisseur 2 mm')
    result = inspect_pdf(payload(raw))
    assert result['status'] == 'extracted'
    page = result['members'][0]
    assert page['text'] == 'Épaisseur 2 mm'
    assert page['contentDigest'] != result['sourceDigest']
    assert page['locator'] == {'sourceDigest': payload(raw)['sourceDigest'], 'pageNumber': 1,
        'byteStart': 0, 'byteEnd': len(page['text'].encode()), 'byteSpace': 'derived-pdf-page-text'}
    content = b'BT /F1 12 Tf 72 720 Td (Original 2 mm) Tj ET'
    compressed = inspect_pdf(payload(pdf(content=zlib.compress(content), filter_name=b' /Filter /FlateDecode')))
    assert compressed['members'][0]['text'] == 'Original 2 mm'


@pytest.mark.parametrize('catalog', [b'/OpenAction 6 0 R', b'/AA <<>>', b'/AcroForm <<>>', b'/XFA (x)', b'/J#53 (source-secret)', b'/Names << /EmbeddedFiles <<>> >>'])
def test_active_external_forms_and_embedded_content_are_quarantined(catalog):
    refused(pdf(catalog=catalog, extras=[b'<< /S /JavaScript /JS (source-secret) >>']), 'pdf-active-or-external-content')


def test_orphaned_active_content_and_external_file_references_are_not_ignored():
    refused(pdf(extras=[b'<< /S /URI /URI (https://example.invalid/secret) >>']), 'pdf-active-or-external-content')
    refused(pdf(filter_name=b' /F (file:///etc/passwd)'), 'pdf-active-or-external-content')


def test_corruption_incremental_encryption_filters_and_empty_images_refuse():
    refused(b'%PDF-1.7\ninvalid\n%%EOF\n', 'pdf-malformed-or-resource-limit')
    refused(pdf() + b'\nsecond revision\n%%EOF', 'pdf-incremental-or-ambiguous-boundary')
    refused(pdf() + b'not-pdf', 'pdf-file-boundary')
    refused(pdf(content=b'abc', filter_name=b' /Filter /LZWDecode'), 'pdf-stream-filter')
    refused(pdf(content=b''), 'pdf-no-extractable-text')
    from pypdf import PdfReader, PdfWriter
    writer = PdfWriter(); writer.append(PdfReader(io.BytesIO(pdf()))); writer.encrypt('fixture-password')
    out = io.BytesIO(); writer.write(out)
    refused(out.getvalue(), 'pdf-encrypted')


def test_stream_page_text_object_and_cycle_budgets_refuse_without_partial_text():
    refused(pdf(content=zlib.compress(b'x' * (MAX_STREAM + 1)), filter_name=b' /Filter /FlateDecode'), 'pdf-malformed-or-resource-limit')
    refused(pdf(b'x' * 16385), 'pdf-text-budget')
    refused(pdf(pages=17), 'pdf-page-budget')
    # Self-referential page tree fails safely instead of hanging extraction.
    raw = pdf().replace(b'/Kids [3 0 R ]', b'/Kids [2 0 R ]')
    refused(raw)


def test_pdf_contract_pins_native_identity_reopen_and_cancel():
    from wls.runtime import bind_ncp, host
    from wls.ncp import domain_recording, execute, reopen
    registry = bind_ncp(); p = payload(pdf()); run = domain_recording(p, [p['inputRef']], mode='synthetic-main')
    selection = {'revision': 0, 'channel': 'event', 'interval_s': [0, 1]}
    execution, result = execute(registry, run, selection, 'wls.attachment.inspect-pdf.v1', p)
    assert execution['status'] == 'completed' and result['data']['nativeOutput']['status'] == 'extracted'
    assert reopen(execution, result) == result
    workers = host().workers
    assert workers['wls.attachment.inspect.v1'].code_digest != workers['wls.attachment.inspect-pdf.v1'].code_digest
    assert any('pypdf/_reader.py' in path for path, _ in workers['wls.attachment.inspect-pdf.v1'].code_files)
    cancelled = threading.Event(); cancelled.set()
    execution, result = execute(bind_ncp(cancelled=cancelled), run, selection, 'wls.attachment.inspect-pdf.v1', p)
    assert execution['refusal']['code'] == 'worker_cancelled' and result is None
    with pytest.raises(ValueError, match='pdf-media-contract'):
        inspect_pdf({**p, 'mediaType': 'text/plain'})
    with pytest.raises(ValueError, match='source-digest'):
        inspect_pdf({**p, 'sourceDigest': 'sha256:' + '0' * 64})


def test_maximum_pdf_wire_reopens_without_truncation():
    from wls.runtime import bind_ncp
    from wls.ncp import domain_recording, execute, reopen
    registry = bind_ncp()
    raw = pdf(b'x' * 16384)
    # Padding after EOF whitespace is legal and retained, never trimmed for digest.
    raw += b'\n' * (32768 - len(raw)); p = payload(raw)
    run = domain_recording(p, [p['inputRef']], mode='synthetic-main')
    execution, result = execute(registry, run, {'revision': 0, 'channel': 'event', 'interval_s': [0, 1]}, 'wls.attachment.inspect-pdf.v1', p)
    assert result['data']['nativeOutput']['members'][0]['byteLength'] == 16384
    assert reopen(execution, result) == result
    assert len(json.dumps({'action': 'reopen-retained', 'occurrence': {'schema': 'wls.ncp-domain-occurrence.v1', 'recording': run, 'execution': execution, 'result': result}}).encode()) < 1048576
