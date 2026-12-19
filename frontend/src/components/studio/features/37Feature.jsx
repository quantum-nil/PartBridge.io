import { useWorkspace } from '../../../lib/WorkspaceContext';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
import { openStudioTool, readRecords } from '../StudioKit';
export const number=37;
export const title="Digital Twin and BOM Integration";
export const group="Milestone";
export const description="Add a selected 3D listing to the working bill of materials.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],role,navigate,onRefresh}) {
  const { api, storage, session, demo } = useWorkspace();

 return <><Panel title="Assembly workflow"><p>Choose a listing and representative geometry in the digital twin. Add the required quantity to the local BOM, then review and export it.</p></Panel>
 <div className="studio-row"><Action onClick={()=>openStudioTool(5,navigate)}>Open digital twin</Action><Action onClick={()=>openStudioTool(20,navigate)}>Review BOM</Action></div>
 <Notice>{readRecords('bom-lines', storage).length} listing(s) in the working BOM.</Notice></>

}

