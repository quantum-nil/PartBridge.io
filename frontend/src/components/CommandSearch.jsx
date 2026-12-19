import React, { useEffect, useRef, useState } from 'react';

export default function CommandSearch({inventory=[],requests=[],tasks=[],navigate,setGlobalSearch,onSelectRequest}) {
  const dialog=useRef(null), input=useRef(null);
  const [open,setOpen]=useState(false),[query,setQuery]=useState('');
  useEffect(()=>{
    const show=()=>setOpen(true);
    const key=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();show();}};
    window.addEventListener('keydown',key);window.addEventListener('partbridge:command',show);
    return ()=>{window.removeEventListener('keydown',key);window.removeEventListener('partbridge:command',show);};
  },[]);
  useEffect(()=>{
    const d=dialog.current;if(!d)return;
    if(open&&!d.open){d.showModal();input.current?.focus();}
    if(!open&&d.open){d.close();setQuery('');}
  },[open]);
  const q=query.trim().toLowerCase();
  const results=q?[
    ...inventory.filter(x=>[x.mpn,x.canonical_name,x.supplier_name,x.bin_location].join(' ').toLowerCase().includes(q)).slice(0,6).map(x=>({id:'p'+x.id,label:x.mpn,detail:x.canonical_name,run:()=>{setGlobalSearch?.(x.mpn);navigate('inventory');}})),
    ...requests.filter(x=>[x.title,x.mpn].join(' ').toLowerCase().includes(q)).slice(0,5).map(x=>({id:'r'+x.id,label:x.title,detail:'Request',run:()=>onSelectRequest?onSelectRequest(x):navigate('requests')})),
    ...tasks.filter(x=>[x.title,x.assignee_name].join(' ').toLowerCase().includes(q)).slice(0,5).map(x=>({id:'t'+x.id,label:x.title,detail:'Task',run:()=>navigate('tasks')}))
  ]:[];
  return <dialog ref={dialog} onCancel={()=>setOpen(false)} onClose={()=>setOpen(false)} className="command-dialog" aria-label="Search workspace">
    <div className="studio-row"><strong>Search workspace</strong><button onClick={()=>setOpen(false)} aria-label="Close search">✕</button></div>
    <input ref={input} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search parts, requests or tasks…" aria-label="Search parts, requests or tasks"/>
    {!q&&<p>Type a part number, request title or task name.</p>}
    {q&&!results.length&&<p>No matching records.</p>}
    <ul>{results.map(r=><li key={r.id}><button onClick={()=>{setOpen(false);r.run();}}><strong>{r.label}</strong><small>{r.detail}</small></button></li>)}</ul>
  </dialog>;
}
