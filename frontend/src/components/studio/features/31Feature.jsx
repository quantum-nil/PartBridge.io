import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=31;
export const title="Interactive Workflow Timeline";
export const group="Experience";
export const description="Inspect dated request, offer and linked task events.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],role,navigate,onRefresh}) {

 const [id,setId]=useState('');const r=requests.find(x=>x.id===(id||requests[0]?.id));
 const events=[...(r?[{date:r.created_at,label:'Request created',detail:r.title}]:[]),
 ...offers.filter(o=>o.request_id===r?.id).map(o=>({date:o.created_at,label:'Offer · '+o.status,detail:o.supplier_name})),
 ...tasks.filter(t=>t.linked_request_id===r?.id).map(t=>({date:t.created_at,label:'Task · '+t.status,detail:t.title}))
 ].filter(e=>Number.isFinite(Date.parse(e.date))).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
 return <><Field label="Request"><select value={r?.id||''} onChange={e=>setId(e.target.value)}>{requests.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></Field>
 {r&&<Notice>Current request status · {r.status}</Notice>}{events.length?<ol>{events.map((e,i)=><li key={i} className="studio-panel"><small>{new Date(e.date).toLocaleString()}</small><h3>{e.label}</h3><p>{e.detail}</p></li>)}</ol>:<Empty>No dated events available.</Empty>}
 <p>Offer and task entries show creation times and their current status.</p></>

}

