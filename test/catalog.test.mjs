import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {test} from 'node:test';
import {equal, ok, deepEqual} from 'node:assert/strict';
import {types,hasCoordinates,matches,distanceKm,safeWebsite} from '../config.mjs';
import {municipalityRows} from '../compare.mjs';
const load=(file)=>JSON.parse(gunzipSync(readFileSync(new URL('../data/'+file+'.json.gz',import.meta.url))));
const catalog=load('catalog'), hours=load('hours');
test('official inventory and population are coherent',()=>{
 const {facilities,municipalities}=catalog;
 equal(facilities.length,3308);
 equal(new Set(facilities.map(f=>f.id)).size,3308);
 equal(municipalities.length,30);
 equal(municipalities.reduce((n,m)=>n+m.population,0),2067144);
 ok(facilities.every(f=>Object.hasOwn(types,f.type)&&municipalities.some(m=>m.name===f.city)));
 equal(facilities.filter(hasCoordinates).length,3095);
 ok(facilities.filter(hasCoordinates).every(f=>f.lat>36.6&&f.lat<38.8&&f.lon>137.45&&f.lon<140.1));
});
test('Shibata totals and rates use appropriate denominators',()=>{
 const row=municipalityRows(catalog).find(m=>m.name==='新発田市');
 equal(row.count,160);equal(row.population,89570);equal(row.rate,160*10000/89570);
 deepEqual(['hospital','clinic','dental','pharmacy'].map(k=>municipalityRows(catalog,k).find(m=>m.name==='新発田市').count),[5,53,48,54]);
});
test('diagnostic search, distances, and destination sanitization',()=>{
 const f=catalog.facilities.find(x=>x.city==='新発田市'&&x.departments.includes('小児科'));
 ok(f&&matches(f,'新発田　小児科')&&!matches(f,'この文字は施設にない'));
 equal(distanceKm({lat:37,lon:139},{lat:37,lon:139}),0);
 equal(safeWebsite('javascript:alert(1)'),null);
 equal(safeWebsite('https://user:pass@example.com'),null);
});
test('hours payload contains known IDs and valid time pairs only',()=>{
 const ids=new Set(catalog.facilities.map(f=>f.id));
 equal(Object.keys(hours).length,2863);
 for(const [id,departments] of Object.entries(hours)){
  ok(ids.has(id));
  for(const byDay of Object.values(departments))for(const slots of Object.values(byDay)){
   for(const [from,to] of slots){ok(/^\d\d:\d\d$/.test(from)&&/^\d\d:\d\d$/.test(to)&&from<to);}
  }
 }
});
