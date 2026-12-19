import { useWorkspace } from '../../../lib/WorkspaceContext';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
import { runOCR, extractCodesFromText } from '../../../lib/visionMatcher';
import { openRequestDraft } from '../../../lib/requestDraft';
export const number=11;
export const title="Nameplate OCR Scanner";
export const group="AI";
export const description="Read markings from a nameplate image or paste text for code extraction.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {
  const { api, storage, session, demo } = useWorkspace();

 const [file,setFile]=useState(null),[text,setText]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function read(){if(!file)return;setBusy(true);setMessage('');const url=URL.createObjectURL(file);try{const r=await runOCR(url,undefined,api.visionScan);setText(r.rawText);setMessage(r.rawText?'Review the extracted text.':'OCR returned no text. Check the image and network connection.');}finally{URL.revokeObjectURL(url);setBusy(false);}}
 const codes=extractCodesFromText(text);
 return <><Field label="Nameplate image"><input type="file" accept="image/*" onChange={e=>setFile(e.target.files?.[0]||null)}/></Field><Action disabled={!file||busy} onClick={read}>{busy?'Reading…':'Read image'}</Action>
 {message&&<Notice>{message}</Notice>}<Field label="Editable nameplate text"><textarea rows="5" value={text} onChange={e=>setText(e.target.value)}/></Field>
 <Panel title="Detected codes">{codes.length?codes.join(' · '):'No recognizable codes yet.'}</Panel><p>Image reading uses Gemini Vision. Demo results are simulated.</p></>

}

