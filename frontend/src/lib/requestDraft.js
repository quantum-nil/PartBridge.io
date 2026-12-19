const key='partbridge_request_draft';
const value=x=>x && typeof x==='object'?x.value:x;
export function normalizeDraft(input={}) {
  const qty=Number(value(input.quantity));
  const urgency=value(input.urgency);
  return {
    text:String(input.text||'').trim().slice(0,2000),
    mpn:String(value(input.mpn)||'').trim().slice(0,100),
    quantity:Number.isInteger(qty)&&qty>0?qty:1,
    urgency:['production_stopped','high','medium','low'].includes(urgency)?urgency:'medium'
  };
}
export function openRequestDraft(input,navigate,session=window.sessionStorage) {
  try {session.setItem(key,JSON.stringify(normalizeDraft(input)));} catch {return false;}
  navigate('finder');return true;
}
export function readRequestDraft(session=window.sessionStorage) {
  try {const raw=session.getItem(key);return raw?normalizeDraft(JSON.parse(raw)):null;} catch {return null;}
}
export function clearRequestDraft(session=window.sessionStorage) {try {session.removeItem(key);} catch {}}
