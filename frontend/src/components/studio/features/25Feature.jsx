import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=25;
export const title="PDF & Excel Report Export";
export const group="Analytics";
export const description="Export a report as an Excel workbook or print it to PDF.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],navigate,onRefresh}) {

 const [type,setType]=useState('requests'),[message,setMessage]=useState('');
 const reports={requests:{headers:['Title','MPN','Quantity','Status'],rows:requests.map(r=>[r.title,r.mpn,r.quantity,r.status])},offers:{headers:['Supplier','Request','Unit price','Quantity','Status'],rows:offers.map(o=>[o.supplier_name,o.request_title,o.price_optional,o.quantity_offered,o.status])},tasks:{headers:['Task','Owner','Priority','Due'],rows:tasks.map(t=>[t.title,t.assignee_name,t.priority,t.due_date])}};
 const report=reports[type];const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 function excel(){const rows=[report.headers,...report.rows].map(r=>'<Row>'+r.map(v=>'<Cell><Data ss:Type="String">'+esc(v)+'</Data></Cell>').join('')+'</Row>').join('');
 downloadFile('partbridge-'+type+'.xls','<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Report"><Table>'+rows+'</Table></Worksheet></Workbook>','application/vnd.ms-excel');}
 function print(){const w=window.open('','_blank');if(!w){setMessage('Allow pop-ups to print the report.');return;}w.document.write('<html><head><title>PartBridge '+type+'</title></head><body><h1>PartBridge '+type+'</h1><table border="1" cellspacing="0" cellpadding="6">'+[report.headers,...report.rows].map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</table></body></html>');w.document.close();w.focus();w.print();}
 return <><Field label="Report"><select value={type} onChange={e=>setType(e.target.value)}>{Object.keys(reports).map(k=><option key={k}>{k}</option>)}</select></Field><div className="studio-row"><Action onClick={excel}>Download Excel (.xls)</Action><Action onClick={print}>Print / Save PDF</Action></div>
 {message&&<Notice>{message}</Notice>}<DataTable headers={report.headers} rows={report.rows}/></>

}

