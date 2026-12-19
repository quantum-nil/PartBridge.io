import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDraft } from '../src/lib/requestDraft.js';
test('assistant fields become an editable request draft',()=>{
  assert.deepEqual(normalizeDraft({text:' Need bearing ',mpn:{value:'6205-2RS'},quantity:{value:4},urgency:{value:'high'}}),
    {text:'Need bearing',mpn:'6205-2RS',quantity:4,urgency:'high'});
});
test('invalid quantities and urgency have usable defaults',()=>{
  assert.equal(normalizeDraft({quantity:-2,urgency:'unknown'}).quantity,1);
  assert.equal(normalizeDraft({urgency:'unknown'}).urgency,'medium');
});
