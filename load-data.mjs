export async function loadData(name){
 if(!/^[a-z]+$/.test(name))throw new Error('Invalid dataset name');
 if('DecompressionStream' in globalThis){
  const r=await fetch('./data/'+name+'.json.gz');
  if(r.ok){
   const bytes=await r.arrayBuffer();
   const sig=new Uint8Array(bytes,0,Math.min(bytes.byteLength,2));
   if(sig[0]===0x1f&&sig[1]===0x8b)return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
   return new Response(bytes).json();
  }
 }
 const r=await fetch('./data/'+name+'.json');
 if(!r.ok)throw new Error('Dataset: '+r.status);
 return r.json();
}
