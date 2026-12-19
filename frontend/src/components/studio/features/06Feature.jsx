import { useWorkspace } from '../../../lib/WorkspaceContext';
import React, { useState } from 'react';
import { Panel, Field, Action, Notice, DataTable, uid, today, useRecords, readRecords, openStudioTool } from '../StudioKit';
import { nextServiceDate, daysUntil } from '../../../lib/maintenance';
export const number=6;
export const title='Predictive Maintenance Dashboard';
export const group='Maintenance';
export const description='Forecast service dates from equipment history and planned intervals.';
export default function Feature({navigate}) {
  const { api, storage, session, demo } = useWorkspace();
  const equipment=readRecords('equipment', storage),history=readRecords('maintenance-history', storage);
  const [plans,setPlans,error]=useRecords('service-plans');
  const [id,setId]=useState(''),[interval,setInterval]=useState(30),[lastDate,setLastDate]=useState(today()),[message,setMessage]=useState('');
  function add(e){e.preventDefault();const machine=equipment.find(x=>x.id===id);if(!machine)return;
    const last=history.filter(x=>x.equipmentId===id).map(x=>x.date).sort().at(-1)||lastDate;
    setPlans(v=>[...v.filter(x=>x.equipmentId!==id),{id:uid(),equipmentId:id,name:machine.name,last,days:Number(interval)}]);
    setMessage('Service plan saved.');}
  function service(plan){try{
    if(plan.equipmentId){const key='partbridge_studio_v1_maintenance-history';const rows=readRecords('maintenance-history', storage);
      storage.setItem(key,JSON.stringify([{id:uid(),equipmentId:plan.equipmentId,date:today(),notes:'Service completed from maintenance dashboard',quantity:0,partId:''},...rows]));}
    setPlans(v=>v.map(x=>x.id===plan.id?{...x,last:today()}:x));setMessage('Service recorded and next due date updated.');
  }catch{setMessage('Could not save service history.');}}
  const rows=plans.map(p=>{const latest=history.filter(h=>h.equipmentId===p.equipmentId&&p.equipmentId).map(h=>h.date).sort().at(-1);
    const last=latest&&latest>p.last?latest:p.last;const due=nextServiceDate(last,p.days);return {...p,last,due,remaining:due?daysUntil(due,today()):null};})
    .sort((a,b)=>(a.remaining??Infinity)-(b.remaining??Infinity));
  const overdue=rows.filter(p=>p.remaining!==null&&p.remaining<0).length;
  return <><Notice>{overdue} overdue · {rows.filter(p=>p.remaining!==null&&p.remaining>=0&&p.remaining<=7).length} due within 7 days</Notice>
    <form onSubmit={add}><Field label="Equipment"><select required value={id} onChange={e=>setId(e.target.value)}><option value="">Choose equipment</option>{equipment.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      <Field label="Last service date"><input required type="date" max={today()} value={lastDate} onChange={e=>setLastDate(e.target.value)}/></Field>
      <Field label="Service interval (days)"><input required type="number" min="1" max="3650" value={interval} onChange={e=>setInterval(e.target.value)}/></Field>
      <button className="studio-action" disabled={!equipment.length}>Save plan</button></form>
    {!equipment.length&&<Action onClick={()=>openStudioTool(17,navigate)}>Register equipment</Action>}
    {(message||error)&&<Notice>{message||error}</Notice>}
    <DataTable headers={['Equipment','Last service','Next due','Status','Action']} rows={rows.map(p=>[p.name,p.last,p.due||'Unknown',p.remaining===null?'Unknown':p.remaining<0?'Overdue '+(-p.remaining)+' days':p.remaining+' days remaining',
      <div><Action onClick={()=>service(p)}>Log service today</Action><Action onClick={()=>setPlans(v=>v.filter(x=>x.id!==p.id))}>Remove plan</Action></div>])}/>
    <p>Forecasts use recorded service dates and fixed intervals. Review condition data before scheduling work.</p></>;
}
