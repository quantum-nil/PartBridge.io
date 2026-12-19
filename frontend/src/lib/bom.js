export function addBomLine(lines,partId,quantity=1) {
  const qty=Number(quantity);
  if(!partId||!Number.isInteger(qty)||qty<1) return lines;
  const existing=lines.find(x=>x.partId===partId);
  return existing?lines.map(x=>x.partId===partId?{...x,qty:x.qty+qty}:x):[...lines,{partId,qty}];
}
export function saveBomLine(partId,quantity=1,storage=window.localStorage) {
  try {
    const key='partbridge_studio_v1_bom-lines';
    const stored=JSON.parse(storage.getItem(key)||'[]');
    storage.setItem(key,JSON.stringify(addBomLine(Array.isArray(stored)?stored:[],partId,quantity)));
    return true;
  } catch {return false;}
}
