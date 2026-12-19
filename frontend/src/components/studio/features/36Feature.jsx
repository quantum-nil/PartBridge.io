import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
import { openStudioTool } from '../StudioKit';
export const number=36;
export const title="Vision and OCR Request Integration";
export const group="Milestone";
export const description="Turn reviewed photo suggestions and nameplate codes into editable requests.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],role,navigate,onRefresh}) {

 return <><Panel title="Review before sourcing"><p>Analyze a photo or read a nameplate, verify the suggested MPN, then prepare a request from the result.</p></Panel>
 <div className="studio-row"><Action onClick={()=>openStudioTool(10,navigate)}>Photo recognition</Action><Action onClick={()=>openStudioTool(11,navigate)}>Nameplate OCR</Action></div>
 <Notice>Code extraction and request normalization have automated tests.</Notice></>

}

