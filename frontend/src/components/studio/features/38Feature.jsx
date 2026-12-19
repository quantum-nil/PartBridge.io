import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
import { openStudioTool } from '../StudioKit';
export const number=38;
export const title="Quote Comparison and Approval Integration";
export const group="Milestone";
export const description="Review comparable offers and accept a selected quote from the comparison view.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],role,navigate,onRefresh}) {

 return <><Panel title="Quote decision workflow"><p>Compare quantities, totals and lead times for one request. Accept a quoted offer explicitly after reviewing its terms.</p></Panel>
 <Action onClick={()=>openStudioTool(2,navigate)}>Compare quotes</Action><Notice>Quote grouping and cost ordering have automated tests.</Notice></>

}

