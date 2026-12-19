import { useWorkspace } from '../../../lib/WorkspaceContext';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=32;
export const title="3D Viewer Performance";
export const group="Experience";
export const description="Choose rendering quality for the interactive 3D viewer.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],role,navigate,onRefresh}) {
  const { api, storage, session, demo } = useWorkspace();

 const [quality,setQuality]=useState(()=>{try{return storage.getItem('partbridge_cad_quality')||'auto';}catch{return 'auto';}});
 return <><Field label="Rendering quality"><select value={quality} onChange={e=>{setQuality(e.target.value);try{storage.setItem('partbridge_cad_quality',e.target.value);}catch{}}}><option value="auto">Automatic</option><option value="low">Low · 1× pixels</option><option value="high">High · up to 2× pixels</option></select></Field>
 <p>Changes apply when a viewer opens. Off-screen viewers suspend rendering automatically.</p><Action onClick={()=>{try{sessionStorage.setItem('partbridge_studio_selected','5');}catch{} navigate('studio');}}>Open studio</Action></>

}

