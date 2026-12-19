import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=24;
export const title="SLA Countdown Timers";
export const group="Analytics";
export const description="Track remaining time for open tasks using their due dates.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [now,setNow]=useState(Date.now());useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(t);},[]);
 const rows=tasks.filter(t=>t.status!=='done'&&Number.isFinite(Date.parse(t.due_date))).sort((a,b)=>Date.parse(a.due_date)-Date.parse(b.due_date));
 function remaining(d){const seconds=Math.floor((Date.parse(d)-now)/1000),a=Math.abs(seconds);return (seconds<0?'Overdue · ':'')+Math.floor(a/3600)+'h '+Math.floor(a%3600/60)+'m '+a%60+'s';}
 return <><DataTable headers={['Task','Priority','Owner','Time remaining']} rows={rows.map(t=>[t.title,t.priority,t.assignee_name,<span style={{color:Date.parse(t.due_date)<now?'#9b2727':'#486039'}}>{remaining(t.due_date)}</span>])}/><Action onClick={()=>navigate('tasks')}>Open task board</Action></>

}

