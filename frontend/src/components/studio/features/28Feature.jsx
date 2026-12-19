import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=28;
export const title="Global Command Search";
export const group="Experience";
export const description="Find inventory, requests and tasks from anywhere in the workspace.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 return <><p>Open search with Ctrl+K or Command+K, or use the header search button.</p><Action onClick={()=>window.dispatchEvent(new Event('partbridge:command'))}>Open workspace search</Action></>

}

