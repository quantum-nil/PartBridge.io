import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=21;
export const title="Procurement Analytics";
export const group="Analytics";
export const description="Analyze recorded quote values and request volumes by status.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const completed=offers.filter(o=>['accepted','completed'].includes(o.status));const totals=completed.reduce((s,o)=>s+Number(o.price_optional||0)*Number(o.quantity_offered||0),0);
 const statuses=[...new Set(requests.map(r=>r.status))].map(s=>[s,requests.filter(r=>r.status===s).length]);
 return <><div className="studio-grid"><Panel title="Requests"><div className="studio-metric">{requests.length}</div></Panel><Panel title="Accepted / completed value"><div className="studio-metric">{money(totals)}</div></Panel><Panel title="Accepted / completed offers"><div className="studio-metric">{completed.length}</div></Panel></div>
 <Panel title="Request status distribution">{statuses.map(([s,n])=><div key={s}><p>{s} · {n}</p><div className="studio-bar"><i style={{width:(n/Math.max(1,requests.length)*100)+'%'}}/></div></div>)}</Panel><p>Values reflect recorded offers and may exclude taxes or shipping.</p></>

}

