import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=1;
export const title="Part Compatibility Checker";
export const group="Engineering";
export const description="Compare recorded specifications and identify fields requiring engineering review.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [a,setA]=useState(''), [b,setB]=useState('');
 const left=inventory.find(p=>p.id===a), right=inventory.find(p=>p.id===b);
 const rows=left&&right?compareParts(left,right):[];
 return <><div className="studio-grid"><PartSelect inventory={inventory} value={a} onChange={setA} label="Required part"/><PartSelect inventory={inventory} value={b} onChange={setB} label="Candidate part"/></div>
 {left&&right&&<><Notice>{rows.some(r=>r.status==='Different')?'Recorded differences found.':'Review all recorded fields and missing data.'} Engineering approval remains required.</Notice>
 <DataTable headers={['Attribute','Required','Candidate','Result']} rows={rows.map(r=>[r.key,[r.left?.value,r.left?.unit].filter(Boolean).join(' ')||'Unknown',[r.right?.value,r.right?.unit].filter(Boolean).join(' ')||'Unknown',r.status])}/></>}
 {!left||!right?<Empty>Select two inventory listings to compare.</Empty>:null}</>

}

