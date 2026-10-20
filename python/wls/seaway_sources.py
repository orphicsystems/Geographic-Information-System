"""Pinned HTML index profile; notice titles are never navigation restrictions."""
from datetime import date
import html
import re


def seaway_notices(raw, capture):
    from .source_normalizers import base, support
    if len(raw) > 262144:
        raise ValueError('seaway-index-byte-budget')
    raw.decode('utf-8', errors='strict')
    blocks = list(re.finditer(rb'<div\s+class="post-block-singlerow"\s*>(.*?)</div>', raw, re.S))
    if not 1 <= len(blocks) <= 40:
        raise ValueError('seaway-index-structure-or-row-budget')
    # Profile is the explicitly inspected English Seaway Notices index, not
    # regional shipping/radio messages or a generic HTML scraper.
    if b'Seaway Notices' not in raw:
        raise ValueError('seaway-index-family')
    rows, seen = [], set()
    months = {v: i + 1 for i, v in enumerate(('January', 'February', 'March', 'April',
              'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'))}
    next_page = bool(re.search(rb'<link\s+rel="next"\s+href="https://greatlakes-seaway\.com/en/news-and-information/notices/seaway-notices/page/[0-9]+/"', raw))
    for i, match in enumerate(blocks):
        block = match[1]
        if len(block) > 8192:
            raise ValueError('seaway-entry-byte-budget')
        titles = re.findall(rb'<h3\s+class="title"\s*>\s*<a\s+href="([^"]+)"[^>]*>([^<]+)</a>\s*</h3>', block)
        dates = re.findall(rb'<p\s+class="date"\s*>([^<]+)</p>', block)
        if len(titles) != 1 or len(dates) != 1:
            raise ValueError('seaway-entry-ambiguous-or-missing')
        uri, title = (html.unescape(v.decode('utf-8')).strip() for v in titles[0])
        if not re.fullmatch(r'https://greatlakes-seaway\.com/wp-content/uploads/\d{4}/\d{2}/[A-Za-z0-9_.-]+\.pdf', uri):
            raise ValueError('seaway-document-reference-policy')
        identity = re.fullmatch(r'(\d{4})\s*[–-]\s*#([1-9][0-9]*)\s+(.+)', title)
        original_date = html.unescape(dates[0].decode('utf-8')).strip()
        calendar = re.fullmatch(r'([A-Za-z]+) ([0-9]{1,2}), ([0-9]{4})', original_date)
        if not identity or not calendar or calendar[1] not in months:
            raise ValueError('seaway-title-or-date-profile')
        calendar_date = date(int(calendar[3]), months[calendar[1]], int(calendar[2])).isoformat()
        key = (identity[1], identity[2])
        if key in seen:
            raise ValueError('seaway-notice-index-conflict')
        seen.add(key)
        row = base(raw, capture, i)
        row.update(product='corridor', kind='seaway-notice-index-entry',
                   identity={'namespace': 'seaway:general-season-notice',
                             'providerKey': identity[1] + ':' + identity[2], 'resolution': 'source-index-candidate'},
                   title=title, season=identity[1], noticeNumber=identity[2], documentUri=uri,
                   indexDate={'date': calendar_date, 'original': original_date, 'precision': 'date',
                              'timezone': None, 'basis': 'index-displayed-date-not-publication-instant'},
                   noticeContentRetained=False, noticeContentDigest=None, supersedes=None,
                   routeNodes=[], direction='both', modes=['marine-context'],
                   effectiveFrom=None, effectiveTo=None, effectiveEndKind='unknown',
                   latitude=None, longitude=None, summary=title,
                   pagination={'returnedCount': len(blocks), 'hasMore': next_page,
                               'coverage': 'index-page-only-not-full-notice-coverage'},
                   support=[support(raw, match.start(), match.end())],
                   limitations=['The index title/date is not a retained notice body or a precise publication instant.',
                                'Revised/cancellation wording does not create a reviewed predecessor or effective interval.',
                                'No draft, speed, route, closure or current operating condition is inferred from a title.',
                                'General notices do not establish coverage of regional notices to shipping or radio messages.'])
        rows.append(row)
    return rows
