import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=7;
export const title="Duplicate Request Review";
export const group="Procurement";
export const description="Find existing requests by part number or overlapping title terms.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [query,setQuery]=useState('');const tokens=s=>new Set(s.toLowerCase().match(/[a-z0-9]{3,}/g)||[]);const q=tokens(query);
 const rows=query.trim()?requests.map(r=>{const t=tokens(r.title+' '+(r.mpn||''));const score=[...q].filter(x=>t.has(x)).length/Math.max(1,q.size);return {r,score};}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score):[];
 return <><Field label="Proposed request title or MPN"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="e.g. 6205-2RS"/></Field>
 <DataTable headers={['Request','MPN','Status','Term overlap']} rows={rows.map(({r,score})=>[r.title,r.mpn,r.status,Math.round(score*100)+'%'])}/>
 <Action onClick={()=>navigate('finder')}>Open part finder</Action></>

}

