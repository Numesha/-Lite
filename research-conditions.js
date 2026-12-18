const pokemonIncenseNames=["フシギダネ","ヒトカゲ","ゼニガメ","トランセル","コラッタ","ラッタ","ピカチュウ","ピカチュウ（ハロウィン）","ピカチュウ（ホリデー）","ピカチュウ（キャプテン）","サンド","ピッピ","ロコン","ロコン（アローラ）","プリン","コダック","ガーディ","ゴローン","ヤドン","カモネギ","ゴース","イワーク","カイロス","メタモン","イーブイ","イーブイ（ハロウィン）","イーブイ（ホリデー）","ミニリュウ","ミュウツー","チコリータ","ヒノアラシ","ワニノコ","ピチュー","ネイティ","メリープ","ウパー","ウパー（パルデア）","ヤミカラス","ツボツボ","ヘラクロス","ニューラ","デリバード","ライコウ","エンテイ","スイクン","ヨーギラス","キモリ","アチャモ","ミズゴロウ","ラルトス","ナマケロ","クチート","ココドラ","プラスル","マイナン","ナックラー","チルット","カゲボウズ","アブソル","ソーナノ","タマザラシ（ホリデー）","タツベイ","ラティアス","ラティオス","ナエトル","ヒコザル","ポッチャマ","コリンク","フワンテ","ウソハチ","マネネ","ピンプク","ミカルゲ","リオル","グレッグル","クレセリア","ムンナ","イシズマイ","ワシボン","チゴラス","ニンフィア","ルチャブル","デデンネ","バケッチャ","オンバット","アゴジムシ","アブリー","ヌイコグマ","キュワワー","トゲデマル","ミミッキュ","ジジーロン","ウッウ","エレズン","ニャオハ","ホゲータ","クワッス","パモ","カヌチャン","アルクジラ"];
const encounterModeLabels={unknown:'未確認',normal:'通常抽選',mixed:'闇鍋'};
function encounterMode(event,day){
  let value=day?.encounterMode??event?.encounterMode;
  return Object.hasOwn(encounterModeLabels,value)?value:'unknown';
}
function conditionsDefaultIncense(research){if(research&&!Object.hasOwn(research,'pokemonIncense'))research.pokemonIncense={status:'none'}}
function incenseInfo(research){
  let value=research?.pokemonIncense;
  return{status:['none','used','unknown'].includes(value?.status)?value.status:!research?.pokemon?.length?'none':'unknown',pokemon:typeof value?.pokemon==='string'?value.pokemon:''};
}
function conditionsOpenEditor(event){document.getElementById('eventEncounterMode').value=encounterMode(event)}
function conditionsApplyEditor(event){
  let value=document.getElementById('eventEncounterMode').value;
  if(value==='unknown')delete event.encounterMode;else event.encounterMode=value;
}
function conditionsRefreshResearch(){
  let info=incenseInfo(curResearch()),field=document.getElementById('incensePokemon');
  field.querySelectorAll('[data-legacy-incense]').forEach(option=>option.remove());
  if(info.pokemon&&!pokemonIncenseNames.includes(info.pokemon)){
    let option=new Option(info.pokemon+'（既存記録・一覧外）',info.pokemon);option.disabled=true;option.dataset.legacyIncense='';field.add(option);
  }
  document.getElementById('incenseStatus').value=info.status;
  document.getElementById('incensePokemonLabel').hidden=info.status!=='used';field.value=info.pokemon;
}
function conditionsRenderLog(){
  let event=curEvent();if(!event)return;
  let day=event.days[activeDay],research=curResearch(),mode=encounterMode(event,day),incense=incenseInfo(research);
  document.getElementById('dayEncounterMode').value=Object.hasOwn(day,'encounterMode')&&Object.hasOwn(encounterModeLabels,day.encounterMode)?day.encounterMode:'inherit';
  document.querySelector('#researchConditions summary').textContent='追加条件：'+encounterModeLabels[mode]+' / おこう'+({unknown:'未確認',none:'なし',used:'あり'}[incense.status]);
  if(document.getElementById('researchConditions').open)conditionsRefreshResearch();
}
function conditionsInit(){
  document.getElementById('eventNote').closest('label').insertAdjacentHTML('beforebegin','<label>睡眠タイプの抽選方式<select id="eventEncounterMode"><option value="unknown">未確認</option><option value="normal">通常抽選</option><option value="mixed">闇鍋</option></select></label>');
  document.getElementById('drowsyPowerStatus').insertAdjacentHTML('afterend','<details id="researchConditions"><summary>追加条件</summary><div class="grid" style="margin-top:10px"><label>この日の抽選方式<select id="dayEncounterMode"><option value="inherit">イベント設定に従う</option><option value="unknown">未確認</option><option value="normal">通常抽選</option><option value="mixed">闇鍋</option></select></label><label>この回のポケモンのおこう<select id="incenseStatus"><option value="unknown">未確認</option><option value="none">使用なし</option><option value="used">使用あり</option></select></label><label id="incensePokemonLabel" hidden>おこうのポケモン<select id="incensePokemon"></select></label></div></details>');
  let style=document.createElement('style');style.textContent='#researchConditions summary{font-size:12px;overflow-wrap:anywhere}#researchConditions[open]{border-top:1px solid var(--line);padding-top:10px}#incensePokemonLabel[hidden]{display:none}';document.head.append(style);
  let built=false;
  document.getElementById('researchConditions').addEventListener('toggle',()=>{
    if(!document.getElementById('researchConditions').open)return;
    if(!built){document.getElementById('incensePokemon').innerHTML='<option value="">ポケモン不明</option>'+sortByDex(pokemonIncenseNames).map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join('');built=true}
    conditionsRefreshResearch();
  });
  document.getElementById('researchConditions').addEventListener('change',ev=>{
    if(!['dayEncounterMode','incenseStatus','incensePokemon'].includes(ev.target.id))return;
    let day=curEvent().days[activeDay],research=curResearch(),target=ev.target.id==='dayEncounterMode'?day:research,key=target===day?'encounterMode':'pokemonIncense',had=Object.hasOwn(target,key),old=target[key];
    if(target===day){if(ev.target.value==='inherit')delete day.encounterMode;else day.encounterMode=ev.target.value}
    else{
      let status=document.getElementById('incenseStatus').value,pokemon=document.getElementById('incensePokemon').value;
      if(pokemon&&!pokemonIncenseNames.includes(pokemon)&&pokemon!==old?.pokemon){alert('おこうのポケモンを一覧から選択してください。');conditionsRenderLog();return}
      research.pokemonIncense={status,...(status==='used'&&pokemon?{pokemon}:{})};
    }
    try{saveNow()}catch(error){if(had)target[key]=old;else delete target[key];alert('保存できませんでした。');conditionsRenderLog();return}
    statsRevision++;statsCache.clear();conditionsRenderLog();
  });
}
