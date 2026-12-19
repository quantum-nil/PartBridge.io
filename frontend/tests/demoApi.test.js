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

test('demo inventory and text operations use bundled data without network requests', async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('Unexpected network request'); };
  try {
    const api = createDemoApi();
    assert.ok((await api.getInventory()).length);
    assert.equal((await api.parseText('Need 6205-2RS')).fields.mpn.value, '6205-2RS');
    assert.match((await api.aiInsight('quotes', [])).summary, /Synthetic/);
  } finally {
    globalThis.fetch = previous;
  }
});

test('demo vision passes the selected photo to the local scanner', async () => {
  const photo = { image_base64: 'sample', mime_type: 'image/png' };
  const api = createDemoApi({ scanPhoto: async (input) => ({ configured: true, input }) });
  assert.deepEqual((await api.visionScan(photo)).input, photo);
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


test('supplier reviews and quotes stay linked to the buyer request in demo', async () => {
  const api = createDemoApi();
  const listing = (await api.getInventory())[0];
  const request = (await api.getRequests()).find((r) => r.part_id === listing.part_id);
  await api.saveRequestReview(request.id, listing.supplier_org_id, { status: 'reviewing', note: 'Checking stock' });
  const offer = await api.createOffer(request.id, { listing_id: listing.id, quantity_offered: 1, price_optional: 100, status: 'quoted' });
  await api.saveRequestReview(request.id, listing.supplier_org_id, { status: 'quoted', offer_id: offer.id });
  assert.equal((await api.getRequestReviews())[0].offer_id, offer.id);
  assert.equal((await api.getOffers()).find((o) => o.id === offer.id).request_id, request.id);
  assert.deepEqual(await createDemoApi().getRequestReviews(), []);
});
