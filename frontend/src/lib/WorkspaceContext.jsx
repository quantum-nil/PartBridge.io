import React, { createContext, useContext, useState } from 'react';
import { api } from './api';
import { createDemoApi, createDemoStorage, createMemoryStorage } from './demoApi';

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ demo = false, children }) {
  const [workspace] = useState(() => demo
    ? { api: createDemoApi(), demo: true, storage: createDemoStorage(), session: createMemoryStorage() }
    : { api, demo: false, storage: window.localStorage, session: window.sessionStorage });
  return <WorkspaceContext.Provider value={workspace}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}
