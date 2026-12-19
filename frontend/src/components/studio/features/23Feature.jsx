import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=23;
export const title="Custom Dashboard Widgets";
export const group="Analytics";
export const description="Choose which live metrics appear in your personal dashboard.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [visible,setVisible,err]=useRecords('widgets',['requests','stock','tasks','offers']);
 const metrics={requests:['Open requests',requests.filter(x=>!['fulfilled','closed'].includes(x.status)).length],stock:['Low stock listings',inventory.filter(x=>Number(x.quantity)<=3).length],tasks:['Open tasks',tasks.filter(x=>x.status!=='done').length],offers:['Quoted offers',offers.filter(x=>x.status==='quoted').length]};
 return <><Panel title="Visible widgets">{Object.entries(metrics).map(([key,[label]])=><label className="studio-check" key={key}><input type="checkbox" checked={visible.includes(key)} onChange={e=>setVisible(v=>e.target.checked?[...v,key]:v.filter(x=>x!==key))}/>{label}</label>)}</Panel>
 {err&&<Notice>{err}</Notice>}<div className="studio-grid">{visible.filter(k=>metrics[k]).map(k=><Panel key={k} title={metrics[k][0]}><div className="studio-metric">{metrics[k][1]}</div></Panel>)}</div></>

}

