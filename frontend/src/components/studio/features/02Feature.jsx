import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=2;
export const title="Supplier Quote Comparison";
export const group="Procurement";
export const description="Compare offers for the same request by total cost and lead time.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [id,setId]=useState('');
 const chosen=id||requests[0]?.id||'';
 const rows=offers.filter(o=>o.request_id===chosen && ['quoted','accepted','completed'].includes(o.status)).sort((a,b)=>Number(a.price_optional)-Number(b.price_optional));
 return <><Field label="Request"><select value={chosen} onChange={e=>setId(e.target.value)}>{requests.map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></Field>
 <DataTable headers={['Supplier','Quantity','Unit price','Total','Lead time']} rows={rows.map(o=>[o.supplier_name,o.quantity_offered,money(o.price_optional),money(Number(o.price_optional)*Number(o.quantity_offered)),o.lead_time_hours+' h'])}/>
 <Action onClick={()=>navigate('offers')}>Open quotes</Action></>

}

