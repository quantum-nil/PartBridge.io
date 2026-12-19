import React, { useEffect, useMemo, useState } from 'react';
import './studio/studio.css';

const modules = import.meta.glob('./studio/features/*.jsx', { eager: true });
const features = Object.entries(modules).map(([path, mod]) => ({ ...mod, path })).sort((a,b) => a.number-b.number);

export default function OperationsStudio(props) {
  const [selected, setSelected] = useState(()=>{
    try {const n=Number(sessionStorage.getItem('partbridge_studio_selected'));sessionStorage.removeItem('partbridge_studio_selected');return features.some(f=>f.number===n)?n:features[0]?.number;} catch {return features[0]?.number;}
  });
  const [query, setQuery] = useState('');
  useEffect(()=>{
    const select=e=>{if(features.some(f=>f.number===e.detail)){setSelected(e.detail);setQuery('');try{sessionStorage.removeItem('partbridge_studio_selected');}catch{}}};
    window.addEventListener('partbridge:studio-tool',select);
    return ()=>window.removeEventListener('partbridge:studio-tool',select);
  },[]);
  const current = features.find(f => f.number === selected);
  const visible = useMemo(() => features.filter(f => (f.title+' '+f.group).toLowerCase().includes(query.toLowerCase())), [query]);
  const Feature = current?.default;
  return <section className="studio">
    <header className="studio-heading"><div><small>PARTBRIDGE WORKSPACE</small><h1>Operations Studio</h1><p>Tools for sourcing, maintenance and planning.</p></div></header>
    <div className="studio-layout">
      <nav className="studio-nav" aria-label="Studio tools">
        <input aria-label="Find a studio tool" placeholder="Find a tool…" value={query} onChange={e=>setQuery(e.target.value)} />
        {visible.map(f=><button key={f.number} className={selected===f.number?'selected':''} onClick={()=>setSelected(f.number)}><span>{String(f.number).padStart(2,'0')}</span> {f.title}</button>)}
        {!visible.length && <p>No tools match your search.</p>}
      </nav>
      <article className="studio-content" key={selected}>
        {current && <><small>{current.group}</small><h2>{current.title}</h2><p>{current.description}</p>{Feature && <Feature {...props} />}</>}
      </article>
    </div>
  </section>;
}

