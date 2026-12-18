const imageOcrAssets=new URL('./ocr/',document.currentScript.src);
let imageOcrBatch=null,imageOcrWorker=null,imageOcrRun=0,imageOcrRuntime=null;
let powerReaderPromise=null;
function imageOcrLoadPowerReader(){
  if(!powerReaderPromise)powerReaderPromise=new Promise((resolve,reject)=>{
    let script=document.createElement('script');script.src=new URL('../power-ocr.js?v=20261209-date2',imageOcrAssets).href;
    script.onload=resolve;script.onerror=()=>{powerReaderPromise=null;script.remove();reject(Error('ねむけパワーの読み取りを準備できませんでした。'))};document.head.append(script);
  });return powerReaderPromise;
}

function imageOcrLoadRuntime(){
  if(window.Tesseract)return Promise.resolve(window.Tesseract);
  if(!imageOcrRuntime)imageOcrRuntime=new Promise((resolve,reject)=>{
    let script=document.createElement('script');script.src=new URL('tesseract.min.js',imageOcrAssets).href;
    script.onload=()=>resolve(window.Tesseract);
    script.onerror=()=>{imageOcrRuntime=null;script.remove();reject(Error('OCR本体を読み込めませんでした。'))};
    document.head.append(script);
  });
  return imageOcrRuntime;
}
function imageOcrCreateDialog(){
  let dialog=document.getElementById('imageOcrDialog');if(dialog)return dialog;
  let style=document.createElement('style');
  style.textContent=`#imageOcrDialog{width:min(94vw,640px);max-height:92dvh;overflow:auto}#imageOcrDialog .card{margin:0;box-shadow:none}#imageOcrDialog h2{margin:0}.image-ocr-group{border-top:1px solid var(--line);padding-top:12px;min-width:0}.image-ocr-group h3{margin:0;overflow-wrap:anywhere}.image-ocr-group summary{display:flex;align-items:center;gap:10px;margin:8px 0}.image-ocr-thumb{width:64px;height:104px;object-fit:contain;background:white;border:1px solid var(--line)}.image-ocr-full{display:block;max-width:100%;height:auto}.image-ocr-entry{border-top:1px solid var(--line);padding-top:10px;margin-top:10px;min-width:0}.image-ocr-entry label{margin:8px 0}.image-ocr-entry input,.image-ocr-entry select{min-width:0}.image-ocr-crop{display:block;width:100%;height:auto;max-height:80px;object-fit:contain;object-position:left;background:white;margin:8px 0}.image-ocr-note{overflow-wrap:anywhere;margin:6px 0}.image-ocr-tools{display:flex;gap:6px;flex-wrap:wrap}.image-ocr-footer{position:sticky;bottom:-12px;background:var(--panel);padding:10px 0;border-top:1px solid var(--line);z-index:1}.image-ocr-error{color:var(--danger)}#imageOcrProgress,#imageOcrTarget,#imageOcrWarning{overflow-wrap:anywhere;margin:0}#imageOcrGroups{min-width:0}`;
  document.head.append(style);
  style.textContent+='.image-ocr-choices{display:flex;flex-direction:column;gap:0;max-height:220px;overflow:auto;border:1px solid var(--line);border-radius:6px;margin:4px 0 8px}.image-ocr-choices[hidden]{display:none}.image-ocr-choices button{text-align:left;white-space:normal;overflow-wrap:anywhere;border:0;border-radius:0;border-bottom:1px solid var(--line);min-height:44px;flex-shrink:0}.image-ocr-choices button:last-child{border-bottom:0}';
  dialog=document.createElement('dialog');dialog.id='imageOcrDialog';
  dialog.innerHTML='<form class="card grid"><h2>スクショ読み取りの確認</h2><p class="small" id="imageOcrTarget"></p><p class="small" id="imageOcrProgress" role="status" aria-live="polite"></p><div class="row wrap"><span class="pill" id="imageOcrSummary"></span></div><p class="small image-ocr-error" id="imageOcrWarning"></p><div id="imageOcrGroups"></div><datalist id="imageOcrNames"></datalist><div class="row wrap image-ocr-footer"><button type="button" class="primary" id="imageOcrApply" disabled>このリサーチに追加</button><button type="button" id="imageOcrClose">閉じる</button></div></form>';
  dialog.querySelector('#imageOcrGroups').insertAdjacentHTML('beforebegin','<div class="grid"><label>このリサーチのねむけパワー<input id="imageOcrPower" inputmode="numeric" placeholder="未読取"></label><p class="small muted" id="imageOcrPowerSources"></p><label class="row"><input id="imageOcrPowerSkip" type="checkbox" style="width:auto;min-height:auto">ねむけパワーは登録しない</label><label class="row hidden" id="imageOcrPowerReplaceLabel"><input id="imageOcrPowerReplace" type="checkbox" style="width:auto;min-height:auto">登録済みのねむけパワーを変更する</label></div>');
  dialog.querySelector('#imageOcrTarget').insertAdjacentHTML('afterend','<div class="grid"><label>登録日<input id="imageOcrDate" type="date"></label><label>登録先イベント<select id="imageOcrEvent"></select></label></div>');
  dialog.querySelector('#imageOcrSummary').parentElement.insertAdjacentHTML('afterend','<fieldset class="image-ocr-mode"><legend>ポケモンの登録方法</legend><label class="row"><input type="radio" name="imageOcrMode" value="add" checked>既存の記録に追加</label><label class="row"><input type="radio" name="imageOcrMode" value="replace">この回のポケモン記録を置き換え</label><p class="small" id="imageOcrModeInfo" role="status"></p></fieldset>');
  dialog.addEventListener('submit',ev=>ev.preventDefault());
  dialog.addEventListener('cancel',ev=>{ev.preventDefault();imageOcrClose()});
  dialog.addEventListener('close',()=>{if(!dialog.open&&imageOcrBatch)imageOcrDispose()});
  dialog.addEventListener('focusin',ev=>{if(ev.target.matches('input[data-image-name]'))imageOcrShowChoices(ev.target)});
  dialog.addEventListener('keydown',ev=>{
    if(ev.key==='Escape'&&ev.target.closest('.image-ocr-entry')){
      let choices=ev.target.closest('.image-ocr-entry').querySelector('.image-ocr-choices');
      if(choices&&!choices.hidden){ev.preventDefault();ev.stopPropagation();choices.hidden=true;ev.target.closest('.image-ocr-entry').querySelector('input[data-image-name]').setAttribute('aria-expanded','false')}
    }
  });
  dialog.addEventListener('input',ev=>{
    if(ev.target.matches('input[data-image-name]'))imageOcrShowChoices(ev.target);
    if(imageOcrBatch&&ev.target.id==='imageOcrPower'){imageOcrBatch.powerManual=ev.target.value;document.getElementById('imageOcrPowerReplace').checked=false}
    if(imageOcrBatch&&ev.target.id==='imageOcrDate'){imageOcrBatch.dateManual=true;imageOcrBatch.registrationDate=ev.target.value;imageOcrBatch.registrationEvent='';document.getElementById('imageOcrPowerReplace').checked=false}
    if(imageOcrBatch&&ev.target.id==='imageOcrEvent'){imageOcrBatch.registrationEvent=ev.target.value;document.getElementById('imageOcrPowerReplace').checked=false}
    imageOcrSync();
  });
  dialog.addEventListener('change',ev=>{
    if(imageOcrBatch&&ev.target.id==='imageOcrDate'){imageOcrBatch.dateManual=true;imageOcrBatch.registrationDate=ev.target.value;imageOcrBatch.registrationEvent=''}
    if(imageOcrBatch&&ev.target.id==='imageOcrEvent')imageOcrBatch.registrationEvent=ev.target.value;
    imageOcrSync();
  });
  dialog.addEventListener('click',ev=>{
    if(!ev.target.closest('.image-ocr-entry'))imageOcrHideChoices();
    let button=ev.target.closest('button');if(!button)return;
    if(button.dataset.imagePick!==undefined&&imageOcrBatch&&!imageOcrBatch.running){
      imageOcrSync();
      let input=document.querySelector('[data-image-name="'+button.dataset.imagePick+'"]');
      if(input&&getOcrCatalog().exact.has(ocrNameKey(button.dataset.name))){input.value=button.dataset.name;input.focus();imageOcrHideChoices();imageOcrSync()}
      return;
    }
    if(button.dataset.imageRarity!==undefined&&imageOcrBatch&&!imageOcrBatch.running){
      imageOcrSync();
      let [groupId,index]=button.dataset.imageRarity.split(':'),entry=imageOcrBatch.groups.find(g=>g.id===groupId)?.entries[Number(index)],value=Number(button.dataset.rating);
      if(entry){entry.rarity=entry.rarity===value?null:validRarity(value);imageOcrRender()}return;
    }
    if(button.id==='imageOcrClose'){imageOcrClose();return}
    if(button.id==='imageOcrApply'){imageOcrApply();return}
    if(!imageOcrBatch||imageOcrBatch.running)return;
    imageOcrSync();
    let group=imageOcrBatch.groups.find(g=>g.id===button.dataset.group);
    if(!group)return;
    let index=Number(button.dataset.index);
    if(button.dataset.insert!==undefined){group.entries.splice(index,0,{rawName:'手動追加',name:'',options:[],issue:'名前を選択',preview:''});imageOcrRender()}
    if(button.dataset.removeEntry!==undefined){group.entries.splice(index,1);imageOcrRender()}
    if(button.dataset.removeImage!==undefined){URL.revokeObjectURL(group.url);imageOcrBatch.groups=imageOcrBatch.groups.filter(g=>g!==group);imageOcrRender()}
    if(button.dataset.move!==undefined){let from=imageOcrBatch.groups.indexOf(group),to=from+Number(button.dataset.move);if(to>=0&&to<imageOcrBatch.groups.length){imageOcrBatch.groups.splice(from,1);imageOcrBatch.groups.splice(to,0,group);imageOcrRender()}}
    if(button.dataset.retry!==undefined)imageOcrProcess([group]);
  });
  document.body.append(dialog);return dialog;
}
function imageOcrTargetText(){
  let d=imageOcrDestination();
  return d.event?d.event.name+' / '+d.date+' / '+(d.research+1)+'回目':'登録先未選択';
}
function imageOcrDestination(){
  let batch=imageOcrBatch;if(!batch)return{};
  let date=batch.registrationDate||batch.target.date,eventId=batch.registrationEvent??batch.target.eventId;
  let event=state.events.find(e=>e.id===eventId),day=event?.days.find(d=>d.date===date);
  return{event:day?event:null,day,date,research:batch.target.research};
}
function imageOcrRegistration(){
  let b=imageOcrBatch,dates=[...new Set(b.groups.map(g=>g.date).filter(Boolean))];
  if(!b.dateManual)b.registrationDate=dates.length===1?dates[0]:b.target.date;
  const date=b.registrationDate,matches=state.events.filter(e=>e.days?.some(d=>d.date===date));
  if(b.registrationEvent===undefined||!matches.some(e=>e.id===b.registrationEvent)){
    b.registrationEvent=matches.some(e=>e.id===b.target.eventId)?b.target.eventId:matches.length===1?matches[0].id:'';
  }
  const dateInput=document.getElementById('imageOcrDate');if(document.activeElement!==dateInput)dateInput.value=date||'';dateInput.disabled=b.running;
  const select=document.getElementById('imageOcrEvent');select.innerHTML='<option value="">登録先を選択</option>'+matches.map(e=>'<option value="'+esc(e.id)+'" '+(e.id===b.registrationEvent?'selected':'')+'>'+esc(e.name+' / '+e.island)+'</option>').join('');select.disabled=b.running;
  const values=[...new Set(b.groups.flatMap(g=>g.powerCandidates||[g.drowsyPower]).filter(Number.isFinite))];
  const key=b.registrationEvent+'|'+date+'|'+(b.powerManual??values.join(','));
  if(b.replaceKey!==undefined&&b.replaceKey!==key)document.getElementById('imageOcrPowerReplace').checked=false;
  b.replaceKey=key;
  const destinationKey=b.registrationEvent+'|'+date+'|'+b.target.research;
  if(b.modeDestinationKey!==undefined&&b.modeDestinationKey!==destinationKey)document.querySelector('[name=imageOcrMode][value=add]').checked=true;
  b.modeDestinationKey=destinationKey;
}
function imageOcrRender(){
  let batch=imageOcrBatch;if(!batch)return;
  let disabled=batch.running?' disabled':'';
  document.getElementById('imageOcrGroups').innerHTML=batch.groups.map((group,gi)=>{
    let tools='<button type="button" class="icon" data-group="'+group.id+'" data-move="-1" title="画像を前へ" aria-label="画像を前へ" '+(gi===0?'disabled':disabled)+'>↑</button><button type="button" class="icon" data-group="'+group.id+'" data-move="1" title="画像を後へ" aria-label="画像を後へ" '+(gi===batch.groups.length-1?'disabled':disabled)+'>↓</button><button type="button" class="icon danger" data-group="'+group.id+'" data-remove-image title="画像を除外" aria-label="画像を除外"'+disabled+'>×</button>';
    let rows=group.entries.map((entry,i)=>{
      let field='<input autocomplete="off" data-image-name="'+group.id+'-'+i+'" value="'+esc(entry.name)+'" placeholder="'+esc(entry.rawName)+'" aria-label="画像'+(gi+1)+'・'+(i+1)+'匹目の名前" aria-expanded="false" aria-controls="imageChoices-'+group.id+'-'+i+'"'+disabled+'>';
      return '<div class="image-ocr-entry"><div class="between wrap"><strong>'+(i+1)+'匹目</strong><div class="image-ocr-tools"><button type="button" class="icon" data-group="'+group.id+'" data-index="'+(i+1)+'" data-insert title="この後に1匹追加" aria-label="この後に1匹追加"'+disabled+'>＋</button><button type="button" class="icon danger" data-group="'+group.id+'" data-index="'+i+'" data-remove-entry title="候補を削除" aria-label="候補を削除"'+disabled+'>×</button></div></div>'+(entry.preview?'<img class="image-ocr-crop" src="'+entry.preview+'" alt="'+(i+1)+'匹目の読み取り部分">':'')+'<label>ポケモン'+field+'</label><div class="small muted">寝顔レアリティ</div>'+(entry.rarityPreview?'<img class="rarity-preview" src="'+entry.rarityPreview+'" alt="星の読み取り部分">':'')+rarityStars(entry.rarity,{'image-rarity':group.id+':'+i},'画像'+(gi+1)+'・'+(i+1)+'匹目')+'<p class="small muted">'+(validRarity(entry.rarity)?'★'+entry.rarity:'星未入力')+'</p><p class="small muted image-ocr-note">読取：'+esc(entry.rawName)+'</p><p class="small image-ocr-note" data-image-status="'+group.id+'-'+i+'"></p></div>';
    }).join('');
    return '<section class="image-ocr-group" data-image-group="'+group.id+'"><div class="between wrap"><h3>画像'+(gi+1)+' <span class="small muted">'+group.entries.length+'匹</span></h3><div class="image-ocr-tools">'+tools+'</div></div><p class="small muted image-ocr-note">'+esc(group.file.name)+'</p><label class="small">画像の日付<input type="date" data-image-date="'+group.id+'" value="'+esc(group.date||'')+'"'+disabled+'></label><details><summary><img class="image-ocr-thumb" src="'+group.url+'" alt="画像'+(gi+1)+'の縮小表示"><span class="small">元画像を表示</span></summary><img class="image-ocr-full" src="'+group.url+'" alt="画像'+(gi+1)+'"></details><p class="small image-ocr-note '+(group.status==='error'?'image-ocr-error':'muted')+'">'+esc(group.error||({waiting:'待機中',reading:'読み取り中',done:group.entries.length?'読み取り完了':'候補なし'}[group.status]||''))+'</p>'+(group.status==='error'?'<button type="button" data-group="'+group.id+'" data-retry'+disabled+'>再試行</button>':'')+'<button type="button" data-group="'+group.id+'" data-index="0" data-insert'+disabled+'>先頭に1匹追加</button>'+rows+'</section>';
  }).join('');
  document.querySelectorAll('#imageOcrGroups input[data-image-name]').forEach(input=>{
    let choices=document.createElement('div');choices.id=input.getAttribute('aria-controls');choices.className='image-ocr-choices';choices.hidden=true;input.closest('label').after(choices);
  });
  imageOcrSummary();
}
function imageOcrHideChoices(){
  document.querySelectorAll('#imageOcrGroups .image-ocr-choices').forEach(e=>e.hidden=true);
  document.querySelectorAll('#imageOcrGroups input[data-image-name]').forEach(e=>e.setAttribute('aria-expanded','false'));
}
function imageOcrShowChoices(input){
  imageOcrHideChoices();
  if(!imageOcrBatch||imageOcrBatch.running)return;
  let key=ocrNameKey(input.value),familyKey=key.replace(/[（(][^）)]*[）)]/g,''),choices=document.getElementById(input.getAttribute('aria-controls'));
  if(!choices||!key)return;
  let names=sortByDex(pokemonMaster).filter(name=>ocrNameKey(name).includes(key)||(familyKey&&ocrNameKey(name.replace(/（[^）]*）/g,''))===familyKey));
  choices.innerHTML=names.map(name=>'<button type="button" data-image-pick="'+esc(input.dataset.imageName)+'" data-name="'+esc(name)+'">'+esc(name)+'</button>').join('');
  choices.hidden=!names.length;input.setAttribute('aria-expanded',String(!!names.length));
}
function imageOcrSync(){
  if(!imageOcrBatch||imageOcrBatch.running)return;
  imageOcrBatch.groups.forEach(g=>{let field=document.querySelector('[data-image-date="'+g.id+'"]');if(field)g.date=field.value});
  imageOcrBatch.groups.forEach(g=>g.entries.forEach((entry,i)=>{
    let input=document.querySelector('[data-image-name="'+g.id+'-'+i+'"]');if(input)entry.name=input.value.trim();
  }));
  imageOcrSummary();
}
function imageOcrSummary(){
  let batch=imageOcrBatch;if(!batch)return;
  imageOcrRegistration();
  let catalog=getOcrCatalog(),total=0,pending=0;
  batch.groups.forEach(g=>g.entries.forEach((entry,i)=>{
    total++;let name=catalog.exact.get(ocrNameKey(entry.name));if(!name)pending++;
    let status=document.querySelector('[data-image-status="'+g.id+'-'+i+'"]');
    if(status){status.textContent=name?(pokemonTypeMaster[name]||'')+' / 1匹':'要確認：'+(entry.issue||'名前を確認');status.className='small image-ocr-note '+(name?'muted':'image-ocr-error')}
  }));
  let dates=[...new Set(batch.groups.map(g=>g.date).filter(Boolean))],warnings=[];
  if(dates.length>1)warnings.push('異なる日付の画像があります：'+dates.join('、'));
  else if(dates[0]&&dates[0]!==batch.registrationDate)warnings.push('読み取り日付 '+dates[0]+' と登録日が異なります。');
  let destination=imageOcrDestination();
  const existing=(destination.day?.researches[destination.research]?.pokemon||[]).reduce((sum,p)=>sum+(Number(p.count)||1),0),replace=imageOcrReplaceMode();
  document.querySelectorAll('[name=imageOcrMode]').forEach(input=>input.disabled=batch.running);
  const modeInfo=document.getElementById('imageOcrModeInfo');
  modeInfo.textContent='登録済み '+existing+'匹 → 登録後 '+(replace?total:existing+total)+'匹'+(replace?'（この回のポケモンと星を置き換え）':'（追加）');
  modeInfo.className='small '+(replace?'image-ocr-error':'muted');
  if(!validPowerDate(batch.registrationDate))warnings.push('登録日を入力してください。');
  else if(!destination.event)warnings.push('登録日のイベントを選択してください。該当するイベントがなければ先に作成してください。');
  let missing=batch.groups.filter(g=>g.status==='done'&&!g.date).length;
  if(missing)warnings.push('日付を読み取れない画像：'+missing+'枚');
  let failed=batch.groups.filter(g=>g.status==='error').length;
  if(failed)warnings.push('読み取り失敗：'+failed+'枚');
  if(batch.error)warnings.push(batch.error);
  let power=imageOcrPowerDecision();
  let input=document.getElementById('imageOcrPower');
  if(document.activeElement!==input)input.value=batch.powerManual??(power.candidates.length===1?formatDrowsyPower(power.candidates[0]):'');
  input.disabled=batch.running;
  document.getElementById('imageOcrPowerSources').textContent=batch.groups.map((g,i)=>'画像'+(i+1)+'：'+(Number.isFinite(g.drowsyPower)?formatDrowsyPower(g.drowsyPower):g.powerIssue||'未読取')).join(' / ');
  document.getElementById('imageOcrPowerReplaceLabel').classList.toggle('hidden',!power.replace);
  if(power.problem)warnings.push(power.problem);
  document.getElementById('imageOcrTarget').textContent='登録先：'+imageOcrTargetText();
  document.getElementById('imageOcrApply').textContent=replace?'この回を置き換え':'このリサーチに追加';
  document.getElementById('imageOcrSummary').textContent='画像 '+batch.groups.length+'枚 / 合計 '+total+'匹 / 要確認 '+pending+'件';
  document.getElementById('imageOcrWarning').textContent=warnings.join('\n');
  document.getElementById('imageOcrProgress').textContent=batch.progress||'';
  document.getElementById('imageOcrApply').disabled=batch.running||!total||pending>0||dates.length>1||!validPowerDate(batch.registrationDate)||!destination.event||!!batch.error||!!power.problem||batch.groups.some(g=>g.status!=='done'||!g.entries.length);
}
function imageOcrPowerDecision(){
  let batch=imageOcrBatch,candidates=[...new Set(batch.groups.flatMap(g=>g.powerCandidates||[g.drowsyPower]).filter(Number.isFinite))];
  let value=batch.powerManual!=null?parseDrowsyPower(batch.powerManual):candidates.length===1?candidates[0]:null;
  let skip=document.getElementById('imageOcrPowerSkip').checked;
  let destination=imageOcrDestination(),r=destination.day?.researches[destination.research];
  let old=parseDrowsyPower(r?.drowsyPower),replace=!skip&&Number.isFinite(old)&&Number.isFinite(value)&&old!==value,problem='';
  if(!skip){
    if(Number.isNaN(value))problem='ねむけパワーは0以上の整数を入力してください。';
    else if(candidates.length>1&&batch.powerManual==null)problem='画像間でねむけパワーが異なります。値を確認するか、登録しないを選んでください。';
    else if(replace&&!document.getElementById('imageOcrPowerReplace').checked)problem='登録済み：'+formatDrowsyPower(old)+'。変更する場合はチェックしてください。';
  }
  return{value:skip?null:value,candidates,replace,problem};
}
function imageOcrReplaceMode(){return document.querySelector('[name=imageOcrMode]:checked')?.value==='replace'}
function imageOcrCanvas(source,left,top,width,height,outWidth){
  let canvas=document.createElement('canvas');canvas.width=outWidth;canvas.height=Math.round(height*outWidth/width);
  let ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,left,top,width,height,0,0,canvas.width,canvas.height);
  let pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  for(let i=0;i<pixels.data.length;i+=4){let gray=Math.round(.2126*pixels.data[i]+.7152*pixels.data[i+1]+.0722*pixels.data[i+2]);pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=gray}
  ctx.putImageData(pixels,0,0);return canvas;
}
function imageOcrThreshold(source,threshold,invert=false){
  let canvas=imageOcrCanvas(source,0,0,source.width,source.height,source.width),ctx=canvas.getContext('2d'),pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  for(let i=0;i<pixels.data.length;i+=4){let gray=invert?255-pixels.data[i]:pixels.data[i],value=gray<threshold?0:255;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value}
  ctx.putImageData(pixels,0,0);return canvas;
}
function imageOcrReadRarity(img,lineY){
  const w=img.naturalWidth,h=img.naturalHeight,scale=Math.round(w*.69)/1400,nameY=Math.round(h*.13)+lineY*scale;
  const left=Math.round(w*.49),top=Math.max(0,Math.round(nameY-w*.13)),cw=Math.round(w*.215),ch=Math.round(w*.105);
  const canvas=document.createElement('canvas');canvas.width=cw;canvas.height=ch;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,left,top,cw,ch,0,0,cw,ch);
  const p=ctx.getImageData(0,0,cw,ch).data,mask=new Uint8Array(cw*ch),seen=new Uint8Array(cw*ch),parts=[];
  for(let i=0;i<mask.length;i++){
    const j=i*4,r=p[j],g=p[j+1],b=p[j+2];
    if(r>175&&g>120&&b<190&&r>=g*.96&&g>b*1.13)mask[i]=2;
    else if(Math.max(r,g,b)-Math.min(r,g,b)<24&&Math.min(r,g,b)>155&&Math.max(r,g,b)<241)mask[i]=1;
  }
  for(let start=0;start<mask.length;start++){
    if(!mask[start]||seen[start])continue;
    const stack=[start];seen[start]=1;let x0=cw,x1=0,y0=ch,y1=0,gold=0,count=0;
    while(stack.length){
      const i=stack.pop(),x=i%cw,y=Math.floor(i/cw);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);gold+=mask[i]===2?1:0;count++;
      for(const n of [x>0?i-1:-1,x<cw-1?i+1:-1,y>0?i-cw:-1,y<ch-1?i+cw:-1])if(n>=0&&mask[n]&&!seen[n]){seen[n]=1;stack.push(n)}
    }
    const width=x1-x0+1,height=y1-y0+1;
    if(width>w*.012&&width<w*.044&&height>w*.014&&height<w*.047&&count/(width*height)>.24)parts.push({x:(x0+x1)/2,y:(y0+y1)/2,x0,x1,y0,y1,gold:gold/count>.45});
  }
  let value=null,row=[];
  for(const part of parts){
    const group=parts.filter(p=>Math.abs(p.y-part.y)<w*.008).sort((a,b)=>a.x-b.x);
    if(group.length>=3&&group.length<=5&&group.length>row.length)row=group;
  }
  if(row.length>=3&&row[0].x+left>w*.50&&row[0].x+left<w*.54&&row.every(p=>p.x0>0&&p.x1<cw-1&&p.y0>0&&p.y1<ch-1)){
    const gaps=row.slice(1).map((p,i)=>p.x-row[i].x),step=gaps.reduce((a,b)=>a+b,0)/gaps.length;
    const n=row.filter(p=>p.gold).length,ordered=row.every((p,i)=>p.gold===(i<n));
    if(n>=1&&n<=5&&step>w*.027&&step<w*.047&&gaps.every(g=>Math.abs(g-step)<step*.23)&&ordered)value=n;
  }
  const minY=row.length?Math.max(0,Math.min(...row.map(p=>p.y0))-5):0,maxY=row.length?Math.min(ch,Math.max(...row.map(p=>p.y1))+6):ch;
  const previewCanvas=document.createElement('canvas');previewCanvas.width=cw;previewCanvas.height=maxY-minY;
  previewCanvas.getContext('2d').drawImage(canvas,0,minY,cw,maxY-minY,0,0,cw,maxY-minY);
  const preview=previewCanvas.toDataURL('image/png');canvas.width=canvas.height=previewCanvas.width=previewCanvas.height=1;
  return{value,preview};
}
function imageOcrResolve(rawName,preview){
  return{...resolveOcrPokemon(rawName),preview};
}
function imageOcrHasTypeBadge(img,lineY){
  let w=img.naturalWidth,h=img.naturalHeight,scale=Math.round(w*.69)/1400,y=Math.round(h*.13)+lineY*scale;
  let canvas=document.createElement('canvas');canvas.width=180;canvas.height=40;
  let ctx=canvas.getContext('2d');ctx.drawImage(img,w*.245,Math.max(0,y-w*.12),w*.395,w*.085,0,0,180,40);
  let pixels=ctx.getImageData(0,0,180,40).data,left=[0,0,0],right=[0,0,0];
  for(let i=0;i<pixels.length;i+=4){
    let x=(i/4)%180,r=pixels[i],g=pixels[i+1],b=pixels[i+2];
    let color=r>200&&g>180&&b<170?0:r<180&&g>200&&b>190?1:b>180&&b>r+45&&b>g+35?2:-1;
    if(color>=0){if(x<105)left[color]++;else if(x>=145)right[color]++}
  }
  // A sleep badge ends before the stars; the full-width blue date header does not.
  canvas.width=canvas.height=1;
  return left.some((count,color)=>count/(105*40)>.04&&right[color]/(35*40)<count/(105*40)*.7);
}
async function imageOcrReadGroup(group,worker,token){
  let img=new Image();img.src=group.url;
  try{await img.decode()}catch(error){throw Error('画像を開けませんでした。別の画像を選択するか再試行してください。')}
  if(token!==imageOcrRun)throw Error('中止');
  let width=img.naturalWidth,height=img.naturalHeight;
  if(width<250||height<400)throw Error('画像が小さすぎます。元のスクショを選択してください。');
  let canvas=imageOcrCanvas(img,Math.round(width*.24),Math.round(height*.13),Math.round(width*.69),Math.round(height*.75),1400);
  await worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1',tessedit_char_whitelist:''});
  let {data}=await worker.recognize(canvas,{}, {text:true,blocks:true});
  if(token!==imageOcrRun)throw Error('中止');
  let lines=(data.blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>p.lines||[]));
  let candidates=lines.filter(l=>l.bbox.x0<70&&l.bbox.x1<1190&&l.bbox.y1-l.bbox.y0>45&&l.bbox.y1-l.bbox.y0<110&&imageOcrHasTypeBadge(img,l.bbox.y0)).sort((a,b)=>a.bbox.y0-b.bbox.y0);
  let entries=[];
  for(let line of candidates){
    let raw=line.text.split(/[#＃]/)[0].trim(),catalog=getOcrCatalog(),key=ocrNameKey(raw);
    let b=line.bbox,left=Math.max(0,b.x0-12),top=Math.max(0,b.y0-15),cropWidth=Math.min(canvas.width-left,b.x1-left+16),cropHeight=Math.min(canvas.height-top,b.y1-b.y0+32);
    let crop=imageOcrCanvas(canvas,left,top,cropWidth,cropHeight,cropWidth);
    if(!catalog.exact.has(key)&&!catalog.families.has(key)){
      let retries=[];await worker.setParameters({tessedit_pageseg_mode:'7'});
      for(let threshold of [200,210,220,230]){
        let padded=document.createElement('canvas');padded.width=crop.width+40;padded.height=crop.height+40;
        let ctx=padded.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,padded.width,padded.height);ctx.drawImage(imageOcrThreshold(crop,threshold),20,20);
        let result=await worker.recognize(padded);retries.push(catalog.exact.get(ocrNameKey(result.data.text.split(/[#＃]/)[0].trim()))||'');padded.width=padded.height=1;
        if(token!==imageOcrRun)throw Error('中止');
      }
      let agreed=[...new Set(retries.filter(Boolean))];if(agreed.length===1)raw=agreed[0];
    }
    let rarity=imageOcrReadRarity(img,b.y0);
    entries.push({...imageOcrResolve(raw,crop.toDataURL('image/png')),rarity:rarity.value,rarityPreview:rarity.preview});crop.width=crop.height=1;
  }
  await imageOcrLoadPowerReader();
  let date=await powerOcrReadDate(img,worker,()=>token===imageOcrRun);
  let power={drowsyPower:null,powerIssue:''};
  try{await imageOcrLoadPowerReader();power=await powerOcrRead(img,worker,()=>token===imageOcrRun)}catch(error){power.powerIssue='ねむけパワーを読み取れませんでした。'}
  if(token!==imageOcrRun)throw Error('中止');
  canvas.width=canvas.height=1;img.src='';
  return{entries,date,...power};
}
async function imageOcrProcess(groups){
  let batch=imageOcrBatch;if(!batch||batch.running)return;
  let token=++imageOcrRun,worker=null;
  batch.running=true;batch.error='';batch.progress='文字認識を準備中';
  groups.forEach(g=>{g.status='waiting';g.error=''});imageOcrRender();
  try{
    let runtime=await imageOcrLoadRuntime();if(token!==imageOcrRun)return;
    worker=await runtime.createWorker('jpn',1,{workerPath:new URL('worker.min.js',imageOcrAssets).href,corePath:new URL('core/',imageOcrAssets).href,langPath:imageOcrAssets.href.replace(/\/$/,''),gzip:false,workerBlobURL:false,cachePath:'pokesuri-jpn-v7'});
    if(token!==imageOcrRun){await worker.terminate();return}imageOcrWorker=worker;
    for(let i=0;i<groups.length;i++){
      let group=groups[i];group.status='reading';batch.progress='画像 '+(i+1)+' / '+groups.length+'枚を読み取り中';imageOcrRender();
      try{let result=await imageOcrReadGroup(group,worker,token);if(token!==imageOcrRun)return;Object.assign(group,result,{status:'done',error:''})}
      catch(error){if(token!==imageOcrRun)return;group.status='error';group.entries=[];group.error=error.message||'画像を読み取れませんでした。'}
    }
    batch.progress='読み取り終了';
  }catch(error){if(token===imageOcrRun){batch.error='文字認識を開始できませんでした。ページを開き直して再試行してください。';batch.progress='読み取り失敗';groups.forEach(g=>{if(g.status!=='done'){g.status='error';g.error='読み取り未完了'}})}}
  finally{
    if(imageOcrWorker===worker)imageOcrWorker=null;
    if(worker)await worker.terminate().catch(()=>{});
    if(token===imageOcrRun&&imageOcrBatch===batch){batch.running=false;imageOcrRender()}
  }
}
function startScreenshotBatch(files){
  let e=curEvent();if(!e||!files.length)return;
  curResearch();
  if(imageOcrBatch)imageOcrClose();
  let dialog=imageOcrCreateDialog();
  imageOcrBatch={target:{eventId:e.id,date:e.days[activeDay].date,research:activeResearch},groups:files.map((file,i)=>({id:'img'+i,file,url:URL.createObjectURL(file),date:'',entries:[],status:'waiting',error:''})),running:false,error:'',progress:''};
  document.querySelector('[name=imageOcrMode][value=add]').checked=true;
  document.getElementById('imageOcrPowerSkip').checked=false;document.getElementById('imageOcrPowerReplace').checked=false;
  document.getElementById('imageOcrNames').innerHTML=sortByDex(pokemonMaster).map(n=>'<option value="'+esc(n)+'"></option>').join('');
  imageOcrRender();dialog.showModal();imageOcrProcess(imageOcrBatch.groups);
}
function imageOcrDispose(){
  imageOcrRun++;let worker=imageOcrWorker;imageOcrWorker=null;
  if(worker)worker.terminate().catch(()=>{});
  if(imageOcrBatch)imageOcrBatch.groups.forEach(g=>URL.revokeObjectURL(g.url));imageOcrBatch=null;
  document.getElementById('imageOcrGroups').innerHTML='';
}
function imageOcrClose(){imageOcrDispose();document.getElementById('imageOcrDialog').close()}
function imageOcrApply(){
  imageOcrSync();let batch=imageOcrBatch;if(!batch||document.getElementById('imageOcrApply').disabled)return;
  let e=curEvent(),day=e?.days[activeDay],target=batch.target;
  if(e?.id!==target.eventId||day?.date!==target.date||activeResearch!==target.research){alert('追加先が変わりました。閉じて読み込み直してください。');return}
  let destination=imageOcrDestination();if(!destination.event||!validPowerDate(destination.date))return;
  let research=destination.day.researches[destination.research];
  if(research.sleepType==='リサーチなし'){alert('追加先が「リサーチなし」です。睡眠タイプを選び直してください。');return}
  let entries=batch.groups.flatMap(g=>g.entries),existing=research.pokemon.reduce((sum,p)=>sum+(Number(p.count)||1),0),dates=[...new Set(batch.groups.map(g=>g.date).filter(Boolean))];
  let warning=dates[0]&&dates[0]!==destination.date?'読み取り日付は '+dates[0]+' です。\n':'';
  let power=imageOcrPowerDecision();if(power.problem)return;
  const replace=imageOcrReplaceMode(),after=replace?entries.length:existing+entries.length;
  if(!confirm(warning+imageOcrTargetText()+'\n'+(replace?'この回の既存ポケモンと寝顔レアリティを、画像の内容に置き換えます。':'既存の記録を残して、画像の内容を追加します。')+'\n画像 '+batch.groups.length+'枚・'+entries.length+'匹。現在 '+existing+'匹 → '+after+'匹\nねむけパワー：'+(Number.isFinite(power.value)?formatDrowsyPower(power.value):'変更なし')+'\n'+(replace?'置き換えますか？':'追加しますか？')))return;
  if(replace&&existing){try{localStorage.setItem(storeKey+'.beforeScreenshotReplace',JSON.stringify(state))}catch(error){alert('置き換え前の予備保存ができなかったため、中止しました。');return}}
  let catalog=getOcrCatalog(),rows=replace?[]:research.pokemon.map(p=>({...p,...(Array.isArray(p.rarities)?{rarities:[...p.rarities]}:{})}));
  entries.forEach(entry=>appendPokemonIndividual(rows,catalog.exact.get(ocrNameKey(entry.name)),entry.rarity));
  let oldRows=research.pokemon,hadPower=Object.hasOwn(research,'drowsyPower'),oldPower=research.drowsyPower;
  let hadIncense=Object.hasOwn(research,'pokemonIncense'),oldIncense=research.pokemonIncense;if(!oldRows.length&&rows.length)conditionsDefaultIncense(research);research.pokemon=rows;if(Number.isFinite(power.value))research.drowsyPower=power.value;
  try{saveNow()}catch(error){if(hadIncense)research.pokemonIncense=oldIncense;else delete research.pokemonIncense;research.pokemon=oldRows;if(hadPower)research.drowsyPower=oldPower;else delete research.drowsyPower;alert('保存できませんでした。データは変更していません。');return}
  viewEventId=destination.event.id;activeDay=destination.event.days.indexOf(destination.day);activeResearch=destination.research;
  let total=entries.length;imageOcrClose();refreshPokemonInputArea();render();ocrStatus.textContent=total+(replace?'匹に置き換えました。':'匹を追加しました。');
}
