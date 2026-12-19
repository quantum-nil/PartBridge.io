import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=6;
export const title="Predictive Maintenance Dashboard";
export const group="Maintenance";
export const description="Estimate upcoming service dates from recorded service intervals.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [items,setItems,err]=useRecords('service-plans');const [name,setName]=useState(''),[date,setDate]=useState(today()),[days,setDays]=useState(30);
 function add(e){e.preventDefault();setItems(v=>[...v,{id:uid(),name,last:date,days:Number(days)}]);setName('');}
 const rows=items.map(x=>{const due=new Date(x.last+'T12:00:00');due.setDate(due.getDate()+x.days);return [x.name,x.last,due.toLocaleDateString(),Math.ceil((due-Date.now())/86400000)+' days'];});
 return <><p>Planning records are saved in this browser. Estimates use fixed intervals.</p><form onSubmit={add}><Field label="Equipment"><input required value={name} onChange={e=>setName(e.target.value)}/></Field><div className="studio-grid"><Field label="Last service"><input required type="date" max={today()} value={date} onChange={e=>setDate(e.target.value)}/></Field><Field label="Interval (days)"><input required type="number" min="1" max="3650" value={days} onChange={e=>setDays(e.target.value)}/></Field></div><button className="studio-action">Add service plan</button></form>
 {err&&<Notice>{err}</Notice>}<DataTable headers={['Equipment','Last service','Next due','Remaining']} rows={rows}/></>

}

