import test from 'node:test';
import assert from 'node:assert/strict';
import { extractCodesFromText } from '../src/lib/visionMatcher.js';
import { normalizeDraft } from '../src/lib/requestDraft.js';
test('nameplate codes can be carried into a request draft',()=>{
  const codes=extractCodesFromText('SKF 6205-2RS IP65');
  assert.ok(codes.includes('6205-2RS'));
  assert.ok(codes.includes('IP65'));
  assert.equal(normalizeDraft({mpn:codes[0]}).mpn,codes[0]);
});
test('unrecognized text produces no codes',()=>assert.deepEqual(extractCodesFromText('unreadable label'),[]));
