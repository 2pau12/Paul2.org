/* Your own chat with yourself: the name of its row */
const P2Services=(()=>{
 const words={en:['Message yourself'],nl:['Bericht aan jezelf'],fr:['Message à soi-même'],de:['Nachricht an dich selbst'],ro:['Mesaj către tine'],it:['Messaggio a te stesso']};
 const w=i=>(words[LANG]||words.en)[i];
 const selfRow=()=>'<button class="row" type="button" data-go="#/u/'+meId()+'">'+av(me())+'<span class="mid"><span class="nm">'+esc(w(0))+'</span></span></button>';
 return {selfRow,w}
})();
