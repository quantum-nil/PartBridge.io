import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=19;
export const title="Automatic Reorder Alerts";
export const group="Industrial";
export const description="Set stock thresholds and identify listings below their target.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [limits,setLimits,err]=useRecords('reorder-limits');const [id,setId]=useState(''),[min,setMin]=useState(5),[target,setTarget]=useState(10);
 function save(e){e.preventDefault();setLimits(v=>[...v.filter(x=>x.partId!==id),{partId:id,min:Number(min),target:Number(target)}]);}
 const alerts=limits.map(l=>({...l,p:inventory.find(p=>p.id===l.partId)})).filter(x=>x.p&&x.p.quantity<=x.min);
 return <><form onSubmit={save}><PartSelect inventory={inventory} value={id} onChange={setId}/><div className="studio-grid"><Field label="Alert at or below"><input type="number" min="0" required value={min} onChange={e=>setMin(e.target.value)}/></Field>
 <Field label="Target stock"><input type="number" min={min} required value={target} onChange={e=>setTarget(e.target.value)}/></Field></div><button className="studio-action" disabled={!id}>Save threshold</button></form>
 {err&&<Notice>{err}</Notice>}<Panel title="Active alerts"><DataTable headers={['MPN','Stock','Threshold','Suggested reorder']} rows={alerts.map(x=>[x.p.mpn,x.p.quantity,x.min,Math.max(0,x.target-x.p.quantity)])}/></Panel>
 <DataTable headers={['Listing','Threshold','Target','Action']} rows={limits.map(l=>[inventory.find(p=>p.id===l.partId)?.mpn||l.partId,l.min,l.target,<Action onClick={()=>setLimits(v=>v.filter(x=>x.partId!==l.partId))}>Remove</Action>])}/><p>Thresholds are stored in this browser and evaluated against current inventory.</p></>

}

