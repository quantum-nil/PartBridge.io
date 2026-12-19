export function compareQuotes(offers,requestId) {
  return offers.filter(o=>o.request_id===requestId&&['quoted','accepted','completed'].includes(o.status))
    .map(o=>({...o,total:o.price_optional==null||o.quantity_offered==null?null:Number(o.price_optional)*Number(o.quantity_offered)}))
    .sort((a,b)=>(a.total??Infinity)-(b.total??Infinity));
}
