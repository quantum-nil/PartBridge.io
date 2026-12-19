import { useWorkspace } from '../../../lib/WorkspaceContext';
import React, { useState, useEffect, useMemo } from 'react';
import { Panel, Field, Action, Empty, Notice, DataTable, PartSelect, money, numeric, uid, today, useRecords, downloadFile, csvCell, attributesOf, compareParts } from '../StudioKit';

export const number=29;
export const title="Notification Center";
export const group="Experience";
export const description="Review role-scoped notifications and mark them as read.";
export default function Feature({inventory=[],requests=[],offers=[],tasks=[],role,navigate,onRefresh}) {
  const { api } = useWorkspace();

 const [items,setItems]=useState([]),[filter,setFilter]=useState('all'),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 async function refresh(){setLoading(true);try{setItems(await api.getNotifications(role||'all'));setError('');}catch(e){setError(e.message);}finally{setLoading(false);}}
 useEffect(()=>{refresh();},[role]);
 async function read(id){try{await api.markNotificationRead(id);setItems(v=>v.map(x=>x.id===id?{...x,is_read:true}:x));}catch(e){setError(e.message);}}
 const visible=items.filter(x=>filter==='all'||!x.is_read);
 return <><div className="studio-row"><Action onClick={refresh}>Refresh</Action><Field label="Filter"><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All</option><option value="unread">Unread</option></select></Field></div>
 {error&&<Notice>{error}</Notice>}{loading?<Notice>Loading notifications…</Notice>:!visible.length?<Empty>No notifications for this filter.</Empty>:visible.map(x=><Panel key={x.id} title={x.title}><p>{x.body}</p><p>{new Date(x.created_at).toLocaleString()} · {x.severity}</p>{!x.is_read&&<Action onClick={()=>read(x.id)}>Mark read</Action>}</Panel>)}</>

}

