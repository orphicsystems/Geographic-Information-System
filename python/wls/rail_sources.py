"""Bounded STB portal candidates; source reports are not route observations."""
from datetime import date
from decimal import Decimal, InvalidOperation
import re


def stb_service(raw, capture):
    from .source_normalizers import _json, base, support
    if len(raw) > 32768:
        raise ValueError('stb-source-byte-budget')
    document = _json(raw)
    if type(document) is not dict or set(document) != {'total_count', 'results'}:
        raise ValueError('stb-response-profile')
    count, records = document['total_count'], document['results']
    if type(count) is not Decimal or count != count.to_integral_value() or count < 0:
        raise ValueError('stb-total-count')
    if type(records) is not list or not 1 <= len(records) <= 16 or count < len(records):
        raise ValueError('stb-row-budget-or-empty-coverage')
    rows, seen = [], set()
    for i, p in enumerate(records):
        required = {'railroad_mark', 'railroad_name', 'railroad_name_submitted',
                    'measure_name_analytics', 'measure_name_full', 'sub_measure',
                    'sub_measure_analytics', 'fact_value', 'fact_value_analytics',
                    'report_period_start_date', 'report_period_end_date',
                    'report_period_start_date_analytics', 'report_period_end_date_analytics',
                    'measure_confidentiality', 'measure_scale', 'measure_units',
                    'agency_name', 'report_regulation', 'report_collection_frequency'}
        if type(p) is not dict or not required <= set(p):
            raise ValueError('stb-required-source-fields')
        if (p['agency_name'] != 'STB' or p['report_regulation'] != '49_CFR_1250'
                or p['report_collection_frequency'] != 'weekly'
                or p['measure_confidentiality'] != 'Public'):
            raise ValueError('stb-unqualified-source-scope')
        for k in required - {'fact_value', 'fact_value_analytics', 'measure_scale'}:
            if type(p[k]) is not str or not 1 <= len(p[k]) <= 512:
                raise ValueError('stb-required-source-text')
        if not re.fullmatch(r'[A-Z0-9]{1,8}', p['railroad_mark']):
            raise ValueError('stb-railroad-mark')
        dates = {}
        for k in ('report_period_start_date', 'report_period_end_date',
                  'report_period_start_date_analytics', 'report_period_end_date_analytics'):
            if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', p[k]):
                raise ValueError('stb-report-date')
            dates[k] = date.fromisoformat(p[k])
        if any(dates[end] < dates[start] for start, end in [
                ('report_period_start_date', 'report_period_end_date'),
                ('report_period_start_date_analytics', 'report_period_end_date_analytics')]):
            raise ValueError('stb-report-interval')
        scale = p['measure_scale']
        if type(scale) is not Decimal or scale != scale.to_integral_value() or scale <= 0:
            raise ValueError('stb-measure-scale')
        original, analytics = p['fact_value'], p['fact_value_analytics']
        if original is not None and (type(original) is not str or len(original) > 128):
            raise ValueError('stb-original-value')
        missing = original is None or original.strip().lower() in ('', 'nan', 'n/a', 'null')
        value = None
        if not missing:
            if not re.fullmatch(r'[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?', original):
                raise ValueError('stb-unrecognized-value')
            try:
                parsed = Decimal(original)
            except InvalidOperation:
                raise ValueError('stb-original-value') from None
            if not parsed.is_finite() or parsed < 0:
                raise ValueError('stb-nonfinite-or-negative-value')
            value = original  # exact source decimal spelling; no scale application
        if analytics is not None and (type(analytics) is not Decimal or not analytics.is_finite()):
            raise ValueError('stb-analytics-value')
        identity = tuple(p[k] for k in ('railroad_mark', 'measure_name_analytics', 'sub_measure',
                                        'report_period_start_date', 'report_period_end_date'))
        if identity in seen:
            raise ValueError('stb-duplicate-measure-conflict')
        seen.add(identity)
        row = base(raw, capture, i)
        row.update(product='corridor', kind='rail-service-report',
                   identity={'namespace': 'stb:railroad-mark', 'providerKey': p['railroad_mark'],
                             'resolution': 'provider-identified'},
                   railroadName=p['railroad_name'], railroadNameSubmitted=p['railroad_name_submitted'],
                   measure=p['measure_name_analytics'], measureLabel=p['measure_name_full'],
                   subMeasure=p['sub_measure'], subMeasureAnalytics=p['sub_measure_analytics'],
                   value=value, missing=missing, sourceValueOriginal=original,
                   sourceAnalyticsValue=None if analytics is None else str(analytics),
                   analyticsAgrees=None if missing or analytics is None else Decimal(value) == analytics,
                   unit=p['measure_units'], unitQualified=False, sourceMeasureScale=str(scale),
                   reportedPeriod={'startDate': p['report_period_start_date'],
                                   'endDate': p['report_period_end_date'],
                                   'precision': 'date', 'timezone': None,
                                   'boundaryConvention': 'source-reported-unqualified'},
                   analyticsPeriod={'startDate': p['report_period_start_date_analytics'],
                                    'endDate': p['report_period_end_date_analytics']},
                   routeNodes=[], direction='both', modes=['rail-context'],
                   effectiveFrom=None, effectiveTo=None, effectiveEndKind='unknown',
                   latitude=None, longitude=None,
                   pagination={'totalCount': str(count), 'returnedCount': len(records),
                               'hasMore': count > len(records), 'coverage': 'bounded-response-only'},
                   support=[support(raw, pointer='/results/' + str(i))],
                   summary=p['railroad_mark'] + ' / ' + p['measure_name_full'] + ': '
                           + (value if value is not None else 'unavailable') + ' ' + p['measure_units'],
                   limitations=['Carrier-reported weekly context is not a route restriction, shipment ETA or observed delay.',
                                'Carrier methodology, scale and terminal/commodity mappings need independent review.',
                                'Reported dates have no qualified timezone or boundary convention; no midnight is invented.',
                                'Portal modified/processed time is not per-record publication or WLS availability.',
                                'This bounded response is not complete source coverage or permission to redistribute.'])
        rows.append(row)
    return rows
