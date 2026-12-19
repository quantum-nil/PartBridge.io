import { useWorkspace } from '../../../lib/WorkspaceContext';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
import { analyzePartImage } from '../../../lib/visionMatcher';
import { openRequestDraft } from '../../../lib/requestDraft';
export const number=10;
export const title="Photo-to-Part Recognition";
export const group="AI";
export const description="Analyze a component photo and review suggested part categories.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {
  const { api, storage, session, demo } = useWorkspace();

 const [file,setFile]=useState(null),[result,setResult]=useState(null),[progress,setProgress]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function analyze(){if(!file)return;setBusy(true);setError('');setResult(null);const url=URL.createObjectURL(file);try{setResult(await analyzePartImage({imageUrl:url,scan:api.visionScan,fileName:file.name,onProgress:p=>setProgress(p.text||p.stage)}));}catch(e){setError(e.message||'Photo analysis failed.');}finally{URL.revokeObjectURL(url);setBusy(false);}}
 return <><Field label="Component photo"><input type="file" accept="image/*" onChange={e=>{setFile(e.target.files?.[0]||null);setResult(null);}}/></Field>
 <p>Photo analysis uses Gemini Vision. Demo results are simulated.</p>
 <Action disabled={!file||busy} onClick={analyze}>{busy?'Analyzing…':'Analyze photo'}</Action>{busy&&<Notice>{progress||'Preparing analysis'}</Notice>}{error&&<Notice>{error}</Notice>}
 {result&&<><Notice>Engine · {result.engine}. Verify every suggestion against the physical part.</Notice><DataTable headers={['Suggested part','Suggested MPN','Confidence','Action']} rows={(result.detectedParts||[]).map(p=>[p.name,p.mpn,p.confidence+'%',<Action onClick={()=>openRequestDraft({text:'Review requested part: '+p.name,mpn:p.mpn},navigate,session)}>Prepare request</Action>])}/><p>Read markings · {(result.ocrCodes||[]).join(', ')||'None detected'}</p></>}</>

}

