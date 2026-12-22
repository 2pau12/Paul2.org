// Thaleon conversations and files. Shared by Messenger and thaleon.paul2.org.
// A file is sent once: its text is stored (encrypted, synced) as hidden parts of the conversation.
// Each question then gets the parts of every file in that conversation that match it, so nothing
// stays pinned in the composer and Thaleon can still read a file shared hundreds of messages ago.
const ThFiles={
 MAIN:'main',PART:20000,MAX:250000,
 accept:'.pdf,.docx,.pptx,.txt,.md,.csv,.tsv,.json,.xml,.html,.htm,.srt,.vtt,.log,.yaml,.yml,.rtf,.tex,.py,.js,.ts,.java,.c,.cpp,.cs,.css,.sql,text/*',
 TEXT:/\.(txt|md|markdown|csv|tsv|json|xml|html?|srt|vtt|log|ya?ml|rtf|tex|py|js|ts|java|c|cpp|cs|css|sql)$/i,
 SERVER:/\.(pdf|docx|pptx)$/i,
 conv:m=>m&&typeof m.c==='string'&&m.c?m.c:'main',
 newId:()=>'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),
 // Reads a File into text. PDF, Word and PowerPoint are converted by the Nefima server (send = body=>post(...)).
 async read(file,send){
  if(!file||!file.size)throw Error('empty');
  if(file.size>10*1024*1024)throw Error('large');
  const name=String(file.name||'file').slice(0,120);
  let text,pages=0,cut=false;
  if(this.SERVER.test(name)){
   const data=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]||'');r.onerror=no;r.readAsDataURL(file)});
   const r=await send({name,data});
   if(!r||typeof r.text!=='string')throw Error(r&&r.error||'read');
   text=r.text;pages=r.pages||0;cut=!!r.cut
  }else if(this.TEXT.test(name)||/^text\//.test(file.type||'')){
   text=await file.text();
   if(/\0/.test(text.slice(0,2000)))throw Error('type')
  }else throw Error('type');
  text=text.replace(/\r\n?/g,'\n').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
  if(!text)throw Error('empty');
  if(text.length>this.MAX){text=text.slice(0,this.MAX);cut=true}
  return {name,text,pages,cut}
 },
 // Log records for one file: part 0 is shown in the chat as the file card, the rest stay hidden.
 records(c,doc){
  const id='f'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),n=Math.max(1,Math.ceil(doc.text.length/this.PART)),out=[];
  for(let i=0;i<n;i++)out.push({r:'u',t:'',c,doc:{id,name:doc.name,i,n,pages:doc.pages||0,size:doc.text.length,cut:!!doc.cut},x:doc.text.slice(i*this.PART,(i+1)*this.PART)});
  return out
 },
 isFile:m=>!!(m&&m.doc&&typeof m.doc.id==='string'),
 // Every file of one conversation, parts joined in order.
 collect(rows,c){
  const map=new Map();
  for(const m of rows){
   if(!this.isFile(m)||this.conv(m)!==c||typeof m.x!=='string')continue;
   let d=map.get(m.doc.id);
   if(!d){d={id:m.doc.id,name:m.doc.name||'file',pages:m.doc.pages||0,n:m.doc.n||1,parts:[],at:m.at};map.set(m.doc.id,d)}
   d.parts[m.doc.i|0]=m.x
  }
  return [...map.values()].map(d=>({id:d.id,name:d.name,pages:d.pages,at:d.at,text:d.parts.filter(p=>typeof p==='string').join('')})).filter(d=>d.text)
 },
 // Conversations for the dropdown, newest first. The title is the first question (or the first file).
 list(rows){
  const map=new Map();
  for(const m of rows){
   const c=this.conv(m);let s=map.get(c);
   if(!s){s={c,title:'',file:'',at:m.at||0,n:0};map.set(c,s)}
   s.at=Math.max(s.at,m.at||0);
   if(this.isFile(m)){if(!s.file&&!m.doc.i)s.file=m.doc.name;continue}
   s.n++;if(!s.title&&m.r==='u'&&m.t)s.title=m.t.replace(/\s+/g,' ').trim().slice(0,60)
  }
  return [...map.values()].map(s=>({...s,title:s.title||s.file||''})).sort((a,b)=>b.at-a.at)
 },
 STOP:new Set('the and for are was were with that this these those what which who whom how why when where does did can could would should will about from into than then them they their there here your you our out not but all any have has had its it’s it\'s also just only very some more most such each give tell show make please file files document documents text notes de het een van dat die wat hoe waarom wanneer waar welke met voor zijn naar ook maar niet les des une est que qui pour dans sur avec pas der die das und ist mit für von den dem ein eine nicht wie was warum il la le gli che per con non una della come este sunt care din pentru cum'.split(' ')),
 words(s){
  return (String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').match(/[\p{L}\d]{2,}/gu)||[])
   .filter(w=>!this.STOP.has(w)&&(w.length>2||/\d/.test(w))).map(w=>w.length>4?w.replace(/(?:ing|ed|es|en|er|s|e)$/,''):w)
 },
 // Splits a file into passages that remember the page or slide they come from.
 passages(doc){
  const out=[];let page='',buf='';
  const push=()=>{const s=buf.trim();if(s)out.push({text:(page&&!s.startsWith('[')?page+'\n':'')+s,i:out.length});buf=''};
  for(const para of doc.text.split(/\n\s*\n/)){
   const mark=para.match(/^\[(?:Page|Slide) \d+\]/);
   if(mark){push();page=mark[0]}
   if(buf.length+para.length>1400)push();
   if(para.length>1800){for(let i=0;i<para.length;i+=1400){buf=para.slice(i,i+1400);push()}continue}
   buf+=(buf?'\n\n':'')+para
  }
  push();return out
 },
 REF:/\b(?:files?|documents?|docs?|pdfs?|attachments?|uploads?|slides?|pages?|chapters?|sections?|summar\w*|quiz\w*|flashcards?|vocab\w*|bestand\w*|bijlage\w*|samenvat\w*|hoofdstuk\w*|fichiers?|pièces? jointes?|résum\w*|chapitre\w*|datei\w*|dokument\w*|anhang|zusammenfass\w*|kapitel|documento|allegat\w*|riassun\w*|capitol\w*|fișier\w*|fisier\w*|rezumat\w*)\b/i,
 GENERIC:/\b(?:summar\w*|overview|all (?:the )?files|every file|each file|whole|entire|what (?:is|are) (?:this|these|the) (?:file|document|pdf)s?|about\b.*\b(?:file|document|pdf)|samenvat\w*|résum\w*|zusammenfass\w*|riassun\w*|rezumat\w*|flashcards?|quiz\w*|study plan|leerplan|lernplan)\b/i,
 BACK:/\b(?:it|its|this|that|these|those|they|them|there|more|next|another|also|same|other|else|again|dit|dat|deze|ze|ça|cela|das|dies\w*|questo|questa|quello|quelli|asta|acesta|aceea)\b/i,
 // Picks what to send with a question. budget: characters across all files.
 pick(docs,q,budget,followUp){
  const out={files:[],fileNames:docs.map(d=>d.name),ref:false};
  if(!docs.length)return out;
  const terms=[...new Set(this.words(q))];
  const all=docs.map(d=>({d,ps:this.passages(d)}));
  // inverse document frequency over every passage of every file
  const df=new Map();let total=0;
  for(const {ps} of all)for(const p of ps){total++;p.w=new Set(this.words(p.text));for(const w of terms)if(p.w.has(w))df.set(w,(df.get(w)||0)+1)}
  let best=0,rare=false;
  for(const {ps} of all)for(const p of ps){
   let sc=0,hit=0;for(const w of terms)if(p.w.has(w)){sc+=Math.log(1+total/(df.get(w)||1));hit++;if(w.length>3&&(df.get(w)||0)<=Math.max(2,total*.15))rare=true}
   p.score=sc;p.hit=hit;best=Math.max(best,hit);delete p.w
  }
  const named=all.filter(({d})=>q.toLowerCase().includes(d.name.toLowerCase().replace(/\.[a-z0-9]+$/,'')));
  const generic=this.GENERIC.test(q)||named.length>0;
  const back=!!followUp&&(q.trim().split(/\s+/).length<=4||this.BACK.test(q));
  out.ref=this.REF.test(q)||generic||back||best>=Math.min(2,Math.max(1,terms.length))||rare;
  if(!out.ref)return out;
  const use=named.length?named:all;
  const share=Math.max(1200,Math.floor(budget/use.length));
  const chosen=new Map(use.map(x=>[x.d.id,[]]));let used=0;
  const take=(x,p)=>{const list=chosen.get(x.d.id);if(list.includes(p)||used+p.text.length>budget)return false;list.push(p);used+=p.text.length;return true};
  const size=x=>chosen.get(x.d.id).reduce((n,p)=>n+p.text.length,0);
  if(generic||best===0){
   // Whole-file questions: every file gets its share, spread from beginning to end.
   for(const x of use){
    const per=Math.max(1,Math.floor(share/1400)),step=Math.max(1,x.ps.length/per);
    for(let k=0;k<x.ps.length&&size(x)<share;k+=step)take(x,x.ps[Math.floor(k)])
   }
  }else{
   // Specific questions: every file that matches gets its best part, then the best parts overall.
   for(const x of use){const top=x.ps.slice().sort((a,b)=>b.score-a.score)[0];if(top&&top.score>0)take(x,top)}
   const ranked=use.flatMap(x=>x.ps.filter(p=>p.score>0).map(p=>({x,p}))).sort((a,b)=>b.p.score-a.p.score);
   for(const {x,p} of ranked){if(used>=budget)break;take(x,p)}
   // neighbours of the best passages give the model some context
   for(const {x,p} of ranked.slice(0,4)){const nb=x.ps[p.i+1];if(nb)take(x,nb)}
  }
  for(const x of use){const ps=chosen.get(x.d.id).sort((a,b)=>a.i-b.i);if(ps.length)out.files.push({name:x.d.name+(x.d.pages?' ('+x.d.pages+' pages)':''),parts:ps.map(p=>p.text.slice(0,6000))})}
  return out
 }
};
