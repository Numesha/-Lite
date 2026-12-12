const pickupLevels={large:'大PU',medium:'中PU',small:'小PU'};
const pickupRank={small:1,medium:2,large:3},pickupGsdNames=['ピッピ','ピクシー','ピィ'];
let pickupDraft=[],pickupCentersCache=null;
function pickupValidDate(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&formatYmd(parseYmd(value))===value}
function pickupConfig(event){
  let config=event?.pickup,rows=[],seen=new Set();
  for(const row of Array.isArray(config?.pokemon)?config.pokemon:[]){
    if(!row||typeof row.name!=='string'||!Object.hasOwn(pickupLevels,row.level)||seen.has(row.name))continue;
    if(!pokemonMaster.includes(row.name))continue;
    rows.push({name:row.name,level:row.level});seen.add(row.name);
  }
  let status=rows.length?'set':config?.status==='none'?'none':'unknown';
  return{pokemon:rows,status,gsdCenter:pickupValidDate(config?.gsdCenter)?config.gsdCenter:''};
}
function pickupGsdCenters(){
  if(pickupCentersCache?.revision===statsRevision&&pickupCentersCache.events===state.events)return pickupCentersCache.centers;
  let centers=[...new Set(state.events.map(e=>e.pickup?.gsdCenter).filter(pickupValidDate))].sort();
  pickupCentersCache={revision:statsRevision,events:state.events,centers};return centers;
}
function pickupForDate(event,date){
  let rows=new Map();
  function put(name,level,source){
    let old=rows.get(name);
    if(!old)rows.set(name,{name,level,sources:[source]});
    else{if(pickupRank[level]>pickupRank[old.level])old.level=level;if(!old.sources.includes(source))old.sources.push(source)}
  }
  pickupConfig(event).pokemon.forEach(p=>put(p.name,p.level,'イベント'));
  for(const center of pickupGsdCenters())if([addDays(center,-1),center,addDays(center,1)].includes(date)){
    pickupGsdNames.forEach(name=>put(name,date===center?'large':'medium','GSD'));
  }
  return [...rows.values()];
}
function pickupRowsHtml(rows){
  return Object.entries(pickupLevels).map(([level,label])=>{
    let names=rows.filter(p=>p.level===level).map(p=>esc(p.name)+(p.sources?.includes('GSD')?' <span class="small muted">GSD</span>':''));
    return names.length?'<div class="pickup-line"><strong>'+label+'</strong><span>'+names.join('、')+'</span></div>':'';
  }).join('');
}
function pickupPeriodsForEvent(event){
  let dates=(event.days||[]).map(d=>d.date);
  return pickupGsdCenters().filter(center=>[addDays(center,-1),center,addDays(center,1)].some(date=>dates.includes(date)));
}
function pickupPeriodHtml(center){
  return '<div class="pickup-period"><strong>GSD</strong><div>'+esc(pickupGsdNames.join('・'))+'</div><div>'+esc(addDays(center,-1))+'：中PU</div><div>'+esc(center)+'：大PU</div><div>'+esc(addDays(center,1))+'：中PU</div></div>';
}
function pickupEventHtml(event){
  let rows=pickupConfig(event).pokemon,centers=pickupPeriodsForEvent(event);
  if(!rows.length&&!centers.length)return '<p class="small muted pickup-none">'+(pickupConfig(event).status==='none'?'PUなし':'PU未確認')+'</p>';
  return '<details class="pickup-summary"><summary>PU：'+(rows.length?rows.length+'種':'')+(rows.length&&centers.length?' / ':'')+(centers.length?'GSD':'')+' <span class="small muted">確認</span></summary><div class="pickup-content">'+pickupRowsHtml(rows)+centers.map(pickupPeriodHtml).join('')+'</div></details>';
}
function pickupRenderLog(){
  let event=curEvent(),target=document.getElementById('pickupDayInfo');if(!event||!target)return;
  let date=event.days[activeDay].date,rows=pickupForDate(event,date);
  target.innerHTML='<summary>この日のPU：'+(rows.length?rows.length+'種 <span class="small muted">確認</span>':pickupConfig(event).status==='none'?'なし':'未確認')+'</summary>'+(rows.length?'<div class="pickup-content">'+pickupRowsHtml(rows)+'</div>':'');
}
function pickupRenderDraft(){
  document.getElementById('pickupRows').innerHTML=pickupDraft.map((p,i)=>'<div class="pickup-edit-row"><span>'+esc(p.name)+'</span><select data-pickup-level="'+i+'" aria-label="'+esc(p.name)+'のPU強度">'+Object.entries(pickupLevels).map(([level,label])=>'<option value="'+level+'" '+(p.level===level?'selected':'')+'>'+label+'</option>').join('')+'</select><button type="button" class="icon danger" data-pickup-remove="'+i+'" title="PUから外す" aria-label="'+esc(p.name)+'をPUから外す">×</button></div>').join('');
}
function pickupSearchNames(){
  let input=document.getElementById('pickupSearch'),list=document.getElementById('pickupChoices'),key=ocrNameKey(input.value);
  list.innerHTML=key?sortByDex(pokemonMaster).filter(n=>ocrNameKey(n).includes(key)).map(n=>'<button type="button" data-pickup-add="'+esc(n)+'">'+esc(n)+'</button>').join(''):'';
  list.hidden=!list.childElementCount;
}
function pickupRenderGsdPreview(){
  let value=document.getElementById('pickupGsdCenter').value;
  document.getElementById('pickupGsdPreview').innerHTML=pickupValidDate(value)?pickupPeriodHtml(value):'';
  let start=eventDate.value&&mondayOf(eventDate.value),end=start&&addDays(start,6),seen=new Set();
  document.getElementById('pickupGsdLinked').innerHTML=start?state.events.filter(e=>{
    let center=e.pickup?.gsdCenter;
    if(e.id===eventId.value||center===value||!pickupValidDate(center)||seen.has(center)||addDays(center,1)<start||addDays(center,-1)>end)return false;
    seen.add(center);return true;
  }).map(e=>'<div class="small muted">GSD PU（設定元：'+esc(e.name)+'）</div>'+pickupPeriodHtml(e.pickup.gsdCenter)).join(''):'';
}
function pickupOpenEditor(event){
  let config=pickupConfig(event);pickupDraft=config.pokemon;
  document.getElementById('pickupUnknown').checked=config.status==='unknown';document.getElementById('pickupNone').checked=config.status==='none';document.getElementById('pickupEnabled').checked=config.status==='set';
  document.getElementById('pickupControls').hidden=!pickupDraft.length;
  document.getElementById('pickupSearch').value='';document.getElementById('pickupChoices').hidden=true;document.getElementById('pickupChoices').innerHTML='';document.getElementById('pickupAddLevel').value='medium';
  document.getElementById('pickupGsdCenter').value=config.gsdCenter;pickupRenderDraft();pickupRenderGsdPreview();
}
function pickupApplyEditor(event){
  let pokemon=document.getElementById('pickupEnabled').checked?pickupDraft.map(p=>({...p})):[],gsdCenter=document.getElementById('pickupGsdCenter').value;
  let status=document.getElementById('pickupEnabled').checked?'set':document.getElementById('pickupNone').checked?'none':'unknown';
  if(status!=='unknown'||gsdCenter)event.pickup={status,pokemon,gsdCenter};else delete event.pickup;
}
function pickupValidateEditor(){
  if(document.getElementById('pickupEnabled').checked&&!pickupDraft.length){alert('PUポケモンを選択してください。');return false}
  let date=document.getElementById('pickupGsdCenter').value;
  if(date&&(!pickupValidDate(date)||date<'2000-01-02'||date>'2100-12-30')){alert('GSDの2日目の日付を確認してください。');return false}
  return true;
}
function pickupInit(){
  let style=document.createElement('style');style.textContent=`#eventDialog{max-height:92dvh;overflow:auto}#eventDialog .card{margin:0}#eventForm,#eventForm label{min-width:0}.pickup-editor{border:0;border-top:1px solid var(--line);margin:0;padding:12px 0;min-width:0}.pickup-editor legend{font-size:14px;font-weight:700;padding:0 6px 0 0}.pickup-editor input[type=radio]{width:auto;min-height:auto}.pickup-line{display:grid;grid-template-columns:44px minmax(0,1fr);gap:8px;margin:6px 0}.pickup-line span,.pickup-period,.pickup-edit-row span{overflow-wrap:anywhere}.pickup-edit-row{display:grid;grid-template-columns:minmax(0,1fr) 76px 42px;align-items:center;gap:6px;border-bottom:1px solid var(--line);padding:8px 0}.pickup-edit-row select{padding:8px 4px;min-width:0}.pickup-choices{display:flex;flex-direction:column;max-height:200px;overflow:auto;border:1px solid var(--line);border-radius:6px}.pickup-choices button{flex-shrink:0;text-align:left;border:0;border-bottom:1px solid var(--line);border-radius:0;overflow-wrap:anywhere;min-height:44px}.pickup-content{padding-top:6px;font-size:12px}.pickup-summary,#pickupDayInfo{border-top:1px solid var(--line);padding-top:10px;margin-top:10px}.pickup-period{font-size:12px;margin:8px 0}.pickup-none{margin:8px 0 0}#pickupControls[hidden],.pickup-choices[hidden]{display:none}`;
  document.head.append(style);
  document.getElementById('eventNote').closest('label').insertAdjacentHTML('beforebegin','<fieldset class="pickup-editor"><legend>イベントPU</legend><div class="row wrap"><label class="row"><input id="pickupNone" name="pickupMode" type="radio" checked>PUなし</label><label class="row"><input id="pickupEnabled" name="pickupMode" type="radio">PUあり</label></div><div id="pickupControls" class="grid" hidden><div id="pickupRows"></div><div class="grid two"><label>ポケモン名<input id="pickupSearch" autocomplete="off"></label><label>追加時の強さ<select id="pickupAddLevel"><option value="large">大PU</option><option value="medium" selected>中PU</option><option value="small">小PU</option></select></label></div><div id="pickupChoices" class="pickup-choices" hidden></div></div></fieldset><fieldset class="pickup-editor"><legend>GSD PU</legend><div class="row"><label style="flex:1">2日目（大PU）の日付<input id="pickupGsdCenter" type="date" min="2000-01-02" max="2100-12-30"></label><button type="button" class="icon danger" id="pickupClearGsd" title="このイベントのGSD PU設定を解除" aria-label="このイベントのGSD PU設定を解除">×</button></div><div id="pickupGsdPreview"></div></fieldset>');
  document.getElementById('dayTagButtons').insertAdjacentHTML('afterend','<details id="pickupDayInfo"></details>');
  document.getElementById('pickupNone').closest('label').insertAdjacentHTML('beforebegin','<label class="row"><input id="pickupUnknown" name="pickupMode" type="radio">未確認</label>');
  document.getElementById('pickupGsdPreview').insertAdjacentHTML('afterend','<div id="pickupGsdLinked"></div>');
  document.getElementById('eventForm').addEventListener('input',ev=>{
    if(ev.target.id==='pickupSearch')pickupSearchNames();
    if(ev.target.id==='pickupGsdCenter'||ev.target.id==='eventDate')pickupRenderGsdPreview();
  });
  document.getElementById('eventForm').addEventListener('change',ev=>{
    if(ev.target.name==='pickupMode')document.getElementById('pickupControls').hidden=!document.getElementById('pickupEnabled').checked;
    if(ev.target.dataset.pickupLevel!==undefined){let row=pickupDraft[Number(ev.target.dataset.pickupLevel)];if(row&&Object.hasOwn(pickupLevels,ev.target.value))row.level=ev.target.value}
    if(ev.target.id==='pickupGsdCenter'||ev.target.id==='eventDate')pickupRenderGsdPreview();
  });
  document.getElementById('eventForm').addEventListener('click',ev=>{
    let button=ev.target.closest('button');if(!button)return;
    if(button.dataset.pickupAdd!==undefined){
      let name=button.dataset.pickupAdd;if(!pokemonMaster.includes(name))return;
      let index=pickupDraft.findIndex(p=>p.name===name);
      if(index<0){pickupDraft.push({name,level:document.getElementById('pickupAddLevel').value});index=pickupDraft.length-1}
      document.getElementById('pickupSearch').value='';pickupSearchNames();pickupRenderDraft();document.querySelector('[data-pickup-level="'+index+'"]').focus();
    }
    if(button.dataset.pickupRemove!==undefined){pickupDraft.splice(Number(button.dataset.pickupRemove),1);pickupRenderDraft()}
    if(button.id==='pickupClearGsd'){document.getElementById('pickupGsdCenter').value='';pickupRenderGsdPreview()}
  });
  document.getElementById('pickupSearch').addEventListener('keydown',ev=>{
    if(ev.key==='Enter'){ev.preventDefault();let names=Array.from(document.querySelectorAll('#pickupChoices button'));if(names.length===1)names[0].click()}
  });
}
