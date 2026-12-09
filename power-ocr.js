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
  // Locate the wide blue date banner before falling back to the original screenshot crop.
  const scan=document.createElement('canvas');scan.width=Math.min(w,700);scan.height=Math.round(h*scan.width/w);
  const ctx=scan.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,scan.width,scan.height);
  const sw=scan.width,sh=scan.height,p=ctx.getImageData(0,0,sw,sh).data,bands=[];
  const blue=i=>p[i+2]>150&&p[i+2]>p[i]+45&&p[i+2]>p[i+1]+15&&p[i+1]>70;
  let start=-1,last=-1;
  for(let y=0;y<sh*.65;y++){
    let count=0;
    for(let x=0;x<sw;x++)if(blue((y*sw+x)*4))count++;
    if(count>sw*.29){if(start<0)start=y;last=y}
    else if(start>=0&&y-last>3){bands.push([start,last]);start=-1}
  }
  if(start>=0)bands.push([start,last]);
  const crops=[];
  for(const [top,bottom] of bands){
    if(bottom-top<sw*.025||bottom-top>sw*.18)continue;
    const runs=[];let begin=-1,end=-1;
    for(let x=0;x<sw;x++){
      let count=0;for(let y=top;y<=bottom;y++)if(blue((y*sw+x)*4))count++;
      if(count>(bottom-top)*.22){if(begin<0)begin=x;end=x}
      else if(begin>=0&&x-end>sw*.018){runs.push([begin,end]);begin=-1}
    }
    if(begin>=0)runs.push([begin,end]);
    runs.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]));
    if(!runs.length)continue;const [left,right]=runs[0];
    if(right-left<sw*.42)continue;
    const bw=right-left,bh=bottom-top,scale=w/sw;
    crops.push({left:(left+bw*.19)*scale,top:(top+bh*.15)*scale,width:bw*.79*scale,height:bh*.73*scale});
  }
  scan.width=scan.height=1;
  crops.push({left:w*.185,top:h*.09,width:w*.48,height:h*.028});
  try{
    await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789年月日'});
    for(const crop of crops){
      const header=imageOcrCanvas(source,crop.left,crop.top,crop.width,crop.height,1200);
      try{
        for(const threshold of [55,80])for(const skew of [.22,.38,0]){
          if(!isActive())throw Error('中止');
          const corrected=document.createElement('canvas');corrected.width=header.width+Math.round(header.height*skew);corrected.height=header.height;
          const ctx=corrected.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,corrected.width,corrected.height);ctx.transform(1,0,skew,1,0,0);ctx.drawImage(imageOcrThreshold(header,threshold,true),0,0);
          const result=await worker.recognize(corrected);corrected.width=corrected.height=1;
          const match=result.data.text.normalize('NFKC').replace(/\s/g,'').match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
          if(match){const date=match[1]+'-'+match[2].padStart(2,'0')+'-'+match[3].padStart(2,'0');if(validPowerDate(date))return date}
        }
      }finally{header.width=header.height=1}
    }
    return '';
  }finally{scan.width=scan.height=1}
}
