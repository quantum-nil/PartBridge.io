import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=16;
export const title="Barcode & QR Scanner";
export const group="Industrial";
export const description="Scan a supported code or enter an MPN or bin manually.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [query,setQuery]=useState(''),[active,setActive]=useState(false),[message,setMessage]=useState('');
 const video=React.useRef(null);
 useEffect(()=>{if(!active)return;let stream,timer,stopped=false;
 async function start(){try{if(!('BarcodeDetector' in window))throw Error('Barcode detection is unavailable in this browser. Enter the code below.');
 const detector=new window.BarcodeDetector({formats:['qr_code','code_128','ean_13']});stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});if(stopped){stream.getTracks().forEach(t=>t.stop());return;}video.current.srcObject=stream;await video.current.play();
 timer=setInterval(async()=>{if(!video.current)return;try{const codes=await detector.detect(video.current);if(codes[0]?.rawValue){setQuery(codes[0].rawValue);setActive(false);setMessage('Code captured.');}}catch{}},500);
 }catch(e){setMessage(e.message);setActive(false);}}start();return ()=>{stopped=true;clearInterval(timer);stream?.getTracks().forEach(t=>t.stop());};},[active]);
 const found=query.trim()?inventory.filter(p=>[p.mpn,p.bin_location,p.id].some(v=>String(v||'').toLowerCase().includes(query.trim().toLowerCase()))):[];
 return <><Field label="Code, MPN or bin"><input value={query} onChange={e=>setQuery(e.target.value)}/></Field><Action onClick={()=>setActive(v=>!v)}>{active?'Stop camera':'Start camera'}</Action>
 {active&&<video ref={video} muted playsInline style={{maxWidth:360,width:'100%'}}/>}{message&&<Notice>{message}</Notice>}
 <DataTable headers={['MPN','Bin','Supplier','Stock']} rows={found.map(p=>[p.mpn,p.bin_location,p.supplier_name,p.quantity])}/></>

}

