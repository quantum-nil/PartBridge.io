import test from 'node:test';
import assert from 'node:assert/strict';
import { addBomLine } from '../src/lib/bom.js';
test('BOM combines quantities for an existing listing',()=>{
  const before=[{partId:'a',qty:2}];
  assert.deepEqual(addBomLine(before,'a',3),[{partId:'a',qty:5}]);
  assert.equal(before[0].qty,2);
});
test('BOM rejects invalid quantities and empty part IDs',()=>{
  assert.deepEqual(addBomLine([],'a',0),[]);
  assert.deepEqual(addBomLine([],'',1),[]);
});
