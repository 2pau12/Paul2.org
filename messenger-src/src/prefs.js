/* ================= language + personal settings ================= */
const LANGS=[['en','English'],['nl','Nederlands'],['fr','Français'],['de','Deutsch'],['ro','Română'],['it','Italiano']];
let LANG=(()=>{const s=LS.get('p2m-lang')||LS.get('paul2-lang');if(s&&LANGS.some(l=>l[0]===s))return s;const n=(navigator.language||'en').slice(0,2).toLowerCase();return LANGS.some(l=>l[0]===n)?n:'en'})();
function t(s,vars){let r=(LANG!=='en'&&TR[LANG]&&TR[LANG][s])||s;if(vars)for(const k in vars)r=r.split('{'+k+'}').join(vars[k]);return r}
function setLang(l){LANG=l;LS.set('p2m-lang',l);document.documentElement.lang=l;savePrefs({lang:l})}

const ACCENTS=[['#2b5cff','Paul2'],['#2c6bed','Blue'],['#0f9d8a','Teal'],['#1fa855','Green'],['#7c4dff','Purple'],['#e5407a','Pink'],['#f07c1e','Orange'],['#e5484d','Red'],['#4b5563','Graphite']];
const WALLS={
 none:['None',''],
 dots:['Dots','radial-gradient(color-mix(in srgb,var(--text) 9%,transparent) 1px,transparent 1.4px)','18px 18px'],
 grid:['Grid','linear-gradient(color-mix(in srgb,var(--text) 5%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--text) 5%,transparent) 1px,transparent 1px)','26px 26px'],
 waves:['Waves','repeating-radial-gradient(circle at 0 100%,transparent 0 14px,color-mix(in srgb,var(--accent) 7%,transparent) 14px 16px)','auto'],
 sky:['Sky','linear-gradient(160deg,color-mix(in srgb,var(--accent) 16%,var(--chatbg)),var(--chatbg) 55%,color-mix(in srgb,#e5407a 10%,var(--chatbg)))','cover'],
 mint:['Mint','linear-gradient(160deg,color-mix(in srgb,#0f9d8a 18%,var(--chatbg)),var(--chatbg) 60%)','cover'],
 sunset:['Sunset','linear-gradient(170deg,color-mix(in srgb,#f07c1e 16%,var(--chatbg)),color-mix(in srgb,#e5407a 12%,var(--chatbg)) 50%,color-mix(in srgb,#7c4dff 12%,var(--chatbg)))','cover'],
 night:['Night','radial-gradient(circle at 20% 10%,color-mix(in srgb,var(--accent) 22%,transparent),transparent 45%),radial-gradient(circle at 85% 80%,color-mix(in srgb,#7c4dff 20%,transparent),transparent 45%)','cover']};
const PDEF={theme:'system',accent:'#2b5cff',wall:'none',fs:15,bubble:'round',density:'normal',enter:!matchMedia('(pointer:coarse)').matches,sounds:true,bigemoji:true,clock:'auto',muted:{},receipts:true,linkprev:true,typing:true};
let PREFS=Object.assign({},PDEF,LS.get('p2m-prefs')||{});
let prefT=0;
function savePrefs(ch,local){Object.assign(PREFS,ch);LS.set('p2m-prefs',PREFS);applyPrefs();if(local||!me())return;clearTimeout(prefT);
 prefT=setTimeout(()=>{const p=Object.assign({},PREFS,{lang:LANG});edit('users',meId(),{prefs:p}).then(r=>{if(r&&r.id)setMe(r)}).catch(()=>{})},900)}
/* light/dark is chosen per device (a phone and a computer can differ); everything else follows the account */
function loadServerPrefs(){const p=me()&&me().prefs;if(p&&typeof p==='object'&&Object.keys(p).length){const {lang,...rest}=p;const mine=LS.get('p2m-prefs')||{};PREFS=Object.assign({},PDEF,rest);if(mine.theme)PREFS.theme=mine.theme;LS.set('p2m-prefs',PREFS);if(lang&&LANGS.some(l=>l[0]===lang)&&lang!==LANG){LANG=lang;LS.set('p2m-lang',lang)}applyPrefs()}}
const darkMQ=matchMedia('(prefers-color-scheme: dark)');
function isDark(){return PREFS.theme==='dark'||(PREFS.theme==='system'&&darkMQ.matches)}
function applyPrefs(){const r=document.documentElement,st=r.style;r.classList.toggle('dark',isDark());r.classList.toggle('compact',PREFS.density==='compact');
 st.setProperty('--accent',PREFS.accent);st.setProperty('--fs',PREFS.fs+'px');
 st.setProperty('--r-bubble',{round:'18px',soft:'12px',square:'6px'}[PREFS.bubble]||'18px');
 const w=WALLS[PREFS.wall]||WALLS.none;st.setProperty('--wall',w[1]||'none');st.setProperty('--wall-size',w[2]||'auto');
 barColor();document.documentElement.lang=LANG;if(document.querySelector('#planView'))Hub.syncTheme()}
/* the browser/system bars take this colour (on iPhone also the strip under the app) */
function barColor(){const c=!!document.querySelector('#call:not(.mini),#inc');document.documentElement.classList.toggle('incall',c);const m=$('meta[name=theme-color]');if(m)m.content=c?(isDark()?'#0b0e13':'#eef0f4'):isDark()?'#14171c':'#ffffff'}
darkMQ.addEventListener&&darkMQ.addEventListener('change',applyPrefs);
const TR={};
