/* ================= language + personal settings ================= */
const LANGS=[['en','English'],['nl','Nederlands'],['fr','Français'],['de','Deutsch'],['ro','Română'],['it','Italiano']];
let LANG=(()=>{const s=LS.get('p2m-lang')||LS.get('paul2-lang');if(s&&LANGS.some(l=>l[0]===s))return s;const n=(navigator.language||'en').slice(0,2).toLowerCase();return LANGS.some(l=>l[0]===n)?n:'en'})();
function t(s,vars){let r=(LANG!=='en'&&TR[LANG]&&TR[LANG][s])||s;if(vars)for(const k in vars)r=r.split('{'+k+'}').join(vars[k]);return r}
function setLang(l){LANG=l;LS.set('p2m-lang',l);document.documentElement.lang=l;savePrefs({lang:l})}

// 'mono' = black and white like X (Paul2, Dec 21: "black and white not blue"), the default; the colours stay to pick
const ACCENTS=[['#1d9bf0','Nefima'],['mono','Graphite'],['#2b5cff','Blue'],['#0f9d8a','Teal'],['#1fa855','Green'],['#7c4dff','Purple'],['#e5407a','Pink'],['#f07c1e','Orange'],['#e5484d','Red']];
const WALLS={
 none:['None',''],
 dots:['Dots','radial-gradient(color-mix(in srgb,var(--text) 9%,transparent) 1px,transparent 1.4px)','18px 18px'],
 grid:['Grid','linear-gradient(color-mix(in srgb,var(--text) 5%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--text) 5%,transparent) 1px,transparent 1px)','26px 26px'],
 waves:['Waves','repeating-radial-gradient(circle at 0 100%,transparent 0 14px,color-mix(in srgb,var(--accent) 7%,transparent) 14px 16px)','auto'],
 sky:['Sky','linear-gradient(160deg,color-mix(in srgb,var(--accent) 16%,var(--chatbg)),var(--chatbg) 55%,color-mix(in srgb,#e5407a 10%,var(--chatbg)))','cover'],
 mint:['Mint','linear-gradient(160deg,color-mix(in srgb,#0f9d8a 18%,var(--chatbg)),var(--chatbg) 60%)','cover'],
 sunset:['Sunset','linear-gradient(170deg,color-mix(in srgb,#f07c1e 16%,var(--chatbg)),color-mix(in srgb,#e5407a 12%,var(--chatbg)) 50%,color-mix(in srgb,#7c4dff 12%,var(--chatbg)))','cover'],
 night:['Night','radial-gradient(circle at 20% 10%,color-mix(in srgb,var(--accent) 22%,transparent),transparent 45%),radial-gradient(circle at 85% 80%,color-mix(in srgb,#7c4dff 20%,transparent),transparent 45%)','cover']};
const PDEF={theme:'system',accent:'#1d9bf0',wall:'none',fs:15,bubble:'round',density:'normal',enter:!matchMedia('(pointer:coarse)').matches,sounds:true,bigemoji:true,clock:'auto',muted:{},receipts:true,linkprev:true,typing:true};
// Nefima blue was the default before Dec 21; nobody chose it on purpose then, so it becomes black and white too
// Dec 21 22:44 Nefima: like Twitter before X, blue accents instead of black: everyone who never picked a colour gets Twitter blue
// Dec 21 23:03: no more colour, text size, bubble or list choices; everyone gets the same look (theme and wallpaper stay)
const monoFix=p=>Object.assign(p,{accent:'#1d9bf0',fs:15,bubble:'round',density:'normal',wall:'none'});
let PREFS=monoFix(Object.assign({},PDEF,LS.get('p2m-prefs')||{}));
let prefT=0;
function savePrefs(ch,local){Object.assign(PREFS,ch);LS.set('p2m-prefs',PREFS);applyPrefs();if(local||!me())return;clearTimeout(prefT);
 prefT=setTimeout(()=>{const p=Object.assign({},PREFS,{lang:LANG});edit('users',meId(),{prefs:p}).then(r=>{if(r&&r.id)setMe(r)}).catch(()=>{})},900)}
/* light/dark is chosen per device (a phone and a computer can differ); everything else follows the account */
function loadServerPrefs(){const p=me()&&me().prefs;if(p&&typeof p==='object'&&Object.keys(p).length){const {lang,...rest}=p;const mine=LS.get('p2m-prefs')||{};PREFS=monoFix(Object.assign({},PDEF,rest));if(mine.theme)PREFS.theme=mine.theme;LS.set('p2m-prefs',PREFS);if(lang&&LANGS.some(l=>l[0]===lang)&&lang!==LANG){LANG=lang;LS.set('p2m-lang',lang)}applyPrefs()}}
const darkMQ=matchMedia('(prefers-color-scheme: dark)');
function isDark(){return PREFS.theme==='dark'||(PREFS.theme==='system'&&darkMQ.matches)}
function applyPrefs(){const r=document.documentElement,st=r.style;r.classList.toggle('dark',isDark());r.classList.toggle('compact',PREFS.density==='compact');
 r.classList.toggle('mono',PREFS.accent==='mono'||!PREFS.accent);if(PREFS.accent==='mono'||!PREFS.accent)st.removeProperty('--accent');else st.setProperty('--accent',PREFS.accent);st.setProperty('--fs',PREFS.fs+'px');
 // bubbles are squarer since Dec 21 (Nefima: "the chat bubbles should be more squared")
 st.setProperty('--r-bubble',{round:'12px',soft:'8px',square:'4px'}[PREFS.bubble]||'12px');
 const w=WALLS[PREFS.wall]||WALLS.none;st.setProperty('--wall',w[1]||'none');st.setProperty('--wall-size',w[2]||'auto');
 barColor();document.documentElement.lang=LANG}
/* the browser/system bars take this colour (on iPhone also the strip under the app) */
function barColor(){const c=!!document.querySelector('#call:not(.mini),#inc');document.documentElement.classList.toggle('incall',c);const m=$('meta[name=theme-color]');if(m)m.content=c?(isDark()?'#0b0e13':'#eef0f4'):isDark()?'#000000':'#ffffff'}
darkMQ.addEventListener&&darkMQ.addEventListener('change',applyPrefs);
const TR={};
