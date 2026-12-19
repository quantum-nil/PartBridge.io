import React, { useEffect, useState } from 'react';
import { useWorkspace } from '../../lib/WorkspaceContext';

export const money = value => Number.isFinite(Number(value)) && value !== null && value !== '' ? new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(value)) : '—';
export const numeric = v => v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v);
export const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
export const today = () => new Date().toISOString().slice(0,10);
export function readRecords(key, storage = window.localStorage) {
  try {const value=JSON.parse(storage.getItem('partbridge_studio_v1_'+key));return Array.isArray(value)?value:[];} catch {return [];}
}
export function openStudioTool(number,navigate) {
  try {sessionStorage.setItem('partbridge_studio_selected',String(number));} catch {}
  window.dispatchEvent(new CustomEvent('partbridge:studio-tool',{detail:number}));
  navigate('studio');
}
export function useRecords(key, initial=[]) {
  const { storage } = useWorkspace();
  const storageKey = 'partbridge_studio_v1_'+key;
  const [records,setRecords] = useState(()=>{
    try { const value=JSON.parse(storage.getItem(storageKey)); return Array.isArray(value)?value:initial; } catch { return initial; }
  });
  const [storageError,setStorageError] = useState('');
  useEffect(()=>{try {storage.setItem(storageKey,JSON.stringify(records));setStorageError('');} catch {setStorageError('Browser storage is unavailable. Changes will last until this view closes.');}},[storage,storageKey,records]);
  return [records,setRecords,storageError];
}
export function Panel({title,children}) {return <section className="studio-panel">{title&&<h3>{title}</h3>}{children}</section>}
export function Field({label,children}) {return <label className="studio-field"><span>{label}</span>{children}</label>}
export function Action({children,...props}) {return <button type="button" className="studio-action" {...props}>{children}</button>}
export function Empty({children}) {return <p className="studio-empty">{children}</p>}
export function Notice({children}) {return <p role="status" className="studio-notice">{children}</p>}
export function DataTable({headers,rows}) {return rows.length ? <div className="studio-table"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div> : <Empty>No records to display.</Empty>}
export function PartSelect({inventory,value,onChange,label='Part'}) {return <Field label={label}><select value={value} onChange={e=>onChange(e.target.value)}><option value="">Choose a part</option>{inventory.map(p=><option key={p.id} value={p.id}>{p.mpn} · {p.supplier_name}</option>)}</select></Field>}
export function downloadFile(name,body,type='text/plain') {const url=URL.createObjectURL(new Blob([body],{type})); const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function csvCell(value) {let s=String(value??'');if (/^[=+@\-\t\r]/.test(s)) s="'"+s; return '"'+s.replaceAll('"','""')+'"';}
export function attributesOf(part) {
  return Object.fromEntries(Object.entries(part?.attributes || {}).map(([key,entry])=>[key,typeof entry==='object' && entry!==null ? {value:entry.value,unit:entry.unit||'',critical:entry.is_critical} : {value:entry,unit:''}]));
}
export function compareParts(a,b) {
  const left=attributesOf(a), right=attributesOf(b);
  return [...new Set([...Object.keys(left),...Object.keys(right)])].sort().map(key=>{
    const x=left[key], y=right[key];
    const known=x?.value!=null && y?.value!=null && x?.unit===y?.unit;
    const same=known && String(x.value).trim().toLowerCase()===String(y.value).trim().toLowerCase();
    return {key,left:x,right:y,status:!known?'Unknown':same?'Equal':'Different',critical:!!(x?.critical||y?.critical)};
  });
}

