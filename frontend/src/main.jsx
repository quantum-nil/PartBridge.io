import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import './workspaceExtensions.css'
import { watchTheme } from './lib/workspaceTheme.js'
import { initAccessibility } from './lib/workspaceAccessibility.js'

watchTheme()
initAccessibility()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
