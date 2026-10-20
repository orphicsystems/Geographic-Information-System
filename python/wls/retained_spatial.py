"""Read-only native inspection for retained spatial-source occurrences.

This checks identities and byte/input bindings; it is not an independent
attestation of source truth or a second spatial execution.
"""
import hashlib
import re
from .codec import digest, native_loads
from .retained_execution import _inspect_occurrence

SOURCE_OPERATIONS = (
    'wls.geo.inspect-source.v1',
    'wls.geo.read-features.v1',
    'wls.geo.read-raster-window.v1',
)
_HASH = re.compile(r'sha256:[0-9a-f]{64}')
_LIMITATIONS = [
    'Only explicitly supported EPSG:4326 geometry or bounded retained tiled TIFF windows; '
    'no datum-grid, vertical or survey-precision qualification.'
]


def _fields(value, names):
    return type(value) is dict and set(value) == set(names)


def inspect_spatial_source_occurrence(occurrence):
    inspected = _inspect_occurrence(
        occurrence, operations=SOURCE_OPERATIONS, schema='wls.ncp-retained-occurrence.v1')
    return _inspect_spatial_source_bindings(inspected)


def _inspect_spatial_source_bindings(inspected):
    """Shared semantic checks after a fixed native envelope profile is inspected."""
    execution = inspected['execution']
    payload = execution['parameters']['payload']
    refs = inspected['recording']['metadata']['provenance']['artifactRefs']
    if (not _fields(payload, ('inputRef', 'crs', 'verticalDatum', 'payload'))
        or len(refs) != 2 or refs[1] != payload['inputRef']
        or payload['crs'] != 'EPSG:4326' or payload['verticalDatum'] is not None):
        raise ValueError('spatial-source-input-binding')
    operation = execution['operation_id']
    source = payload['payload']
    if operation == 'wls.geo.read-raster-window.v1':
        if (not _fields(source, ('bytesHex', 'level', 'window'))
            or not isinstance(source['bytesHex'], str)
            or not re.fullmatch(r'(?:[0-9a-f]{2}){1,32768}', source['bytesHex'])):
            raise ValueError('spatial-source-raster-input')
    elif not _fields(source, ('source', 'bbox', 'fields')):
        raise ValueError('spatial-source-point-input')
    if inspected['result'] is None:
        return inspected
    binding = inspected['result']['data']['nativeOutput']
    if (not _fields(binding, ('schema', 'nativeResult', 'nativeOutputDigest',
                             'nativeOutputBytesHex', 'workerCodeDigest', 'retainedInputRef', 'scope'))
        or binding['schema'] != 'wls.spatial-worker-binding.v1'
        or binding['retainedInputRef'] != payload['inputRef']
        or not isinstance(binding['workerCodeDigest'], str)
        or not _HASH.fullmatch(binding['workerCodeDigest'])
        or binding['scope'] != 'Bounded geometry computation; caller references are not independent source-truth attestation.'):
        raise ValueError('spatial-source-worker-binding')
    encoded = binding['nativeOutputBytesHex']
    if (not isinstance(encoded, str) or len(encoded) > 98304
        or not re.fullmatch(r'(?:[0-9a-f]{2})+', encoded)):
        raise ValueError('spatial-source-native-bytes')
    raw = bytes.fromhex(encoded)
    if binding['nativeOutputDigest'] != 'sha256:' + hashlib.sha256(raw).hexdigest():
        raise ValueError('spatial-source-native-digest')
    output = native_loads(raw.decode('utf-8'))
    if digest(output) != digest(binding['nativeResult']):
        raise ValueError('spatial-source-native-output-binding')
    if (not _fields(output, ('schema', 'operation', 'inputRef', 'inputDigest', 'inputDigestCodec',
                             'horizontalCrs', 'axisOrder', 'verticalDatum', 'result', 'limitations'))
        or output['schema'] != 'wls.geospatial-source-result.v1'
        or output['operation'] != operation or output['inputRef'] != payload['inputRef']
        or output['inputDigestCodec'] != 'wls-canonical-v1'
        or output['inputDigest'] != digest({'operation': operation, **payload})
        or output['horizontalCrs'] != payload['crs']
        or output['axisOrder'] != 'longitude,latitude' or output['verticalDatum'] is not None
        or output['limitations'] != _LIMITATIONS):
        raise ValueError('spatial-source-native-request-binding')
    result = output['result']
    if operation == 'wls.geo.read-raster-window.v1':
        if (not _fields(result, ('format', 'sourceDigest', 'sourceDimensions', 'overviewLevel',
                                'overviewDimensions', 'window', 'transform', 'bands', 'nodata',
                                'nativeDataTypeLabel', 'valueEncoding', 'colorHint', 'decodedTileIndices',
                                'nativeDecoder', 'resolutionClaim'))
            or result['sourceDigest'] != 'sha256:' + hashlib.sha256(bytes.fromhex(source['bytesHex'])).hexdigest()
            or digest(result['window']) != digest(source['window'])
            or digest(result['overviewLevel']) != digest(source['level'])
            or result['format'] != 'retained-tiled-GeoTIFF'):
            raise ValueError('spatial-source-raster-result-binding')
    else:
        if (not _fields(result, ('format', 'boundedBeforeParseBytes', 'features',
                                'sourceFeatureCount', 'returnedFeatureCount'))
            or result['format'] != 'GeoJSON Point subset'
            or result['boundedBeforeParseBytes'] != 1048576
            or type(result['features']) is not list
            or type(result['sourceFeatureCount']) is not int
            or type(result['returnedFeatureCount']) is not int
            or result['sourceFeatureCount'] != len(source['source']['features'])
            or result['returnedFeatureCount'] != len(result['features'])
            or not 0 <= result['returnedFeatureCount'] <= result['sourceFeatureCount'] <= 16):
            raise ValueError('spatial-source-point-result-binding')
    return inspected
