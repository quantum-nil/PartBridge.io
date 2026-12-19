import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=3;
export const title="Live Inventory Monitor";
export const group="Inventory";
export const description="Refresh inventory from the server at a configurable interval.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [running,setRunning]=useState(false), [seconds,setSeconds]=useState(30), [last,setLast]=useState('');
 useEffect(()=>{if(!running)return;const t=setInterval(async()=>{await onRefresh();setLast(new Date().toLocaleTimeString());},seconds*1000);return ()=>clearInterval(t);},[running,seconds,onRefresh]);
 return <><div className="studio-row"><Field label="Refresh interval"><select value={seconds} onChange={e=>setSeconds(Number(e.target.value))}>{[15,30,60,120].map(n=><option key={n} value={n}>{n} seconds</option>)}</select></Field>
 <Action onClick={()=>setRunning(v=>!v)}>{running?'Pause monitoring':'Start monitoring'}</Action><Action onClick={async()=>{await onRefresh();setLast(new Date().toLocaleTimeString());}}>Refresh now</Action></div>
 <Notice>{running?'Polling active':'Polling paused'} · Last refresh {last||'not yet'}</Notice>
 <DataTable headers={['MPN','Supplier','Stock','Freshness']} rows={inventory.map(p=>[p.mpn,p.supplier_name,p.quantity,p.freshness_status])}/></>

}

