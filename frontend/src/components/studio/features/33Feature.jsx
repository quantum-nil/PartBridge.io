import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
import { reducedMotion, setReducedMotion } from '../../../lib/workspaceAccessibility';
export const number=33;
export const title="Keyboard Accessibility";
export const group="Experience";
export const description="Review keyboard shortcuts and control interface motion.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],role,navigate,onRefresh}) {

 const [reduced,setReduced]=useState(reducedMotion);
 return <><Panel title="Keyboard shortcuts"><p>Ctrl+K or Command+K opens workspace search.</p><p>Tab and Shift+Tab move between controls. Escape closes the search dialog.</p><p>Use the skip link at the top of the workspace to reach the main content.</p></Panel>
 <label className="studio-check"><input type="checkbox" checked={reduced} onChange={e=>{setReduced(e.target.checked);setReducedMotion(e.target.checked);}}/> Reduce interface motion</label></>

}

