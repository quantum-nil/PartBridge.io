import GeminiInsight from '../GeminiInsight';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=12;
export const title="Alternative Part Recommendations";
export const group="AI";
export const description="Rank same-category candidates using recorded attributes.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [id,setId]=useState('');const p=inventory.find(x=>x.id===id);
 const candidates=p?inventory.filter(x=>x.id!==id&&x.category===p.category&&x.quantity>0).map(x=>{const rows=compareParts(p,x);return {x,rows,score:rows.filter(r=>r.status==='Equal').length,conflicts:rows.filter(r=>r.status==='Different').length};}).sort((a,b)=>a.conflicts-b.conflicts||b.score-a.score):[];
 return <><PartSelect inventory={inventory} value={id} onChange={setId}/><Notice>Suggestions require qualified engineering approval. Missing data cannot establish compatibility.</Notice>
 <DataTable headers={['Candidate','Equal fields','Different fields','Unknown fields']} rows={candidates.map(c=>[c.x.mpn,c.score,c.conflicts,c.rows.filter(r=>r.status==='Unknown').length])}/><GeminiInsight key={id} kind='alternatives' data={candidates.map(c=>({mpn:c.x.mpn,equal:c.score,different:c.conflicts}))}/></>

}

