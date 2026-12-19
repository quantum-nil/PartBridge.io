import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=8;
export const title="Supplier Reliability Score";
export const group="Procurement";
export const description="Review recorded fulfilment outcomes and supplier response reliability.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const names=[...new Set(inventory.map(p=>p.supplier_name))];const rows=names.map(name=>{const listings=inventory.filter(p=>p.supplier_name===name), o=offers.filter(x=>x.supplier_name===name), closed=o.filter(x=>['completed','rejected'].includes(x.status));return [name,Math.round(Number(listings[0]?.response_reliability||0)*100)+'%',o.length,closed.length?Math.round(closed.filter(x=>x.status==='completed').length/closed.length*100)+'%':'Insufficient data'];});
 return <><DataTable headers={['Supplier','Response reliability','Offers','Completed / closed']} rows={rows}/><p>Completion rate uses completed and rejected offers only. Small samples require caution.</p></>

}

