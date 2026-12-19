import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
import WorkspaceLoading from '../../WorkspaceLoading';
export const number=34;
export const title="Loading Skeletons & Empty States";
export const group="Experience";
export const description="Preview the workspace loading and empty-state patterns.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],role,navigate,onRefresh}) {

 const [preview,setPreview]=useState('loading');
 return <><Field label="Preview"><select value={preview} onChange={e=>setPreview(e.target.value)}><option value="loading">Loading</option><option value="empty">Empty</option></select></Field>
 {preview==='loading'?<WorkspaceLoading label="Loading preview"/>:<Empty>No records yet. Add a record or adjust your filters to get started.</Empty>}</>

}

