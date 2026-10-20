"""Static, bounded PDF text derivation. Call through the resource-limited NCP worker.

No rendering, OCR, links, scripts, external files, form execution or repair mode.
Page text is a derived representation, never an original PDF byte span.
"""
import io
import json
import logging

from .attachments import attachment_bytes, sha, Quarantine, MAX_TEXT

MAX_PAGES = 16
MAX_OBJECTS = 1024
MAX_STREAM = 131072
MAX_DECODED = 262144
MAX_NODES = 8192
FORBIDDEN = frozenset(('/AA', '/OpenAction', '/JS', '/JavaScript', '/Launch',
    '/SubmitForm', '/ImportData', '/GoToR', '/GoToE', '/URI', '/EmbeddedFiles',
    '/EmbeddedFile', '/Filespec', '/RichMedia', '/XFA', '/AcroForm', '/Encrypt',
    '/EF', '/F', '/FFilter', '/FDecodeParms', '/ObjStm'))


class ParserWarnings(logging.Handler):
    def __init__(self):
        super().__init__(); self.count = 0

    def emit(self, record):
        self.count += 1


def _pages(raw, source_digest):
    from pypdf import PdfReader, apply_configuration
    from pypdf.generic import ArrayObject, DictionaryObject, IndirectObject, NameObject, StreamObject
    if not raw.startswith((b'%PDF-1.', b'%PDF-2.')) or not raw.rstrip().endswith(b'%%EOF'):
        raise Quarantine('pdf-file-boundary')
    # This profile deliberately excludes incremental updates and object streams.
    # A separate reviewed revision must be captured as its own source document.
    if raw.count(b'%%EOF') != 1:
        raise Quarantine('pdf-incremental-or-ambiguous-boundary')
    with apply_configuration(maximum_declared_stream_length=MAX_STREAM,
            array_based_stream_maximum_output_length=MAX_STREAM,
            array_maximum_element_count=MAX_OBJECTS, dictionary_maximum_element_count=MAX_OBJECTS,
            zlib_maximum_output_length=MAX_STREAM, zlib_maximum_recovery_input_length=1,
            stream_filters_maximum_length=1, stream_decoding_work_maximum_length=MAX_STREAM,
            stream_parsing_work_maximum_count=32768, page_tree_maximum_entries=64,
            page_tree_maximum_depth=16, xform_maximum_invocations_per_extraction=32,
            jbig2dec_binary=None, disable_legacy_handling=True):
        reader = PdfReader(io.BytesIO(raw), strict=True)
        if reader.is_encrypted:
            raise Quarantine('pdf-encrypted')
        if reader.xref_objStm or '/Prev' in reader.trailer:
            raise Quarantine('pdf-compressed-or-incremental-objects')
        refs = [(generation, number) for generation, entries in reader.xref.items()
                for number in entries if generation != 65535 and number != 0]
        if not 1 <= len(refs) <= MAX_OBJECTS:
            raise Quarantine('pdf-object-budget')
        seen, nodes, decoded = set(), 0, 0

        def walk(value, depth=0):
            nonlocal nodes, decoded
            nodes += 1
            if nodes > MAX_NODES or depth > 32:
                raise Quarantine('pdf-structure-budget')
            if isinstance(value, IndirectObject):
                key = (value.generation, value.idnum)
                if key in seen:
                    return
                seen.add(key)
                walk(value.get_object(), depth + 1)
            elif isinstance(value, DictionaryObject):
                if FORBIDDEN.intersection(value):
                    raise Quarantine('pdf-active-or-external-content')
                if isinstance(value, StreamObject):
                    filters = value.get('/Filter')
                    if isinstance(filters, ArrayObject) and len(filters) == 1:
                        filters = filters[0]
                    if filters not in (None, '/FlateDecode') or '/DecodeParms' in value:
                        raise Quarantine('pdf-stream-filter')
                    content = value.get_data()
                    decoded += len(content)
                    if len(content) > MAX_STREAM or decoded > MAX_DECODED:
                        raise Quarantine('pdf-decoded-budget')
                for key, child in value.items():
                    # Parent/backreferences are visited once through seen refs.
                    walk(key, depth + 1); walk(child, depth + 1)
            elif isinstance(value, ArrayObject):
                for child in value:
                    walk(child, depth + 1)
            elif isinstance(value, NameObject) and value in FORBIDDEN:
                raise Quarantine('pdf-active-or-external-content')

        walk(reader.trailer)
        # Also inspect orphaned objects; unreachable active content is quarantined.
        for generation, number in refs:
            walk(IndirectObject(number, generation, reader))
        if not 1 <= len(reader.pages) <= MAX_PAGES:
            raise Quarantine('pdf-page-budget')
        pages, total = [], 0
        for index, page in enumerate(reader.pages):
            text = page.extract_text(extraction_mode='plain')
            encoded = text.encode('utf-8', errors='strict'); total += len(encoded)
            if total > MAX_TEXT:
                raise Quarantine('pdf-text-budget')
            if any(ord(c) < 32 and c not in '\t\r\n' or ord(c) == 127 for c in text):
                raise Quarantine('pdf-text-control-character')
            pages.append({'path': None, 'mediaType': 'text/plain', 'text': text,
                'byteLength': len(encoded), 'contentDigest': sha(encoded),
                'locator': {'sourceDigest': source_digest, 'pageNumber': index + 1,
                    'byteStart': 0, 'byteEnd': len(encoded), 'byteSpace': 'derived-pdf-page-text'}})
        if not total:
            raise Quarantine('pdf-no-extractable-text')
        return pages


def inspect_pdf(payload):
    raw = attachment_bytes(payload)
    if payload['mediaType'] != 'application/pdf':
        raise ValueError('pdf-media-contract')
    result = {'schema': 'wls.pdf-inspection.v1', 'inputRef': payload['inputRef'],
        'sourceDigest': payload['sourceDigest'], 'mediaType': 'application/pdf',
        'parser': 'pypdf:6.21.1', 'status': 'extracted', 'reason': None, 'members': [],
        'scope': 'Derived page text; original PDF retained separately. No OCR, translation, visual-layout fidelity, requirement judgment or admission.'}
    logger = logging.getLogger('pypdf'); previous = (logger.handlers, logger.propagate, logger.level)
    warnings = ParserWarnings(); logger.handlers = [warnings]; logger.propagate = False; logger.setLevel(logging.WARNING)
    try:
        result['members'] = _pages(raw, payload['sourceDigest'])
        if warnings.count:
            raise Quarantine('pdf-parser-warning')
        if len(json.dumps(result, ensure_ascii=False).encode()) > 65536:
            raise Quarantine('pdf-output-budget')
    except Quarantine as error:
        result.update(status='quarantined', reason=str(error), members=[])
    except Exception:
        # Parser errors may contain source text/URLs. The bounded disposition is
        # inspectable without disclosing that text through execution diagnostics.
        result.update(status='quarantined', reason='pdf-malformed-or-resource-limit', members=[])
    finally:
        logger.handlers, logger.propagate, logger.level = previous
    return result
