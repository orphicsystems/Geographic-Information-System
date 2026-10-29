import test from 'node:test';
import assert from 'node:assert/strict';
import {partageDecision} from '../contracts/map-workbench/partage.ts';
import {MapLifecycle} from '../apps/map-workbench/lifecycle.ts';

test('shared controls keep one host shell and do not mount an unqualified package', () => {
  const decision = partageDecision({id: 'MREF-01', export: 'legend', label: 'Retained coverage'});
  assert.equal(decision.schema, 'wls.map-partage.v1');
  assert.equal(decision.mounted, false);
  assert.equal(decision.packageInstalled, false);
  assert.equal(decision.owners.command, 'host');
  assert.equal(decision.role, 'structured-display');
  assert.equal(decision.label, 'Retained coverage');
  for (const request of [
    {id: 'MREF-01', export: 'react'},
    {id: 'MREF-01', export: 'html-control'},
    {id: 'MREF-03', export: '.'},
    {id: 'MREF-05', export: '.'},
    {id: 'MREF-01', export: 'legend', label: '<script>alert(1)</script>'},
    {id: 'MREF-01', export: 'legend', owner: 'plugin'},
  ]) assert.throws(() => partageDecision(request), /partage-/);
  let mounted = 0;
  const map = {addControl(){mounted++;}, on(){}, off(){}};
  const life = new MapLifecycle(map, () => {});
  assert.throws(() => life.control('legend', {}), /partage-unmounted/);
  assert.equal(mounted, 0);
});
