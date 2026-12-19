import React from 'react';

export default function WorkspaceLoading({label='Loading workspace'}) {
  return <div className="workspace-loading" role="status" aria-label={label}>
    <span className="sr-only">{label}</span>
    <div className="skeleton-line skeleton-title" aria-hidden="true"/>
    <div className="skeleton-line skeleton-subtitle" aria-hidden="true"/>
    <div className="skeleton-grid" aria-hidden="true">{[0,1,2].map(i=><div key={i} className="skeleton-card"/>)}</div>
    <div className="skeleton-line" aria-hidden="true"/>
    <div className="skeleton-line skeleton-subtitle" aria-hidden="true"/>
  </div>;
}
