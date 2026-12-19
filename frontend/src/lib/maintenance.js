const day=86400000;
export function nextServiceDate(last,interval) {
  const start=Date.parse(last+'T00:00:00Z'),days=Number(interval);
  if(!Number.isFinite(start)||!Number.isInteger(days)||days<1) return null;
  return new Date(start+days*day).toISOString().slice(0,10);
}
export function daysUntil(date,asOf) {
  const target=Date.parse(date+'T00:00:00Z'),now=Date.parse(asOf+'T00:00:00Z');
  return Number.isFinite(target)&&Number.isFinite(now)?Math.round((target-now)/day):null;
}
