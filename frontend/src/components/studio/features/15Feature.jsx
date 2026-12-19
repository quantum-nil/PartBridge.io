import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=15;
export const title="Interactive Supplier Map";
export const group="Industrial";
export const description="Explore supplier locations and open a map for a selected listing.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const suppliers=[...new Map(inventory.filter(p=>Number.isFinite(Number(p.lat))&&Number.isFinite(Number(p.lon))).map(p=>[p.supplier_name,p])).values()];
 const [id,setId]=useState(''),[show,setShow]=useState(false);const p=suppliers.find(x=>x.id===id);
 const lat=Number(p?.lat),lon=Number(p?.lon);const url=p?'https://www.openstreetmap.org/export/embed.html?bbox='+[lon-.04,lat-.025,lon+.04,lat+.025].join('%2C')+'&layer=mapnik&marker='+lat+'%2C'+lon:'';
 return <><Field label="Supplier"><select value={id} onChange={e=>{setId(e.target.value);setShow(false);}}><option value="">Choose supplier</option>{suppliers.map(x=><option key={x.id} value={x.id}>{x.supplier_name} · {x.cluster}</option>)}</select></Field>
 {p&&<Panel title={p.supplier_name}><p>{p.cluster} · {lat.toFixed(4)}, {lon.toFixed(4)}</p><Action onClick={()=>setShow(v=>!v)}>{show?'Hide map':'Load OpenStreetMap'}</Action>
 {show&&<iframe title="Supplier location map" src={url} loading="lazy" style={{width:'100%',height:320,border:0}}/>}</Panel>}
 <p>Loading the map shares the selected supplier coordinates with OpenStreetMap.</p></>

}

