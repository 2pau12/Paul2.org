/* ================= Directions inside the app: walk, car or bike, turn by turn ================= */
// Map: OpenStreetMap (Leaflet, loaded only when needed). Route: FOSSGIS routing server with OpenStreetMap
// data, asked through our own server (/api/p2/route), so your location only goes to Paul2's server.
// Your position stays on this device; it's only sent to find the route (and a new one if you go off it).
// icons: Material Symbols (Google, Apache 2.0), filled, like in car navigation apps
const NAVSVG={walk:'<path d="M419-378 345-63q-2 11-10.33 17t-19.19 6Q301-40 291.5-51T285-76l109-550-101 43v103q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.82-8.91-9-8.92-9-22.09v-122q0-9.33 4.88-16.72 4.87-7.39 13.12-11.28l174.29-73.22Q438-710 453.5-711.5T484-710q17 3 29.5 10.87Q526-691.25 534-679l42 66q16 24 35.5 43t42.5 33q17 10 34.5 16t36.5 9q12.11 2.25 20.05 10.87 7.95 8.63 7.95 21.38 0 12.75-8.78 21.25T723-452q-59-7-105.5-35.5T533-568l-38 152 82 74q5 4.55 7.5 10.24T587-320v250q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63Q527-57.25 527-70v-210l-108-98Zm69.5-397.42q-21.5-21.42-21.5-51.5t21.42-51.58q21.42-21.5 51.5-21.5t51.58 21.42q21.5 21.42 21.5 51.5t-21.42 51.58q-21.42 21.5-51.5 21.5t-51.58-21.42Z"/>',car:'<path d="M200-204v44q0 16.67-11.74 28.33Q176.53-120 159.76-120q-16.76 0-28.26-11.67Q120-143.33 120-160v-304q0-4.67.5-9.33.5-4.67 2.5-9.67l78-236q6-19 21.75-30T258-760h444q19.5 0 35.25 11T759-719l78 236q2 5 2.5 9.67.5 4.66.5 9.33v304q0 16.67-11.74 28.33Q816.53-120 799.76-120 783-120 771-131.96T759-161v-43H200Zm3-330h554l-55-166H258l-55 166Zm82.76 220q23.24 0 38.74-15.75Q340-345.5 340-368q0-23.33-15.75-39.67Q308.5-424 286-424q-23.33 0-39.67 16.26Q230-391.47 230-368.24q0 23.24 16.26 38.74 16.27 15.5 39.5 15.5ZM675-314q23.33 0 39.67-15.75Q731-345.5 731-368q0-23.33-16.26-39.67Q698.47-424 675.24-424q-23.24 0-38.74 16.26-15.5 16.27-15.5 39.5 0 23.24 15.75 38.74Q652.5-314 675-314Z"/>',bike:'<path d="M195-80q-81 0-138-57T0-275q0-81 57-138t138-57q81 0 138 57t57 138q0 81-57 138T195-80Zm96-99q39-39 39-96t-39-96q-39-39-96-39t-96 39q-39 39-39 96t39 96q39 39 96 39t96-39Zm242-481L422-548l72 78q8 8 12 19t4 22v193q0 13-8.5 21.5T480-206q-13 0-21.5-8.5T450-236v-170L315-525q-11-9-16-22t-5-27q0-14 5.5-26t15.5-22l119-119q11-11 24.5-16t28.5-5q15 0 28.5 5t24.5 16l78 78q26 26 58.5 43t68.5 22q12 2 19.5 12t5.5 22q-2 12-12 19.5t-22 5.5q-46-6-88-27t-75-54l-40-40Zm34.5-115.5Q546-797 546-827t21.5-51.5Q589-900 619-900t51.5 21.5Q692-857 692-827t-21.5 51.5Q649-754 619-754t-51.5-21.5ZM765-80q-81 0-138-57t-57-138q0-81 57-138t138-57q81 0 138 57t57 138q0 81-57 138T765-80Zm96-99q39-39 39-96t-39-96q-39-39-96-39t-96 39q-39 39-39 96t39 96q39 39 96 39t96-39Z"/>',left:'<path d="m234-528 69 69q9 9 9 21t-9 21q-9 9-21 9t-21-9L141-537q-9-9-9-21t9-21l120-120q9-9 21-9t21 9q9 9 9 21t-9 21l-69 69h386q25 0 42.5 17.5T680-528v338q0 13-8.5 21.5T650-160q-13 0-21.5-8.5T620-190v-338H234Z"/>',right:'<path d="M280-190v-338q0-25 17.5-42.5T340-588h386l-69-69q-9-9-9-21t9-21q9-9 21-9t21 9l120 120q9 9 9 21t-9 21L699-417q-9 9-21 9t-21-9q-9-9-9-21t9-21l69-69H340v338q0 13-8.5 21.5T310-160q-13 0-21.5-8.5T280-190Z"/>',sleft:'<path d="M548.5-168.63Q540-177.25 540-190v-268L300-698v97q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63-8.5-8.62-8.5-21.37v-169q0-12.75 8.63-21.38Q257.25-800 270-800h169q12.75 0 21.38 8.68 8.62 8.67 8.62 21.5 0 12.82-8.62 21.32-8.63 8.5-21.38 8.5h-97l240 240q8 8 13 18.96 5 10.95 5 23.04v268q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63Z"/>',sright:'<path d="M368.5-168.63Q360-177.25 360-190v-268q0-12.09 5-23.04Q370-492 378-500l240-240h-97q-12.75 0-21.37-8.68-8.63-8.67-8.63-21.5 0-12.82 8.63-21.32 8.62-8.5 21.37-8.5h169q12.75 0 21.38 8.62Q720-782.75 720-770v169q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63-8.5-8.62-8.5-21.37v-97L420-458v268q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63Z"/>',shleft:'<path d="M650-150v-220H310q-24.75 0-42.37-17.63Q250-405.25 250-430v-296l-69 69q-9 9-21 9t-21-9q-9-9-9-21t9-21l120-120q9-9 21-9t21 9l120 120q9 9 9 21t-9 21q-9 9-21 9t-21-9l-69-69v296h340q24.75 0 42.38 17.62Q710-394.75 710-370v220q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63-8.5-8.62-8.5-21.37Z"/>',shright:'<path d="M258.5-128.63Q250-137.25 250-150v-220q0-24.75 17.63-42.38Q285.25-430 310-430h340v-296l-69 69q-9 9-21 9t-21-9q-9-9-9-21t9-21l120-120q9-9 21-9t21 9l120 120q9 9 9 21t-9 21q-9 9-21 9t-21-9l-69-69v296q0 24.75-17.62 42.37Q674.75-370 650-370H310v220q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63Z"/>',straight:'<path d="m450-726-69 69q-9 9-21 9t-21-9q-9-9-9-21t9-21l120-120q9-9 21-9t21 9l120 120q9 9 9 21t-9 21q-9 9-21 9t-21-9l-69-69v576q0 13-8.5 21.5T480-120q-13 0-21.5-8.5T450-150v-576Z"/>',uturn:'<path d="M271-292q-5-2-10-7L141-419q-9-9-9-21t9-21q9-9 21-9t21 9l69 69v-214q0-97 68.5-165.5T486-840q97 0 165.5 68.5T720-606v456q0 13-8.5 21.5T690-120q-13 0-21.5-8.5T660-150v-456q0-72-51-123t-123-51q-72 0-123 51t-51 123v214l69-69q9-9 21-9t21 9q9 9 9 21t-9 21L303-299q-5 5-10 7t-11 2q-6 0-11-2Z"/>',round:'<path d="M290-150v-212q-91-11-150.5-79T80-600q0-100 70-170t170-70q91 0 159 59.5T558-630h208l-69-69q-9-9-9-21t9-21q9-9 21-9t21 9l120 120q5 5 7 10t2 11q0 6-2 11t-7 10L739-459q-9 9-21 9t-21-9q-9-9-9-21t9-21l69-69H559q-23 0-40.5-13.5T499-619q-8-69-59-115t-120-46q-75 0-127.5 52.5T140-600q0 69 45.5 119.5T300-422q22 3 36 20t14 40v212q0 13-8.5 21.5T320-120q-13 0-21.5-8.5T290-150Z"/>',forkl:'<path d="m528-726-69 69q-9 9-21 9t-21-9q-9-9-9-21t9-21l120-120q9-9 21-9t21 9l120 120q9 9 9 21t-9 21q-9 9-21 9t-21-9l-69-69v576q0 13-8.5 21.5T558-120q-13 0-21.5-8.5T528-150v-140q-19-63-66.5-97T357-421q-23 0-45 3t-38 8l69 69q9 9 9 21t-9 21q-9 9-21 9t-21-9L181-419q-9-9-9-21t9-21l120-120q9-9 21-9t21 9q9 9 9 21t-9 21l-69 69q19-5 41-8t38-3q62 0 103.5 21t71.5 54v-320Z"/>',forkr:'<path d="M380.5-128.5Q372-137 372-150v-576l-69 69q-9 9-21 9t-21-9q-9-9-9-21t9-21l120-120q9-9 21-9t21 9l120 120q9 9 9 21t-9 21q-9 9-21 9t-21-9l-69-69v320q30-33 71.5-54T607-481q16 0 38 3t41 8l-69-69q-9-9-9-21t9-21q9-9 21-9t21 9l120 120q9 9 9 21t-9 21L659-299q-9 9-21 9t-21-9q-9-9-9-21t9-21l69-69q-16-5-38-8t-45-3q-57 0-104.5 34T432-290v140q0 13-8.5 21.5T402-120q-13 0-21.5-8.5Z"/>',flag:'<path d="M390-740h60v-60h-60v60Zm120 0v-60h60v60h-60ZM390-500v-60h60v60h-60Zm240-120v-60h60v60h-60Zm0 120v-60h60v60h-60Zm-120 0v-60h60v60h-60Zm120-240v-60h60v60h-60Zm-180 60v-60h60v60h-60ZM278.5-168.63Q270-177.25 270-190v-580q0-12.75 8.68-21.38 8.67-8.62 21.5-8.62 12.82 0 21.42 8.62 8.59 8.63 8.59 21.38v30H390v60h-60v60h60v60h-60v370q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63ZM570-560v-60h60v60h-60Zm-120 0v-60h60v60h-60Zm-60-60v-60h60v60h-60Zm120 0v-60h60v60h-60Zm60-60v-60h60v60h-60Z"/>',voice:'<path d="M780-481q0-94-52.5-169T590-759q-12-5-17-16t0-22q5-12 17.5-16.5t25.5.5q101 41 162.5 131T840-481q0 111-61.5 201T616-149q-13 5-25.5.5T573-165q-5-11 0-22t17-16q85-34 137.5-109T780-481ZM280-360H150q-13 0-21.5-8.5T120-390v-180q0-13 8.5-21.5T150-600h130l149-149q14-14 32.5-6.5T480-728v496q0 20-18.5 27.5T429-211L280-360Zm380-120q0 52-26 94t-73 64q-8 4-14.5-1t-6.5-13v-289q0-8 6.5-13t14.5-1q47 22 73 65t26 94Z"/>',mute:'<path d="M681-188q-17 12-35.5 22T607-148q-12 5-24.5 0T565-165q-5-11 .5-22t17.5-16q15-5 28.5-12t26.5-17L473-397v165q0 20-18.5 27.5T422-211L273-360H143q-13 0-21.5-8.5T113-390v-180q0-13 8.5-21.5T143-600h126L70-799q-9-9-8.5-21.5T71-842q9-9 21.5-9t21.5 9l721 721q9 9 9 21.5T835-78q-9 9-22 9t-22-9L681-188Zm92-293q0-93-52.5-168.5T583-759q-12-5-17-16t0-22q5-12 17.5-16.5t25.5.5q101 41 162.5 130.5T833-481q0 38-7.5 75T802-334q-8 17-19.5 20.5T760-315q-11-5-16.5-14.5t.5-20.5q15-30 22-63t7-68ZM576-628q38 23 57.5 63.5T653-480v15q0 7-2 15-2 10-11 13t-17-5l-61-61q-5-5-7-10t-2-11v-91q0-9 7.5-13.5t15.5.5Zm-196-57q-5-5-5-11t5-11l42-42q14-14 32.5-6.5T473-728v100q0 10-9.5 13.5T447-618l-67-67Z"/>',puck:'<path d="M480-900 735-110 480-270 225-110Z" fill="currentColor" stroke="currentColor" stroke-width="56" stroke-linejoin="round"/>',navig:'<path d="M480-252 207-128q-9.75 5-18.37 2.5Q180-128 174-133.89q-6-5.88-8.5-14.71-2.5-8.83 2.5-18.4l285-650q3.65-9 11.3-13.5 7.66-4.5 15.68-4.5t15.69 4.5Q503.35-826 507-817l285 650q5 9.57 2.5 18.4-2.5 8.83-8.5 14.71-6 5.89-14.62 8.39-8.63 2.5-18.38-2.5L480-252Z"/>',pin:'<path d="M458.5-103.5Q448-107 440-115q-42-38-91-87.5T258-309q-42-57-70-119t-28-124q0-150 96.5-239T480-880q127 0 223.5 89T800-552q0 62-28 124t-70 119q-42 57-91 106.5T520-115q-8 8-18.5 11.5T480-100q-11 0-21.5-3.5Zm71-407Q550-531 550-560t-20.5-49.5Q509-630 480-630t-49.5 20.5Q410-589 410-560t20.5 49.5Q451-490 480-490t49.5-20.5Z"/>',close:'<path d="M480-438 270-228q-9 9-21 9t-21-9q-9-9-9-21t9-21l210-210-210-210q-9-9-9-21t9-21q9-9 21-9t21 9l210 210 210-210q9-9 21-9t21 9q9 9 9 21t-9 21L522-480l210 210q9 9 9 21t-9 21q-9 9-21 9t-21-9L480-438Z"/>'};
const navI=(k,c)=>'<svg class="mi'+(c?' '+c:'')+'" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">'+NAVSVG[k]+'</svg>';
// the map: OpenFreeMap (free, no key, OpenStreetMap data), drawn with MapLibre
const MAPSTYLE='https://tiles.openfreemap.org/styles/liberty';
const VOICE_LANG={en:'en-US',nl:'nl-NL',fr:'fr-FR',de:'de-DE',ro:'ro-RO',it:'it-IT'};

const Nav={on:false,
 lib(){if(window.maplibregl)return Promise.resolve();return new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/maplibre.js?v=1';s.onload=ok;s.onerror=()=>no(new Error(t('Can’t reach the server. Check your connection.')));document.head.appendChild(s)})},
 extUrl(p){const d=p.lat+','+p.lon,m=this.mode;
  return IOS?'https://maps.apple.com/?daddr='+d+'&q='+encodeURIComponent(p.name||'')+'&dirflg='+(m==='car'?'d':'w'):
   'https://www.google.com/maps/dir/?api=1&destination='+d+'&travelmode='+(m==='car'?'driving':m==='bike'?'bicycling':'walking')},
 fmtD(m){if(m<1000)return(m<50?Math.max(5,Math.round(m/5)*5):Math.round(m/10)*10)+' m';const k=m/1000;return(k<10?k.toFixed(1):String(Math.round(k))).replace('.',LANG==='en'?'.':',')+' km'},
 fmtT(s){const m=Math.max(1,Math.round(s/60));return m<60?t('{m} min',{m}):t('{h} h {m} min',{h:Math.floor(m/60),m:m%60})},
 clock(ms){const d=new Date(ms);return d.toLocaleTimeString(LANG==='en'?'en-GB':LANG,{hour:'2-digit',minute:'2-digit'})},
 // ---------- turn instructions in the app's language
 cardinal(b){return[t('north'),t('northeast'),t('east'),t('southeast'),t('south'),t('southwest'),t('west'),t('northwest')][Math.round(((b%360)+360)%360/45)%8]},
 road(s){return s.name&&s.ref&&!s.name.includes(s.ref)?s.name+' ('+s.ref+')':(s.name||s.ref||'')},
 say(s,last){const r=this.road(s),m=s.mod||'',ty=s.type;let a,ic='straight';
  if(ty==='depart')return{txt:r?t('Head {d} on {r}',{d:this.cardinal(s.bear),r}):t('Head {d}',{d:this.cardinal(s.bear)}),ic:'straight'};
  if(ty==='arrive')return{txt:last?t('Arrive at {n}',{n:this.dest.name}):t('You have arrived'),ic:'flag'};
  if(ty==='roundabout'||ty==='rotary'){a=s.exit?t('At the roundabout, take exit {n}',{n:s.exit}):t('Enter the roundabout');return{txt:r?t('{a} onto {r}',{a,r}):a,ic:'round'}}
  if(ty==='exit roundabout'||ty==='exit rotary'){a=t('Leave the roundabout');return{txt:r?t('{a} onto {r}',{a,r}):a,ic:'round'}}
  const keep=/fork|merge|ramp/.test(ty),side=/left/.test(m)?'left':'right';
  if(m==='uturn'){a=t('Make a U-turn');ic='uturn'}
  else if(m==='left'||m==='right'){a=keep?t(m==='left'?'Keep left':'Keep right'):t(m==='left'?'Turn left':'Turn right');ic=keep?(side==='left'?'forkl':'forkr'):m}
  else if(m==='slight left'||m==='slight right'){a=keep?t(side==='left'?'Keep left':'Keep right'):t(side==='left'?'Turn slightly left':'Turn slightly right');ic=keep?(side==='left'?'forkl':'forkr'):(side==='left'?'sleft':'sright')}
  else if(m==='sharp left'||m==='sharp right'){a=t(side==='left'?'Turn sharp left':'Turn sharp right');ic=side==='left'?'shleft':'shright'}
  else{if(r)return{txt:t('Continue on {r}',{r}),ic:'straight'};return{txt:ty==='new name'||ty==='continue'?t('Continue'):t('Go straight'),ic:'straight'}}
  return{txt:r?t('{a} onto {r}',{a,r}):a,ic}},
 // ---------- screen
 // o.mode: 'foot', 'bike' or 'car' (from the Map or Hey Thaleon); o.quiet: Thaleon is already talking, so the first instruction isn't spoken
 async open(place,how,o){o=o||{};if(this.on)this.close();if(!place||typeof place.lat!=='number')return;
  if(['foot','bike','car'].includes(o.mode))LS.set('p2m-nav-mode',o.mode);this.hush=!!o.quiet;this.leftNow=null;
  this.dest={name:place.name||'',lat:place.lat,lon:place.lon};this.mode=LS.get('p2m-nav-mode')||'foot';this.voice=LS.get('p2m-nav-voice')!==0;
  this.on=true;this.follow=true;this.route=null;this.pos=null;this.off=0;this.spoken={};this.arrived=false;this.idx=0;this.ready=false;this.me=null;
  this.gen=(this.gen||0)+1;this.busy=false;
  if(how)this.unlock();
  const ov=document.createElement('div');ov.className='navov';ov.id='navov';ov.setAttribute('role','dialog');ov.setAttribute('aria-label',t('Directions'));
  ov.innerHTML='<div class="navmapw"><div class="navmap" id="navmap"></div>'+
   '<div class="navtop"><div class="navturn"><span class="navic" id="navic">'+navI('straight')+'</span><div class="navtx"><b id="navd"></b><span id="navt">'+t('Finding your location…')+'</span></div></div>'+
   '<div class="navthen" id="navthen" hidden></div></div>'+
   '<button class="navfab" type="button" id="navctr" hidden>'+navI('navig')+'<span>'+t('Re-center')+'</span></button></div>'+
   '<div class="navbot"><div class="navsum"><div class="navtime"><b id="naveta">…</b><span id="navsub">'+esc(this.dest.name)+'</span></div>'+
   '<button class="navround" type="button" id="navvoice" aria-label="'+t(this.voice?'Voice on':'Voice off')+'">'+navI(this.voice?'voice':'mute')+'</button>'+
   '<button class="navround end" type="button" id="navend" aria-label="'+t('End')+'">'+navI('close')+'</button></div>'+
   '<div class="navmodes" role="radiogroup">'+[['foot','walk',t('Walk')],['car','car',t('Car')],['bike','bike',t('Bike')]].map(([m,ic,l])=>
    '<button type="button" role="radio" data-m="'+m+'" aria-checked="'+(m===this.mode)+'"'+(m===this.mode?' class="on"':'')+'>'+navI(ic)+'<span>'+l+'</span></button>').join('')+'</div>'+
   '<a class="navext" id="navext" target="_blank" rel="noopener noreferrer" href="'+esc(this.extUrl(this.dest))+'">'+t('Open in Maps')+'</a></div>';
  document.body.appendChild(ov);this.ov=ov;barColor&&barColor();
  $('#navend').onclick=()=>this.close();
  $('#navvoice').onclick=()=>{this.voice=!this.voice;LS.set('p2m-nav-voice',this.voice?1:0);this.unlock();const b=$('#navvoice');b.innerHTML=navI(this.voice?'voice':'mute');b.setAttribute('aria-label',t(this.voice?'Voice on':'Voice off'));if(!this.voice&&window.speechSynthesis)speechSynthesis.cancel()};
  ov.querySelectorAll('.navmodes button').forEach(b=>b.onclick=()=>{this.unlock();if(b.dataset.m===this.mode)return;this.mode=b.dataset.m;LS.set('p2m-nav-mode',this.mode);
   ov.querySelectorAll('.navmodes button').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-checked',x===b)});this.arrived=false;$('#navext').href=this.extUrl(this.dest);this.spoken={};this.follow=true;this.gen++;this.busy=false;this.find(true)});
  $('#navctr').onclick=()=>{this.follow=true;$('#navctr').hidden=true;this.cam(true)};
  this.onkey=e=>{if(e.key==='Escape')this.close()};document.addEventListener('keydown',this.onkey);
  this.onvis=()=>{if(!document.hidden&&this.on)this.awake()};document.addEventListener('visibilitychange',this.onvis);
  history.pushState({nav:1},'');this.onpop=()=>{if(this.on)this.close(true)};window.addEventListener('popstate',this.onpop);
  this.awake();stat('directions','Directions in the app',1);
  try{await this.lib()}catch(e){toast(e.message);return this.close()}
  if(!this.on)return;
  let map;try{map=this.map=new maplibregl.Map({container:'navmap',style:MAPSTYLE,center:[this.dest.lon,this.dest.lat],zoom:15.5,attributionControl:false,maxPitch:65,fadeDuration:0})}
  catch(e){this.msg(t('This device can’t show the map. Use Open in Maps.'));return}
  map.addControl(new maplibregl.AttributionControl({compact:false,customAttribution:'<a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">'+t('Routes by FOSSGIS')+'</a> | <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">'+t('Report a map error')+'</a>'}),'bottom-left');
  const pin=document.createElement('div');pin.className='navpin';pin.innerHTML='<svg viewBox="0 -960 960 960" aria-hidden="true">'+NAVSVG.pin+'</svg>';
  this.destM=new maplibregl.Marker({element:pin,anchor:'bottom'}).setLngLat([this.dest.lon,this.dest.lat]).addTo(map);
  // you move the map yourself: stop following until Re-center
  const mine=e=>{if(e&&e.originalEvent&&this.follow){this.follow=false;$('#navctr').hidden=false}};map.on('dragstart',mine);map.on('rotatestart',mine);map.on('pitchstart',mine);map.on('zoomstart',mine);
  map.on('load',()=>{if(!this.on)return;
   // calmer map while you travel: no shop and café icons, like car navigation apps
   (map.getStyle().layers||[]).forEach(l=>{if(l['source-layer']==='poi')map.setLayoutProperty(l.id,'visibility','none')});
   const lab=(map.getStyle().layers||[]).find(l=>l.type==='symbol'),before=lab&&lab.id,empty={type:'FeatureCollection',features:[]},
    ac=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()||'#2b5cff';
   map.addSource('rt-done',{type:'geojson',data:empty});map.addSource('rt-left',{type:'geojson',data:empty});
   const w=(a,b)=>['interpolate',['linear'],['zoom'],12,a,18,b];
   map.addLayer({id:'rt-done',type:'line',source:'rt-done',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#9aa3ae','line-width':w(4,11)}},before);
   map.addLayer({id:'rt-case',type:'line',source:'rt-left',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#0b3fbf','line-width':w(6,16)}},before);
   map.addLayer({id:'rt-line',type:'line',source:'rt-left',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':ac,'line-width':w(4,11)}},before);
   map.addLayer({id:'rt-dots',type:'line',source:'rt-left',layout:{'line-cap':'round','line-join':'round',visibility:'none'},paint:{'line-color':ac,'line-width':w(5,12),'line-dasharray':[0,1.8]}},before);
   this.ready=true;if(this.route)this.paintRoute();this.draw()});
  if(!navigator.geolocation){this.msg(t('Allow location to get directions.'));return}
  this.watch=navigator.geolocation.watchPosition(p=>this.moved(p),err=>{if(!this.pos)this.msg(err.code===1?t('Allow location to get directions.'):t('Can’t find your location. Try again outside.'))},{enableHighAccuracy:true,maximumAge:2000,timeout:20000});
  // where you were a moment ago (the Map or the last directions): start finding the way now, the GPS corrects it
  const k=[this.lastFix,typeof Places!=='undefined'&&Places.st&&Places.st.me].filter(x=>x&&x.at&&Date.now()-x.at<60000).sort((a,b)=>b.at-a.at)[0];
  if(k&&!this.pos)this.moved({coords:{latitude:k.lat,longitude:k.lon,accuracy:k.acc||50,heading:null,speed:null}})},
 close(fromPop){if(!this.on)return;this.on=false;this.done(null);if(this.watch!=null)navigator.geolocation.clearWatch(this.watch);this.watch=null;clearTimeout(this.ovt);
  if(window.speechSynthesis)speechSynthesis.cancel();if(this.lock){this.lock.release().catch(()=>{});this.lock=null}
  document.removeEventListener('keydown',this.onkey);document.removeEventListener('visibilitychange',this.onvis);window.removeEventListener('popstate',this.onpop);
  if(this.map){try{this.map.remove()}catch(e){}this.map=null}this.me=null;if(this.ov)this.ov.remove();this.ov=null;barColor&&barColor();if(!fromPop&&history.state&&history.state.nav)history.back()},
 awake(){if(navigator.wakeLock&&!this.lock)navigator.wakeLock.request('screen').then(l=>{this.lock=l;l.addEventListener('release',()=>{if(this.lock===l)this.lock=null})}).catch(()=>{})},
 msg(s){const x=$('#navt');if(x)x.textContent=s;const d=$('#navd');if(d)d.textContent=''},
 // phones only let a page talk after a tap, so the first tap says nothing out loud
 unlock(){try{if(window.speechSynthesis&&!this.unlocked){const u=new SpeechSynthesisUtterance(' ');u.volume=0;speechSynthesis.speak(u);this.unlocked=true}}catch(e){}},
 speak(s){if(!this.voice||!window.speechSynthesis||!s)return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(s);u.lang=VOICE_LANG[LANG]||'en-US';u.rate=1;speechSynthesis.speak(u)}catch(e){}},
 // ---------- position + route
 moved(p){if(!this.on)return;const c=p.coords,prev=this.pos;this.pos={lat:c.latitude,lon:c.longitude,acc:c.accuracy||50,head:typeof c.heading==='number'&&!isNaN(c.heading)&&(c.speed==null||c.speed>.6)?c.heading:null,at:Date.now()};
  this.lastFix={lat:this.pos.lat,lon:this.pos.lon,acc:this.pos.acc,at:this.pos.at};
  if(this.pos.head==null&&prev&&this.dm(prev,this.pos)>4)this.pos.head=this.bear(prev,this.pos);else if(this.pos.head==null&&prev)this.pos.head=prev.head;
  if(!this.route&&!this.busy)return this.find();this.track()},
 async find(again){if(!this.pos||this.busy)return;this.busy=true;this.lastFind=Date.now();if(!this.route||again)this.msg(t('Finding the way…'));
  // a route that comes back after these directions were closed (or replaced) is thrown away
  const g=this.gen;
  try{const r=await req('/api/p2/route',{body:{from:{lat:this.pos.lat,lon:this.pos.lon},to:{lat:this.dest.lat,lon:this.dest.lon},mode:this.mode}});if(!this.on||g!==this.gen)return;this.setRoute(r)}
  catch(e){if(this.on&&g===this.gen){this.msg(e.status===404?t('Directions in the app need a server update. Use Open in Maps for now.'):t(e.message));this.done(null)}}
  finally{if(g===this.gen)this.busy=false}},
 // Hey Thaleon waits for the route to say how long it takes (fresh: only a route found from now on)
 wait(ms,fresh){if(this.route&&!fresh)return Promise.resolve(this.route);return new Promise(res=>{const w={res};w.t=setTimeout(()=>{this.waiters=(this.waiters||[]).filter(x=>x!==w);res(null)},ms||9000);(this.waiters=this.waiters||[]).push(w)})},
 done(r){const L=this.waiters||[];this.waiters=[];L.forEach(w=>{clearTimeout(w.t);w.res(r)})},
 setMode(m){const b=this.ov&&this.ov.querySelector('.navmodes button[data-m="'+m+'"]');if(b)b.click()},
 setRoute(r){const L1=r.line||[];if(L1.length<2){this.msg(t('No way found to get there.'));this.done(null);return}
  const cum=[0];for(let i=1;i<L1.length;i++)cum.push(cum[i-1]+this.dm({lat:L1[i-1][0],lon:L1[i-1][1]},{lat:L1[i][0],lon:L1[i][1]}));
  let j=0;const st=(r.steps||[]).map(s=>{let best=j,bd=1e12;for(let i=j;i<L1.length;i++){const d=this.dm({lat:s.at[0],lon:s.at[1]},{lat:L1[i][0],lon:L1[i][1]});if(d<bd){bd=d;best=i}if(bd<1&&i>best+3)break}j=best;return Object.assign({},s,{along:cum[best]})});
  this.route={line:L1,cum,total:cum[cum.length-1],dur:r.dur||0,steps:st,mode:r.mode};this.idx=0;this.off=0;this.spoken={};this.cut=0;
  if(this.ready)this.paintRoute();
  // first a look at the whole way, then follow you like a sat-nav
  this.overview();clearTimeout(this.ovt);this.ovt=setTimeout(()=>{if(this.on&&this.follow)this.cam(true)},3500);this.track(true);this.done(this.route)},
 paintRoute(){const m=this.map;if(!m||!this.route)return;const foot=this.mode==='foot';
  m.setLayoutProperty('rt-dots','visibility',foot?'visible':'none');['rt-case','rt-line'].forEach(id=>m.setLayoutProperty(id,'visibility',foot?'none':'visible'));this.cutRoute(0,0)},
 cutRoute(i,f){const m=this.map,r=this.route;if(!m||!r||!this.ready)return;const L1=r.line,ll=x=>[x[1],x[0]];
  const at=i<L1.length-1?[L1[i][0]+(L1[i+1][0]-L1[i][0])*f,L1[i][1]+(L1[i+1][1]-L1[i][1])*f]:L1[L1.length-1];
  const done=L1.slice(0,i+1).map(ll).concat([ll(at)]),left=[ll(at)].concat(L1.slice(i+1).map(ll));
  const fc=c=>({type:'Feature',geometry:{type:'LineString',coordinates:c.length>1?c:[c[0],c[0]]},properties:{}});
  m.getSource('rt-done').setData(fc(done));m.getSource('rt-left').setData(fc(left))},
 overview(){const m=this.map,r=this.route;if(!m||!r)return;const b=new maplibregl.LngLatBounds();r.line.forEach(x=>b.extend([x[1],x[0]]));if(this.pos)b.extend([this.pos.lon,this.pos.lat]);
  const top=($('.navtop')||{offsetHeight:120}).offsetHeight+30;m.fitBounds(b,{padding:{top,bottom:40,left:40,right:40},bearing:0,pitch:0,duration:600,maxZoom:17})},
 dm(a,b){const R=6371000,x=(b.lon-a.lon)*Math.PI/180*Math.cos((a.lat+b.lat)*Math.PI/360),y=(b.lat-a.lat)*Math.PI/180;return Math.sqrt(x*x+y*y)*R},
 bear(a,b){const y=Math.sin((b.lon-a.lon)*Math.PI/180)*Math.cos(b.lat*Math.PI/180),x=Math.cos(a.lat*Math.PI/180)*Math.sin(b.lat*Math.PI/180)-Math.sin(a.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*Math.cos((b.lon-a.lon)*Math.PI/180);return(Math.atan2(y,x)*180/Math.PI+360)%360},
 // where on the route are we: nearest point on the line, searched a little behind and ahead of the last spot
 snap(){const r=this.route,p=this.pos,L1=r.line,k=Math.cos(p.lat*Math.PI/180)*111320;let best={d:1e12,i:0,f:0};
  const from=Math.max(0,this.idx-10),to=Math.min(L1.length-1,this.idx+400);
  for(let i=from;i<to;i++){const ax=(L1[i][1]-p.lon)*k,ay=(L1[i][0]-p.lat)*110540,bx=(L1[i+1][1]-p.lon)*k,by=(L1[i+1][0]-p.lat)*110540;
   const dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy;let f=l2?-(ax*dx+ay*dy)/l2:0;f=Math.max(0,Math.min(1,f));const x=ax+f*dx,y=ay+f*dy,d=Math.sqrt(x*x+y*y);if(d<best.d)best={d,i,f}}
  this.idx=best.i;return{d:best.d,i:best.i,f:best.f,s:r.cum[best.i]+best.f*(r.cum[best.i+1]-r.cum[best.i])}},
 track(fresh){const r=this.route,p=this.pos;if(!r||!p)return;const sn=this.snap(),s=sn.s,L1=r.line;
  const limit={foot:35,bike:45,car:60}[this.mode]+Math.min(40,p.acc/2);
  if(sn.d>limit){this.off++;if(this.off>=2&&Date.now()-(this.lastFind||0)>8000){this.msg(t('Off route. Finding a new way…'));this.speak(t('Off route. Finding a new way…'));this.find();return}}
  else{this.off=0;
   // on the route: point the way the road goes (steadier than the phone's compass) and draw the part you walked in grey
   // the arrow points at a spot a little further along the route, so a short bend at the start doesn't turn it sideways
   const a={lat:L1[sn.i][0],lon:L1[sn.i][1]},b={lat:L1[Math.min(sn.i+1,L1.length-1)][0],lon:L1[Math.min(sn.i+1,L1.length-1)][1]},at={lat:a.lat+(b.lat-a.lat)*sn.f,lon:a.lon+(b.lon-a.lon)*sn.f};
   const go=Math.min(r.total,s+{foot:15,bike:25,car:35}[this.mode]);let j=Math.min(sn.i+1,L1.length-1);while(j<L1.length-1&&r.cum[j]<go)j++;
   const q=r.cum[j]-r.cum[j-1],u=q>0?Math.max(0,Math.min(1,(go-r.cum[j-1])/q)):1,ah={lat:L1[j-1][0]+(L1[j][0]-L1[j-1][0])*u,lon:L1[j-1][1]+(L1[j][1]-L1[j-1][1])*u};
   if(this.dm(at,ah)>2)p.head=this.bear(at,ah);else if(this.dm(a,b)>2)p.head=this.bear(a,b);
   p.snap=[at.lat,at.lon];this.cutRoute(sn.i,sn.f)}
  const left=Math.max(0,r.total-s),toDest=this.dm(p,this.dest);
  if(!this.arrived&&(left<20||toDest<Math.max(20,Math.min(40,p.acc)))){this.arrived=true;const tx=t('You have arrived');this.show({txt:tx+(this.dest.name?': '+this.dest.name:''),ic:'flag'},'',null);this.speak(tx);$('#naveta').textContent=tx;$('#navsub').textContent=this.dest.name;this.draw();return}
  if(this.arrived){this.draw();return}
  let i=r.steps.findIndex(x=>x.along>s+3&&x.type!=='depart');if(i<0)i=r.steps.length-1;const st=r.steps[i],toTurn=Math.max(0,st.along-s);
  const now=this.say(st,i===r.steps.length-1),nx=r.steps[i+1],then=nx&&nx.along-st.along<120&&nx.type!=='arrive'?this.say(nx,false):null;
  this.show(now,this.fmtD(toTurn),then);
  const secs=r.dur*(left/Math.max(1,r.total));this.leftNow={secs,dist:left};$('#naveta').textContent=this.fmtT(secs);
  $('#navsub').textContent=this.fmtD(left)+' · '+t('Arrive {t}',{t:this.clock(Date.now()+secs*1000)});
  // talk: once a bit before the turn, once at the turn
  const far={foot:60,bike:120,car:400}[this.mode],near={foot:15,bike:25,car:60}[this.mode],low=x=>x.charAt(0).toLowerCase()+x.slice(1);
  if(fresh&&!this.spoken.start&&this.hush){this.spoken.start=1;this.hush=false}
  else if(fresh&&!this.spoken.start){this.spoken.start=1;this.speak(toTurn>near?t('In {d}, {a}',{d:this.fmtD(toTurn),a:low(now.txt)}):now.txt)}
  else if(toTurn<=near&&!this.spoken['n'+i]){this.spoken['n'+i]=1;this.spoken['f'+i]=1;this.speak(now.txt+(then?'. '+t('Then {a}',{a:low(then.txt)}):''))}
  else if(toTurn<=far&&toTurn>near*2&&!this.spoken['f'+i]){this.spoken['f'+i]=1;this.speak(t('In {d}, {a}',{d:this.fmtD(Math.round(toTurn/10)*10),a:low(now.txt)}))}
  this.draw()},
 show(now,d,then){const ic=$('#navic');if(!ic)return;ic.innerHTML=navI(now.ic);$('#navd').textContent=d;$('#navt').textContent=now.txt;
  const th=$('#navthen');if(then){th.hidden=false;th.innerHTML='<span>'+t('Then')+'</span>'+navI(then.ic)}else th.hidden=true},
 // your blue arrow, lying flat on the map and pointing the way you go
 draw(){const p=this.pos,m=this.map;if(!p||!m)return;const at=p.snap&&!this.off?p.snap:[p.lat,p.lon];
  if(!this.me){const el=document.createElement('div');el.className='navpuck';el.innerHTML='<span class="halo"></span><span class="dot"><svg viewBox="0 -960 960 960" aria-hidden="true">'+NAVSVG.puck+'</svg></span>';
   this.me=new maplibregl.Marker({element:el,pitchAlignment:'map'}).setLngLat([at[1],at[0]]).addTo(m);m.on('rotate',()=>this.turnPuck())}
  else this.me.setLngLat([at[1],at[0]]);this.turnPuck();
  if(this.follow&&this.route&&(!this.ovt||Date.now()-(this.lastFind||0)>3500))this.cam()},
 turnPuck(){const p=this.pos,m=this.map;if(!this.me||!p||!m)return;const el=this.me.getElement(),sv=el.querySelector('svg');el.classList.toggle('nohead',p.head==null);if(sv)sv.style.transform='rotate('+Math.round((p.head||0)-m.getBearing())+'deg)'},
 // sat-nav camera: tilted, turned the way you go, you near the bottom of the screen
 cam(now){const p=this.pos,m=this.map;if(!p||!m)return;const at=p.snap&&!this.off?p.snap:[p.lat,p.lon],h=m.getContainer().offsetHeight||600;
  m.easeTo({center:[at[1],at[0]],bearing:p.head!=null?p.head:m.getBearing(),pitch:this.mode==='car'?60:50,zoom:this.mode==='car'?17:18,padding:{top:Math.round(h*.42),bottom:30,left:0,right:0},duration:now?800:1000,essential:true})}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-nav]');if(!b)return;e.preventDefault();const [id,i]=b.dataset.nav.split(':');
 const m=AI.all().find(x=>x.id===id),p=m&&Array.isArray(m.places)&&m.places[+i];if(p)Nav.open(p,1,{mode:m.travel})});
