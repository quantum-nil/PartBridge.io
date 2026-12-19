import GeminiInsight from '../GeminiInsight';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=13;
export const title="Inventory Demand Forecasting";
export const group="AI";
export const description="Estimate demand from historical request quantities.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [months,setMonths]=useState(3),[horizon,setHorizon]=useState(2);
 const cutoff=new Date();cutoff.setMonth(cutoff.getMonth()-months);
 const rows=inventory.map(p=>{const demand=requests.filter(r=>r.mpn===p.mpn&&new Date(r.created_at)>=cutoff).reduce((s,r)=>s+Number(r.quantity||0),0);const forecast=Math.ceil(demand/months*horizon);return [p.mpn,p.supplier_name,demand,forecast,Math.max(0,forecast-Number(p.quantity))];});
 return <><div className="studio-grid"><Field label="History months"><input type="number" min="1" max="24" value={months} onChange={e=>setMonths(Math.max(1,Number(e.target.value)))}/></Field>
 <Field label="Forecast months"><input type="number" min="1" max="24" value={horizon} onChange={e=>setHorizon(Math.max(1,Number(e.target.value)))}/></Field></div>
 <DataTable headers={['MPN','Supplier','Requested','Forecast','Stock gap']} rows={rows}/><p>Linear estimate from requests, not actual consumption. Listings sharing an MPN share the same demand estimate.</p><GeminiInsight key={months+'-'+horizon} kind='forecast' data={rows.map(r=>({mpn:r[0],requested:r[2],forecast:r[3],stockGap:r[4]}))}/></>

}

