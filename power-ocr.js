// Detect the orange result and verify its label, not the gray energy/score formula.
async function powerOcrRead(source,worker,isActive=()=>true){
  const sw=source.naturalWidth||source.width,sh=source.naturalHeight||source.height;
  const scan=document.createElement('canvas');scan.width=Math.min(sw,1000);scan.height=Math.round(sh*scan.width/sw);
  const ctx=scan.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,scan.width,scan.height);
  const w=scan.width,h=scan.height,pixels=ctx.getImageData(0,0,w,h).data;
  const orange=(i)=>pixels[i]>170&&pixels[i+1]>95&&pixels[i+1]<215&&pixels[i+2]<155&&pixels[i]>pixels[i+1]*1.12&&pixels[i+1]>pixels[i+2]*1.3;
  const bands=[];let start=-1,last=-1;
  for(let y=Math.floor(h*.12);y<h*.87;y++){
    let count=0;
    for(let x=Math.floor(w*.32);x<w*.91;x++)if(orange((y*w+x)*4))count++;
    if(count>w*.024){if(start<0)start=y;last=y}
    else if(start>=0&&y-last>3){bands.push([start,last]);start=-1}
  }
  if(start>=0)bands.push([start,last]);
  const values=[];let switched=false;
  try{
    for(const [top,bottom] of bands){
      if(!isActive())throw Error('中止');
      if(bottom-top<w*.012||bottom-top>w*.11)continue;
      let left=w,right=0;
      for(let y=top;y<=bottom;y++)for(let x=Math.floor(w*.32);x<w*.91;x++)if(orange((y*w+x)*4)){left=Math.min(left,x);right=Math.max(right,x)}
      if(right-left<w*.16)continue;
      const label=imageOcrCanvas(scan,w*.08,Math.max(0,top-w*.018),Math.max(w*.12,left-w*.10),bottom-top+w*.05,850);
      await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:''});
      const labelResult=await worker.recognize(label);
      if(!isActive())throw Error('中止');
      const anchor=labelResult.data.text.normalize('NFKC').replace(/\s/g,'');label.width=label.height=1;
      if(!/ねむけ[パハバ]{1,2}ワ[ー一-]/.test(anchor))continue;
      const pad=Math.round(w*.012),cw=right-left+pad*2,ch=bottom-top+pad*2;
      const mask=document.createElement('canvas');mask.width=cw;mask.height=ch;
      const mc=mask.getContext('2d');mc.fillStyle='white';mc.fillRect(0,0,cw,ch);
      const mp=mc.getImageData(0,0,cw,ch);
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)if(orange((y*w+x)*4)){
        const i=((y-top+pad)*cw+x-left+pad)*4;mp.data[i]=mp.data[i+1]=mp.data[i+2]=0;
      }
      mc.putImageData(mp,0,0);
      const normal=imageOcrCanvas(scan,Math.max(0,left-pad),Math.max(0,top-pad),cw,ch,cw*2);
      switched=true;await worker.reinitialize('eng');
      if(!isActive())throw Error('中止');
      await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789,'});
      const results=[];
      for(const canvas of [42,60,80].flatMap(height=>[imageOcrCanvas(mask,0,0,cw,ch,Math.round(cw*height/ch)),imageOcrThreshold(imageOcrCanvas(normal,0,0,normal.width,normal.height,Math.round(cw*height/ch)),210)])){
        if(!isActive())throw Error('中止');
        const result=await worker.recognize(canvas),text=result.data.text.normalize('NFKC').replace(/\s/g,'');
        const n=parseDrowsyPower(text);
        if(Number.isFinite(n)&&result.data.confidence>=45)results.push(n);
        canvas.width=canvas.height=1;
      }
      mask.width=mask.height=normal.width=normal.height=1;
      const counts=new Map();for(const n of results)counts.set(n,(counts.get(n)||0)+1);
      const agreed=[...counts].filter(([,count])=>count>=2).sort((a,b)=>b[1]-a[1]);
      if(agreed.length===1)values.push(agreed[0][0]);
      await worker.reinitialize('jpn');switched=false;
    }
    const unique=[...new Set(values)];
    return{drowsyPower:unique.length===1?unique[0]:null,powerIssue:unique.length>1?'異なるねむけパワーを検出しました。':'',powerCandidates:unique};
  }finally{scan.width=scan.height=1;if(switched&&isActive())await worker.reinitialize('jpn')}
}
async function powerOcrReadDate(source,worker,isActive=()=>true){
  const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
  const header=imageOcrCanvas(source,w*.185,h*.09,w*.48,h*.028,1200);
  try{
    await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789年月日'});
    for(const skew of [.22,.38,0]){
      if(!isActive())throw Error('中止');
      const corrected=document.createElement('canvas');corrected.width=header.width+Math.round(header.height*skew);corrected.height=header.height;
      const ctx=corrected.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,corrected.width,corrected.height);ctx.transform(1,0,skew,1,0,0);ctx.drawImage(imageOcrThreshold(header,55,true),0,0);
      const result=await worker.recognize(corrected);corrected.width=corrected.height=1;
      const match=result.data.text.normalize('NFKC').replace(/\s/g,'').match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
      if(match){const date=match[1]+'-'+match[2].padStart(2,'0')+'-'+match[3].padStart(2,'0');if(validPowerDate(date))return date}
    }
    return '';
  }finally{header.width=header.height=1}
}
