const key='partbridge_reduce_motion';
export function reducedMotion() {
  try {return localStorage.getItem(key)==='true';} catch {return false;}
}
export function setReducedMotion(value) {
  try {localStorage.setItem(key,String(value));} catch {}
  document.documentElement.dataset.reduceMotion=String(value);
}
export function initAccessibility() {setReducedMotion(reducedMotion());}
