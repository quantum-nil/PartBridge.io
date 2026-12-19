import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=17;
export const title="Equipment Registry";
export const group="Industrial";
export const description="Register machines and link them to inventory parts.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [items,setItems,err]=useRecords('equipment');const [name,setName]=useState(''),[line,setLine]=useState(''),[part,setPart]=useState('');
 function add(e){e.preventDefault();setItems(v=>[...v,{id:uid(),name,line,partId:part}]);setName('');setLine('');setPart('');}
 return <><p>Equipment records are stored in this browser.</p><form onSubmit={add}><Field label="Equipment name"><input required value={name} onChange={e=>setName(e.target.value)}/></Field>
 <Field label="Production line"><input value={line} onChange={e=>setLine(e.target.value)}/></Field><PartSelect inventory={inventory} value={part} onChange={setPart} label="Primary spare part"/><button className="studio-action">Register equipment</button></form>
 {err&&<Notice>{err}</Notice>}<DataTable headers={['Equipment','Line','Primary part','Action']} rows={items.map(x=>[x.name,x.line,inventory.find(p=>p.id===x.partId)?.mpn||'—',<Action onClick={()=>setItems(v=>v.filter(y=>y.id!==x.id))}>Remove</Action>])}/></>

}

