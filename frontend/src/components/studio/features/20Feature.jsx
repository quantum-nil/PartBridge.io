import { useWorkspace } from '../../../lib/WorkspaceContext';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=20;
export const title="Digital BOM Builder";
export const group="Industrial";
export const description="Build a bill of materials from inventory and export quantities and estimated costs.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {
  const { api, storage, session, demo } = useWorkspace();

 const [lines,setLines,err]=useRecords('bom-lines');const [id,setId]=useState(''),[qty,setQty]=useState(1),[name,setName]=useState(()=>storage.getItem('partbridge_bom_name')||'Assembly BOM');
 const rows=lines.map(l=>({...l,p:inventory.find(p=>p.id===l.partId)}));const total=rows.reduce((s,l)=>s+(Number(l.p?.unit_price)||0)*l.qty,0);
 function add(e){e.preventDefault();setLines(v=>{const old=v.find(x=>x.partId===id);return old?v.map(x=>x===old?{...x,qty:x.qty+Number(qty)}:x):[...v,{partId:id,qty:Number(qty)}]});}
 function exportCsv(){downloadFile('partbridge-bom.csv',[['Assembly','MPN','Description','Quantity','Unit price','Total'],...rows.map(l=>[name,l.p?.mpn,l.p?.canonical_name,l.qty,l.p?.unit_price,l.qty*Number(l.p?.unit_price||0)])].map(r=>r.map(csvCell).join(',')).join('\n'),'text/csv');}
 return <><Field label="Assembly name"><input value={name} onChange={e=>{setName(e.target.value);storage.setItem('partbridge_bom_name',e.target.value);}}/></Field>
 <form onSubmit={add}><PartSelect inventory={inventory} value={id} onChange={setId}/><Field label="Quantity"><input type="number" min="1" required value={qty} onChange={e=>setQty(e.target.value)}/></Field><button className="studio-action" disabled={!id}>Add to BOM</button></form>
 <DataTable headers={['MPN','Quantity','Cost','Action']} rows={rows.map(l=>[l.p?.mpn||'Unavailable',<input aria-label="Quantity" type="number" min="1" value={l.qty} onChange={e=>setLines(v=>v.map(x=>x===lines.find(y=>y.partId===l.partId)?{...x,qty:Math.max(1,Number(e.target.value))}:x))}/>,money(l.qty*Number(l.p?.unit_price||0)),<Action onClick={()=>setLines(v=>v.filter(x=>x.partId!==l.partId))}>Remove</Action>])}/>
 {err&&<Notice>{err}</Notice>}<Notice>Estimated total · {money(total)}</Notice><Action disabled={!rows.length} onClick={exportCsv}>Export BOM CSV</Action></>

}

