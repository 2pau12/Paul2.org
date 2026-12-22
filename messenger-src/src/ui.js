/* ================= small UI helpers ================= */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const IC={
 at:'<circle cx="12" cy="12" r="4"/><path d="M16 8v5a2.5 2.5 0 0 0 5 0v-1a9 9 0 1 0-5.3 8.2"/>',
 bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',
 bulletin:'<path d="M5 19.5h14a2 2 0 0 0 2-2v-10h-4M5 19.5a2 2 0 0 0 2-2v-13h10v13a2 2 0 0 0 2 2M5 19.5a2 2 0 0 1-2-2v-10h4M10 8h4m-4 4h4m-4 3.5h2"/>',
 thaleon:'<path d="M20.7 9.6a9 9 0 1 1-6.3-6.3"/><circle cx="12" cy="12" r="2.7" fill="currentColor" stroke="none"/><circle cx="18.4" cy="5.6" r="1.8" fill="currentColor" stroke="none"/>',
 chat:'<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3.5 20.5l1.4-4.8A8.5 8.5 0 1 1 21 11.5z"/>',
 phone:'<path d="M5 4h3.5l1.5 4.5-2.2 1.4a11 11 0 0 0 6.3 6.3l1.4-2.2L20 15.5V19a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 3 6.2 2 2 0 0 1 5 4z"/>',
 phonein:'<path d="M5 4h3.5l1.5 4.5-2.2 1.4a11 11 0 0 0 6.3 6.3l1.4-2.2L20 15.5V19a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 3 6.2 2 2 0 0 1 5 4z"/><path d="M20 4l-5 5M15 5v4h4"/>',
 phoneout:'<path d="M5 4h3.5l1.5 4.5-2.2 1.4a11 11 0 0 0 6.3 6.3l1.4-2.2L20 15.5V19a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 3 6.2 2 2 0 0 1 5 4z"/><path d="M15 9l5-5M16 4h4v4"/>',
 phonex:'<path d="M5 4h3.5l1.5 4.5-2.2 1.4a11 11 0 0 0 6.3 6.3l1.4-2.2L20 15.5V19a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 3 6.2 2 2 0 0 1 5 4z"/><path d="M15 4l5 5M20 4l-5 5"/>',
 phoneoff:'<path d="M3.6 13.4c4.6-4.4 12.2-4.4 16.8 0l-1.6 2.9-3.6-1.1-.5-2.4a9 9 0 0 0-5.4 0l-.5 2.4-3.6 1.1z"/>',
 video:'<rect x="2.5" y="6" width="14" height="12" rx="2.5"/><path d="m16.5 10.5 5-3v9l-5-3"/>',
 videooff:'<path d="M15 10.5 21 7v10l-3-1.7M13 17H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1M10 7h3a2 2 0 0 1 2 2v3M3 3l18 18"/>',
 users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18.5 14.2A6.5 6.5 0 0 1 21.5 20"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
 userplus:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M19 8v6M16 11h6"/>',
 usercheck:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="m16 11 2 2 4-4"/>',
 userx:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="m17 8 4 4M21 8l-4 4"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 edit:'<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
 newchat:'<path d="M20 12.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h6.5"/><path d="M18.4 2.6a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/>',
 x:'<path d="M6 6l12 12M18 6 6 18"/>',
 back:'<path d="M15 5l-7 7 7 7"/>',
 chev:'<path d="m9 6 6 6-6 6"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 more:'<circle cx="12" cy="5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="19" r="1.3"/>',
 moreh:'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
 send:'<path d="M5 12 3.5 4.2a.8.8 0 0 1 1.1-.9l15.6 7.8a1 1 0 0 1 0 1.8L4.6 20.7a.8.8 0 0 1-1.1-.9z"/><path d="M5 12h7"/>',
 clip:'<path d="m20.5 11.5-8.4 8.4a5.4 5.4 0 0 1-7.6-7.6l8.4-8.4a3.6 3.6 0 0 1 5.1 5.1l-8.4 8.4a1.8 1.8 0 0 1-2.5-2.5l7.7-7.7"/>',
 smile:'<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/>',
 image:'<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5L5 20"/>',
 camera:'<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
 film:'<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
 reply:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
 trash:'<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>',
 flag:'<path d="M5 21V4"/><path d="M5 4h12l-2.5 4.5L17 13H5"/>',
 block:'<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>',
 lock:'<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
 shield:'<path d="M12 3 4.5 6v5.5c0 4.8 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.7 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
 key:'<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M17 6l3 3M15 8l2 2"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
  home:'<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6.5H9V21H4.5a1 1 0 0 1-1-1z"/>',
 bell:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
 belloff:'<path d="M6 16v-5a6 6 0 0 1 .7-2.8M9 5.7A6 6 0 0 1 18 11v4M20 18H4l2-2"/><path d="M10 21h4M3 3l18 18"/>',
 palette:'<path d="M12 3a9 9 0 0 0 0 18c1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2z"/><circle cx="7.5" cy="11.5" r="1.2"/><circle cx="10.5" cy="7.5" r="1.2"/><circle cx="15.5" cy="8" r="1.2"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 3 12 3z"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
 logout:'<path d="M10 4H5v16h5"/><path d="m15 8 4 4-4 4"/><path d="M19 12H9"/>',
 download:'<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>',
 check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',heart:'<path d="M12 20.5s-7.5-4.4-9.3-9.2C1.4 7.8 3.6 4.5 7 4.5c2.1 0 3.6 1.1 5 3 1.4-1.9 2.9-3 5-3 3.4 0 5.6 3.3 4.3 6.8-1.8 4.8-9.3 9.2-9.3 9.2z"/>',eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',link:'<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
 checks:'<path d="m2 12.5 4.5 4.5L16 7.5"/><path d="m11.5 16 1 1L22 7.5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',calendar:'<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>',
 mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
 micoff:'<path d="M15 9.5V6a3 3 0 0 0-5.8-1M9 9v2a3 3 0 0 0 4.6 2.5M5 11a7 7 0 0 0 11.3 5.5M19 11a7 7 0 0 1-.6 2.8M12 18v3M3 3l18 18"/>',
 flip:'<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/>',
 screen:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
 sound:'<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
 soundoff:'<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>',
 moon:'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
 monitor:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
 text:'<path d="M4 7V5h16v2M9 19h6M12 5v14"/>',
 wifi:'<path d="M2 8.8a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><path d="M12 19.5h.01"/>',
 doc:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 12h6M9 16h6"/>',
 arrowdown:'<path d="M12 5v14M6 13l6 6 6-6"/>',
 minimize:'<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
 expand:'<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
 pip:'<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><rect x="12" y="11.5" width="7" height="5.5" rx="1.2"/>',
 crown:'<path d="M3 7l4 4 5-7 5 7 4-4-2 12H5z"/>',
 leave:'<path d="M14 4h5v16h-5"/><path d="m9 8-4 4 4 4"/><path d="M5 12h10"/>',
 play:'<path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.2-6.5a1 1 0 0 0 0-1.7L9.5 4.6A1 1 0 0 0 8 5.5z" fill="currentColor"/>',eyeoff:'<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
 refresh:'<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/>',
 bubbles:'<path d="M14 9a5 5 0 0 1-7.3 4.4L3 14.5l1-3.4A5 5 0 1 1 14 9z"/><path d="M10 16a5 5 0 0 0 7.3 1.4l3.7 1.1-1-3.4A5 5 0 0 0 16 7.3"/>',
 inbox:'<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5.5 5h13L21 13v6H3v-6z"/>'};
const I=(n,c)=>'<svg class="ic'+(c?' '+c:'')+'" viewBox="0 0 24 24" aria-hidden="true">'+(IC[n]||'')+'</svg>';
const p2Brand=()=>logo();
const wordmark=()=>`/*WORD*/`;
const LOGO_SVG=`/*LOGO*/`;let LOGON=0;const logo=()=>{const n=++LOGON;return LOGO_SVG.replace(/id="(g|h)"/g,'id="$1'+n+'"').replace(/url\(#(g|h)\)/g,'url(#$1'+n+')')};
const GOOGLE='<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

/* avatars: picture if there is one, otherwise initials on a colour picked from the id */
const AVC=['#e5484d','#f07c1e','#d9a400','#1fa855','#0f9d8a','#0ea5e9','#2b5cff','#7c4dff','#c2368f','#64748b'];
const hue=id=>{let h=0;for(const c of String(id||''))h=(h*31+c.charCodeAt(0))>>>0;return AVC[h%AVC.length]};
const initials=s=>{s=String(s||'').replace(/^@/,'').trim();if(!s)return'?';const w=s.split(/\s+/);return(w.length>1?w[0][0]+w[w.length-1][0]:s.slice(0,2)).toUpperCase()};
function av(u,cls){cls=cls||'';if(!u)return'<span class="av '+cls+'">'+I('user')+'</span>';
 if(u.avatar&&!u.gone)return'<span class="av '+cls+'" style="--c:'+hue(u.id)+';background:'+hue(u.id)+'"><img src="'+esc(fileUrl(u,u.avatar,'100x100'))+'" alt="" loading="lazy" onerror="this.remove()"></span>';
 return'<span class="av '+cls+'" style="--c:'+hue(u.id)+';background:'+hue(u.id)+'">'+esc(initials(u.name||u.username))+'</span>'}
function gav(g,cls){cls=cls||'';if(!g)return av(null,cls);if(g._src)return'<span class="av '+cls+'" style="--c:'+hue(g.id)+';background:'+hue(g.id)+'"><img src="'+esc(g._src)+'" alt="" onerror="this.remove()"></span>';if(g.image&&!g.meta)return'<span class="av '+cls+'" style="--c:'+hue(g.id)+';background:'+hue(g.id)+'"><img src="'+esc(fileUrl(g,g.image,'96x96'))+'" alt="" loading="lazy" onerror="this.remove()"></span>';
 return'<span class="av '+cls+'" style="--c:'+hue(g.id)+';background:'+hue(g.id)+'">'+I('users')+'</span>'}
const nameColor=id=>hue(id);

/* time */
const LOC=()=>({en:'en-GB',nl:'nl-NL',fr:'fr-FR',de:'de-DE',ro:'ro-RO',it:'it-IT'})[LANG]||'en-GB';
const hhmm=s=>dt(s).toLocaleTimeString(LOC(),{hour:'2-digit',minute:'2-digit'});
const sameDay=(a,b)=>a.toDateString()===b.toDateString();
function shortWhen(s){const d=dt(s),n=new Date();if(sameDay(d,n))return hhmm(s);const y=new Date(n);y.setDate(n.getDate()-1);if(sameDay(d,y))return t('Yesterday');
 if(n-d<6*864e5)return d.toLocaleDateString(LOC(),{weekday:'short'});return d.toLocaleDateString(LOC(),{day:'numeric',month:'short',year:d.getFullYear()!==n.getFullYear()?'numeric':undefined})}
function dayLabel(d){const n=new Date();if(sameDay(d,n))return t('Today');const y=new Date(n);y.setDate(n.getDate()-1);if(sameDay(d,y))return t('Yesterday');
 return d.toLocaleDateString(LOC(),{weekday:'long',day:'numeric',month:'long',year:d.getFullYear()!==n.getFullYear()?'numeric':undefined})}
const dur=s=>{s=Math.max(0,Math.round(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0')};

/* text: links clickable, everything else escaped */
function rich(s){return esc(s).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,:;"')\]!?]/g,u=>'<a href="'+u+'" target="_blank" rel="noopener noreferrer">'+u+'</a>')}
const onlyEmoji=s=>s&&s.length<=12&&/^(\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️|\s)+$/u.test(s)&&!/^[\d#*\s]+$/.test(s);

/* toast, sheets, menus, confirm */
let toastT=0;
// A list header whose title and labelled button do not fit side by side (long words in some languages):
// the title stays whole and the button keeps only its icon.
function fitHead(root){const h=root&&root.querySelector('.shead'),p=h&&h.querySelector('.pbtn'),h1=h&&h.querySelector('h1');if(!p||!h1)return;
 const lab=p.querySelector('span'),cut=x=>x&&x.scrollWidth>x.clientWidth+1;
 const fit=()=>{p.classList.remove('tight');if(cut(h1)||cut(lab))p.classList.add('tight')};
 fit();if(window.ResizeObserver)new ResizeObserver(fit).observe(h)}
function toast(msg,ms){let el=$('#toast');if(!el){el=document.createElement('div');el.id='toast';el.setAttribute('role','status');document.body.appendChild(el)}
 el.textContent=msg;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),ms||2800)}
function sheet(html,o={}){closeSheet();const s=document.createElement('div');s.className='scrim';s.id='scrim';
 s.innerHTML='<div class="sheet'+(o.wide?' wide':'')+'" role="dialog" aria-modal="true">'+(o.x===false?'':'<button class="ibtn x" type="button" data-close aria-label="'+t('Close')+'">'+I('x')+'</button>')+'<i class="sgrab" aria-hidden="true"></i>'+html+'</div>';
 s.addEventListener('click',e=>{if(e.target===s||e.target.closest('[data-close]'))closeSheet()});document.body.appendChild(s);sheetSwipe(s);
 const f=s.querySelector('[autofocus]');if(f)setTimeout(()=>f.focus(),60);return s.firstChild}
/* Phones: a sheet (More, share, menus...) slides down and closes when you pull it down, like tapping next to it (Paul2, Dec 20).
   Only from the top of its content, never from a field, and a sideways swipe stays a sideways swipe. */
function sheetSwipe(s){const box=s.firstChild;let y0=0,x0=0,t0=0,dy=0,track=false,on=false;
 const scrolled=el=>{for(let n=el;n&&n!==s;n=n.parentElement)if(n.scrollTop>0)return true;return false};
 box.addEventListener('touchstart',e=>{track=on=false;dy=0;
  if(e.touches.length!==1||!matchMedia('(max-width:639px)').matches||e.target.closest('input,textarea,select,[contenteditable=true],.noswipe')||scrolled(e.target))return;
  y0=e.touches[0].clientY;x0=e.touches[0].clientX;t0=Date.now();track=true},{passive:true});
 box.addEventListener('touchmove',e=>{if(!track)return;const y=e.touches[0].clientY,x=e.touches[0].clientX;dy=y-y0;
  if(!on){if(dy<-4||Math.abs(x-x0)>Math.max(10,dy)){track=false;return}if(dy<8)return;on=true;box.style.transition='none';box.style.animation='none'}
  if(e.cancelable)e.preventDefault();const d=Math.max(0,dy);box.style.transform='translateY('+d+'px)';s.style.background='rgb(10 12 18 / '+(.5*Math.max(0,1-d/Math.max(200,box.offsetHeight))).toFixed(3)+')'},{passive:false});
 const end=()=>{if(!track)return;track=false;if(!on)return;on=false;const fast=dy>24&&dy/Math.max(1,Date.now()-t0)>.4;
  if(dy>Math.min(140,box.offsetHeight*.3)||fast){box.style.transition='transform .18s ease-in';box.style.transform='translateY(110%)';s.style.transition='background .18s';s.style.background='rgb(10 12 18 / 0)';
   setTimeout(()=>{if(s.isConnected)s.dispatchEvent(new MouseEvent('click',{bubbles:true}))},170)}
  else{box.style.transition='transform .22s cubic-bezier(.22,.75,.22,1)';box.style.transform='';s.style.background=''}};
 box.addEventListener('touchend',end);box.addEventListener('touchcancel',end)}
/* Pull down to refresh looks the same everywhere as in News (Paul2, Dec 20): the Nefima mark, three dots that fill while you pull,
   bouncing dots while it loads, then a tick. pullBar() makes one; the place that uses it moves it with the finger. */
const PULL_WORDS={en:'Pull to refresh|Release to refresh|Refreshing…|Updated',de:'Zum Aktualisieren ziehen|Zum Aktualisieren loslassen|Wird aktualisiert…|Aktualisiert',
 nl:'Trek om te vernieuwen|Laat los om te vernieuwen|Vernieuwen…|Bijgewerkt',fr:'Tirer pour actualiser|Relâcher pour actualiser|Actualisation…|Mis à jour',
 it:'Trascina per aggiornare|Rilascia per aggiornare|Aggiornamento…|Aggiornato',ro:'Trage pentru actualizare|Eliberează pentru actualizare|Se actualizează…|Actualizat'};
function pullBar(){const el=document.createElement('div');el.className='newsPull';
 el.innerHTML='<div class="pullCapsule" aria-hidden="true"><div class="pullBrand">'+p2Brand()+'</div><div class="pullDots"><i></i><i></i><i></i></div><div class="pullDone">'+I('check','s')+'</div></div><span class="pullStatus" role="status" aria-live="polite"></span>';
 const st=el.querySelector('.pullStatus'),dots=[...el.querySelectorAll('.pullDots i')],w=i=>(PULL_WORDS[LANG]||PULL_WORDS.en).split('|')[i];
 return {el,
  progress(d){const r=Math.max(0,Math.min(1,d/78));el.classList.add('dragging');el.style.height=Math.max(0,Math.min(56,d*.68))+'px';el.style.setProperty('--pull-scale',String(.76+.24*r));
   dots.forEach((x,i)=>x.style.setProperty('--dot-fill',String(Math.max(.18,Math.min(1,(r*3-i)*.85+.18)))));el.classList.toggle('ready',r===1);st.textContent=w(+(r===1))},
  loading(){el.classList.remove('dragging','ready','complete');el.classList.add('loading');el.style.height='54px';el.style.setProperty('--pull-scale','1');st.textContent=w(2)},
  done(){el.classList.remove('loading');el.classList.add('complete');st.textContent=w(3)},
  reset(){el.classList.remove('dragging','ready','loading','complete');el.style.height='0px';st.textContent='';el.style.setProperty('--pull-scale','.76');dots.forEach(x=>x.style.setProperty('--dot-fill','.18'))}}}
function closeSheet(){const s=$('#scrim');if(s)s.remove()}
function menu(items,title){const el=sheet((title?'<h3>'+title+'</h3>':'')+'<div class="menu">'+items.filter(Boolean).map((it,i)=>'<button type="button" data-i="'+i+'"'+(it.red?' class="red"':'')+'>'+I(it.icon)+'<span>'+esc(it.label)+'</span></button>').join('')+'</div>');
 const real=items.filter(Boolean);el.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{closeSheet();real[+b.dataset.i].run()})}
function confirmBox(title,text,ok,o={}){return new Promise(res=>{const el=sheet('<h3>'+esc(title)+'</h3>'+(text?'<p>'+esc(text)+'</p>':'')+'<div class="btns"><button class="btn ghost" type="button" data-no>'+t('Cancel')+'</button><button class="btn'+(o.danger?' danger':'')+'" type="button" data-ok>'+esc(ok)+'</button></div>',{x:false});
 el.querySelector('[data-no]').onclick=()=>{closeSheet();res(false)};el.querySelector('[data-ok]').onclick=()=>{closeSheet();res(true)};el.parentNode.addEventListener('click',e=>{if(e.target===el.parentNode)res(false)})})}
async function busy(btn,fn){if(btn)btn.classList.add('busy');try{return await fn()}finally{if(btn)btn.classList.remove('busy')}}

/* short sounds made on the fly (no sound files) */
let ACX=null;const actx=()=>ACX||(ACX=new (window.AudioContext||window.webkitAudioContext)());
function blip(kind){if(!PREFS.sounds)return;try{const A=actx();if(A.state==='suspended')A.resume();const t0=A.currentTime,g=A.createGain();g.connect(A.destination);g.gain.setValueAtTime(0,t0);
 const notes=kind==='send'?[[880,0,.07]]:[[740,0,.09],[988,.1,.12]];
 for(const [f,s,l] of notes){const o=A.createOscillator();o.type='sine';o.frequency.value=f;o.connect(g);o.start(t0+s);o.stop(t0+s+l+.03);g.gain.setValueAtTime(0,t0+s);g.gain.linearRampToValueAtTime(kind==='send'?.05:.09,t0+s+.012);g.gain.linearRampToValueAtTime(0,t0+s+l)}}catch(e){}}
document.addEventListener('pointerdown',()=>{try{if(ACX&&ACX.state==='suspended')ACX.resume()}catch(e){}},{passive:true});

// Rows that scroll sideways (like "Top stories now"). Paul2 (Dec 21, PC): "there is no way for me to scroll this".
// A mouse can't swipe, so on a PC they get round arrows at the ends, dragging with the mouse and, with wheel set,
// the mouse wheel. Phones and touchpads keep swiping as before.
function hrow(el,wheel){if(!el||el._hr)return;el._hr=1;
 const box=document.createElement('div');box.className='prow'+(wheel?' pcr':'');el.before(box);box.append(el);
 const arrow=d=>{const b=document.createElement('button');b.type='button';b.className='prb '+d;b.tabIndex=-1;b.setAttribute('aria-hidden','true');b.innerHTML=I('chev');
  b.onclick=()=>el.scrollBy({left:(d==='l'?-1:1)*Math.max(120,el.clientWidth*.7),behavior:'smooth'});box.append(b);return b};
 const L=arrow('l'),R=arrow('r');
 const upd=()=>{const max=el.scrollWidth-el.clientWidth,l=max>2&&el.scrollLeft>2,r=max>2&&el.scrollLeft<max-2;L.hidden=!l;R.hidden=!r;box.classList.toggle('ml',l);box.classList.toggle('mr',r)};
 el.addEventListener('scroll',upd,{passive:true});
 if(window.ResizeObserver)new ResizeObserver(upd).observe(el);
 new MutationObserver(()=>{el.scrollLeft=0;upd()}).observe(el,{childList:true});
 requestAnimationFrame(upd);
 if(wheel)el.addEventListener('wheel',e=>{if(e.ctrlKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY))return;const max=el.scrollWidth-el.clientWidth;if(max<=2)return;
  const d=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?el.clientWidth:1);if(d<0&&el.scrollLeft<=0||d>0&&el.scrollLeft>=max-1)return;
  e.preventDefault();el.scrollLeft+=d},{passive:false});
 let x0=0,s0=0,moved=false,id=null,snap=false;
 el.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.button!==0)return;x0=e.clientX;s0=el.scrollLeft;moved=false;id=e.pointerId;snap=!/none/.test(getComputedStyle(el).scrollSnapType||'none')});
 el.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;const dx=e.clientX-x0;
  if(!moved&&Math.abs(dx)>6){moved=true;el.classList.add('pdrag');try{el.setPointerCapture(id)}catch(_){}}
  if(moved)el.scrollLeft=s0-dx});
 const up=e=>{if(e.pointerId!==id)return;id=null;
  // photos stop at a photo: a drag goes on to the next (or back to the one before), like a swipe
  let to=null;if(moved&&snap){const d=el.scrollLeft-s0,r0=el.getBoundingClientRect().left,max=el.scrollWidth-el.clientWidth,
   at=[...el.children].map(c=>Math.round(el.scrollLeft+c.getBoundingClientRect().left-r0));
   if(d>30)to=Math.min(max,at.find(x=>x>s0+2)??max);else if(d<-30)to=Math.max(0,[...at].reverse().find(x=>x<s0-2)??0);else to=s0}
  el.classList.remove('pdrag');if(to!=null)el.scrollTo({left:to,behavior:'smooth'});
  if(moved)setTimeout(()=>{moved=false},0)};
 el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
 el.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopPropagation();moved=false}},true);   // a drag isn't a tap on a chip or photo
 el.addEventListener('dragstart',e=>e.preventDefault())}
