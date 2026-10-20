"""Additive eForms document-reference profile; never fetches an attachment.

The historical ted-notice normalizer stays byte-for-byte compatible. This new
source profile must be separately qualified and admitted through the same Ledger.
"""
import ipaddress
import re
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET


def display_uri(value):
    if value is None:
        return None, 'missing-source-uri'
    if len(value) > 2048 or any(ord(c) <= 32 or ord(c) == 127 for c in value) or '\\' in value:
        return None, 'unsafe-source-uri'
    try:
        u = urlsplit(value)
        if (u.scheme != 'https' or not u.hostname or u.username is not None
                or u.password is not None or u.port not in (None, 443)
                or u.query or u.fragment or '%' in u.netloc):
            return None, 'unqualified-source-uri'
        host = u.hostname.lower()
        if (not re.fullmatch(r'[a-z0-9.-]+', host) or '..' in host or '.' not in host
                or re.fullmatch(r'[0-9.]+', host)
                or host.endswith(('.localhost', '.local', '.internal', '.test', '.invalid'))):
            return None, 'nonpublic-source-uri'
        try:
            ipaddress.ip_address(host)
        except ValueError:
            pass
        else:
            return None, 'literal-address-source-uri'
    except ValueError:
        return None, 'unsafe-source-uri'
    return value, 'reference-only-not-authorized-for-fetch'


def ted_notice_documents(raw, capture):
    from .source_normalizers import ted_notice
    rows = ted_notice(raw, capture)  # same schema/identity/XML safety checks
    root = ET.fromstring(raw)
    ns = {'cbc': 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2',
          'cac': 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2',
          'ext': 'urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2',
          'efext': 'http://data.europa.eu/p27/eforms-ubl-extensions/1',
          'efac': 'http://data.europa.eu/p27/eforms-ubl-extension-aggregate-components/1'}
    def scalar(parent, path):
        found = parent.findall(path, ns)
        if len(found) > 1 or any(len(x) for x in found):
            raise ValueError('ted-document-ambiguous-scalar')
        if not found:
            return None
        value = (found[0].text or '').strip()
        if not value or len(value) > 2048:
            raise ValueError('ted-document-empty-or-long-scalar')
        return value
    total = 0
    for row, lot in zip(rows, root.findall('cac:ProcurementProjectLot', ns), strict=True):
        row['id'] = row['id'].replace('wls:candidate:', 'wls:candidate:ted-documents:', 1)
        references = lot.findall('cac:TenderingTerms/cac:CallForTendersDocumentReference', ns)
        total += len(references)
        if total > 32:
            raise ValueError('ted-document-reference-budget')
        documents, seen = [], set()
        for i, ref in enumerate(references):
            identity = scalar(ref, 'cbc:ID')
            if identity is None or len(identity) > 512 or identity in seen:
                raise ValueError('ted-document-identity-conflict')
            seen.add(identity)
            if ref.findall('.//cbc:EmbeddedDocumentBinaryObject', ns):
                raise ValueError('ted-embedded-attachment-quarantined')
            attachments = ref.findall('cac:Attachment', ns)
            if len(attachments) > 1 or (attachments and len(attachments[0].findall('cac:ExternalReference', ns)) > 1):
                raise ValueError('ted-document-ambiguous-attachment')
            uri, uri_status = display_uri(scalar(ref, 'cac:Attachment/cac:ExternalReference/cbc:URI'))
            ext = 'ext:UBLExtensions/ext:UBLExtension/ext:ExtensionContent/efext:EformsExtension/'
            languages = {}
            for key, path in [('official', 'efac:OfficialLanguages'), ('unofficial', 'efac:NonOfficialLanguages')]:
                values = []
                for node in ref.findall(ext + path + '/cac:Language', ns):
                    language = scalar(node, 'cbc:ID')
                    if language is None or not re.fullmatch('[A-Z]{3}', language) or language in values:
                        raise ValueError('ted-document-language')
                    values.append(language)
                if len(values) > 16:
                    raise ValueError('ted-document-language-budget')
                languages[key] = values
            docs_type = scalar(ref, 'cbc:DocumentType')
            documents.append({'referenceId': row['id'] + ':document:' + str(i),
                              'sourceDocumentId': identity, 'noticeId': row['noticeId'],
                              'noticeVersion': row['noticeVersion'], 'procedureId': row['procedureId'],
                              'lotId': row['lotId'], 'sourceDocumentType': docs_type,
                              'sourceRestrictionDeclared': docs_type == 'restricted-document',
                              'sourceRestrictionReason': scalar(ref, 'cbc:DocumentTypeCode'),
                              'languages': languages, 'displayUri': uri, 'uriStatus': uri_status,
                              'sourceLocator': 'UBL:ProcurementProjectLot/' + row['lotId']
                                               + '/TenderingTerms/CallForTendersDocumentReference/' + str(i),
                              'collectionState': 'not-collected', 'retrievalAuthorized': False,
                              'attachmentDigest': None, 'canonicalAttachmentRef': None})
        row['documentReferences'] = documents
        row['documentReferenceProfile'] = 'wls:ted-eforms-1.13-documents.v1'
        row['documentCoverage'] = 'lot-declared-references-only'
        row['limitations'] = row['limitations'] + [
            'A document reference is not retained attachment bytes, an access grant or extracted requirements.',
            'Procedure-level or other document references are not implicitly inherited by a lot.',
            'Unsafe or query-bearing document URIs remain only in retained original source evidence.']
    return rows
