// File data is confined to this composer. Only plain conversation text is saved.
function attachFile(button,anchor,input,language,onDetach){
 const t={
 en:'The whole file and recent chat go through Paul2 to Paul2’s PC with each message until removed.|No matching content found.|Read this without correcting it.|Choose an image, PDF or TXT up to 12 MB.',
 nl:'Het hele bestand en de recente chat gaan bij elk bericht via Paul2 naar de pc van Paul2 tot je het verwijdert.|Geen overeenkomsten gevonden.|Lees dit zonder te verbeteren.|Kies een afbeelding, PDF of TXT tot 12 MB.',
 fr:'Le fichier entier et les messages récents vont au PC de Paul2 via Paul2 à chaque envoi jusqu’au retrait.|Aucun contenu correspondant.|Lis ceci sans corriger.|Image, PDF ou TXT de 12 Mo maximum.',
 de:'Die ganze Datei und letzte Nachrichten gehen bis zum Entfernen bei jeder Nachricht über Paul2 an Paul2s PC.|Keine passenden Inhalte gefunden.|Lies das ohne Korrektur.|Bild, PDF oder TXT bis 12 MB wählen.',
 it:'Il file intero e la chat recente vanno al PC di Paul2 tramite Paul2 con ogni messaggio fino alla rimozione.|Nessun contenuto corrispondente.|Leggi senza correggere.|Immagine, PDF o TXT fino a 12 MB.',
 ro:'Fișierul complet și mesajele recente ajung prin Paul2 la PC-ul Paul2 la fiecare mesaj până la eliminare.|Nu s-a găsit conținut relevant.|Citește fără corecturi.|Imagine, PDF sau TXT de maximum 12 MB.'
 };
 const word=i=>(t[language()]||t.en).split('|')[i];
 const picker=document.createElement('input'),bar=document.createElement('div');
 picker.type='file';picker.accept='image/*,.pdf,.txt,.json';picker.hidden=true;
 bar.hidden=true;bar.style.cssText='max-width:760px;margin:0 auto 6px;padding:8px 12px;border-radius:14px;background:#819ac41a;font-size:13px;overflow-wrap:anywhere;max-height:24dvh;overflow:auto';
 bar.innerHTML='<button type="button" aria-label="×" style="float:right;padding:0 10px;font-size:22px">×</button><img hidden alt="" style="max-height:54px;max-width:80px;vertical-align:middle;margin-right:8px"><b></b> <small style="display:block"></small>';
 anchor.before(picker,bar);
 const get=s=>bar.querySelector(s),img=get('img');
 let data,ref='',version=0,loading=false,savedId=null;
 function reset(){savedId=null;version++;data=null;ref='';bar.hidden=true;img.removeAttribute('src');loading=false;input.required=true}
 get('button').onclick=()=>{reset();onDetach?.()};
 function select(){picker.click()}
 button.onclick=select;
 async function load(f){
  if(!f)return;
  savedId=null;const n=++version;
  loading=true;bar.hidden=false;get('b').textContent='…';get('small').textContent='';
  try{
   if(!f.size||f.size>12*1024*1024)throw Error();
   let next,preview='';
   if(/\.json$/i.test(f.name)){
    if(f.size>210000)throw Error();
    const profile=JSON.parse(await f.text());
    if(n!==version)return;
    if(profile.type!=='paul2-math-v1'||!/^\/9j\/[a-zA-Z0-9+/=]+$/.test(profile.image))throw Error();
    ref=profile.image;get('b').textContent='✓ 0123456789 · '+(data?.name||'+ JPG / PDF')
   }else{
    if(/\.(pdf|txt)$/i.test(f.name)){
     const file=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=no;r.readAsDataURL(f)});
     next={format:/\.pdf$/i.test(f.name)?'pdf':'txt64',file}
    }else{
     const bitmap=await createImageBitmap(f),c=document.createElement('canvas'),s=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
     c.width=Math.max(1,bitmap.width*s);c.height=Math.max(1,bitmap.height*s);
     const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
     preview=c.toDataURL('image/jpeg',.9);next={format:'jpeg',file:preview.split(',')[1]}
    }
    if(n!==version)return;
    data={...next,name:f.name};img.hidden=!preview;if(preview)img.src=preview;
    get('b').textContent=(ref?'✓ 0123456789 · ':'')+f.name;input.required=false
   }
   notice()
  }catch(_){if(n===version){reset();bar.hidden=false;img.hidden=true;get('b').textContent=word(3)}}
  finally{if(n===version)loading=false}
 }
 picker.onchange=()=>{load(picker.files[0]);picker.value=''};
 input.addEventListener('paste',e=>{const f=e.clipboardData?.files?.[0];if(f){e.preventDefault();load(f)}});
 function notice(){get('small').textContent=(data?.format==='txt64'?'Qwen3 8B':'Qwen3 VL 4B')+' · '+word(0)}
 const requirePC=()=>{
  get('small').textContent=({en:'Select Qwen3 to send files to Paul2’s PC.',nl:'Kies Qwen3 om bestanden naar de pc van Paul2 te sturen.',fr:'Choisissez Qwen3 pour envoyer les fichiers au PC de Paul2.',de:'Wähle Qwen3 zum Senden an Paul2s PC.',it:'Scegli Qwen3 per inviare i file al PC di Paul2.',ro:'Alege Qwen3 pentru trimitere la PC-ul Paul2.'})[language()]||'Qwen3 · Paul2 PC'
 };
 async function send(request,body){
  const n=version;
  const answers=[];
  let r;
  const progress=get('b'),name=progress.textContent;
  try{
   progress.textContent=name+' · …';
   do{
    r=await request(r?{nextPart:r.next,pcOptIn:true}:body);
    if(!r.text||r.kind!=='study'&&r.mode!=='pc')throw Error();
    if(r.text.trim()!=='[SKIP]')answers.push((r.total>1?'['+r.part+'/'+r.total+']\n':'')+r.text);
    if(r.next){
     if(n!==version||!bar.isConnected)throw Error();
     progress.textContent=name+' · '+r.part+' / '+r.total+' …'
    }
   }while(r.next);
   return {...r,text:answers.join('\n\n')||word(1)}
  }finally{if(n===version)progress.textContent=name}
 }
 function restore(saved){
  version++;savedId=saved.id;data=saved.data;ref=saved.ref||'';
  bar.hidden=false;input.required=false;
  get('b').textContent=data.name;img.hidden=data.format!=='jpeg';
  if(!img.hidden)img.src='data:image/jpeg;base64,'+data.file;
  notice()
 }
 function lock(active){loading=active;button.disabled=active}
 return {restore,lock,snapshot:()=>data&&{data,ref,id:savedId},identify:(id,source)=>{if(data===source)savedId=id},send,reset,load,select,notice,requirePC,defaultText:()=>word(2),blocked:()=>loading,
  value:()=>data&&{format:data.format,file:data.file,ref:data.format==='txt64'?'':ref}}
}
