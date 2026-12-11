import {types,typeMarks,defaultCity,fullBounds,hasCoordinates,matches,distanceKm,safeWebsite} from './config.mjs';
import {mountComparison} from './compare.mjs';
import {loadData} from './load-data.mjs';
const $=(id)=>document.getElementById(id);
const city=$('city'),kind=$('kind'),query=$('query'),detail=$('detail'),near=$('near'),list=$('results'),finder=$('finder'),comparison=$('comparison');
const official='https://www.iryou.teikyouseido.mhlw.go.jp/znk-web/juminkanja/S2310/initialize?pref=15';
const el=(tag,text,css)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(css)n.className=css;return n;};
const number=new Intl.NumberFormat('ja-JP');
let catalog, map, group, locationMark, location=null, active=null, allRows=[], visible=[], markers=new Map(), limit=40, geoRequest=0, mode='finder', hoursPromise=null;
const distance=(f)=>hasCoordinates(f)&&location?distanceKm(location,f):null;
const distanceLabel=(d)=>d<1?Math.round(d*1000)+' m':d.toFixed(1)+' km';
const point=(f)=>[f.lat,f.lon];
const link=(title,href)=>{const a=el('a',title);a.href=href;if(/^https?:/i.test(href)){a.target='_blank';a.rel='noopener noreferrer';}return a;};
const area=()=>city.value==='all'?'新潟県全体':city.value;
const mobile=()=>matchMedia('(max-width:720px)').matches;
const markersIcon=(f,selected=false)=>L.divIcon({className:'pin'+(selected?' selected':''),html:'<span class="pin-mark" data-kind="'+f.type+'">'+typeMarks[f.type]+'</span>',iconSize:[25,25],iconAnchor:[12,12],popupAnchor:[0,-12]});
function showGeo(t){$('geoState').textContent=t;$('geoState').hidden=!t;}
function parsePhone(s){const v=String(s??'').normalize('NFKC').replace(/[^0-9+]/g,'');return /^\+?\d{9,15}$/.test(v)?v:null;}
function detailsFor(f){
 const card=el('div');
 card.append(el('span',types[f.type],'row-kind'),el('h3',f.name),el('p',f.address||'住所は公表データに記載されていません。'));
 if(f.departments?.length) card.append(el('p','診療科：'+f.departments.join('・')));
 const d=distance(f);if(d!=null)card.append(el('p','現在地から直線 約'+distanceLabel(d),'quiet'));
 if(!hasCoordinates(f))card.append(el('p','有効な座標がないため地図には表示していません。','quiet'));
 const actions=el('div',null,'detail-links');
 const phone=parsePhone(f.phone), web=safeWebsite(f.website);
 if(phone)actions.append(link('電話 '+f.phone,'tel:'+phone));
 if(web)actions.append(link('施設サイト',web));
 const dest=hasCoordinates(f)?point(f).join(','):[f.address,f.name].filter(Boolean).join(' ');
 actions.append(link('経路を開く','https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(dest)),link('公式情報で確認',safeWebsite(f.officialUrl)||official));
 card.append(actions,el('p','データ基準日：'+catalog.medicalDate+(phone&&catalog.phoneDate?'（電話：'+catalog.phoneDate+'）':'')+'。最新の診療・受付状況は施設へご確認ください。','quiet'));
 if(catalog.hasHours!==false) addHours(card,f);
 return card;
}
function addHours(card,f){
 // Optional supplementary file. Never infer hours or present them as live status.
 hoursPromise??=loadData('hours').catch(()=>({}));
 hoursPromise.then(payload=>{
  const hours=(payload.facilities??payload)[f.id];
  if(!hours||typeof hours!=='object')return;
  const sections=Object.entries(hours).filter(([,days])=>days&&Object.values(days).some(slots=>Array.isArray(slots)&&slots.length));
  if(!sections.length)return;
  const box=el('details');box.append(el('summary',f.type==='pharmacy'?'公表されている営業時間':'公表されている受付時間'));
  box.append(el('p','祝日や臨時変更を反映しない場合があります。','quiet'));
  for(const [department,days] of sections){
   const t=Object.entries(days).filter(([,slots])=>Array.isArray(slots)&&slots.length).map(([day,slots])=>day+' '+slots.map(x=>Array.isArray(x)?x.join('〜'):String(x)).join('、')).join(' ／ ');
   if(t) box.append(el('p',department+'：'+t));
  }card.append(box);
 });
}
function selectFacility(f,{pan,scroll=false}={}){
 const old=active;active=f.id;
 detail.replaceChildren(detailsFor(f));detail.hidden=false;
 for(const b of list.querySelectorAll('.row'))b.setAttribute('aria-pressed',String(b.dataset.id===f.id));
 if(old&&old!==active){const prior=markers.get(old), previous=visible.find(x=>x.id===old);if(prior&&previous)prior.setIcon(markersIcon(previous));}
 const m=markers.get(f.id);
 if(m){
   m.setIcon(markersIcon(f,true));m.setZIndexOffset(600);
   if(pan){map.setView(point(f),Math.max(16,map.getZoom()),{animate:false});group.zoomToShowLayer?.(m,()=>{});}
   else m.openTooltip();
 }
 if(scroll&&mobile()){detail.scrollIntoView({block:'nearest',behavior:'instant'});detail.focus({preventScroll:true});}
}
function fit(rows){
 if(!map)return;
 if(city.value==='all'&&!query.value.trim()&&kind.value==='all')return map.fitBounds(fullBounds,{padding:[14,14],animate:false});
 const points=rows.filter(hasCoordinates).map(point);
 if(points.length===1)return map.setView(points[0],15,{animate:false});
 if(points.length)return map.fitBounds(L.latLngBounds(points),{padding:[28,28],maxZoom:14,animate:false});
 if(city.value==='all')map.fitBounds(fullBounds,{padding:[14,14],animate:false});
 else {
   const same=allRows.filter(f=>f.city===city.value&&hasCoordinates(f)).map(point);
   if(same.length)map.fitBounds(L.latLngBounds(same),{padding:[28,28],maxZoom:14,animate:false});
   else map.fitBounds(fullBounds,{padding:[14,14],animate:false});
 }
}
function renderList(){
 const nodes=visible.slice(0,limit).map(f=>{
  const li=el('li');const b=el('button',null,'row');b.type='button';b.dataset.id=f.id;b.setAttribute('aria-pressed',String(active===f.id));
  b.append(el('span',types[f.type],'row-kind'),el('strong',f.name));
  const d=distance(f),parts=[city.value==='all'?f.city:'',f.address||'',d!=null?'直線 '+distanceLabel(d):''].filter(Boolean);
  if(parts.length)b.append(el('small',parts.join(' · ')));
  if(f.departments?.length)b.append(el('small',f.departments.slice(0,5).join('・')+(f.departments.length>5?' ほか':'')));
  b.addEventListener('click',()=>selectFacility(f,{pan:true,scroll:true}));li.append(b);return li;
 });
 if(!nodes.length)nodes.push(el('li','条件に一致する施設がありません。種類や検索語を変えてみてください。','empty'));
 list.replaceChildren(...nodes);$('more').hidden=visible.length<=limit;
}
function render(zoom=true){
 visible=allRows.filter(f=>(city.value==='all'||city.value===f.city)&&(kind.value==='all'||kind.value===f.type)&&matches(f,query.value));
 if(location)visible.sort((a,b)=>(distance(a)??Infinity)-(distance(b)??Infinity));
 if(!visible.some(f=>f.id===active)){active=null;detail.replaceChildren();detail.hidden=true;}
 $('mapArea').textContent=area();$('mapCount').textContent='地図 '+number.format(visible.filter(hasCoordinates).length)+' 件';
 $('resultCount').textContent=number.format(visible.length)+' 件';
 renderList();
 if(group){
  group.clearLayers();markers=new Map();
  const all=[];
  for(const f of visible){
   if(!hasCoordinates(f))continue;
   const m=L.marker(point(f),{icon:markersIcon(f,active===f.id),title:f.name,alt:f.name,zIndexOffset:active===f.id?600:0});
   const tip=el('div',f.name);
   m.bindTooltip(tip,{direction:'top',offset:[0,-12]});
   m.on('click',()=>selectFacility(f,{pan:false,scroll:true}));
   m.on('add',()=>m.getElement()?.setAttribute('aria-label',f.name));
   all.push(m);markers.set(f.id,m);
  }
  if(group.addLayers)group.addLayers(all);else all.forEach(m=>group.addLayer(m));
 }
 if(zoom)fit(visible);
}
function setMode(next){
 mode=next;finder.hidden=next!=='finder';comparison.hidden=next!=='comparison';
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
 if(mode==='finder'&&map)requestAnimationFrame(()=>{map.invalidateSize();fit(visible);});
}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(catalog)setMode(b.dataset.mode);}));
$('filters').addEventListener('submit',e=>e.preventDefault());
for(const input of [city,kind])input.addEventListener('change',()=>{limit=40;render();});
let searchTimer;
query.addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{limit=40;render();},110);});
$('more').addEventListener('click',()=>{limit+=40;renderList();});
$('reset').addEventListener('click',()=>{
 ++geoRequest;location=null;locationMark?.remove();locationMark=null;active=null;
 showGeo('');near.disabled=false;query.value='';kind.value='all';city.value=defaultCity;limit=40;render();
});
near.addEventListener('click',()=>{
 if(!navigator.geolocation||!isSecureContext){showGeo('現在地を使うには位置情報に対応したHTTPSページが必要です。');return;}
 const req=++geoRequest;near.disabled=true;showGeo('現在地を取得中…');
 navigator.geolocation.getCurrentPosition(({coords})=>{
   if(req!==geoRequest)return;
   location={lat:coords.latitude,lon:coords.longitude};near.disabled=false;limit=40;render(false);
   showGeo('選択中の条件で、現在地からの直線距離順に並べました。位置は保存しません。');
   const f=visible.find(hasCoordinates);
   locationMark?.remove();locationMark=null;
   if(map&&f&&distance(f)<35){
    locationMark=L.circleMarker(point(location),{radius:7,weight:2,color:'#fff',fillColor:'#245ab8',fillOpacity:1}).addTo(map).bindTooltip('現在地');
    map.fitBounds([point(location),point(f)],{padding:[28,28],maxZoom:15,animate:false});
   }
 },(err)=>{if(req!==geoRequest)return;near.disabled=false;showGeo(err.code===1?'位置情報が許可されていません。エリア検索は引き続き使えます。':'現在地を取得できませんでした。エリア検索は引き続き使えます。');},{timeout:10000,maximumAge:60000});
});
function setupMap(){
 if(!window.L){$('tileState').hidden=false;return;}
 map=L.map('map',{minZoom:6,maxZoom:18,scrollWheelZoom:false}).setView([37.95,139.33],12);
 const tile=L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',{maxZoom:18,attribution:'<a href="https://maps.gsi.go.jp/development/ichiran.html">国土地理院</a>'}).addTo(map);
 let loaded=0;tile.on('tileload',()=>{loaded++;$('tileState').hidden=true;});tile.on('tileerror',()=>{if(!loaded)$('tileState').hidden=false;});
 group=(L.markerClusterGroup?L.markerClusterGroup({disableClusteringAtZoom:17,maxClusterRadius:39,showCoverageOnHover:false,animate:false,iconCreateFunction:(c)=>L.divIcon({className:'cluster',iconSize:[38,38],html:'<span class="cluster-circle">'+c.getChildCount()+'</span>'})}):L.layerGroup()).addTo(map);
}
async function start(){
 try{
   catalog=await loadData('catalog');
   if(!Array.isArray(catalog.facilities)||!Array.isArray(catalog.municipalities))throw Error('invalid catalog');
   allRows=catalog.facilities.filter(f=>Object.hasOwn(types,f.type));
   city.replaceChildren(new Option('新潟県全体','all'),...catalog.municipalities.map(m=>new Option(m.name,m.name)));
   city.value=defaultCity;
   const present=new Set(allRows.map(f=>f.type));
   kind.replaceChildren(new Option('すべて','all'),...Object.entries(types).filter(([k])=>present.has(k)).map(([k,label])=>new Option(label,k)));
   $('dates').textContent='医療情報：'+catalog.medicalDate+' ／ 人口：'+catalog.populationDate+'。施設数は受入可否や通院しやすさを示すものではありません。';
   $('loadState').hidden=true;setMode('finder');setupMap();render();
   mountComparison(comparison,catalog,{openMunicipality:(c,t)=>{city.value=c;kind.value=[...kind.options].some(o=>o.value===t)?t:'all';query.value='';limit=40;setMode('finder');render();}});
 }catch(err){console.error(err);$('loadState').textContent='データを読み込めませんでした。ページを再読み込みするか、下の公式検索をお使いください。';}
}
start();
