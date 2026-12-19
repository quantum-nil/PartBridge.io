import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=30;
export const title="Side-by-Side Part Comparison";
export const group="Experience";
export const description="Compare up to four listings across price, stock and recorded attributes.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],role,navigate,onRefresh}) {

 const [ids,setIds]=useState([]);const parts=ids.map(id=>inventory.find(p=>p.id===id)).filter(Boolean);
 const keys=[...new Set(parts.flatMap(p=>Object.keys(attributesOf(p))))].sort();
 return <><Field label="Add listing"><select value="" onChange={e=>setIds(v=>[...v,e.target.value])}><option value="">Choose a listing</option>{inventory.filter(p=>!ids.includes(p.id)&&ids.length<4).map(p=><option key={p.id} value={p.id}>{p.mpn} · {p.supplier_name}</option>)}</select></Field>
 <DataTable headers={['Attribute',...parts.map(p=>p.mpn+' · '+p.supplier_name)]} rows={parts.length?[
 ['Stock',...parts.map(p=>p.quantity)],['Unit price',...parts.map(p=>money(p.unit_price))],['Condition',...parts.map(p=>p.condition)],
 ...keys.map(k=>[k,...parts.map(p=>{const a=attributesOf(p)[k];return a?String(a.value)+' '+a.unit:'Unknown';})]),
 ['Action',...parts.map(p=><Action onClick={()=>setIds(v=>v.filter(id=>id!==p.id))}>Remove</Action>)]
 ]:[]}/><p>Recorded attributes require engineering verification before substitution.</p></>

}

