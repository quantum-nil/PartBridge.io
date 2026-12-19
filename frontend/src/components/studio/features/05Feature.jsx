import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
const Cad=React.lazy(()=>import('../../CadViewer3D'));
export const number=5;
export const title="Industrial Parts Digital Twin";
export const group="Engineering";
export const description="Inspect a representative 3D model alongside recorded part specifications.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [id,setId]=useState(''),[shape,setShape]=useState('bearing');const p=inventory.find(x=>x.id===id);
 const model=p?{name:p.canonical_name,mpn:p.mpn,shape,material:p.manufacturer,dims:Object.entries(p.attributes||{}).map(([k,v])=>k+': '+(v?.value??v)+' '+(v?.unit||'')).join(' · ')}:null;
 return <><PartSelect inventory={inventory} value={id} onChange={setId}/><Field label="Representative geometry"><select value={shape} onChange={e=>setShape(e.target.value)}>{['bearing','bolt','gear','shaft','chain','valve','impeller','seal','housing','flange'].map(s=><option key={s}>{s}</option>)}</select></Field>
 {model?<React.Suspense fallback={<Notice>Loading 3D viewer…</Notice>}><Cad part={model} heightClass="h-[360px]"/></React.Suspense>:<Empty>Choose a part to inspect its representative geometry.</Empty>}
 <p>Geometry is illustrative and is not a manufacturing drawing.</p></>

}

