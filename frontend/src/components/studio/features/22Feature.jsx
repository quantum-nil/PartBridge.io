import { useWorkspace } from '../../../lib/WorkspaceContext';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
import { readRecords } from '../StudioKit';
export const number=22;
export const title="Machine Downtime Dashboard";
export const group="Analytics";
export const description="Log stoppages and review downtime by machine.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {
  const { api, storage, session, demo } = useWorkspace();

 const equipment=readRecords('equipment', storage);const [events,setEvents,err]=useRecords('downtime');const [id,setId]=useState(''),[date,setDate]=useState(today()),[minutes,setMinutes]=useState(60),[reason,setReason]=useState('');
 function add(e){e.preventDefault();setEvents(v=>[{id:uid(),equipmentId:id,date,minutes:Number(minutes),reason},...v]);setReason('');}
 const total=events.reduce((s,e)=>s+e.minutes,0);
 return <><Notice>Recorded downtime · {(total/60).toFixed(1)} hours across {events.length} events</Notice>
 <form onSubmit={add}><Field label="Equipment"><select required value={id} onChange={e=>setId(e.target.value)}><option value="">Choose equipment</option>{equipment.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
 <Field label="Date"><input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></Field><Field label="Minutes lost"><input type="number" min="1" required value={minutes} onChange={e=>setMinutes(e.target.value)}/></Field><Field label="Reason"><input required value={reason} onChange={e=>setReason(e.target.value)}/></Field><button className="studio-action" disabled={!equipment.length}>Log stoppage</button></form>
 {!equipment.length&&<Notice>Register equipment first.</Notice>}{err&&<Notice>{err}</Notice>}<DataTable headers={['Date','Equipment','Minutes','Reason']} rows={events.map(e=>[e.date,equipment.find(x=>x.id===e.equipmentId)?.name||'Archived',e.minutes,e.reason])}/></>

}

