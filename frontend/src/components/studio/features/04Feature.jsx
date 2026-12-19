import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=4;
export const title="Procurement Workflow";
export const group="Procurement";
export const description="Follow each request from discovery through fulfilment.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [id,setId]=useState('');const r=requests.find(x=>x.id===(id||requests[0]?.id));const related=offers.filter(o=>o.request_id===r?.id);
 const stages=['Requested','Matched','Enquired','Quoted','Accepted','Fulfilled'];
 let index=r?0:-1;if(r?.match_count)index=1;if(related.length)index=2;if(related.some(o=>o.status==='quoted'))index=3;if(related.some(o=>o.status==='accepted'))index=4;if(r?.status==='fulfilled'||related.some(o=>o.status==='completed'))index=5;
 return <><Field label="Request"><select value={r?.id||''} onChange={e=>setId(e.target.value)}>{requests.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></Field>
 <ol>{stages.map((s,i)=><li key={s} className="studio-panel">{i<=index?'✓':'○'} {s}{i===index?' · Current stage':''}</li>)}</ol>
 <div className="studio-row"><Action onClick={()=>navigate('requests')}>Manage requests</Action><Action onClick={()=>navigate('offers')}>Manage quotes</Action></div></>

}

