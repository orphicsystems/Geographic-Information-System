"""In-memory, closed text/ZIP profile over already retained attachment bytes.

No fetch, filesystem extraction, PDF interpreter, macro, or nested archive loader.
Quarantine is an explicit inspection result, never an empty successful document.
"""
import hashlib
import io
import json
import re
import stat
import struct
import zipfile
import zlib

MAX_INPUT = 32768
MAX_TEXT = 16384
MAX_MEMBERS = 16
MAX_RATIO = 100
FIELDS = {'inputRef', 'sourceDigest', 'mediaType', 'rawBytesHex'}


def sha(raw):
    return 'sha256:' + hashlib.sha256(raw).hexdigest()


class Quarantine(ValueError):
    pass


def text_member(raw, *, source_digest, name=None, index=None):
    if not raw or len(raw) > MAX_TEXT:
        raise Quarantine('attachment-text-budget')
    if raw.startswith((b'%PDF-', b'PK\x03\x04', b'PK\x05\x06', b'PK\x07\x08')):
        raise Quarantine('attachment-nested-or-binary-content')
    try:
        text = raw.decode('utf-8', errors='strict')
    except UnicodeError:
        raise Quarantine('attachment-utf8-required') from None
    if any(ord(c) < 32 and c not in '\t\r\n' or ord(c) == 127 for c in text):
        raise Quarantine('attachment-control-character')
    return {'path': name, 'mediaType': 'text/plain', 'text': text,
            'byteLength': len(raw), 'contentDigest': sha(raw),
            'locator': {'sourceDigest': source_digest, 'memberIndex': index,
                        'memberPath': name, 'byteStart': 0, 'byteEnd': len(raw),
                        'byteSpace': 'source' if name is None else 'decoded-zip-member'}}


def archive_members(raw, source_digest):
    if not raw.startswith(b'PK\x03\x04'):
        raise Quarantine('attachment-zip-signature')
    with zipfile.ZipFile(io.BytesIO(raw), 'r') as archive:
        infos = archive.infolist()
        if not 1 <= len(infos) <= MAX_MEMBERS:
            raise Quarantine('attachment-member-count')
        seen, files, total = set(), [], 0
        for index, info in enumerate(infos):
            name = info.filename
            parts = name.rstrip('/').split('/')
            if (name != info.orig_filename or name.endswith('//') or len(name) > 192 or len(parts) > 8
                    or any(not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._ -]*', p)
                           or p.endswith((' ', '.')) for p in parts)):
                raise Quarantine('attachment-member-path')
            key = name.rstrip('/').casefold()
            if key in seen:
                raise Quarantine('attachment-member-conflict')
            seen.add(key)
            mode = stat.S_IFMT(info.external_attr >> 16)
            if mode not in (0, stat.S_IFDIR if info.is_dir() else stat.S_IFREG):
                raise Quarantine('attachment-special-file')
            if info.flag_bits & ~0x808 or info.extra:
                raise Quarantine('attachment-zip-feature')
            if info.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
                raise Quarantine('attachment-compression-method')
            if info.is_dir():
                if info.file_size or info.compress_size:
                    raise Quarantine('attachment-directory-content')
                continue
            if not name.lower().endswith(('.txt', '.md')):
                raise Quarantine('attachment-member-type')
            total += info.file_size
            if (not 1 <= info.file_size <= MAX_TEXT or total > MAX_TEXT
                    or info.file_size > MAX_RATIO * max(1, info.compress_size)):
                raise Quarantine('attachment-expanded-budget')
            files.append((index, info))
        file_keys = {info.filename.casefold() for _, info in files}
        if any('/'.join(key.split('/')[:i]) in file_keys
               for key in seen for i in range(1, len(key.split('/')))):
            raise Quarantine('attachment-member-conflict')
        if not files:
            raise Quarantine('attachment-no-text-members')
        members = []
        for index, info in files:
            # Bounded streaming verifies CRC and local/central header agreement.
            with archive.open(info) as member:
                decoded = member.read(MAX_TEXT + 1)
            if len(decoded) != info.file_size:
                raise Quarantine('attachment-member-size')
            # ZipExtFile trusts declared file_size as a read ceiling. Also check
            # the entire compressed stream so forged short sizes/CRCs cannot
            # silently truncate a larger document into an accepted prefix.
            offset = info.header_offset
            if offset < 0 or offset + 30 > len(raw):
                raise Quarantine('attachment-corrupt-archive')
            name_len, extra_len = struct.unpack_from('<HH', raw, offset + 26)
            start = offset + 30 + name_len + extra_len
            compressed = raw[start:start + info.compress_size]
            if len(compressed) != info.compress_size:
                raise Quarantine('attachment-member-size')
            if info.compress_type == zipfile.ZIP_STORED:
                complete = compressed
            else:
                decoder = zlib.decompressobj(-15)
                complete = decoder.decompress(compressed, MAX_TEXT + 1)
                if not decoder.eof or decoder.unused_data or decoder.unconsumed_tail:
                    raise Quarantine('attachment-deflate-boundary')
            if complete != decoded:
                raise Quarantine('attachment-member-size')
            members.append(text_member(decoded, source_digest=source_digest,
                                       name=info.filename, index=index))
        return members


def attachment_bytes(payload):
    if (type(payload) is not dict or set(payload) != FIELDS
            or not isinstance(payload['inputRef'], str)
            or not 1 <= len(payload['inputRef']) <= 256 or '\0' in payload['inputRef']
            or not isinstance(payload['rawBytesHex'], str)
            or len(payload['rawBytesHex']) > MAX_INPUT * 2
            or not re.fullmatch(r'(?:[0-9a-f]{2})+', payload['rawBytesHex'])
            or payload['mediaType'] not in ('text/plain', 'application/zip', 'application/pdf')):
        raise ValueError('attachment-input-contract')
    raw = bytes.fromhex(payload['rawBytesHex'])
    if payload['sourceDigest'] != sha(raw):
        raise ValueError('attachment-source-digest')
    return raw


def inspect_attachment(payload):
    raw = attachment_bytes(payload)
    result = {'schema': 'wls.attachment-inspection.v1', 'inputRef': payload['inputRef'],
              'sourceDigest': payload['sourceDigest'], 'mediaType': payload['mediaType'],
              'status': 'extracted', 'reason': None, 'members': [],
              'scope': 'Retained UTF-8 text; no translation, requirement judgment, source rights or canonical admission.'}
    try:
        if payload['mediaType'] == 'application/pdf':
            raise Quarantine('attachment-pdf-not-enabled')
        result['members'] = (archive_members(raw, payload['sourceDigest'])
                             if payload['mediaType'] == 'application/zip' else
                             [text_member(raw, source_digest=payload['sourceDigest'])])
        if len(json.dumps(result, ensure_ascii=False).encode()) > 65536:
            raise Quarantine('attachment-output-budget')
    except Quarantine as error:
        result.update(status='quarantined', reason=str(error), members=[])
    except (zipfile.BadZipFile, zipfile.LargeZipFile, EOFError, zlib.error, UnicodeError):
        result.update(status='quarantined', reason='attachment-corrupt-archive', members=[])
    return result
