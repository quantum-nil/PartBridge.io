import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=26;
export const title="Mobile-Friendly Workspace";
export const group="Experience";
export const description="Open common workspace tools from a compact touch-friendly menu.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 return <><p>On smaller screens, use the header menu to navigate. Tables scroll horizontally when needed.</p><div className="studio-grid">
 {['dashboard','finder','scanner','requests','offers','inventory','tasks'].map((id,i)=><Action key={id} onClick={()=>navigate(id)}>{['Overview','Part finder','Photo scan','Requests','Quotes','Inventory','Tasks'][i]}</Action>)}</div></>

}

