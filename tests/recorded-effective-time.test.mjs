import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {recordedEffectiveInspection} from '../contracts/map-workbench/recorded-effective-time.ts';

const corpus = JSON.parse(await readFile(new URL('../contracts/golden-vectors/domain-graph-display-corpus.json', import.meta.url), 'utf8'));

test('a graph inspection does not treat the availability cutoff as physical effective time', () => {
  const inspection = recordedEffectiveInspection(corpus.graph, corpus.scope, null);
  assert.equal(inspection.schema, 'wls.recorded-effective-inspection.v1');
  assert.equal(inspection.inspectionAt, null);
  assert.equal(inspection.availabilityCutoff, corpus.scope.cutoff);
  assert.equal(inspection.availabilityCutoffUsedAsEffectiveTime, false);
  assert.equal(inspection.physicalEffectiveTime, 'not-established');
  assert.equal(inspection.inferenceProvenance, 'not-recorded');
  assert.equal(inspection.activeAdjudication, 'not-evaluated');
  assert.ok(inspection.relations.every(row => row.status === 'effective-interval-not-recorded' && row.inferenceBasis === 'not-recorded'));
});

test('a recorded interval is classified without upgrading inference or adjudication', () => {
  const graph = structuredClone(corpus.graph);
  graph.relations[0].effectiveFrom = '2026-10-19T00:00:00Z';
  graph.relations[0].effectiveTo = '2026-10-19T12:00:00Z';
  const covered = recordedEffectiveInspection(graph, corpus.scope, '2026-10-19T06:00:00Z');
  assert.equal(covered.relations[0].status, 'recorded-interval-covers');
  assert.equal(covered.relations[0].inferenceBasis, 'not-recorded');
  assert.equal(covered.physicalEffectiveTime, 'not-established');
  assert.equal(covered.availabilityCutoffUsedAsEffectiveTime, false);
  assert.equal(recordedEffectiveInspection(graph, corpus.scope, '2026-10-18T00:00:00Z').relations[0].status, 'recorded-interval-before');
  assert.equal(recordedEffectiveInspection(graph, corpus.scope, '2026-10-19T12:00:00Z').relations[0].status, 'recorded-interval-after');
  graph.relations[0].inferenceBasis = 'inferred-from-review';
  assert.throws(() => recordedEffectiveInspection(graph, corpus.scope, '2026-10-19T06:00:00Z'), /domain-graph-contract|recorded-effective-time/);
});
