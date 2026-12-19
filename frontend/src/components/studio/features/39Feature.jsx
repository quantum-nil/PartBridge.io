import { useWorkspace } from '../../../lib/WorkspaceContext';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';
import { openStudioTool, readRecords } from '../StudioKit';
import { nextServiceDate, daysUntil } from '../../../lib/maintenance';
export const number=39;
export const title="Predictive Maintenance Integration";
export const group="Milestone";
export const description="Connect equipment records, service history and upcoming maintenance dates.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],role,navigate,onRefresh}) {
  const { api, storage, session, demo } = useWorkspace();

 const equipment=readRecords('equipment', storage),plans=readRecords('service-plans', storage);
 const due=plans.map(p=>nextServiceDate(p.last,p.days)).filter(Boolean);
 return <><Panel title="Maintenance workflow"><p>Register equipment, record service history, and set service intervals in the maintenance dashboard.</p></Panel>
 <Notice>{equipment.length} registered equipment · {plans.length} service plans · {due.filter(d=>daysUntil(d,today())<0).length} overdue based on saved plans.</Notice>
 <div className="studio-row"><Action onClick={()=>openStudioTool(17,navigate)}>Equipment</Action><Action onClick={()=>openStudioTool(18,navigate)}>Service history</Action><Action onClick={()=>openStudioTool(6,navigate)}>Maintenance dashboard</Action></div>
 <p>Service-date calculations have automated tests. The dashboard uses history where available.</p></>

}

