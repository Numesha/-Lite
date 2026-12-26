'use strict';
let requiredPowerVisible=false,requiredPowerLoading=null;
function requiredPowerLoad(){
 if(window.RequiredPowerData)return Promise.resolve();
 if(requiredPowerLoading)return requiredPowerLoading;
 requiredPowerLoading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='./required-power-data.js?v=20261226-reference';script.onload=()=>window.RequiredPowerData?resolve():reject(Error('必要パワーデータを確認できませんでした。'));script.onerror=()=>{script.remove();requiredPowerLoading=null;reject(Error('必要パワーデータを読み込めませんでした。'))};document.head.append(script);
 });return requiredPowerLoading;
}
function requiredPowerSummary(result){
 const number=n=>n===null?'—':n.toLocaleString('ja-JP');
 const prefix=result.estimated?'約 ':'';
 const sum=result.known>0?prefix+number(result.sum):result.rows.length===result.excluded?'0':'—';
 return '<dl class="required-totals"><div><dt>リサーチのねむけパワー</dt><dd>'+number(result.researchPower)+'</dd></div><div><dt>'+(result.partial?'判明分の小計':'必要パワー合計')+'</dt><dd>'+sum+'</dd></div><div><dt>参考差分'+(result.partial?'（判明分）':'')+'</dt><dd>'+(result.difference===null?'—':prefix+(result.difference>0?'+':'')+number(result.difference))+'</dd></div></dl><div class="small muted">集計対象 '+(result.known+result.unknown)+'匹'+(result.unknown?' / 値不明 '+result.unknown+'匹':'')+' / 印による除外 '+result.excluded+'匹</div>';
}
function requiredPowerCredit(){
 const data=window.RequiredPowerData;
 return '<details class="required-source"><summary>参照データ</summary><p>出典：<a href="'+data.url+'" target="_blank" rel="noopener noreferrer">RaenonXポケスリ攻略ツール</a> / 取得日 '+data.retrieved+(data.supplements?.length?' / 画像追補 '+data.supplements[0].date:'')+'</p><p>公開参照値に基づく比較です。約は推定値です。過去のリサーチも取得日時点の値で比較します。</p><p><a href="'+data.methodUrl+'" target="_blank" rel="noopener noreferrer">必要ねむけパワーの説明</a> / <a href="'+data.creditsUrl+'" target="_blank" rel="noopener noreferrer">出典について</a></p></details>';
}
function renderRequiredPower(){
 const panel=document.getElementById('requiredPowerSummary');if(!panel)return;
 panel.hidden=!requiredPowerVisible;
 const toggle=document.getElementById('showRequiredPower');if(toggle)toggle.checked=requiredPowerVisible;
 if(!requiredPowerVisible)return;
 if(!window.RequiredPowerData){panel.textContent='読み込み中';return}
 const research=curResearch(),event=curEvent();if(!research||!event){panel.innerHTML='';return}
 const result=RequiredPower.calculate(RequiredPowerData,research.pokemon,event.island,research.drowsyPower);
 panel.innerHTML=requiredPowerSummary(result)+requiredPowerCredit();
 document.querySelectorAll('#pokemonList [data-individual]').forEach(element=>{
  let[pindex,slot]=element.dataset.individual.split('-').map(Number),row=result.rows.find(r=>r.pindex===pindex&&r.slot===slot);if(!row)return;
  const label=esc(row.name+'・'+(slot+1)+'匹目');
  if(row.name==='メタモン'&&row.rarity===4){
   const options=Object.entries(RequiredPowerData.dittoStyles||{}).map(([id,style])=>'<option value="'+esc(id)+'" '+(row.styleId===id?'selected':'')+'>'+esc(style.name)+'</option>').join('');
   element.insertAdjacentHTML('beforeend','<label class="ditto-sleep-style">★4の寝顔<select data-ditto-row="'+pindex+'" data-ditto-slot="'+slot+'" aria-label="'+label+'の星4寝顔"><option value="">未選択</option>'+options+'</select></label>');
  }
  element.insertAdjacentHTML('beforeend','<div class="individual-power"><span>必要パワー '+(row.power===null?'不明':(row.estimated?'約 ':'')+row.power.toLocaleString('ja-JP'))+'</span><label>追加枠<select data-power-row="'+pindex+'" data-power-slot="'+slot+'" aria-label="'+label+'の追加枠"><option value="">印なし</option><option value="incense" '+(row.source==='incense'?'selected':'')+'>おこう</option><option value="camp" '+(row.source==='camp'?'selected':'')+'>ボーナス</option></select></label></div>');
 });
}
function requiredPowerInit(){
 document.getElementById('pokemonList').insertAdjacentHTML('beforebegin','<label class="required-toggle"><input type="checkbox" id="showRequiredPower">必要ねむけパワーを表示</label><section id="requiredPowerSummary" hidden></section>');
 document.getElementById('showRequiredPower').addEventListener('change',async ev=>{
  requiredPowerVisible=ev.target.checked;renderPokes();if(!requiredPowerVisible)return;
  try{await requiredPowerLoad();renderPokes()}catch(error){if(requiredPowerVisible)document.getElementById('requiredPowerSummary').textContent=error.message}
 });
 document.getElementById('pokemonList').addEventListener('change',ev=>{
  const field=ev.target,isStyle=field.dataset.dittoRow!==undefined;if(!isStyle&&field.dataset.powerRow===undefined)return;
  const rows=currentPokemonRows(),p=rows[Number(isStyle?field.dataset.dittoRow:field.dataset.powerRow)],slot=Number(isStyle?field.dataset.dittoSlot:field.dataset.powerSlot);if(!p||!Number.isInteger(slot)||slot<0||slot>=p.count)return;
  const key=isStyle?'sleepStyleIds':'powerSources',had=Object.hasOwn(p,key),old=p[key],values=isStyle?RequiredPower.styleIds(p):RequiredPower.sources(p);
  if(isStyle){if(p.name!=='メタモン'||p.rarities?.[slot]!==4||field.value&&!Object.hasOwn(RequiredPowerData.dittoStyles,field.value))return;values[slot]=field.value||null}else values[slot]=RequiredPower.source(field.value);
  p[key]=values;
  try{saveNow()}catch(error){if(had)p[key]=old;else delete p[key];alert('保存できませんでした。');renderPokes();return}
  markDataChanged();renderPokes();
 });
 document.addEventListener('change',ev=>{if(ev.target.id==='drowsyPowerInput')renderPokes()});
}

function eventDateRangeLabel(event){
 if(!event)return '';
 const start=event.days?.[0]?.date||event.date;if(!/^\d{4}-\d{2}-\d{2}$/.test(start||''))return '';
 const finish=event.days?.[6]?.date||addDays(start,6);
 const label=value=>{const[y,m,d]=value.split('-').map(Number);return y+'年'+m+'月'+d+'日'};
 return label(start)+' ～ '+label(finish);
}
function renderEventDateRange(event){
 let node=document.getElementById('eventDateRange');
 if(!node){node=document.createElement('p');node.id='eventDateRange';node.className='small muted';document.getElementById('currentEventSelect').insertAdjacentElement('afterend',node)}
 node.textContent=eventDateRangeLabel(event);node.hidden=!event;
}
function dittoMissingRecords(event){
 const result=[];
 for(const[dayIndex,day]of(event.days||[]).entries())for(const[researchIndex,research]of(day.researches||[]).entries()){
  if(research.sleepType==='リサーチなし')continue;
  for(const[pindex,p]of(research.pokemon||[]).entries()){
   if(p.name!=='メタモン')continue;const ids=RequiredPower.styleIds(p);
   for(let slot=0;slot<Number(p.count);slot++)if(p.rarities?.[slot]===4&&!ids[slot])result.push({day:dayIndex,research:researchIndex,pindex,slot});
  }
 }
 return result;
}
function dittoMissingEventHtml(event){
 const missing=dittoMissingRecords(event);if(!missing.length)return '';
 return '<button class="missing-event-link" data-ditto-missing-event="'+esc(event.id)+'">メタモン★4：寝顔未設定があります（'+missing.length+'匹）</button>';
}
document.addEventListener('click',async ev=>{
 const button=ev.target.closest('[data-ditto-missing-event]');if(!button)return;
 const event=state.events.find(e=>e.id===button.dataset.dittoMissingEvent);if(!event)return;
 const target=dittoMissingRecords(event)[0];if(!target)return;
 viewEventId=event.id;activeDay=target.day;activeResearch=target.research;requiredPowerVisible=true;
 setActiveScreen('log');render();
 try{await requiredPowerLoad();if(curEvent()?.id!==event.id||activeDay!==target.day||activeResearch!==target.research||activeScreen!=='log'||!requiredPowerVisible)return;renderPokes();const field=document.querySelector('[data-ditto-row="'+target.pindex+'"][data-ditto-slot="'+target.slot+'"]');if(field){field.scrollIntoView({block:'center'});field.focus({preventScroll:true})}}
 catch(error){document.getElementById('requiredPowerSummary').textContent=error.message}
});
