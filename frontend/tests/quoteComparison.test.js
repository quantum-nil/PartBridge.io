import test from 'node:test';
import assert from 'node:assert/strict';
import { compareQuotes } from '../src/lib/quoteComparison.js';
test('quotes are grouped by request and sorted by total',()=>{
  const rows=compareQuotes([
    {id:'a',request_id:'r',status:'quoted',price_optional:10,quantity_offered:4},
    {id:'b',request_id:'r',status:'quoted',price_optional:15,quantity_offered:2},
    {id:'c',request_id:'other',status:'quoted',price_optional:1,quantity_offered:1},
    {id:'d',request_id:'r',status:'enquiry_sent',price_optional:1,quantity_offered:1}
  ],'r');
  assert.deepEqual(rows.map(x=>[x.id,x.total]),[['b',30],['a',40]]);
});
test('unpriced quotes sort last',()=>{
  assert.equal(compareQuotes([{request_id:'r',status:'quoted',price_optional:null,quantity_offered:2}],'r')[0].total,null);
});
