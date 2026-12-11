export const types={hospital:'病院',clinic:'診療所',dental:'歯科',pharmacy:'薬局',maternity:'助産所'};
export const typeMarks={hospital:'病',clinic:'診',dental:'歯',pharmacy:'薬',maternity:'助'};
export const defaultCity='新発田市';
export const fullBounds=[[36.72,137.58],[38.56,139.93]];
export const hasCoordinates=(f)=>Number.isFinite(f.lat)&&Number.isFinite(f.lon);
export const normalize=(s)=>String(s??'').normalize('NFKC').toLocaleLowerCase('ja').replace(/[\s‐‑–—−-]+/g,'');
export function matches(f,q){
 const hay=[f.name,f.address,f.city,types[f.type],...(Array.isArray(f.departments)?f.departments:[])].map(normalize).join(' ');
 return String(q).trim().split(/\s+/u).filter(Boolean).every(term=>hay.includes(normalize(term)));
}
export function distanceKm(a,b){
 const r=Math.PI/180,h=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2;
 return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
}
export function safeWebsite(raw){
 try{const u=new URL(raw);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null;}catch{return null;}
}
