import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
import { openStudioTool } from '../StudioKit';
export const number=35;
export const title="Assistant-to-Request Integration";
export const group="Milestone";
export const description="Transfer reviewed assistant results into the editable request form.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],role,navigate,onRefresh}) {

 return <><Panel title="Integrated flow"><p>Describe the part in the assistant, review extracted fields, then open the prefilled request form. Submission remains a separate action.</p></Panel>
 <div className="studio-row"><Action onClick={()=>openStudioTool(9,navigate)}>Open assistant</Action><Action onClick={()=>navigate('finder')}>Open request form</Action></div>
 <Notice>Draft normalization is covered by automated tests in frontend/tests/requestDraft.test.js.</Notice></>

}

