import test from 'node:test';
import assert from 'node:assert/strict';
import {resultOrder, recordLabel} from '../contracts/map-workbench/results.ts';
import {coordinateSemanticViews, semanticMatch, semanticView} from '../contracts/map-workbench/semantic-filter.ts';

const cutoff = '2026-10-21T13:40:00.000Z';
const rows = [
  {id: 'halifax', title: 'Halifax port count', evidenceTag: 'VERIFIED'},
  {id: 'windsor', summary: 'Windsor wait', evidenceTag: 'INFERRED'},
  {id: 'assumed-lane', title: 'Internal note', evidenceTag: 'ASSUMED'},
];

test('results and map use one query and one as-of', () => {
  const view = semanticView({product: 'corridor', cutoff, query: 'Halifax', evidenceTags: null});
  const ordered = resultOrder(rows, 'record', false, cutoff, view.query).map(i => rows[i].id);
  const mapped = rows.filter(row => semanticMatch(row, view, recordLabel)).map(row => row.id);
  assert.deepEqual(ordered, ['halifax']);
  assert.deepEqual(mapped, ordered);
  assert.throws(() => coordinateSemanticViews([view, {...view, cutoff: '2026-10-21T13:41:00.000Z'}]), /semantic-view-diverged/);
});

test('evidence tags filter without upgrade and a foreign cutoff is refused', () => {
  const view = semanticView({product: 'corridor', cutoff, query: '', evidenceTags: ['VERIFIED']});
  assert.deepEqual(rows.filter(row => semanticMatch(row, view, recordLabel)).map(row => row.id), ['halifax']);
  assert.equal(rows[1].evidenceTag, 'INFERRED');
  assert.throws(() => semanticMatch({id: 'late', cutoff: '2026-10-21T13:41:00.000Z'}, view, recordLabel), /semantic-as-of-diverged/);
  assert.throws(() => semanticView({product: 'corridor', cutoff, query: '', evidenceTags: ['UNVERIFIED']}), /semantic-evidence-tag/);
});
