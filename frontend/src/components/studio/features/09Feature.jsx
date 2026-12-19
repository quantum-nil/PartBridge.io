import { useWorkspace } from '../../../lib/WorkspaceContext';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

import { openRequestDraft } from '../../../lib/requestDraft';
export const number=9;
export const title="AI Procurement Assistant";
export const group="AI";
export const description="Extract a request and search matching inventory using the existing parser.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {
  const { api, storage, session, demo } = useWorkspace();

 const [text,setText]=useState(''),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function run(e){e.preventDefault();setBusy(true);setError('');try{setResult(await api.parseText(text));}catch(err){setError(err.message);}finally{setBusy(false);}}
 const fields=result?.fields||{};const words=text.toLowerCase().match(/[a-z0-9-]{3,}/g)||[];
 const matches=result?inventory.map(p=>({p,score:words.filter(w=>(p.mpn+' '+p.canonical_name+' '+p.category).toLowerCase().includes(w)).length})).filter(x=>x.score).sort((a,b)=>b.score-a.score).slice(0,8):[];
 return <><form onSubmit={run}><Field label="Describe the needed part"><textarea required rows="4" value={text} onChange={e=>setText(e.target.value)} placeholder="Need 4 SKF 6205-2RS bearings…"/></Field><button className="studio-action" disabled={busy}>{busy?'Extracting…':'Extract and search'}</button></form>
 {error&&<Notice>{error}</Notice>}{result&&<><Panel title="Extracted fields"><DataTable headers={['Field','Value','Source']} rows={Object.entries(fields).map(([k,v])=>[k,String(v?.value??v),v?.source||''])}/></Panel>
 <DataTable headers={['MPN','Supplier','Stock']} rows={matches.map(({p})=>[p.mpn,p.supplier_name,p.quantity])}/><Action onClick={()=>openRequestDraft({text,mpn:fields.mpn,quantity:fields.quantity,urgency:fields.urgency},navigate,session)}>Open prefilled request</Action></>}
 <p>Review extracted fields before submitting a request.</p></>

}

