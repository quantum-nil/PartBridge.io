import { useWorkspace } from '../../../lib/WorkspaceContext';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';


import { compareQuotes } from '../../../lib/quoteComparison';
export const number=2;
export const title="Supplier Quote Comparison";
export const group="Procurement";
export const description="Compare offers for the same request by total cost and lead time.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {
  const { api } = useWorkspace();

 const [id,setId]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState('');
 const chosen=id||requests[0]?.id||'';
 const rows=compareQuotes(offers,chosen);
 async function accept(o){if(!window.confirm('Accept the quote from '+o.supplier_name+'?'))return;setBusy(o.id);setError('');
 try{await api.updateOffer(o.id,{status:'accepted',actor_role:'buyer',buyer_note:'Accepted from quote comparison.'});await onRefresh();}catch(e){setError(e.message);}finally{setBusy('');}}
 return <><Field label="Request"><select value={chosen} onChange={e=>setId(e.target.value)}>{requests.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></Field>
 {error&&<Notice>{error}</Notice>}<DataTable headers={['Supplier','Quantity','Unit price','Total','Lead time','Action']} rows={rows.map(o=>[o.supplier_name,o.quantity_offered,money(o.price_optional),money(o.total),o.lead_time_hours+' h',o.status==='quoted'?<Action disabled={!!busy} onClick={()=>accept(o)}>Accept quote</Action>:o.status])}/>
 <Action onClick={()=>navigate('offers')}>Open quotes</Action></>
}

