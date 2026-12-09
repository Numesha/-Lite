const powerCaptureKey=storeKey+'.powerCapture.v1';
let powerCamera={run:0,stream:null,worker:null,timer:0,active:false},powerImportRows=[];
function powerDownload(data,name){
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function validatePowerTransfer(data){
  if(data?.format!=='pokemon-sleep-drowsy-power'||data.version!==1||!Array.isArray(data.entries)||!data.entries.length||data.entries.length>10000)throw Error('ねむけパワー専用ファイルではありません。');
  const unique=new Map();
  for(const row of data.entries){
    const n=parseDrowsyPower(row?.drowsyPower);
    if(!validPowerDate(row?.date)||![1,2].includes(row?.research)||!Number.isFinite(n))throw Error('日付・リサーチ回・ねむけパワーに不正な値があります。');
    const key=row.date+'|'+row.research,prev=unique.get(key);
    if(prev&&prev.drowsyPower!==n)throw Error('同じ日付・回目に異なる値があります：'+row.date+' / '+row.research+'回目');
    unique.set(key,{date:row.date,research:row.research,drowsyPower:n});
  }
  return [...unique.values()];
}
function readPowerCaptures(){
  const raw=localStorage.getItem(powerCaptureKey);if(!raw)return [];
  const data=JSON.parse(raw);if(Array.isArray(data)&&!data.length)return [];
  return validatePowerTransfer({format:'pokemon-sleep-drowsy-power',version:1,entries:data});
}
function savePowerCaptures(rows){localStorage.setItem(powerCaptureKey,JSON.stringify(rows))}
function powerToolsStyle(){
  if(document.getElementById('powerToolsStyle'))return;
  const style=document.createElement('style');style.id='powerToolsStyle';
  style.textContent=`.power-dialog{width:min(94vw,680px);max-height:92dvh;overflow:auto}.power-dialog>.card{margin:0;box-shadow:none}.power-dialog h2{margin:0}.power-dialog .row>label{flex:1;min-width:0}.power-dialog .row>input[type=checkbox]{width:auto;min-height:auto}.power-message{white-space:pre-line;overflow-wrap:anywhere;margin:4px 0}.power-camera-view{position:relative;height:min(50dvh,560px);aspect-ratio:943/2048;max-width:100%;margin:auto;background:#111;border:2px solid var(--brand)}.power-camera-view video,.power-camera-view img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.power-camera-view img[hidden]{display:none}.power-row{border-top:1px solid var(--line);padding:12px 0;min-width:0}.power-row strong{overflow-wrap:anywhere}.power-footer{position:sticky;bottom:0;background:var(--panel);padding:10px 0;border-top:1px solid var(--line)}.power-research{display:grid;grid-template-columns:1fr 1fr;gap:8px}.power-research label{display:flex;align-items:center;justify-content:center;gap:8px;border:1px solid var(--line);border-radius:8px;padding:10px}.power-research input{width:auto;min-height:auto}.power-error{color:var(--danger)}`;
  document.head.append(style);
}
function createPowerCamera(){
  let dialog=document.getElementById('powerCameraDialog');if(dialog)return dialog;
  powerToolsStyle();dialog=document.createElement('dialog');dialog.id='powerCameraDialog';dialog.className='power-dialog';
  dialog.innerHTML='<form class="card grid"><div class="between"><h2>ねむけパワー読み取り</h2><button type="button" class="icon" id="powerCameraClose" title="閉じる" aria-label="閉じる">×</button></div><div class="power-camera-view"><video id="powerCameraVideo" autoplay muted playsinline></video><img id="powerCameraPreview" alt="読み取り画像" hidden></div><p id="powerCameraStatus" class="small power-message" role="status" aria-live="polite">停止中</p><div class="row wrap"><button type="button" class="primary" id="powerCameraStart">読み取り開始</button><button type="button" id="powerCameraStop" disabled>停止</button></div><div class="grid two"><label>日付<input id="powerCaptureDate" type="date" required></label><label>ねむけパワー<input id="powerCaptureValue" inputmode="numeric" required placeholder="未読取"></label></div><div class="power-research"><label><input type="radio" name="powerResearch" value="1">1回目</label><label><input type="radio" name="powerResearch" value="2">2回目</label></div><button type="button" class="primary" id="powerCaptureAdd" disabled>確認して一覧に追加</button><div class="between wrap"><h3>読み取り済み <span id="powerCaptureCount"></span></h3><button type="button" id="powerCaptureExport">ファイルを書き出す</button><button type="button" id="powerCaptureShare">共有</button></div><div id="powerCaptureList"></div><button type="button" class="danger" id="powerCaptureClear">読み取り一覧を消去</button></form>';
  dialog.addEventListener('submit',ev=>ev.preventDefault());
  dialog.addEventListener('cancel',ev=>{ev.preventDefault();stopPowerCamera();dialog.close()});
  dialog.addEventListener('close',()=>{if(!dialog.open)stopPowerCamera()});
  dialog.addEventListener('input',updatePowerCaptureButton);
  dialog.addEventListener('click',async ev=>{
    const b=ev.target.closest('button');if(!b)return;
    if(b.id==='powerCameraClose'){stopPowerCamera();dialog.close()}
    if(b.id==='powerCameraStart')startPowerCamera();
    if(b.id==='powerCameraStop')stopPowerCamera();
    try{
      if(b.id==='powerCaptureAdd')addPowerCapture();
      if(b.dataset.powerCaptureDelete!==undefined){const rows=readPowerCaptures();rows.splice(Number(b.dataset.powerCaptureDelete),1);savePowerCaptures(rows);renderPowerCaptures()}
      if(b.id==='powerCaptureClear'&&confirm('書き出し前の一覧もすべて消去しますか？ポケモンの記録には影響しません。')){savePowerCaptures([]);renderPowerCaptures()}
      if(b.id==='powerCaptureExport'||b.id==='powerCaptureShare'){
        const rows=readPowerCaptures();if(!rows.length)return;
        const data={format:'pokemon-sleep-drowsy-power',version:1,entries:rows},name='pokemon-sleep-power-'+formatYmd(new Date())+'.json';
        const file=new File([JSON.stringify(data,null,2)],name,{type:'application/json'});
        if(b.id==='powerCaptureShare'&&navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'ねむけパワー'});
        else powerDownload(data,name);
      }
    }catch(error){if(error.name!=='AbortError')document.getElementById('powerCameraStatus').textContent='処理できませんでした。'+error.message}
  });
  document.body.append(dialog);return dialog;
}
function openPowerCamera(){
  const dialog=createPowerCamera();
  try{renderPowerCaptures()}catch(error){document.getElementById('powerCameraStatus').textContent='読み取り一覧を開けませんでした。保存データは変更していません。'}
  dialog.showModal();updatePowerCaptureButton();
}
function updatePowerCaptureButton(){
  const n=parseDrowsyPower(document.getElementById('powerCaptureValue').value);
  document.getElementById('powerCaptureAdd').disabled=powerCamera.active||!validPowerDate(document.getElementById('powerCaptureDate').value)||!Number.isFinite(n)||!document.querySelector('[name=powerResearch]:checked');
}
function renderPowerCaptures(){
  const rows=readPowerCaptures();
  document.getElementById('powerCaptureCount').textContent=rows.length+'件';
  document.getElementById('powerCaptureList').innerHTML=rows.map((r,i)=>'<div class="power-row between"><div><strong>'+r.date+' / '+r.research+'回目</strong><div>'+formatDrowsyPower(r.drowsyPower)+'</div></div><button type="button" class="icon danger" data-power-capture-delete="'+i+'" title="一覧から削除" aria-label="一覧から削除">×</button></div>').join('');
  for(const id of ['powerCaptureExport','powerCaptureShare','powerCaptureClear'])document.getElementById(id).disabled=!rows.length;
}
function addPowerCapture(){
  updatePowerCaptureButton();if(document.getElementById('powerCaptureAdd').disabled)return;
  const row={date:document.getElementById('powerCaptureDate').value,research:Number(document.querySelector('[name=powerResearch]:checked').value),drowsyPower:parseDrowsyPower(document.getElementById('powerCaptureValue').value)};
  const rows=readPowerCaptures(),old=rows.find(r=>r.date===row.date&&r.research===row.research);
  if(old){
    if(old.drowsyPower===row.drowsyPower){document.getElementById('powerCameraStatus').textContent='同じ値を一覧に登録済みです。';return}
    if(!confirm(row.date+' / '+row.research+'回目\n'+formatDrowsyPower(old.drowsyPower)+' → '+formatDrowsyPower(row.drowsyPower)+' に変更しますか？'))return;
    Object.assign(old,row);
  }else rows.push(row);
  savePowerCaptures(rows);renderPowerCaptures();
  document.getElementById('powerCameraStatus').textContent='一覧に保存しました。';
  document.getElementById('powerCaptureValue').value='';document.getElementById('powerCaptureDate').value='';
  document.querySelectorAll('[name=powerResearch]').forEach(r=>r.checked=false);updatePowerCaptureButton();
}
function stopPowerCamera(message='停止中'){
  powerCamera.run++;powerCamera.active=false;clearTimeout(powerCamera.timer);
  if(powerCamera.stream)powerCamera.stream.getTracks().forEach(t=>t.stop());powerCamera.stream=null;
  const worker=powerCamera.worker;powerCamera.worker=null;if(worker)worker.terminate().catch(()=>{});
  const video=document.getElementById('powerCameraVideo');if(video)video.srcObject=null;
  const start=document.getElementById('powerCameraStart');if(!start)return;
  start.disabled=false;document.getElementById('powerCameraStop').disabled=true;document.getElementById('powerCameraStatus').textContent=message;updatePowerCaptureButton();
}
async function startPowerCamera(){
  if(powerCamera.active)return;
  if(!navigator.mediaDevices?.getUserMedia){document.getElementById('powerCameraStatus').textContent='カメラを利用できません。HTTPSで開き、カメラの利用許可を確認してください。';return}
  const token=++powerCamera.run;powerCamera.active=true;
  document.getElementById('powerCameraStart').disabled=true;document.getElementById('powerCameraStop').disabled=false;
  document.getElementById('powerCameraStatus').textContent='カメラを準備中';
  document.getElementById('powerCameraPreview').hidden=true;
  document.getElementById('powerCaptureDate').value='';document.getElementById('powerCaptureValue').value='';
  document.querySelectorAll('[name=powerResearch]').forEach(r=>r.checked=false);updatePowerCaptureButton();
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1080},height:{ideal:1920}}});
    if(token!==powerCamera.run){stream.getTracks().forEach(t=>t.stop());return}
    powerCamera.stream=stream;const video=document.getElementById('powerCameraVideo');video.srcObject=stream;await video.play();
    await ensureScreenshotReader();await imageOcrLoadPowerReader();const runtime=await imageOcrLoadRuntime();
    if(token!==powerCamera.run)return;
    const worker=await runtime.createWorker('jpn',1,{workerPath:new URL('worker.min.js',imageOcrAssets).href,corePath:new URL('core/',imageOcrAssets).href,langPath:imageOcrAssets.href.replace(/\/$/,''),gzip:false,workerBlobURL:false,cachePath:'pokesuri-jpn-v7'});
    if(token!==powerCamera.run){await worker.terminate();return}powerCamera.worker=worker;
    let last='',stable=0;
    const scan=async()=>{
      if(token!==powerCamera.run)return;
      const canvas=document.createElement('canvas');canvas.width=943;canvas.height=2048;
      try{
        document.getElementById('powerCameraStatus').textContent='読み取り中';
        const vw=video.videoWidth,vh=video.videoHeight;if(!vw||!vh)throw Error('カメラ映像を取得できませんでした。');
        const ratio=943/2048,cw=Math.min(vw,vh*ratio),ch=cw/ratio;
        canvas.getContext('2d').drawImage(video,(vw-cw)/2,(vh-ch)/2,cw,ch,0,0,943,2048);
        const active=()=>token===powerCamera.run;
        const power=await powerOcrRead(canvas,worker,active),date=Number.isFinite(power.drowsyPower)&&active()?await powerOcrReadDate(canvas,worker,active):'';
        if(token!==powerCamera.run)return;
        const key=Number.isFinite(power.drowsyPower)?date+'|'+power.drowsyPower:'';
        stable=key&&key===last?stable+1:1;last=key;
        if(key&&stable>=2){
          document.getElementById('powerCaptureValue').value=formatDrowsyPower(power.drowsyPower);document.getElementById('powerCaptureDate').value=date;
          const preview=document.getElementById('powerCameraPreview');preview.src=canvas.toDataURL('image/jpeg',.75);preview.hidden=false;
          stopPowerCamera(date?'読み取り完了。日付・回目・数字を確認してください。':'日付未読取。日付・回目・数字を確認してください。');return;
        }
        document.getElementById('powerCameraStatus').textContent=key?'数字を再確認中':'ねむけパワー未読取';
        powerCamera.timer=setTimeout(scan,600);
      }catch(error){if(token===powerCamera.run)stopPowerCamera('読み取りを停止しました。'+error.message)}
      finally{canvas.width=canvas.height=1}
    };
    await scan();
  }catch(error){if(token===powerCamera.run)stopPowerCamera(error.name==='NotAllowedError'?'カメラが許可されていません。Safariのカメラ設定を確認してください。':'カメラを開始できませんでした。'+error.message)}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&powerCamera.active)stopPowerCamera()});
window.addEventListener('pagehide',()=>{if(powerCamera.active)stopPowerCamera()});

function powerImportTargets(row){
  const matches=[];state.events.forEach(e=>(e.days||[]).forEach(d=>{
    if(d.date===row.date&&d.researches?.[row.research-1])matches.push({eventId:e.id,date:d.date,research:row.research-1,label:e.name+' / '+e.island+' / '+d.date+' / '+row.research+'回目'});
  }));return matches;
}
function createPowerImport(){
  let dialog=document.getElementById('powerImportDialog');if(dialog)return dialog;
  powerToolsStyle();dialog=document.createElement('dialog');dialog.id='powerImportDialog';dialog.className='power-dialog';
  dialog.innerHTML='<form class="card grid"><h2>ねむけパワー取り込み</h2><p id="powerImportSummary" class="small power-message" role="status"></p><div id="powerImportList"></div><div class="power-footer row wrap"><button type="button" class="primary" id="powerImportApply">取り込む</button><button type="button" id="powerImportClose">閉じる</button></div></form>';
  dialog.addEventListener('submit',ev=>ev.preventDefault());
  dialog.addEventListener('change',syncPowerImport);
  dialog.addEventListener('click',ev=>{if(ev.target.id==='powerImportClose')dialog.close();if(ev.target.id==='powerImportApply')applyPowerImport()});
  dialog.addEventListener('close',()=>{if(!dialog.open){powerImportRows=[];document.getElementById('powerImportList').innerHTML=''}});
  document.body.append(dialog);return dialog;
}
function openPowerImport(data){
  const rows=validatePowerTransfer(data),dialog=createPowerImport();
  powerImportRows=rows.map(row=>{const targets=powerImportTargets(row);return{...row,targets,selected:targets.length===1?0:-1}});
  document.getElementById('powerImportList').innerHTML=powerImportRows.map((row,i)=>'<section class="power-row"><div class="between wrap"><strong>'+row.date+' / '+row.research+'回目</strong><span>'+formatDrowsyPower(row.drowsyPower)+'</span></div><label>登録先<select data-power-target="'+i+'"><option value="-1">取り込まない</option>'+row.targets.map((t,j)=>'<option value="'+j+'" '+(row.selected===j?'selected':'')+'>'+esc(t.label)+'</option>').join('')+'</select></label><p class="small power-message" data-power-status="'+i+'"></p><label class="row hidden" data-power-overwrite-label="'+i+'"><input type="checkbox" data-power-overwrite="'+i+'">登録済みの値を変更する</label></section>').join('');
  syncPowerImport();dialog.showModal();
}
function resolvePowerTarget(target){
  if(!target)return null;
  return state.events.find(e=>e.id===target.eventId)?.days.find(d=>d.date===target.date)?.researches[target.research]||null;
}
function syncPowerImport(ev){
  let count=0,skips=0;
  powerImportRows.forEach((row,i)=>{
    const index=Number(document.querySelector('[data-power-target="'+i+'"]').value);
    if(ev?.target?.dataset.powerTarget===String(i))document.querySelector('[data-power-overwrite="'+i+'"]').checked=false;
    row.selected=index;const target=row.targets[index],r=resolvePowerTarget(target),old=parseDrowsyPower(r?.drowsyPower),conflict=Number.isFinite(old)&&old!==row.drowsyPower;
    row.snapshot=r?.drowsyPower;
    row.allowed=!!r&&r.sleepType!=='リサーチなし'&&old!==row.drowsyPower&&(!conflict||document.querySelector('[data-power-overwrite="'+i+'"]').checked);
    document.querySelector('[data-power-overwrite-label="'+i+'"]').classList.toggle('hidden',!r||!conflict);
    document.querySelector('[data-power-status="'+i+'"]').textContent=!r?(row.targets.length?'登録先未選択':'該当する記録なし'):r.sleepType==='リサーチなし'?'リサーチなし：取り込み対象外':old===row.drowsyPower?'同じ値を登録済み':conflict?'登録済み：'+formatDrowsyPower(old):'未入力';
    if(row.allowed)count++;else skips++;
  });
  document.getElementById('powerImportSummary').textContent='取り込み '+count+'件 / 変更なし '+skips+'件';
  document.getElementById('powerImportApply').disabled=!count;
}
function applyPowerImport(){
  // Preview selection is explicit; recheck targets and values before making any changes.
  const selected=powerImportRows.filter(r=>r.allowed);if(!selected.length)return;
  const plan=[];
  for(const row of selected){
    const r=resolvePowerTarget(row.targets[row.selected]);
    if(!r||r.sleepType==='リサーチなし'||r.drowsyPower!==row.snapshot){alert('登録先のデータが変わりました。内容を確認し直してください。');syncPowerImport();return}
    plan.push({r,value:row.drowsyPower,had:Object.hasOwn(r,'drowsyPower'),old:r.drowsyPower});
  }
  if(!confirm('ねむけパワー '+plan.length+'件を取り込みます。ポケモンの記録は変更しません。'))return;
  try{
    localStorage.setItem(storeKey+'.beforePowerImport',JSON.stringify(state));
    plan.forEach(p=>p.r.drowsyPower=p.value);saveNow();
  }catch(error){plan.forEach(p=>{if(p.had)p.r.drowsyPower=p.old;else delete p.r.drowsyPower});alert('保存できませんでした。取り込みを中止しました。');return}
  document.getElementById('powerImportDialog').close();if(curEvent())renderLog();
  document.getElementById('powerTransferStatus').textContent=plan.length+'件のねむけパワーを取り込みました。';
}
