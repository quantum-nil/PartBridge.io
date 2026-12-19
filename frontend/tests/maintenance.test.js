import test from 'node:test';
import assert from 'node:assert/strict';
import { nextServiceDate, daysUntil } from '../src/lib/maintenance.js';
test('service intervals account for month and year boundaries',()=>{
  assert.equal(nextServiceDate('2026-12-30',5),'2027-01-04');
  assert.equal(daysUntil('2027-01-04','2026-12-30'),5);
});
test('invalid intervals do not create a schedule',()=>{
  assert.equal(nextServiceDate('2026-12-30',0),null);
  assert.equal(nextServiceDate('invalid',5),null);
});
