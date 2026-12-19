import { useWorkspace } from '../../../lib/WorkspaceContext';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
import { readRecords } from '../StudioKit';
export const number=18;
export const title="Maintenance History";
export const group="Industrial";
export const description="Record service events against registered equipment.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {
  const { api, storage, session, demo } = useWorkspace();

 const equipment=readRecords('equipment', storage);const [items,setItems,err]=useRecords('maintenance-history');const [id,setId]=useState(''),[date,setDate]=useState(today()),[notes,setNotes]=useState(''),[qty,setQty]=useState(1),[part,setPart]=useState('');
 function add(e){e.preventDefault();setItems(v=>[{id:uid(),equipmentId:id,date,notes,quantity:Number(qty),partId:part},...v]);setNotes('');}
 return <><p>Service events are stored in this browser.</p>{!equipment.length&&<Notice>Register equipment first in Equipment Registry.</Notice>}
 <form onSubmit={add}><Field label="Equipment"><select required value={id} onChange={e=>setId(e.target.value)}><option value="">Choose equipment</option>{equipment.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
 <Field label="Service date"><input required type="date" max={today()} value={date} onChange={e=>setDate(e.target.value)}/></Field><PartSelect inventory={inventory} value={part} onChange={setPart} label="Part used (optional)"/>
 <Field label="Quantity"><input type="number" min="1" required value={qty} onChange={e=>setQty(e.target.value)}/></Field><Field label="Service notes"><textarea required value={notes} onChange={e=>setNotes(e.target.value)}/></Field><button className="studio-action" disabled={!equipment.length}>Log service</button></form>
 {err&&<Notice>{err}</Notice>}<DataTable headers={['Date','Equipment','Part','Notes']} rows={items.map(x=>[x.date,equipment.find(e=>e.id===x.equipmentId)?.name||'Archived',inventory.find(p=>p.id===x.partId)?.mpn||'—',x.notes])}/></>

}

