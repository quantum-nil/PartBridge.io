import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
import { getTheme, saveTheme } from '../../../lib/workspaceTheme';
export const number=27;
export const title="Dark and Light Themes";
export const group="Experience";
export const description="Set a persistent workspace appearance or follow the device preference.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [theme,setTheme]=useState(getTheme);
 return <><Field label="Workspace appearance"><select value={theme} onChange={e=>{setTheme(e.target.value);saveTheme(e.target.value);}}><option value="system">System preference</option><option value="light">Light</option><option value="dark">Dark</option></select></Field><Notice>Appearance is saved on this device.</Notice></>

}

