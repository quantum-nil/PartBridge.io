import GeminiInsight from '../GeminiInsight';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=14;
export const title="AI Quote Summarizer";
export const group="AI";
export const description="Summarize recorded offers using transparent comparisons.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [id,setId]=useState('');const selected=id||requests[0]?.id||'';const rows=offers.filter(o=>o.request_id===selected&&['quoted','accepted','completed'].includes(o.status));
 const priced=rows.filter(o=>o.price_optional!=null&&o.quantity_offered>0);const cheapest=[...priced].sort((a,b)=>a.price_optional*a.quantity_offered-b.price_optional*b.quantity_offered)[0];
 const fastest=[...rows].filter(o=>o.lead_time_hours!=null).sort((a,b)=>a.lead_time_hours-b.lead_time_hours)[0];
 return <><Field label="Request"><select value={selected} onChange={e=>setId(e.target.value)}>{requests.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></Field>
 {rows.length?<Panel title="Quote summary"><p>{rows.length} recorded offer(s).</p>{cheapest&&<p>Lowest quoted total · {cheapest.supplier_name} at {money(cheapest.price_optional*cheapest.quantity_offered)}.</p>}
 {fastest&&<p>Shortest lead time · {fastest.supplier_name} at {fastest.lead_time_hours} hours.</p>}<p>Totals exclude unrecorded taxes and delivery charges. Check quantities before comparing.</p></Panel>:<Empty>No quoted offers for this request.</Empty>}
 <Action onClick={()=>navigate('offers')}>Review offers</Action><GeminiInsight key={selected} kind='quotes' data={rows.map(o=>({supplier:o.supplier_name,quantity:o.quantity_offered,unitPrice:o.price_optional,leadHours:o.lead_time_hours}))}/></>

}

