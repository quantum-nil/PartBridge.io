import React, { useState } from 'react';
import { useWorkspace } from '../../lib/WorkspaceContext';
import { Action, Notice } from './StudioKit';

export default function GeminiInsight({ kind, data }) {
  const { api, demo } = useWorkspace();
  const [summary, setSummary] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function generate() {
    setBusy(true);
    setError('');
    setSummary('');
    try {
      const result = await api.aiInsight(kind, data.slice(0, 100));
      setSummary(result.summary || 'No summary returned.');
    } catch (err) {
      setError(err.message || 'Gemini is unavailable.');
    } finally {
      setBusy(false);
    }
  }
  return <div className="studio-panel">
    <Action disabled={busy || !data.length} onClick={generate}>{busy ? 'Generating…' : demo ? 'Generate demo insight' : 'Generate Gemini insight'}</Action>
    {error && <Notice>{error}</Notice>}
    {summary && <p role="status">{summary}</p>}
  </div>;
}
