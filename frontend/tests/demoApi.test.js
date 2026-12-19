import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoApi, createDemoStorage } from '../src/lib/demoApi.js';

test('demo workspaces have independent records and discard edits on restart', async () => {
  const first = createDemoApi();
  const second = createDemoApi();
  const original = (await second.getTasks())[0];
  await first.updateTask(original.id, { status: 'done' });
  assert.equal((await first.getTasks()).find((t) => t.id === original.id).status, 'done');
  assert.deepEqual((await second.getTasks()).find((t) => t.id === original.id), original);
  assert.deepEqual((await createDemoApi().getTasks())[0], original);
});

test('demo AI and inventory operations use bundled data without network requests', async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('Unexpected network request'); };
  try {
    const api = createDemoApi();
    assert.ok((await api.getInventory()).length);
    assert.equal((await api.visionScan({ image_base64: 'sample' })).model, 'demo simulation');
    assert.equal((await api.parseText('Need 6205-2RS')).fields.mpn.value, '6205-2RS');
    assert.match((await api.aiInsight('quotes', [])).summary, /Synthetic/);
  } finally {
    globalThis.fetch = previous;
  }
});

test('demo vision returns a clearly labeled synthetic multi-part example', async () => {
  const result = await createDemoApi().visionScan({ image_base64: 'sample' });
  assert.match(result.model, /demo simulation/);
  assert.match(result.summary, /Synthetic/);
  assert.ok(new Set(result.parts.map((part) => part.label_id)).size > 1);
});

test('Studio preview storage is separate for each workspace', () => {
  const first = createDemoStorage();
  const second = createDemoStorage();
  first.setItem('partbridge_studio_v1_equipment', '[]');
  assert.notEqual(second.getItem('partbridge_studio_v1_equipment'), '[]');
});

test('demo CSV imports and QA checks operate on sample records', async () => {
  const api = createDemoApi();
  const result = await api.importInventoryCSV('mpn,canonical_name,quantity\nSAMPLE-1,"Sample, bearing",3\nBAD,,1');
  assert.deepEqual(result, { imported_count: 1, error_count: 1 });
  assert.equal((await api.getInventory())[0].canonical_name, 'Sample, bearing');
  const checks = await api.runTests();
  assert.equal(checks.passed, checks.total);
});
