const key='partbridge_workspace_theme';
export function getTheme() {
  try {return ['light','dark','system'].includes(localStorage.getItem(key))?localStorage.getItem(key):'system';} catch {return 'system';}
}
export function applyTheme(theme=getTheme()) {
  const dark=theme==='dark'||(theme==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.workspaceTheme=dark?'dark':'light';
}
export function saveTheme(theme) {
  try {localStorage.setItem(key,theme);} catch {}
  applyTheme(theme);
}
export function watchTheme() {
  applyTheme();
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  const update=()=>applyTheme();
  media.addEventListener('change',update);
  return ()=>media.removeEventListener('change',update);
}
