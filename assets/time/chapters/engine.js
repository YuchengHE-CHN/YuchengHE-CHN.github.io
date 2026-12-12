// The Social Life of Time. The player loads only the current chapter's image
// sheets, plus the next chapter when a continuous screening nears a transition.
const chapterAsset = (() => {
  const base = new URL('./', document.currentScript.src);
  return path => new URL(path, base).href;
})();

async function loadChapterImages(paths, job) {
  const images = new Array(paths.length);
  let next = 0, done = 0;
  async function worker() {
    while (next < paths.length && !job.cancelled) {
      const index = next++;
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('Could not load ' + paths[index]));
        image.src = chapterAsset(paths[index]);
      });
      image.onload = image.onerror = null;
      if (job.cancelled) return;
      images[index] = image;
      done++;
      job.onProgress?.(done, paths.length);
    }
  }
  await Promise.all(Array.from({length: 4}, worker));
  return job.cancelled ? null : images;
}

const {Diaries,Playback,initDinner}=(()=>{

// Diary units are minutes. Every interval is closed on the left and open on the right.
// Geometry and camera time can never feed into these records.
function Diaries(){
 const names=['Mother','Father','Child'],state={
  prep:['Kitchen','Cook'],serve:['Table','Serve'],eat:['Table','Eat'],wash:['Kitchen','Wash dishes'],
  help:['Table','Help draw'],read:['Sofa','Read'],draw:['Table','Draw'],sit:['Sofa','Sit together'],
  art:['Table','Make art'],assist:['Table','Help with art']};
 const slots=(s)=>s.split(' ');
 const D=[slots('prep serve eat eat wash wash help wash'),slots('read eat eat eat read read read sit'),slots('draw eat eat eat draw draw draw sit')];
 const plan=(n)=>{const m=Array.from({length:8},(_,j)=>Math.floor(j/n)%2?'read':'assist');
    return [m,m.map(x=>x==='read'?'assist':'read'),Array(8).fill('art')]};
 const homes=[D,plan(4),plan(1)];
 const clock=(m,start=0)=>{let a=1080+start+Math.min(80,Math.max(0,Math.floor(m+.000001)));return Math.floor(a/60)+':'+String(a%60).padStart(2,'0')};
 function entry(h,k,m){let key=homes[h][k][Math.max(0,Math.min(7,Math.floor(m/10)))];return {key,place:state[key][0],act:state[key][1]}}
 function spans(h,k,by='key',end=80){
  let a=[];for(let start=0;start<end;start+=10){let stop=Math.min(end,start+10),e=entry(h,k,start);
   if(a.length&&a[a.length-1][by]===e[by])a[a.length-1].stop=stop;
   else a.push({start,stop,...e});
  }return a;
 }
 function metrics(h,k,end=80){
   const seq=spans(h,k,'key',end),r=seq.filter(q=>q.key==='read').map(q=>q.stop-q.start),c=seq.filter(q=>q.key==='assist').map(q=>q.stop-q.start);
   return {read:r.reduce((a,b)=>a+b,0),help:c.reduce((a,b)=>a+b,0),longest:Math.max(0,...r),switches:Math.max(0,seq.length-1),runs:r.length}
 }
 return {names,homes,entry,spans,metrics,clock}
}
function Playback(){
 // source rig seconds, elapsed diary minutes and presentation seconds are separate clocks
 const keys=[[0,0,0],[5,0,2.64],[6.7,10,4.23],[9.8,10,7.28],[11.3,20,7.77],[14.5,40,10.25],[18.25,40,13.99],[21,60,14.24],[23,60,16.03],[24.9,70,16.75],[28.45,70,20.12],[29.85,80,20.97],[37,80,20.97]];
 function first(s){
   let i=0;while(i<keys.length-2&&s>=keys[i+1][0])i++;
   let [x,m,r]=keys[i],[y,n,t]=keys[i+1],f=Math.max(0,Math.min(1,(s-x)/(y-x)));
   return {m:m+(n-m)*f,rig:r+(t-r)*f,moving:m===n&&m>0&&m<80&&f<1};
 }
 function seek(m){
  if(m>=80)return 29.85;
  let i=0;while(keys[i+1][1]<=m)i++;
  let [s,a]=keys[i],[t,b]=keys[i+1];return s+(m-a)/(b-a)*(t-s);
 }
 function second(s){
   const e=Math.min(16,Math.max(0,s-40)),j=Math.min(7,Math.floor(e/2)),p=e-2*j;
   const start=j?.46:0, end=j===7?2:1.54;
   let m=10*(j+Math.max(0,Math.min(1,(p-start)/(end-start))));
   const moving=p<start||p>=end&&j!==7,boundary=moving?Math.round(m/10):0;
   const u=moving?(e-2*boundary+.46)/.92:0;
   return {m,moving,boundary,u}
 }
 function seekB(m){if(m>=80)return 56;let j=Math.floor(m/10),start=j?.46:0;return 40+j*2+start+(m/10-j)*((j===7?2:1.54)-start)}
 return {first,seek,second,seekB};
}

// The unit is one pair in one ten-minute interval. Shared setting is a descriptive link only.
function pairDiary(D){
 return [[0,1],[0,2],[1,2]].map(([a,b])=>{
   const values=Array.from({length:8},(_,j)=>{
     const x=D.entry(0,a,j*10),y=D.entry(0,b,j*10);
     return x.place!==y.place?0:x.key===y.key?2:1;
   });
   return {a,b,values,shared:10*values.filter(Boolean).length,matched:10*values.filter(v=>v===2).length}
 })
}

function Volume(canvas,src,meta,create) {
 const C=canvas.getContext("2d",{alpha:false}),N=canvas.width,H=canvas.height,sc=N/1920, PI=Math.PI, {sin,cos,abs,max,min,floor,round,ceil}=Math;
 const clamp=(x,l=0,r=1)=>max(l,min(r,x)),mix=(x,y,f)=>x+f*(y-x),ease=t=>(t=clamp(t),t*t*(3-2*t)),ramp=(x,l,r)=>ease((x-l)/(r-l));
 const color=(a,alpha=1)=>'rgba('+a.join(',')+','+clamp(alpha)+')';
 const dim=1.2, imageData=C.createImageData(N,H), bytes=imageData.data, px=new Uint32Array(bytes.buffer);
 function section(im,x,y,w,h){
  let s=create(w,h);s.width=w;s.height=h;let c=s.getContext('2d',{willReadFrequently:true});
  c.drawImage(im,x,y,w,h,0,0,w,h);return {w,h,b:c.getImageData(0,0,w,h).data}
 }
 const sides=[0,1,2,3].map(n=>section(src.slit,0,n*481,n<2?1100:660,481));
 const actors=meta.rect.map(r=>r.map(([x,y,x2,y2,i,j,w,h])=>({...section(src.actors,i,j,w,h),x,y,x2,y2})));
 // The guide images have been copied to pixel buffers and can be released.
 src.slit = src.actors = null;
 function drawDinnerTile(sheet, i, x, y, width, height) {
   const w = sheet.naturalWidth / 4, h = sheet.naturalHeight / 5;
   C.drawImage(sheet, (i % 4) * w, floor(i / 4) * h, w, h, x, y, width, height);
 }
 // Two passes of a separable box filter on premultiplied color yield soft, continuous exposures.
 function diffuse(b,r){
  let w=b.w,h=b.h,arr=new Float32Array(w*h*4),tmp=new Float32Array(w*h*4);
  for(let i=0;i<arr.length;i+=4){
   let a=b.b[i+3]/255;arr[i]=b.b[i]*a;arr[i+1]=b.b[i+1]*a;arr[i+2]=b.b[i+2]*a;arr[i+3]=a
  }
  function pass(a,t,n,m,inc,stride){
   for(let j=0;j<m;j++){
    let k=j*stride;
    for(let c=0;c<4;c++){
     let value=0;
     for(let x=-r;x<n;x++){
      if(x+r<n)value+=a[k+(x+r)*inc+c];
      if(x>r)value-=a[k+(x-r-1)*inc+c];
      if(x>=0)t[k+x*inc+c]=value/(r*2+1)
     }
    }
   }
  }
  for(let i=0;i<2;i++){pass(arr,tmp,w,h,4,4*w);pass(tmp,arr,h,w,4*w,4)}
  let out=new Uint8ClampedArray(arr.length);
  for(let i=0;i<out.length;i+=4){
   let a=arr[i+3];if(a<=.002)continue;
   out[i]=arr[i]/a;out[i+1]=arr[i+1]/a;out[i+2]=arr[i+2]/a;out[i+3]=255*a;
  }
  return {...b,b:out}
 }
 for(let [j,l] of actors.entries())for(let k=0;k<3;k++)l[k].fog=diffuse(l[k],5);

 // Perspective-correct quadrilaterals. u/w, v/w and 1/w are interpolated in screen space.
 function face(P,img,alpha,lit=1,transparent=false,v0=0,v1=1,u0=0,u1=1){
  if(alpha<.003)return;
  let [A,B,D,E]=P,src=img.b,w=img.w,h=img.h;
  let det=(B.x-A.x)*(E.y-A.y)-(E.x-A.x)*(B.y-A.y);if(abs(det)<.2)return;
  let ux=(E.y-A.y)/det,uy=(A.x-E.x)/det,vx=(A.y-B.y)/det,vy=(B.x-A.x)/det;
  let iz=A.f,dz1=B.f-iz,dz2=E.f-iz,idx=ux*dz1+vx*dz2,idy=uy*dz1+vy*dz2;
  let us=u0*(w-1.01),vs=v0*(h-1.01),su=(u1-u0)*(w-1.01)*B.f,sv=(v1-v0)*(h-1.01)*E.f;
  let dx=ux*su,dy=uy*su,gx=vx*sv,gy=vy*sv;
  let lo=max(0,ceil(min(A.y,B.y,D.y,E.y)-.5)),hi=min(H,ceil(max(A.y,B.y,D.y,E.y)-.5)),stride=w*4;
  for(let y=lo;y<hi;y++){
   let yy=y+.5,ll=1e5,rr=-1e5;
   for(let j=0;j<4;j++){
    let p=P[j],q=P[(j+1)%4];if((p.y<=yy)===(q.y<=yy))continue;
    let xx=p.x+(yy-p.y)*(q.x-p.x)/(q.y-p.y);ll=min(ll,xx);rr=max(rr,xx)
   }
   let start=max(0,ceil(ll-.5)),end=min(N,ceil(rr-.5)),sx=start+.5-A.x,sy=yy-A.y;
   let z=iz+idx*sx+idy*sy,u=dx*sx+dy*sy,v=gx*sx+gy*sy,l=(y*N+start)*4;
   for(let x=start;x<end;x++,l+=4,z+=idx,u+=dx,v+=gx){
    let rz=1/z,xx=us+u*rz,vv=vs+v*rz,ix=xx|0,iy=vv|0,o=(iy*w+ix)*4,du=xx-ix,dv=vv-iy;
    let a=alpha;
    if(transparent){a*=src[o+3]/255;if(a<.002)continue}
    let aa=(1-du)*(1-dv)*a*lit,ab=du*(1-dv)*a*lit,ac=(1-du)*dv*a*lit,ad=du*dv*a*lit,inv=1-a;
    bytes[l]=bytes[l]*inv+src[o]*aa+src[o+4]*ab+src[o+stride]*ac+src[o+stride+4]*ad;
    bytes[l+1]=bytes[l+1]*inv+src[o+1]*aa+src[o+5]*ab+src[o+stride+1]*ac+src[o+stride+5]*ad;
    bytes[l+2]=bytes[l+2]*inv+src[o+2]*aa+src[o+6]*ab+src[o+stride+2]*ac+src[o+stride+6]*ad;
   }
  }
 }
 function spline(t,list){
  let j=0;while(j+2<list.length&&list[j+1][0]<t)j++;let [x,v]=list[j],[u,w]=list[j+1];return mix(v,w,ramp(t,x,u))
 }
 const D=Diaries(),P=Playback(),ink='#f9f0dc',mid='#b3bfc1',faint='#849398',bg='#080e13',rule='#354047',gold='#ebc589',leisure='#f3c677',care='#609f9a',cols=['#ffa183','#91c6f1','#f3d16d'];
 const serif='Georgia, "Times New Roman", serif',sans='"Helvetica Neue",Arial,sans-serif';
 const clock=D.clock;
 function pen(x,y,s,n=28,col=ink,font=sans,anchor='left',weight=400,limit=4000){
    C.font=weight+' '+n+'px '+font;C.textBaseline='middle';C.textAlign=anchor;C.fillStyle=col;
    if(C.measureText(s).width>limit)C.font=weight+' '+n*limit/C.measureText(s).width+'px '+font;
    C.fillText(s,x,y)
 }
 function label(x,y,s,n=20,col=mid,anchor='left',spacing=2.8){
    C.font='bold '+n+'px '+sans;C.textAlign='left';C.textBaseline='middle';C.fillStyle=col;
    const arr=Array.from(s),w=arr.map(a=>C.measureText(a).width),total=w.reduce((a,b)=>a+b)+spacing*(arr.length-1);
    if(anchor==='center')x-=total*.5;if(anchor==='right')x-=total;
    arr.forEach((a,i)=>{C.fillText(a,x,y);x+=w[i]+spacing})
 }
 function alpha(a,fn){if(a<.001)return;C.save();C.globalAlpha*=clamp(a);fn();C.restore()}
 function rect(x,y,w,h,col){if(w<=0||h<=0)return;C.fillStyle=col;C.fillRect(x,y,w,h)}
 function dot(x,y,r,col){C.beginPath();C.arc(x,y,r,0,PI*2);C.fillStyle=col;C.fill()}
 function line(list,col=rule,w=1.5,dash=[]){if(!list.length)return;C.strokeStyle=col;C.lineWidth=w;C.setLineDash(dash);C.lineJoin='round';C.lineCap='round';C.beginPath();C.moveTo(...list[0]);list.slice(1).forEach(a=>C.lineTo(...a));C.stroke();C.setLineDash([])}
 function L(x,y,x2,y2,c,w,d){line([[x,y],[x2,y2]],c,w,d)}
 function tag(x,y,k,n=32){dot(x+7,y,7.5,cols[k]);pen(x+31,y,D.names[k],n,cols[k],sans,'left',500)}
 function id(n,txt,right='SIMULATED TIME DIARIES'){
  label(88,62,n,22,gold);L(139,62,182,62,gold,2);label(203,62,txt,21,ink);
  label(1832,62,right,19,mid,'right',2.3)
 }
 function ruler(x,y,w,m,start=0,show=true){
  L(x,y,x+w,y,rule,2);
  if(show)L(x,y,x+w*m/80,y,gold,3);
  for(let i=0;i<=8;i++){
   let p=x+w*i/8;L(p,y-6,p,y+(i%2?7:12),i*10<=m&&show?gold:mid,2);
   if(i%2===0)pen(p,y+47,clock(i*10,start),26,i*10<=m?ink:mid,sans,'center')
  }
  if(show){dot(x+w*m/80,y,11,bg);dot(x+w*m/80,y,7,gold)}
 }
 // Map the retained human figures to their positions at sampled diary times.
 const atMinute=Array.from({length:81},(_,m)=>clamp(round((P.first(P.seek(m)).rig-4)*6),0,96));
 function rigIdx(m){return atMinute[clamp(round(m),0,80)]}
 function person(q,k){const row=meta.tracks[120+q*5];return [row[2*k],row[2*k+1]]}
 function figure(q,k,x,y,size,opacity=1){
    const b=actors[q][k], [u,v]=person(q,k);
    const w=size,x1=x+(b.x-u)*w,y1=y+(b.y-v)*.6*w,fw=(b.x2-b.x)*w,fh=(b.y2-b.y)*.6*w;
    if(!b.tile){const t=create(b.w,b.h);t.width=b.w;t.height=b.h;let c=t.getContext('2d'),d=c.createImageData(b.w,b.h);d.data.set(b.b);c.putImageData(d,0,0);b.tile=t}
    alpha(opacity,()=>C.drawImage(b.tile,x1,y1,fw,fh))
 }
 function first(s,o){
    const manual=o.manual, {m,rig,moving}=P.first(s),focus=o.focus??-1,ghost=o.ghost!==false;
    const flow=ramp(s,29.85,32.6),turn=manual?o.side?1:0:flow;
    const yaw=manual?(o.yaw??-.815):spline(s,[[0,.55],[5.15,-.16],[10.7,-.30],[13.3,-.185],[18.45,-.78],[21,-.85],[23.7,-.62],[29.85,-.85],[32.6,-PI/2]]);
    const pitch=manual?(o.pitch??.43):spline(s,[[0,.34],[5,.185],[12,.12],[18.4,.49],[21,.46],[23.7,.33],[29.85,.51],[32.6,PI/2]]);
    const depth=manual?2.25:spline(s,[[0,1.36],[11,1.48],[18.5,2.15],[29.85,2.32],[32.6,3.1]]);
    const spread=manual?1:ramp(s,4.2,16.8),gs=1-turn;
    const cs=cos(yaw),sn=sin(yaw),su=sin(pitch),cu=cos(pitch);
    let lens=6.9/max(.0001,gs),size=1,cx=0,cy=0;
    function pt(x,y,i){
      let z=depth*(.5-i/80),xr=x*cs+z*sn,yp=-x*sn*su+y*cu+z*cs*su,d=-x*sn*cu-y*su+z*cs*cu;
      let f=lens/(lens-d);return {x:cx+size*xr*f,y:cy+size*yp*f,f}
    }
    function uv(u,v,i){return pt(2*(u-.5),dim*(v-.5),i)}
    function photo(i,x=0,y=0,u=1,v=1){return [uv(x,y,i),uv(u,y,i),uv(u,v,i),uv(x,v,i)]}
    const corners=photo(0).concat(photo(80)),ax=corners.map(p=>p.x),ay=corners.map(p=>p.y),x1=max(...ax),x0=min(...ax),y1=max(...ay),y0=min(...ay);
    size=min(1210/(x1-x0),738/(y1-y0))*sc;
    cx=(680+380*turn)*sc-size*(x1+x0)*.5;cy=(502-65*turn)*sc-size*(y1+y0)*.5;
    const toXY=p=>[p.x/sc,p.y/sc],xy=(u,v,i)=>toXY(uv(u,v,i));
    const locs={Kitchen:282,Table:427,Sofa:572},xx=i=>288+18.75*i;
    const yy=(k,i)=>locs[D.entry(0,k,i).place]+[-15,15,0][k];
    const trailPt=(k,i)=>{
      let [u,v]=person(rigIdx(i),k),p=xy(u,v,i);
      let join=ramp(turn,0,.94);
      return [mix(p[0],xx(i),join),mix(p[1],yy(k,i),join)]
    }
    function sprite(i,k,a,lum=1.32,soft=false){
       let b=actors[rigIdx(i)][k];if(soft)b=b.fog;
       face(photo(i,b.x,b.y,b.x2,b.y2),b,clamp(a),lum,true);
    }
    function shell(a,b,amount,lum){
      if(b-a<.01||amount<=.002)return;
      let v=pitch>0?0:1,x=yaw>0?0:1;
      face([uv(x,0,a),uv(x,1,a),uv(x,1,b),uv(x,0,b)],sides[x?3:2],amount,lum*.94,false,a/80,b/80);
      face([uv(0,v,a),uv(1,v,a),uv(1,v,b),uv(0,v,b)],sides[v?1:0],amount,lum,false,a/80,b/80)
    }
    if(gs>.002){
     px.fill(0xff130e08);
     const shot=src.at(clamp(round(rig*30),0,630));
     if(m<79.999)face(photo(80),shot,.068*spread*gs,.79);
     shell(m,80,(1-.93*spread)*gs,.92);
     face(photo(m),shot,gs**.78,focus<0?1.07:.69);
     if(focus>=0&&!moving)sprite(m,focus,.61*gs,1.35);
     if(m>.1)shell(0,m,(ghost?.082:.014)*gs,.84);
     if(ghost){
       for(let i=80;i>=0;i-=2){
        let age=m-i,back=o.recent?.[i]||0;if(age<1&&back<.03)continue;
        const gain=(age>0?ramp(age,.7,6):back)*(manual?1:ramp(s,12.6,16.8));
        const key=(i%20===0||i===50||i===70);
        for(let k=0;k<3;k++){
         let active=focus<0||focus===k;
         if(!active&&i%10)continue;
         let a=(active?1:.12)*gain*gs;
         sprite(i,k,(age<0?.27:.155)*a,1.44,true);
         if(key)sprite(i,k,.55*a,1.34)
        }
       }
     }
     C.putImageData(imageData,0,0);
    }else rect(0,0,1920,1080,bg);
    const important=k=>focus<0||focus===k?1:.17;
    alpha(gs,()=>{
      let edge='#465055';let poly=(t,c,w)=>{let pts=photo(t).map(toXY);line([...pts,pts[0]],c,w)};
      alpha(.665,()=>{poly(0,edge,1.3);poly(80,edge,1.3);for(let i=0;i<4;i++)line([toXY(photo(0)[i]),toXY(photo(80)[i])],edge,1.25)});
      alpha(.32+.54*spread,()=>poly(m,'#edd8aa',1.5));
      alpha((manual?1:ramp(s,15.2,18))*ramp(abs(sn),.27,.65),()=>{
         let u=yaw<0?1:0;
         for(let i=0;i<=80;i+=20){
           let [x,y]=xy(u,1,i);
           dot(x,y,3.5,i<=m?gold:mid);
           pen(x,y+29,clock(i),22,i<=m?ink:mid,sans,'center')
         }
      });
    });
    const chart=ramp(turn,.5,1);
    alpha(chart,()=>{
      id('01','A FAMILY DINNER','SIMULATED DIARY    /    10-MINUTE INTERVALS');
      pen(88,148,'One meal, three timelines',62,ink,serif);
      label(88,228,'PLACE',18,gold);
      for(const l in locs){
        const y=locs[l];pen(88,y,l,31,mid);L(288,y,1788,y,rule,1.6)
      }
      for(let i=0;i<=8;i++)L(xx(i*10),216,xx(i*10),598,'#29333a',1,[5,7]);
      ruler(288,637,1500,m,0,manual);
      label(88,747,'ACTIVITY',18,gold);
      for(let k=0;k<3;k++)alpha(important(k),()=>{
        let y=805+75*k;
        tag(88,y,k,29);
        for(let e of D.spans(0,k)){
          let x=xx(e.start),w=xx(e.stop)-x,h=56;
          alpha(.055,()=>rect(x+2,y-h/2,w-4,h,cols[k]));
          alpha(.165,()=>rect(x+2,y-h/2,min(w-4,xx(m)-x-2),h,cols[k]));
          rect(x+2,y-h/2,3,h,cols[k]);
          pen(x+w/2,y,e.act,27,e.start<=m?ink:mid,sans,'center',400,w-18)
        }
      })
    });
    if(ghost||turn>.08)for(let k=0;k<3;k++){
      let tr=(manual?.87:ramp(s,13.4,21)*.62);
      alpha(important(k)*mix(tr,1,turn),()=>{
        let pts=[];for(let i=0;i<8;i++){
          let left=i*10;if(left>=m)break;
          for(let j=0;j<10&&left+j<m;j++)pts.push(trailPt(k,left+j));
          let stop=min(m,left+10),z=trailPt(k,stop);z[1]+=(yy(k,left)-yy(k,stop))*ramp(turn,0,.94);pts.push(z);
        }
        pts.push(trailPt(k,m));
        line(pts,bg,6*turn+1.6);line(pts,cols[k],2.45+2.1*turn);
        for(let i=0;i<=m;i+=10)dot(...trailPt(k,i),3.6+1.6*turn,cols[k]);
        if(manual||turn<.997)dot(...trailPt(k,m),6,ink)
      })
    }
    alpha(ramp(turn,.38,.98),()=>{
      for(let k=0;k<3;k++)alpha(important(k),()=>{
        let keys=[[4,16,31,52,65,77],[4,26,52,76],[4,21,46,72]][k];
        for(let i of keys){if(i>m)continue;let a=trailPt(k,i);figure(rigIdx(i),k,a[0],a[1]-5,296)}
      });
      if(manual){L(xx(m),219,xx(m),991,'#ecd6a6',1.8,[6,6]);pen(1787,150,clock(m),50,gold,serif,'right')}
    });
    alpha(1-ramp(turn,0,.39),()=>{
       id('01','A FAMILY DINNER',manual?'SIMULATED DIARY    /    10-MINUTE INTERVALS':'SIMULATED DIARY    /    18:00 – 19:20');
       let open=manual?0:ramp(s,5.62,4.36);
       alpha(open,()=>{
          label(1325,306,'ONE FAMILY   /   80 MINUTES',19,gold,'left',1.8);
          pen(1321,412,'When does',85,ink,serif);
          pen(1321,510,'dinner end?',85,ink,serif);
          L(1325,618,1427,618,gold,2);
          pen(1325,677,'Follow three people',36,mid);
          pen(1325,726,'through one meal.',36,mid)
       });
       alpha(1-open,()=>{
          pen(1330,228,clock(m),90,ink,serif);
          let hook=moving?'CHANGING PLACES':m>=80?'END OF DIARY':'AT THIS TIME';
          label(1337,319,hook,19,gold);
          for(let k=0;k<3;k++){
             let e=D.entry(0,k,m),y=413+k*158;
             L(1337,y-44,1827,y-44,rule);
             alpha(important(k),()=>{
               tag(1338,y,k,30);
               let a=({prep:'Cooking',read:'Reading',serve:'Serving dinner',eat:'Eating',wash:'Washing dishes',help:'Helping with art',draw:'Drawing',sit:'Sitting together'})[e.key];
               if(moving){let old=D.entry(0,k,m-1);if(old.place!==e.place)a='To the '+e.place.toLowerCase();else if(k===0&&m===10)a='Serving dinner'}
               pen(1337,y+60,a,41,ink,serif,'left',400,471);
             })
          }
       });
       ruler(116,947,1688,m);
    });
    return {m,part:0,turn,moving};
 }
 function key(x,y,fill,s){
    rect(x,y-8,31,16,fill);pen(x+46,y,s,25,ink)
 }
 function swatch(h,k,x,y,w,t,m,focus=-1,play=true){
    const hot=focus===-1||focus===k;
    const f=D.spans(h,k);
    alpha(hot?1:.275,()=>{
      pen(x-20,y+t/2,D.names[k],26,cols[k],sans,'right',500);
      for(let part of f){
        let a=x+w*part.start/80,ww=w*(part.stop-part.start)/80,colour=part.key==='read'?leisure:care;
        rect(a+1.5,y,ww-3,t,'#1c282f');
        if(play)alpha(.16,()=>rect(a+1.5,y,ww-3,t,colour));
        rect(a+1.5,y,Math.max(0,Math.min(ww-3,w*(m-part.start)/80-1.5)),t,colour);
        if(!play&&t>34&&ww>72)pen(a+ww/2,y+t/2,(part.stop-part.start)+'',24,'#0c2227',sans,'center',600,ww-7);
      }
      if(play){L(x+w*m/80,y-6,x+w*m/80,y+t+6,ink,2.4);dot(x+w*m/80,y+t/2,4.2,ink)}
    })
 }
 function second(s,o){
   let ev=P.second(s),{m,moving,boundary,u}=ev;
   let combo=o.summary?1:o.manual?0:ramp(s,56.3,58.1);
   const intro= !o.manual?ramp(s,37,38.6):1;
   const show=1-combo;
   id('01','TWO HOUSEHOLDS','SIMULATED DIARIES    /    19:20 – 20:40');
   alpha(1-combo,()=>{
    pen(86,151,'Who has time to read?',64,ink,serif);
    key(955,151,leisure,'Reading');key(1182,151,care,'Helping with art');
    pen(1831,151,clock(m,80),56,gold,serif,'right');
   });
   alpha(combo,()=>{
    pen(86,153,'The same 40 minutes of reading',62,ink,serif);
    key(1271,151,leisure,'Reading');key(1480,151,care,'Helping with art');
    pen(89,229,'Each parent also spends 40 minutes helping the child.',33,mid)
   });
   alpha(intro,()=>{
    const top=mix(251,348,combo);L(90,top-47,1830,top-47,rule);L(960,top-47,960,990,rule);
    for(let h of [1,2]){
     const x=h===1?89:1000,w=831;
     label(x,top,'HOME  '+(h===1?'A':'B'),22,gold);
     pen(x+w,top,h===1?'One handover':'A handover every 10 min',31,ink,sans,'right');
     const next=D.entry(h,0,m).key==='read',sw=moving&&D.entry(h,0,m-1).key!==D.entry(h,0,m).key;
     const sample=sw?round(48+48*(next?u:1-u)):(next?96:0)+Math.floor(48*((s*.575+(h===2?.41:0))%1));
     let y=mix(287,266,combo);
     alpha(show,()=>{
       let j=sample%20,b=src.post[Math.floor(sample/20)];
       drawDinnerTile(b, j, x, y, w, 487.2);
       alpha(.3,()=>{L(x,y,x+w,y,mid,1);L(x,y+487.2,x+w,y+487.2,mid,1)});
     });
     let ty=mix(808,441,combo),th=mix(34,58,combo),gap=mix(55,87,combo);
     for(let k=0;k<2;k++)swatch(h,k,x+130,ty+gap*k,w-130,th,m,o.focus??-1,combo<.74);
     let below=ty+gap+th;
     for(let j=0;j<=8;j++){
       let xt=x+130+(w-130)*j/8;L(xt,below+9,xt,below+15,mid,1.5);
       if(j%2===0)pen(xt,below+37,clock(10*j,80),21,mid,sans,j===0?'left':j===8?'right':'center')
     }
     alpha(combo,()=>{
       let metric=D.metrics(h,0);
       L(x,682,x+w,682,rule);
       label(x,733,'LONGEST STRETCH OF READING',20,mid);
       pen(x-4,831,metric.longest+' min',112,leisure,serif);
       let swc=metric.switches;
       pen(x,946,swc+(swc===1?' activity change':' activity changes')+' per parent',32,ink);
     })
    }
    alpha(show,()=>{
       pen(960,1010,'Each parent spends 40 minutes reading and 40 minutes helping.',29,ink,sans,'center')
    })
    alpha(combo,()=>{
       pen(89,1028,'Bars show minutes in each activity. Each stretch is measured within this 80-minute window.',23,mid)
    });
   });
   return {m,part:1,moving,combo}
 }
 function end(s){
   const f=ramp(s,65.8,67.65);
   id('01','A RESEARCH QUESTION','SIMULATED TIME DIARIES');
   let z=mix(0,1,ramp(s,65.7,71.99));
   let j=round(30*z),b=src.post[floor(j/20)];
   C.save();
   C.beginPath();C.rect(1020,0,900,1080);C.clip();
   drawDinnerTile(b, j, 848-42*z, 160, 1252+58*z, 734+34*z);
   let g=C.createLinearGradient(1020,0,1920,0);g.addColorStop(0,bg);g.addColorStop(.46,'rgba(8,14,19,.10)');g.addColorStop(1,'rgba(8,14,19,.04)');rect(1020,0,900,1080,g);
   g=C.createLinearGradient(0,160,0,938);g.addColorStop(0,bg);g.addColorStop(.15,'rgba(8,14,19,0)');g.addColorStop(.70,'rgba(8,14,19,0)');g.addColorStop(1,bg);rect(1020,150,900,800,g);C.restore();
   alpha(f,()=>{
     pen(90,354,'Whose time',120,ink,serif);pen(90,502,'is their own?',120,ink,serif);
     L(96,625,242,625,gold,3);
     pen(96,718,'Who decides when to switch tasks?',42,mid,sans,'left',400,947);
   })
   alpha(ramp(s,67.85,69.05),()=>{
     label(94,975,'HOUSEHOLD TIME USE',20,gold);
     L(448,974,502,974,rule,2);
     pen(530,974,'Care, leisure and control over time',26,mid)
   });
   return {m:80,part:2}
 }
 function together(s){
   const {m,moving}=P.first(s),pairs=pairDiary(D),j=Math.min(7,Math.floor(m/10));
   const pts=[[227,684],[738,684],[484,335]],pal=['#2b3b45','#7dd2c3','#f5c67e'];
   id('01','SHARED SETTINGS','SIMULATED DIARY    /    10-MINUTE INTERVALS');
   pen(88,154,'Who shares a place?',62,ink,serif);pen(1825,154,clock(m),59,gold,serif,'right');
   L(88,216,1832,216,rule);L(934,255,934,928,rule);

   for(const p of pairs){
     let v=p.values[j];if(v===0)continue;
     let x=pts[p.a],y=pts[p.b];
     if(p.b===2){
       C.save();C.setLineDash(v===1?[14,10]:[]);C.lineWidth=6;C.lineCap='round';C.strokeStyle=pal[v];
       C.beginPath();C.moveTo(...x);C.quadraticCurveTo(x[0],335,...y);C.stroke();C.restore()
     }else line([x,y],pal[v],6,v===1?[14,10]:[]);
   }
   for(let k=0;k<3;k++){
      let [x,y]=pts[k];let e=D.entry(0,k,m);
      dot(x,y,85,bg);dot(x,y,77,cols[k]);dot(x,y,74,'#12212b');
      C.save();C.beginPath();C.arc(x,y,73,0,PI*2);C.clip();figure(rigIdx(m),k,x,y-4,585);C.restore();
      let a=e.place+'   /   '+e.act;
      if(k===2){rect(x-95,y+87,190,48,bg);rect(x-166,y+135,332,41,bg)}
      pen(x,y+113,D.names[k],35,cols[k],serif,'center');pen(x,y+156,a,25,ink,sans,'center',400,316)
   }
   let x=1014,w=767;
   label(x,282,'TIME IN THE SAME PLACE',20,gold);
   for(const [i,p] of pairs.entries()){
      const y=388+i*166;
      pen(x,y-37,D.names[p.a]+' and '+D.names[p.b].toLowerCase(),32,ink);
      pen(x+w,y-37,p.shared+' min',31,ink,serif,'right');
      for(let t=0;t<8;t++){
        const v=p.values[t],l=x+w*t/8;
        rect(l+1,y,w/8-3,54,pal[v]);
        if(v===1)for(let u=0;u<5;u++)L(l+9+u*16,y+42,l+21+u*16,y+12,'#326e69',3)
      }
   }
   let cur=x+w*m/80;
   for(let y of [388,554,720]){L(cur,y-7,cur,y+61,bg,6);L(cur,y-7,cur,y+61,ink,3);dot(cur,y-7,4,ink)}
   ruler(x,808,w,m);
   L(1015,910,1064,910,pal[2],5);pen(1081,910,'Same activity',25,ink);
   L(1365,910,1414,910,pal[1],5,[12,8]);pen(1432,910,'Different activities',25,ink);
   let n=pairs.filter(p=>p.values[j]!==0).length;
   pen(485,913,n===0?'All three in different places':n===1?'One pair together':'All three together',31,gold,serif,'center');
   L(88,959,1832,959,rule);
   pen(88,1011,'Links show a shared setting in the diary. Being in the same place does not establish interaction.',28,mid,sans,'left',400,1700);
   return {m,part:0,moving:false,links:n}
 }

 function render(s,o={}){
    C.setTransform(sc,0,0,sc,0,0);C.globalAlpha=1;
    rect(0,0,1920,1080,bg);let report;
    if(o.together)return together(s);
    if(s<36.95||o.manual&&o.part===0)report=first(s,o);
    else if(s<65.7||o.manual&&o.part===1)report=second(s,o);
    else report=end(s);
    if(!o.manual){
      let cut=max(ramp(s,36.28,36.95)*ramp(s,37.64,36.95),ramp(s,65.04,65.7)*ramp(s,66.36,65.7));
      alpha(cut,()=>rect(0,0,1920,1080,bg))
    }
    return report;
 }
 return {render,diary:D,playback:P}
}

const meta={"tracks":[[0.146297,0.477187,0.851637,0.489564,0.500006,0.469497],
  [0.146319,0.477208,0.85169,0.489623,0.500129,0.469754],
  [0.146342,0.47723,0.851744,0.489692,0.50025,0.470014],
  [0.146365,0.477253,0.851797,0.489772,0.500368,0.470271],
  [0.146388,0.477279,0.851849,0.489862,0.50048,0.470521],
  [0.146411,0.477307,0.851901,0.489962,0.500586,0.47076],
  [0.146433,0.477337,0.851953,0.490072,0.500683,0.470983],
  [0.146455,0.477371,0.852003,0.490191,0.500772,0.471187],
  [0.146477,0.477408,0.852052,0.490319,0.500851,0.471367],
  [0.146498,0.477447,0.8521,0.490455,0.500918,0.471521],
  [0.146519,0.47749,0.852147,0.490598,0.500974,0.471646],
  [0.146538,0.477536,0.852192,0.490748,0.501017,0.47174],
  [0.146557,0.477585,0.852235,0.490902,0.501047,0.471802],
  [0.146575,0.477636,0.852277,0.491061,0.501065,0.471831],
  [0.146592,0.47769,0.852317,0.491222,0.501069,0.471827],
  [0.146607,0.477745,0.852355,0.491384,0.501059,0.47179],
  [0.146622,0.477802,0.852391,0.491546,0.501036,0.471721],
  [0.146634,0.477859,0.852424,0.491707,0.501001,0.471622],
  [0.146645,0.477917,0.852456,0.491864,0.500953,0.471495],
  [0.146655,0.477974,0.852485,0.492018,0.500892,0.471342],
  [0.146662,0.47803,0.852512,0.492165,0.500821,0.471167],
  [0.146668,0.478084,0.852537,0.492305,0.500739,0.470972],
  [0.146672,0.478136,0.852559,0.492437,0.500648,0.470762],
  [0.146673,0.478184,0.852579,0.492558,0.500549,0.47054],
  [0.146673,0.478228,0.852596,0.492668,0.500442,0.470311],
  [0.14667,0.478267,0.852611,0.492767,0.500329,0.470078],
  [0.146666,0.4783,0.852623,0.492851,0.500212,0.469845],
  [0.146659,0.478326,0.852633,0.492922,0.500092,0.469617],
  [0.146649,0.478346,0.852641,0.492978,0.499971,0.469396],
  [0.146638,0.478358,0.852645,0.493018,0.499849,0.469188],
  [0.146624,0.478361,0.852648,0.493043,0.499729,0.468995],
  [0.146608,0.478355,0.852648,0.493051,0.499613,0.46882],
  [0.146589,0.47834,0.852645,0.493042,0.499501,0.468666],
  [0.146569,0.478315,0.85264,0.493017,0.499395,0.468536],
  [0.146546,0.478279,0.852633,0.492976,0.499296,0.46843],
  [0.146522,0.478234,0.852623,0.492918,0.499207,0.468352],
  [0.146495,0.478178,0.852611,0.492845,0.499128,0.468302],
  [0.146467,0.478112,0.852596,0.492757,0.49906,0.46828],
  [0.146437,0.478035,0.852579,0.492655,0.499004,0.468288],
  [0.146405,0.477948,0.852559,0.492539,0.498961,0.468324],
  [0.146373,0.477852,0.852537,0.492412,0.498931,0.468388],
  [0.146339,0.477746,0.852513,0.492273,0.498915,0.468479],
  [0.146304,0.477632,0.852486,0.492124,0.498914,0.468596],
  [0.146268,0.47751,0.852457,0.491966,0.498927,0.468735],
  [0.146232,0.477382,0.852426,0.491801,0.498954,0.468896],
  [0.146196,0.477247,0.852393,0.491631,0.498994,0.469074],
  [0.146159,0.477107,0.852357,0.491456,0.499048,0.469268],
  [0.146123,0.476964,0.85232,0.491278,0.499114,0.469472],
  [0.146087,0.476818,0.852281,0.491099,0.499192,0.469684],
  [0.146053,0.476672,0.852239,0.49092,0.49928,0.469899],
  [0.146019,0.476525,0.852197,0.490743,0.499377,0.470114],
  [0.145987,0.47638,0.852152,0.49057,0.499482,0.470325],
  [0.145956,0.476239,0.852106,0.4904,0.499594,0.470527],
  [0.145928,0.476102,0.852058,0.490237,0.49971,0.470717],
  [0.145901,0.475971,0.852009,0.49008,0.499831,0.470892],
  [0.145877,0.475848,0.85196,0.489932,0.499953,0.471048],
  [0.145856,0.475734,0.851909,0.489792,0.500075,0.471182],
  [0.145838,0.475631,0.851857,0.489663,0.500196,0.471293],
  [0.145823,0.475539,0.851804,0.489544,0.500315,0.471378],
  [0.145811,0.47546,0.851752,0.489436,0.500429,0.471436],
  [0.145803,0.475395,0.851698,0.48934,0.500537,0.471466],
  [0.145798,0.475345,0.851645,0.489255,0.500639,0.471468],
  [0.145798,0.47531,0.851591,0.489182,0.500732,0.471442],
  [0.145801,0.475292,0.851538,0.489121,0.500816,0.47139],
  [0.145808,0.475291,0.851485,0.489072,0.500889,0.471311],
  [0.145818,0.475307,0.851433,0.489033,0.500951,0.471209],
  [0.145833,0.47534,0.851381,0.489005,0.501001,0.471086],
  [0.145851,0.475391,0.85133,0.488988,0.501039,0.470943],
  [0.145873,0.475458,0.85128,0.488979,0.501063,0.470783],
  [0.145899,0.475543,0.851231,0.488979,0.501074,0.470611],
  [0.145928,0.475643,0.851184,0.488986,0.501071,0.470429],
  [0.145959,0.475758,0.851137,0.488999,0.501055,0.47024],
  [0.145994,0.475888,0.851092,0.489018,0.501025,0.470049],
  [0.146032,0.476031,0.851049,0.489041,0.500982,0.469858],
  [0.146071,0.476185,0.851007,0.489067,0.500927,0.469671],
  [0.146113,0.47635,0.850967,0.489095,0.50086,0.469491],
  [0.146156,0.476524,0.850929,0.489123,0.500782,0.469321],
  [0.1462,0.476706,0.850893,0.489151,0.500694,0.469165],
  [0.146246,0.476893,0.850859,0.489178,0.500597,0.469024],
  [0.146292,0.477083,0.850827,0.489202,0.500492,0.468902],
  [0.146338,0.477276,0.850797,0.489223,0.500381,0.468799],
  [0.146383,0.477468,0.850769,0.489239,0.500265,0.468719],
  [0.146429,0.477659,0.850744,0.489251,0.500145,0.468661],
  [0.146473,0.477846,0.85072,0.489257,0.500024,0.468628],
  [0.146516,0.478027,0.850699,0.489257,0.499902,0.468619],
  [0.146557,0.478202,0.850681,0.489251,0.499781,0.468635],
  [0.146596,0.478367,0.850664,0.489239,0.499663,0.468675],
  [0.146633,0.478522,0.850651,0.489221,0.499549,0.468739],
  [0.146667,0.478665,0.850639,0.489196,0.49944,0.468826],
  [0.146698,0.478794,0.85063,0.489165,0.499339,0.468933],
  [0.146726,0.478909,0.850624,0.489129,0.499247,0.46906],
  [0.146751,0.479009,0.85062,0.489088,0.499164,0.469204],
  [0.146772,0.479091,0.850618,0.489043,0.499092,0.469361],
  [0.14679,0.479157,0.850619,0.488994,0.499032,0.46953],
  [0.146803,0.479205,0.850623,0.488942,0.498984,0.469707],
  [0.146813,0.479234,0.850629,0.488889,0.49895,0.469889],
  [0.146819,0.479245,0.850638,0.488836,0.498929,0.470071],
  [0.146821,0.479238,0.85065,0.488783,0.498922,0.470251],
  [0.146818,0.479213,0.850664,0.488733,0.498929,0.470424],
  [0.146812,0.47917,0.850681,0.488685,0.49895,0.470588],
  [0.146802,0.479109,0.8507,0.488642,0.498985,0.470738],
  [0.146788,0.479032,0.850722,0.488604,0.499032,0.470873],
  [0.146771,0.47894,0.850746,0.488573,0.499092,0.47099],
  [0.14675,0.478832,0.850773,0.48855,0.499164,0.471085],
  [0.146725,0.478712,0.850802,0.488536,0.499246,0.471157],
  [0.146698,0.478579,0.850834,0.488532,0.499339,0.471206],
  [0.146668,0.478436,0.850867,0.488538,0.499439,0.47123],
  [0.146635,0.478283,0.850903,0.488556,0.499547,0.471228],
  [0.1466,0.478123,0.850942,0.488586,0.49966,0.471201],
  [0.146563,0.477957,0.850982,0.488629,0.499778,0.47115],
  [0.146524,0.477786,0.851024,0.488685,0.499899,0.471076],
  [0.146484,0.477613,0.851067,0.488755,0.500021,0.47098],
  [0.146443,0.47744,0.851113,0.488837,0.500143,0.470865],
  [0.146402,0.477267,0.851159,0.488933,0.500263,0.470734],
  [0.14636,0.477097,0.851208,0.489042,0.50038,0.470588],
  [0.146318,0.476931,0.851257,0.489163,0.500492,0.470431],
  [0.146276,0.476771,0.851307,0.489296,0.500597,0.470266],
  [0.146236,0.476619,0.851358,0.48944,0.500695,0.470097],
  [0.146196,0.476475,0.85141,0.489595,0.500784,0.469926],
  [0.146158,0.476341,0.851463,0.489758,0.500863,0.469757],
  [0.146121,0.476218,0.851515,0.48993,0.500931,0.469593],
  [0.146086,0.476106,0.851568,0.490108,0.500987,0.469437],
  [0.146053,0.476008,0.851622,0.490292,0.50103,0.469291],
  [0.146023,0.475923,0.851675,0.49048,0.501061,0.469159],
  [0.145995,0.475851,0.851727,0.490671,0.501077,0.469042],
  [0.14597,0.475794,0.851777,0.490871,0.50108,0.468942],
  [0.145948,0.475751,0.85182,0.49108,0.501069,0.468862],
  [0.145929,0.475722,0.851856,0.491291,0.501045,0.468802],
  [0.145913,0.475707,0.851882,0.491494,0.501007,0.468763],
  [0.145899,0.475706,0.851898,0.491674,0.500956,0.468745],
  [0.145889,0.475717,0.851904,0.491829,0.500894,0.46875],
  [0.145882,0.475741,0.8519,0.491957,0.50082,0.468778],
  [0.145878,0.475777,0.851885,0.492056,0.500735,0.468827],
  [0.145877,0.475823,0.851862,0.492128,0.500641,0.468897],
  [0.145879,0.475879,0.85183,0.492172,0.50054,0.468988],
  [0.145883,0.475944,0.851791,0.492192,0.500431,0.469098],
  [0.14589,0.476016,0.851747,0.49219,0.500317,0.469224],
  [0.1459,0.476095,0.851698,0.492166,0.500199,0.469366],
  [0.145912,0.476179,0.851648,0.492122,0.500078,0.469521],
  [0.145926,0.476267,0.8516,0.492061,0.499956,0.469686],
  [0.145942,0.476358,0.851557,0.491986,0.499835,0.469858],
  [0.145959,0.47645,0.851522,0.491901,0.499717,0.470034],
  [0.145967,0.476571,0.851498,0.491812,0.499602,0.470211],
  [0.145956,0.476907,0.851486,0.491725,0.499492,0.470385],
  [0.146021,0.477452,0.851485,0.491645,0.499388,0.470553],
  [0.146421,0.478045,0.851485,0.491569,0.499293,0.470712],
  [0.147157,0.478595,0.851485,0.491497,0.499206,0.470858],
  [0.148176,0.479018,0.851485,0.491429,0.49913,0.470988],
  [0.149395,0.479239,0.847058,0.493541,0.499065,0.4711],
  [0.150705,0.479211,0.842883,0.496143,0.499012,0.47119],
  [0.151982,0.47893,0.838903,0.498476,0.498972,0.471257],
  [0.153109,0.478438,0.834825,0.500218,0.498944,0.471299],
  [0.154007,0.477817,0.830329,0.501605,0.49893,0.471315],
  [0.154647,0.477175,0.825442,0.503131,0.49893,0.471304],
  [0.155066,0.476619,0.820406,0.505049,0.498944,0.471266],
  [0.155356,0.476234,0.81526,0.507064,0.498971,0.471203],
  [0.155633,0.476035,0.810037,0.508771,0.499011,0.471114],
  [0.158096,0.477035,0.80476,0.50981,0.499065,0.471001],
  [0.163887,0.480004,0.799438,0.510002,0.49913,0.470868],
  [0.169758,0.482769,0.794097,0.509429,0.499207,0.470715],
  [0.175662,0.484896,0.788777,0.508422,0.499294,0.470547],
  [0.181495,0.486345,0.783508,0.507475,0.49939,0.470366],
  [0.18716,0.48753,0.778312,0.50709,0.499495,0.470177],
  [0.192583,0.489103,0.773192,0.507614,0.499606,0.469983],
  [0.197739,0.491385,0.768138,0.509126,0.499723,0.469787],
  [0.202739,0.494177,0.763126,0.511413,0.499843,0.469594],
  [0.207596,0.497372,0.758127,0.51404,0.499966,0.469407],
  [0.212325,0.500792,0.753103,0.516493,0.500089,0.469231],
  [0.216946,0.504213,0.74802,0.518339,0.500211,0.469068],
  [0.221483,0.50741,0.742848,0.519364,0.50033,0.468921],
  [0.225962,0.510202,0.737568,0.519623,0.500445,0.468793],
  [0.230405,0.512481,0.732169,0.519401,0.500554,0.468686],
  [0.234834,0.514232,0.726655,0.519098,0.500656,0.468603],
  [0.239267,0.515532,0.721038,0.519069,0.500749,0.468544],
  [0.243714,0.516525,0.715338,0.519492,0.500833,0.46851],
  [0.24818,0.517394,0.709578,0.520303,0.500905,0.468502],
  [0.252664,0.518314,0.703781,0.521215,0.500966,0.46852],
  [0.257158,0.519413,0.697966,0.521825,0.501015,0.468563],
  [0.261649,0.520749,0.692145,0.521771,0.50105,0.468631],
  [0.266122,0.52229,0.68632,0.52087,0.501072,0.468723],
  [0.270557,0.523924,0.680486,0.519205,0.50108,0.468837],
  [0.274937,0.525483,0.674631,0.517113,0.501074,0.468971],
  [0.279244,0.52678,0.668741,0.515093,0.501055,0.469124],
  [0.283466,0.527652,0.662797,0.513646,0.501023,0.469292],
  [0.287592,0.527995,0.656787,0.513115,0.500977,0.469474],
  [0.291619,0.527794,0.650679,0.513823,0.500919,0.469666],
  [0.295546,0.527131,0.644481,0.515038,0.50085,0.469865],
  [0.29938,0.526171,0.638245,0.515477,0.50077,0.470068],
  [0.303129,0.525136,0.631999,0.514823,0.50068,0.470272],
  [0.306806,0.524263,0.625743,0.513911,0.500582,0.470473],
  [0.310422,0.523759,0.625748,0.513986,0.500477,0.470667],
  [0.313992,0.523763,0.625806,0.514398,0.500366,0.470852],
  [0.317525,0.524314,0.625923,0.515182,0.50025,0.471023],
  [0.321028,0.525352,0.626092,0.516294,0.500131,0.471177],
  [0.324507,0.52672,0.626305,0.517687,0.500011,0.471312],
  [0.327958,0.528202,0.626556,0.519318,0.49989,0.471425],
  [0.331378,0.52956,0.626838,0.521142,0.499771,0.471513],
  [0.334757,0.530577,0.627144,0.523112,0.499655,0.471574],
  [0.338083,0.5311,0.627468,0.525186,0.499543,0.471607],
  [0.341351,0.531064,0.627802,0.527318,0.499437,0.471611],
  [0.344553,0.530502,0.628139,0.529464,0.499337,0.471584],
  [0.347685,0.529527,0.628473,0.53158,0.499246,0.471528],
  [0.350743,0.528312,0.628796,0.533622,0.499164,0.471443],
  [0.353726,0.52704,0.629102,0.535546,0.499093,0.471329],
  [0.356653,0.525868,0.629355,0.537305,0.499033,0.471198],
  [0.359551,0.524892,0.629507,0.538854,0.498985,0.471062],
  [0.362403,0.523882,0.629557,0.54015,0.498951,0.470922],
  [0.365212,0.522581,0.629504,0.54115,0.49893,0.470781],
  [0.368001,0.52086,0.629346,0.541812,0.498923,0.470639],
  [0.37102,0.518745,0.629081,0.542093,0.49893,0.4705],
  [0.374673,0.516531,0.628723,0.542033,0.498951,0.470366],
  [0.378801,0.514657,0.628323,0.541946,0.498985,0.470238],
  [0.381993,0.51411,0.627894,0.541868,0.499034,0.470121],
  [0.384103,0.514534,0.627441,0.541803,0.499094,0.470015],
  [0.386187,0.515095,0.626971,0.541751,0.499167,0.469925],
  [0.388066,0.515717,0.62649,0.541715,0.499251,0.469853],
  [0.389609,0.516296,0.626004,0.541694,0.499344,0.4698],
  [0.390706,0.516725,0.625519,0.54169,0.499447,0.469768],
  [0.391257,0.516909,0.625042,0.541702,0.499556,0.469759],
  [0.391417,0.516979,0.624578,0.54173,0.499671,0.469775],
  [0.391494,0.517395,0.624134,0.541772,0.499791,0.469815],
  [0.391492,0.518151,0.623715,0.541828,0.499912,0.469879],
  [0.391418,0.519208,0.623327,0.541896,0.500035,0.469967],
  [0.391278,0.520525,0.622977,0.541973,0.500157,0.470079],
  [0.391078,0.522062,0.622668,0.542056,0.500277,0.470212],
  [0.390825,0.523778,0.622408,0.542145,0.500392,0.470363],
  [0.390399,0.525565,0.6222,0.542235,0.500503,0.470531],
  [0.389483,0.527219,0.622049,0.542324,0.500606,0.470713],
  [0.38814,0.528756,0.621963,0.542409,0.500701,0.470903],
  [0.386452,0.530213,0.621943,0.542489,0.500787,0.471098],
  [0.384539,0.531637,0.621953,0.542568,0.500863,0.471305],
  [0.38253,0.53306,0.621964,0.542652,0.500927,0.471531],
  [0.380555,0.534486,0.621975,0.542739,0.500979,0.471769],
  [0.378742,0.535896,0.621986,0.542829,0.501018,0.472017],
  [0.377212,0.537244,0.621998,0.542919,0.501044,0.472271],
  [0.376107,0.538478,0.622009,0.543009,0.501057,0.472526],
  [0.375565,0.53954,0.622021,0.543098,0.501057,0.472777],
  [0.375437,0.540351,0.622032,0.543184,0.501043,0.473021],
  [0.375368,0.540817,0.622042,0.543266,0.501017,0.473253],
  [0.375352,0.54095,0.622052,0.543343,0.500977,0.473469],
  [0.375345,0.541036,0.622061,0.543414,0.500926,0.473666],
  [0.375338,0.541125,0.622069,0.543478,0.500863,0.47384],
  [0.37533,0.541215,0.622076,0.543535,0.500789,0.473987],
  [0.375322,0.541306,0.622082,0.543582,0.500706,0.474107],
  [0.375315,0.541396,0.622087,0.54362,0.500614,0.474195],
  [0.375307,0.541484,0.62209,0.543649,0.500515,0.47425],
  [0.3753,0.541569,0.622093,0.543667,0.500409,0.474272],
  [0.375293,0.541649,0.622094,0.543675,0.500298,0.47426],
  [0.375287,0.541724,0.622093,0.543672,0.500182,0.474213],
  [0.375281,0.541793,0.622092,0.543659,0.500065,0.474133],
  [0.375276,0.541854,0.622089,0.543636,0.499946,0.474019],
  [0.375271,0.541906,0.622085,0.543602,0.499828,0.473875],
  [0.375267,0.54195,0.622079,0.543559,0.499711,0.473703],
  [0.375264,0.541985,0.622072,0.543507,0.499598,0.473504],
  [0.375262,0.542009,0.622065,0.543447,0.499489,0.473283],
  [0.375261,0.542023,0.622056,0.543379,0.499386,0.473043],
  [0.375261,0.542026,0.622047,0.543304,0.499291,0.472788],
  [0.375262,0.542019,0.622037,0.543225,0.499204,0.472523],
  [0.375263,0.542001,0.622026,0.54314,0.499127,0.472251],
  [0.375265,0.541973,0.622015,0.543053,0.499061,0.471978],
  [0.375269,0.541935,0.622004,0.542963,0.499008,0.471709],
  [0.375273,0.541888,0.621992,0.542873,0.498967,0.471447],
  [0.375277,0.541832,0.621981,0.542783,0.498939,0.471199],
  [0.375283,0.541768,0.621969,0.542694,0.498925,0.470967],
  [0.375289,0.541697,0.621959,0.542608,0.498926,0.470757],
  [0.375295,0.54162,0.621948,0.542527,0.498941,0.470571],
  [0.375302,0.541538,0.621938,0.54245,0.498969,0.470413],
  [0.37531,0.541452,0.621929,0.542379,0.499012,0.470286],
  [0.375317,0.541363,0.621921,0.542316,0.499067,0.470192],
  [0.375325,0.541272,0.621914,0.54226,0.499135,0.470132],
  [0.375333,0.541182,0.621908,0.542213,0.499214,0.470109],
  [0.37534,0.541092,0.621904,0.542176,0.499304,0.470122],
  [0.375348,0.541004,0.6219,0.542148,0.499403,0.470171],
  [0.375355,0.540919,0.621898,0.54213,0.499509,0.470256],
  [0.375362,0.540839,0.621897,0.542123,0.499622,0.470375],
  [0.375368,0.540765,0.621897,0.542127,0.49974,0.470526],
  [0.375374,0.540697,0.621899,0.542141,0.49986,0.470707],
  [0.375379,0.540636,0.621902,0.542165,0.499982,0.470916],
  [0.375384,0.540584,0.621907,0.542199,0.500104,0.471147],
  [0.375387,0.540541,0.621912,0.542243,0.500223,0.471398],
  [0.37539,0.540507,0.621919,0.542296,0.50034,0.471664],
  [0.375392,0.540484,0.621927,0.542357,0.500451,0.471941],
  [0.375393,0.540471,0.621935,0.542425,0.500556,0.472224],
  [0.375393,0.540468,0.621945,0.5425,0.500653,0.472508],
  [0.375393,0.540476,0.621955,0.54258,0.500742,0.472789],
  [0.375391,0.540495,0.621966,0.542664,0.500821,0.47306],
  [0.375389,0.540523,0.621977,0.542752,0.500889,0.473319],
  [0.375385,0.540562,0.621988,0.542842,0.500946,0.473559],
  [0.375381,0.54061,0.622,0.542932,0.50099,0.473778],
  [0.375381,0.540639,0.622011,0.543022,0.501022,0.473971],
  [0.375546,0.540421,0.622022,0.543111,0.501041,0.474135],
  [0.376112,0.53996,0.622033,0.543196,0.501048,0.474267],
  [0.377037,0.539295,0.622043,0.543278,0.501041,0.474365],
  [0.378269,0.53847,0.622053,0.543354,0.501021,0.474427],
  [0.379754,0.537532,0.622062,0.543424,0.500989,0.474452],
  [0.381434,0.536522,0.62207,0.543487,0.500945,0.47444],
  [0.383252,0.53548,0.622077,0.543542,0.500889,0.474391],
  [0.385152,0.534434,0.622083,0.543588,0.500821,0.474306],
  [0.387081,0.533408,0.622087,0.543625,0.500744,0.474185],
  [0.388988,0.532414,0.622091,0.543652,0.500657,0.474032],
  [0.390832,0.531462,0.622093,0.543669,0.500561,0.473849],
  [0.392577,0.530553,0.622094,0.543675,0.500458,0.473638],
  [0.394193,0.529688,0.622093,0.543671,0.500349,0.473403],
  [0.395658,0.528867,0.622091,0.543656,0.500235,0.473149],
  [0.396954,0.528092,0.622088,0.543631,0.500117,0.47288],
  [0.398069,0.527366,0.622084,0.543596,0.499997,0.4726],
  [0.398989,0.526692,0.622078,0.543552,0.499877,0.472314],
  [0.399704,0.52608,0.622071,0.543499,0.499758,0.472028],
  [0.400201,0.525538,0.622064,0.543437,0.499641,0.471745],
  [0.400463,0.525076,0.622051,0.543346,0.499528,0.471471],
  [0.400494,0.524727,0.622064,0.542871,0.499421,0.471186],
  [0.400417,0.524594,0.622158,0.541928,0.49932,0.470876],
  [0.400287,0.524449,0.622323,0.54058,0.499228,0.47055],
  [0.400118,0.524256,0.622551,0.538889,0.499146,0.470218],
  [0.399915,0.524022,0.622825,0.536983,0.499074,0.46989],
  [0.399686,0.523756,0.623137,0.535017,0.499014,0.469574],
  [0.399438,0.523466,0.623498,0.532981,0.498967,0.469279],
  [0.399176,0.523158,0.623915,0.530859,0.498934,0.469011],
  [0.398909,0.522842,0.624382,0.528638,0.498914,0.468778],
  [0.398644,0.522525,0.624871,0.526322,0.498909,0.468585],
  [0.39839,0.522216,0.625335,0.523936,0.498918,0.468438],
  [0.398156,0.521922,0.62572,0.521533,0.498942,0.468342],
  [0.397951,0.521652,0.625978,0.519198,0.498979,0.468301],
  [0.397785,0.521414,0.626084,0.517044,0.499031,0.468318],
  [0.397592,0.521157,0.62605,0.515194,0.499095,0.468396],
  [0.39709,0.520667,0.625928,0.513771,0.499171,0.468539],
  [0.396284,0.519972,0.625805,0.512876,0.499258,0.468749],
  [0.395158,0.519095,0.625746,0.512475,0.499354,0.468993],
  [0.393708,0.518081,0.625743,0.512447,0.499459,0.469253],
  [0.391962,0.516998,0.628456,0.512963,0.49957,0.469525],
  [0.390048,0.515962,0.63403,0.514188,0.499686,0.469804],
  [0.388372,0.515164,0.639805,0.514793,0.499806,0.470085],
  [0.387011,0.514587,0.645575,0.514337,0.499928,0.470364],
  [0.385985,0.514189,0.651129,0.513448,0.50005,0.470635],
  [0.385302,0.51394,0.656403,0.513333,0.500171,0.470895],
  [0.384964,0.513816,0.661594,0.514299,0.500289,0.471138],
  [0.384971,0.513806,0.666785,0.516073,0.500403,0.47136],
  [0.38532,0.51391,0.6719,0.5183,0.500511,0.471557],
  [0.385992,0.514132,0.67695,0.520535,0.500613,0.471727],
  [0.386958,0.514485,0.681964,0.522357,0.500706,0.471866],
  [0.387881,0.514863,0.686971,0.523479,0.500791,0.471972],
  [0.388396,0.515111,0.691999,0.523827,0.500865,0.472043],
  [0.388523,0.515215,0.697068,0.523545,0.500929,0.472079],
  [0.388615,0.515314,0.702192,0.522935,0.500981,0.472077],
  [0.388711,0.515424,0.707374,0.522345,0.50102,0.47204],
  [0.38881,0.515542,0.712609,0.522052,0.501047,0.471967],
  [0.38891,0.515667,0.717882,0.52216,0.501061,0.47186],
  [0.389009,0.515798,0.723176,0.522572,0.501062,0.47172],
  [0.389106,0.515932,0.728468,0.523015,0.50105,0.471551],
  [0.389199,0.516068,0.733739,0.523137,0.501024,0.471356],
  [0.389289,0.516255,0.738973,0.522626,0.500986,0.471137],
  [0.389379,0.516795,0.744159,0.521325,0.500935,0.470899],
  [0.389431,0.517709,0.749293,0.519292,0.500872,0.470645],
  [0.389378,0.518958,0.75438,0.516805,0.500797,0.470381],
  [0.388919,0.520337,0.759428,0.514284,0.500712,0.470111],
  [0.38727,0.521111,0.76445,0.512176,0.500618,0.46984],
  [0.3847,0.521108,0.769459,0.510824,0.500516,0.469571],
  [0.381694,0.520343,0.774469,0.510365,0.500406,0.469311],
  [0.378815,0.519003,0.779486,0.510692,0.500291,0.469062],
  [0.376577,0.517466,0.784513,0.511483,0.500171,0.46883],
  [0.375238,0.516237,0.789546,0.512297,0.500049,0.468618],
  [0.374657,0.515857,0.794581,0.512704,0.499925,0.468429],
  [0.374271,0.515913,0.799579,0.512408,0.499803,0.468267],
  [0.373887,0.515893,0.804488,0.511319,0.499682,0.468134],
  [0.373523,0.515802,0.809278,0.509567,0.499566,0.468033],
  [0.372162,0.515736,0.81395,0.507436,0.499454,0.467964],
  [0.366821,0.516383,0.818537,0.505271,0.49935,0.467929],
  [0.361782,0.517365,0.823103,0.503354,0.499254,0.467929],
  [0.356913,0.518189,0.827797,0.501676,0.499168,0.467962],
  [0.351972,0.518582,0.832868,0.499762,0.499093,0.46803],
  [0.346808,0.518609,0.838203,0.497379,0.49903,0.468129],
  [0.341472,0.518512,0.843515,0.494578,0.498979,0.468259],
  [0.336185,0.518716,0.848571,0.491871,0.498942,0.468417],
  [0.331,0.519165,0.851485,0.490527,0.498919,0.4686],
  [0.325901,0.519622,0.851485,0.490462,0.49891,0.468806],
  [0.320809,0.519769,0.851485,0.490418,0.498916,0.469031],
  [0.315723,0.519352,0.851485,0.490396,0.498935,0.469269],
  [0.310658,0.518249,0.851485,0.490393,0.498969,0.469519],
  [0.305626,0.516504,0.851485,0.490409,0.499016,0.469774],
  [0.300638,0.514332,0.851486,0.490443,0.499075,0.470031],
  [0.295704,0.512068,0.851501,0.490497,0.499146,0.470285],
  [0.290828,0.510087,0.851531,0.490572,0.499228,0.470531],
  [0.286011,0.508707,0.851577,0.490666,0.49932,0.470765],
  [0.281249,0.508106,0.851638,0.490775,0.49942,0.470984],
  [0.276537,0.508279,0.851712,0.490895,0.499527,0.471183],
  [0.271864,0.509039,0.851799,0.491022,0.49964,0.471359],
  [0.267221,0.510062,0.851896,0.491151,0.499757,0.47151],
  [0.262598,0.510977,0.852,0.491279,0.499876,0.471632],
  [0.257984,0.511457,0.852107,0.491399,0.499997,0.471724],
  [0.253374,0.511301,0.852216,0.491508,0.500118,0.471785],
  [0.248764,0.510476,0.852322,0.4916,0.500236,0.471813],
  [0.244152,0.509117,0.852422,0.49167,0.500352,0.47181],
  [0.239542,0.507478,0.852512,0.491727,0.500463,0.471774],
  [0.234939,0.505848,0.852588,0.491776,0.500568,0.471707],
  [0.230351,0.504465,0.852648,0.491816,0.500666,0.471611],
  [0.225787,0.503447,0.852686,0.491849,0.500756,0.471488],
  [0.221253,0.502748,0.852701,0.491874,0.500836,0.471339],
  [0.216759,0.502183,0.852702,0.491894,0.500906,0.471167],
  [0.212308,0.501475,0.852699,0.491909,0.500964,0.470977],
  [0.207902,0.50034,0.852694,0.491916,0.501011,0.470771],
  [0.20354,0.498579,0.852687,0.491915,0.501045,0.470552],
  [0.199217,0.49614,0.852676,0.491906,0.501066,0.470325],
  [0.194926,0.493145,0.852663,0.491887,0.501073,0.470094],
  [0.190657,0.489871,0.852647,0.491858,0.501067,0.469862],
  [0.186401,0.486679,0.852629,0.491818,0.501047,0.469634],
  [0.182148,0.483925,0.852609,0.491767,0.501014,0.469413],
  [0.177891,0.481871,0.852586,0.491704,0.500968,0.469202],
  [0.173606,0.480742,0.85256,0.491629,0.500909,0.469006],
  [0.169108,0.480422,0.852533,0.491543,0.500838,0.468828],
  [0.164263,0.479961,0.852503,0.491445,0.500757,0.46867],
  [0.159206,0.478693,0.852471,0.491336,0.500665,0.468535],
  [0.154047,0.476718,0.852437,0.491215,0.500565,0.468425],
  [0.149276,0.474974,0.8524,0.491083,0.500457,0.468343],
  [0.148253,0.475297,0.852362,0.490942,0.500343,0.468288],
  [0.147307,0.475618,0.852322,0.490791,0.500225,0.468264],
  [0.146516,0.475899,0.852281,0.490632,0.500103,0.468269],
  [0.145954,0.476102,0.852237,0.490466,0.49998,0.468303],
  [0.145693,0.476189,0.852192,0.490294,0.499856,0.468367],
  [0.145771,0.476142,0.852146,0.490116,0.499735,0.468459],
  [0.145888,0.476058,0.852098,0.489935,0.499617,0.468577],
  [0.145957,0.475964,0.852048,0.489752,0.499504,0.46872],
  [0.145972,0.475862,0.851998,0.489569,0.499398,0.468884],
  [0.145976,0.475744,0.851946,0.489386,0.499299,0.469066],
  [0.145979,0.475612,0.851893,0.489205,0.49921,0.469264],
  [0.146063,0.475235,0.85184,0.489029,0.499131,0.469473],
  [0.14647,0.474429,0.851786,0.488857,0.499064,0.46969],
  [0.147243,0.473378,0.851731,0.488693,0.499009,0.469909],
  [0.148384,0.47231,0.851676,0.488536,0.498967,0.470127],
  [0.149816,0.471454,0.85162,0.488389,0.498938,0.470256],
  [0.151377,0.470984,0.851565,0.488253,0.498922,0.470244],
  [0.152846,0.470969,0.851509,0.488129,0.498919,0.470106],
  [0.154008,0.471352,0.851454,0.488018,0.49893,0.469855],
  [0.15473,0.471971,0.851399,0.487921,0.498954,0.469507],
  [0.159666,0.46754,0.851345,0.487838,0.498991,0.469076],
  [0.16398,0.463177,0.851292,0.487771,0.499041,0.468581],
  [0.167976,0.457836,0.851239,0.487719,0.499104,0.468037],
  [0.172262,0.451487,0.851187,0.487683,0.499178,0.467462],
  [0.177145,0.445313,0.851137,0.487664,0.499264,0.466874],
  [0.182482,0.440434,0.851088,0.48766,0.499359,0.466288],
  [0.187891,0.436748,0.851041,0.487672,0.499463,0.465722],
  [0.193331,0.433983,0.850995,0.4877,0.499575,0.465191],
  [0.198911,0.431681,0.850951,0.487742,0.499692,0.46471],
  [0.204617,0.429391,0.850909,0.487799,0.499813,0.464291],
  [0.210405,0.426753,0.850869,0.487869,0.499936,0.463948],
  [0.216235,0.423589,0.850831,0.487951,0.50006,0.463691],
  [0.222067,0.419943,0.850796,0.488045,0.500184,0.463532],
  [0.227875,0.416054,0.850763,0.488148,0.500304,0.463409],
  [0.233642,0.412265,0.850732,0.488261,0.50042,0.46328],
  [0.239366,0.408901,0.850704,0.488382,0.500531,0.463145],
  [0.245056,0.406162,0.850678,0.488508,0.500635,0.463008],
  [0.250733,0.404047,0.850655,0.48864,0.500731,0.462872],
  [0.256422,0.402361,0.850634,0.488775,0.500817,0.462737],
  [0.262152,0.400775,0.850616,0.488912,0.500892,0.462607],
  [0.26795,0.398938,0.850601,0.489049,0.500957,0.462483],
  [0.273837,0.396603,0.850589,0.489186,0.501009,0.462368],
  [0.279826,0.393715,0.850579,0.489322,0.501048,0.462261],
  [0.285924,0.390446,0.850572,0.489454,0.501074,0.462166],
  [0.292128,0.387157,0.850567,0.489582,0.501086,0.462083],
  [0.298433,0.384299,0.850566,0.489705,0.501085,0.462013],
  [0.304828,0.382281,0.850567,0.489821,0.50107,0.461958],
  [0.311306,0.381355,0.85057,0.489931,0.501042,0.461918],
  [0.317868,0.381532,0.850577,0.490034,0.501,0.461894],
  [0.324542,0.382587,0.850586,0.490129,0.500946,0.461885],
  [0.331305,0.384124,0.850598,0.490215,0.500879,0.461894],
  [0.338117,0.385693,0.850612,0.490293,0.500801,0.461919],
  [0.34494,0.386916,0.850629,0.490363,0.500712,0.46196],
  [0.351747,0.387588,0.850648,0.490424,0.500614,0.462018],
  [0.358528,0.387731,0.85067,0.490478,0.500508,0.46209],
  [0.365294,0.387562,0.850695,0.490523,0.500395,0.462177],
  [0.372558,0.387485,0.850721,0.490561,0.500277,0.462277],
  [0.380719,0.388019,0.850751,0.490593,0.500155,0.462388],
  [0.389625,0.389547,0.850782,0.490618,0.50003,0.462507],
  [0.399237,0.39183,0.850816,0.490639,0.499905,0.462634],
  [0.409335,0.394523,0.850853,0.490655,0.49978,0.462764],
  [0.41951,0.397407,0.850891,0.490667,0.499658,0.462896],
  [0.429388,0.400637,0.850931,0.490677,0.499541,0.463026],
  [0.438796,0.404647,0.850974,0.490685,0.499429,0.463152],
  [0.441029,0.407493,0.851018,0.490693,0.499324,0.46327],
  [0.442124,0.409729,0.851064,0.490701,0.499228,0.463379],
  [0.442853,0.411299,0.851112,0.49071,0.499142,0.463474],
  [0.443224,0.412001,0.851162,0.490721,0.499068,0.463555],
  [0.443273,0.411984,0.851213,0.490735,0.499005,0.463619],
  [0.443297,0.411925,0.851265,0.490753,0.498955,0.463664],
  [0.443323,0.411864,0.851318,0.490776,0.498919,0.46369],
  [0.443349,0.411802,0.851372,0.490803,0.498896,0.463698],
  [0.443375,0.411739,0.851428,0.490836,0.498889,0.46378],
  [0.443401,0.411676,0.851483,0.490875,0.498896,0.463988],
  [0.443427,0.411614,0.85154,0.490921,0.498917,0.464301],
  [0.443452,0.411554,0.851596,0.490972,0.498953,0.464703],
  [0.443476,0.411497,0.851653,0.49103,0.499002,0.465174],
  [0.443498,0.411443,0.85171,0.491094,0.499065,0.465696],
  [0.443519,0.411394,0.851767,0.491164,0.49914,0.46625],
  [0.443538,0.41135,0.851823,0.49124,0.499225,0.466815],
  [0.443554,0.411311,0.851878,0.49132,0.49932,0.46737],
  [0.443567,0.411278,0.851933,0.491406,0.499423,0.467893],
  [0.443578,0.411252,0.851987,0.491495,0.499533,0.468361],
  [0.443586,0.411233,0.85204,0.491587,0.499648,0.468754],
  [0.443592,0.41122,0.852092,0.491681,0.499767,0.469047],
  [0.443594,0.411215,0.852142,0.491777,0.499888,0.469219],
  [0.443332,0.410809,0.852191,0.491872,0.50001,0.469248],
  [0.442425,0.409892,0.852238,0.491967,0.500132,0.469138],
  [0.440638,0.408906,0.852284,0.492059,0.500252,0.469021],
  [0.438119,0.407724,0.852327,0.492148,0.500368,0.468923],
  [0.435088,0.406187,0.852369,0.492232,0.50048,0.468845],
  [0.431862,0.404192,0.852408,0.492311,0.500586,0.468788],
  [0.428833,0.401758,0.852446,0.492382,0.500684,0.468752],
  [0.426391,0.399057,0.852481,0.492446,0.500774,0.46874],
  [0.424805,0.396392,0.852514,0.4925,0.500854,0.468749],
  [0.424122,0.394109,0.852545,0.492545,0.500923,0.468781],
  [0.422126,0.392419,0.852573,0.492578,0.50098,0.468835],
  [0.418574,0.391985,0.852599,0.492599,0.501024,0.46891],
  [0.415095,0.392572,0.852623,0.492607,0.501056,0.469004],
  [0.411573,0.393133,0.852643,0.492602,0.501074,0.469116],
  [0.407791,0.393384,0.852662,0.492583,0.501078,0.469244],
  [0.403622,0.393435,0.852678,0.49255,0.501069,0.469387],
  [0.399261,0.393586,0.852691,0.492502,0.501046,0.469541],
  [0.394958,0.394108,0.852702,0.49244,0.50101,0.469705],
  [0.390763,0.394832,0.85271,0.492363,0.500961,0.469874],
  [0.386657,0.395492,0.852715,0.492272,0.5009,0.470047],
  [0.38255,0.395809,0.852718,0.492167,0.500827,0.470221],
  [0.378436,0.395573,0.852718,0.492048,0.500744,0.470391],
  [0.374325,0.394724,0.852715,0.491917,0.500651,0.470555],
  [0.370225,0.393385,0.852709,0.491774,0.50055,0.470709],
  [0.366145,0.39184,0.852701,0.491619,0.500442,0.470851],
  [0.362094,0.390462,0.85269,0.491455,0.500328,0.470977],
  [0.358079,0.38962,0.852677,0.491282,0.50021,0.471085],
  [0.354103,0.389582,0.852661,0.491101,0.500089,0.471173],
  [0.35017,0.390441,0.852642,0.490915,0.500371,0.471022],
  [0.34628,0.392094,0.85262,0.490723,0.501786,0.470235],
  [0.342432,0.394266,0.852596,0.490529,0.504259,0.468907],
  [0.338619,0.396586,0.852569,0.490332,0.50778,0.467152],
  [0.334834,0.398682,0.852539,0.490136,0.512021,0.465066],
  [0.331069,0.400277,0.852507,0.489941,0.516629,0.46275],
  [0.327312,0.401259,0.852473,0.48975,0.521269,0.460332],
  [0.323552,0.401696,0.852436,0.489563,0.525652,0.457967],
  [0.319779,0.401807,0.852397,0.489382,0.529556,0.455815],
  [0.31598,0.401889,0.852355,0.489208,0.532834,0.45402],
  [0.312149,0.402222,0.852312,0.489043,0.535389,0.452677],
  [0.308278,0.402986,0.852266,0.488889,0.537152,0.451827],
  [0.304364,0.404202,0.852219,0.488745,0.541026,0.451162],
  [0.300407,0.405733,0.85217,0.488614,0.54706,0.45054],
  [0.296412,0.407317,0.852119,0.488496,0.552742,0.448852],
  [0.292384,0.408656,0.852067,0.488391,0.558202,0.446705],
  [0.288336,0.409506,0.852014,0.4883,0.563846,0.445998],
  [0.284278,0.409758,0.85196,0.488225,0.569701,0.446777],
  [0.280226,0.409481,0.851904,0.488164,0.575624,0.448526],
  [0.276194,0.408915,0.851848,0.488118,0.581569,0.450534],
  [0.272196,0.408418,0.851791,0.488086,0.587488,0.452117],
  [0.268246,0.408371,0.851734,0.488069,0.593328,0.452937],
  [0.264353,0.409079,0.851677,0.488066,0.599051,0.453115],
  [0.260523,0.410695,0.851619,0.488077,0.604631,0.453111],
  [0.256758,0.413173,0.851562,0.4881,0.610066,0.453423],
  [0.253057,0.416282,0.851505,0.488135,0.615374,0.454287],
  [0.249412,0.419672,0.851449,0.488181,0.620586,0.455534],
  [0.245812,0.422961,0.851393,0.488237,0.62574,0.456691],
  [0.242243,0.425833,0.851338,0.488302,0.630872,0.457261],
  [0.238687,0.428124,0.851284,0.488374,0.636008,0.457038],
  [0.235128,0.429847,0.85123,0.488452,0.641158,0.456277],
  [0.231547,0.431183,0.851178,0.488535,0.646313,0.455619],
  [0.227927,0.432413,0.851128,0.488621,0.651454,0.455808],
  [0.224256,0.433833,0.851079,0.48871,0.65655,0.457333],
  [0.220523,0.435658,0.851031,0.4888,0.661574,0.460193],
  [0.216725,0.437959,0.850985,0.48889,0.666505,0.463897],
  [0.212862,0.440639,0.850941,0.488978,0.671335,0.467702],
  [0.208939,0.443466,0.850899,0.489064,0.676072,0.470967],
  [0.204968,0.446139,0.850858,0.489146,0.680739,0.473439],
  [0.200964,0.448384,0.85082,0.489225,0.685364,0.475324],
  [0.196946,0.450041,0.850784,0.489298,0.68998,0.477119],
  [0.192934,0.45112,0.850749,0.489365,0.694608,0.479297],
  [0.188949,0.451812,0.850718,0.489426,0.699243,0.482021],
  [0.185009,0.452442,0.850688,0.48948,0.703866,0.485049],
  [0.181131,0.453392,0.850661,0.489528,0.708502,0.487884],
  [0.177323,0.455001,0.850636,0.489569,0.713172,0.490073],
  [0.173452,0.457549,0.850613,0.489603,0.717874,0.491501],
  [0.169582,0.461288,0.850594,0.48963,0.722572,0.492515],
  [0.16569,0.465548,0.850576,0.489651,0.727204,0.493796],
  [0.161666,0.469371,0.850562,0.489667,0.731696,0.496052],
  [0.157436,0.472417,0.85055,0.489677,0.735984,0.499672],
  [0.153013,0.475149,0.850541,0.489683,0.740036,0.504539],
  [0.15071,0.476612,0.850534,0.489685,0.743868,0.510087],
  [0.149876,0.477041,0.850536,0.489686,0.747554,0.515584],
  [0.149071,0.477442,0.850557,0.489706,0.751136,0.520453],
  [0.148327,0.477793,0.850596,0.489747,0.754637,0.524529],
  [0.147674,0.478071,0.8506,0.489834,0.758152,0.528098],
  [0.147142,0.478254,0.85052,0.489993,0.761801,0.531689],
  [0.146763,0.478321,0.850358,0.490217,0.765673,0.535751],
  [0.14657,0.478255,0.850117,0.490499,0.770175,0.539871],
  [0.146519,0.478088,0.849803,0.490835,0.775109,0.54359],
  [0.146471,0.47791,0.849418,0.49122,0.779811,0.547136],
  [0.146422,0.477728,0.84897,0.491647,0.783676,0.550962],
  [0.146373,0.477542,0.848465,0.49211,0.784237,0.550679],
  [0.146324,0.477353,0.847912,0.492602,0.784909,0.549953],
  [0.146275,0.477165,0.84732,0.493116,0.785627,0.548893],
  [0.146226,0.476978,0.846701,0.493643,0.786347,0.547603],
  [0.146179,0.476794,0.846066,0.494173,0.787045,0.546183],
  [0.146133,0.476616,0.845428,0.494698,0.787715,0.544726],
  [0.146088,0.476445,0.844802,0.495208,0.788361,0.543322],
  [0.146046,0.476282,0.8442,0.495692,0.788994,0.542054],
  [0.146006,0.476129,0.843638,0.496141,0.789607,0.540997],
  [0.145969,0.475988,0.84313,0.496544,0.790136,0.540224],
  [0.145935,0.47586,0.842688,0.496893,0.790554,0.539799],
  [0.145905,0.475747,0.842328,0.497178,0.790838,0.539785],
  [0.145878,0.475648,0.842063,0.497394,0.791014,0.539933],
  [0.145856,0.475566,0.841908,0.497536,0.791103,0.540038],
  [0.145837,0.475501,0.841866,0.497602,0.791108,0.540101],
  [0.145823,0.475454,0.841857,0.497659,0.791095,0.540153],
  [0.145812,0.475424,0.841861,0.497726,0.791083,0.540203],
  [0.145807,0.475413,0.841873,0.497798,0.791071,0.54025],
  [0.145805,0.47542,0.841885,0.497875,0.791061,0.540294],
  [0.145809,0.475445,0.841898,0.497954,0.791051,0.540335],
  [0.145816,0.475488,0.841911,0.498036,0.791043,0.54037],
  [0.145828,0.475548,0.841925,0.498118,0.791035,0.540401],
  [0.145844,0.475624,0.841938,0.498201,0.791029,0.540426],
  [0.145864,0.475716,0.841951,0.498282,0.791024,0.540446],
  [0.145888,0.475822,0.841964,0.49836,0.791021,0.540459],
  [0.145915,0.475942,0.841976,0.498435,0.791019,0.540466],
  [0.145946,0.476073,0.841987,0.498505,0.791019,0.540468],
  [0.145979,0.476215,0.841998,0.49857,0.79102,0.540462],
  [0.146016,0.476367,0.842007,0.498628,0.791023,0.540451],
  [0.146055,0.476526,0.842016,0.498679,0.791027,0.540433],
  [0.146095,0.476691,0.842023,0.498723,0.791033,0.54041],
  [0.146138,0.47686,0.842028,0.498758,0.79104,0.540381],
  [0.146182,0.477032,0.842032,0.498783,0.791048,0.540347],
  [0.146227,0.477205,0.842035,0.4988,0.791058,0.540308],
  [0.146273,0.477378,0.842036,0.498807,0.791068,0.540265],
  [0.146318,0.477548,0.842036,0.498805,0.791079,0.540219],
  [0.146364,0.477714,0.842034,0.498792,0.791091,0.540169],
  [0.14641,0.477875,0.84203,0.498771,0.791103,0.540118],
  [0.146454,0.478029,0.842025,0.49874,0.791116,0.540065],
  [0.146498,0.478175,0.842019,0.498701,0.791129,0.540011],
  [0.14654,0.478312,0.842011,0.498653,0.791142,0.539957]],"rect":[[[0.06363636363636363,0.35,0.17272727272727273,0.7196969696969697,0,0,94,190],
  [0.8118181818181818,0.37727272727272726,0.89,0.7257575757575757,96,0,67,179],
  [0.47909090909090907,0.38484848484848483,0.5281818181818182,0.6257575757575757,165,0,42,124]],
  [[0.06363636363636363,0.3484848484848485,0.17272727272727273,0.7196969696969697,209,0,94,191],
  [0.8118181818181818,0.3787878787878788,0.89,0.7257575757575757,305,0,67,179],
  [0.47909090909090907,0.38333333333333336,0.5281818181818182,0.6227272727272727,374,0,42,123]],
  [[0.06363636363636363,0.3484848484848485,0.17272727272727273,0.7196969696969697,418,0,94,191],
  [0.8118181818181818,0.3803030303030303,0.8927272727272727,0.7257575757575757,514,0,69,178],
  [0.47909090909090907,0.38333333333333336,0.5281818181818182,0.6196969696969697,585,0,42,122]],
  [[0.06363636363636363,0.3484848484848485,0.17272727272727273,0.7196969696969697,629,0,94,191],
  [0.8118181818181818,0.3803030303030303,0.8945454545454545,0.7287878787878788,725,0,71,179],
  [0.4781818181818182,0.38333333333333336,0.5281818181818182,0.6227272727272727,798,0,43,123]],
  [[0.06636363636363636,0.3484848484848485,0.17272727272727273,0.7196969696969697,843,0,91,191],
  [0.8109090909090909,0.3803030303030303,0.8945454545454545,0.7348484848484849,936,0,72,183],
  [0.4772727272727273,0.38484848484848483,0.5281818181818182,0.6272727272727273,1010,0,44,125]],
  [[0.07363636363636364,0.3515151515151515,0.17272727272727273,0.7212121212121212,1056,0,85,190],
  [0.81,0.3803030303030303,0.89,0.7393939393939394,1143,0,69,185],
  [0.47545454545454546,0.3878787878787879,0.5281818181818182,0.6287878787878788,1214,0,45,124]],
  [[0.10454545454545454,0.3515151515151515,0.17909090909090908,0.7227272727272728,1261,0,64,191],
  [0.8081818181818182,0.38636363636363635,0.8636363636363636,0.7424242424242424,1327,0,48,183],
  [0.47545454545454546,0.3878787878787879,0.5281818181818182,0.6287878787878788,1377,0,45,124]],
  [[0.12636363636363637,0.3484848484848485,0.19545454545454546,0.7212121212121212,1424,0,59,192],
  [0.7845454545454545,0.3939393939393939,0.8390909090909091,0.753030303030303,1485,0,47,185],
  [0.47545454545454546,0.3878787878787879,0.5290909090909091,0.6287878787878788,1534,0,46,124]],
  [[0.13545454545454547,0.3575757575757576,0.2381818181818182,0.7227272727272728,1582,0,88,188],
  [0.7381818181818182,0.39545454545454545,0.8236363636363636,0.753030303030303,1672,0,73,184],
  [0.47,0.38636363636363635,0.5290909090909091,0.6287878787878788,1747,0,51,125]],
  [[0.14363636363636365,0.36818181818181817,0.2681818181818182,0.7303030303030303,1800,0,107,186],
  [0.7118181818181818,0.3984848484848485,0.8018181818181818,0.7454545454545455,1909,0,77,179],
  [0.47,0.38484848484848483,0.53,0.6272727272727273,1988,0,51,125]],
  [[0.19818181818181818,0.38333333333333336,0.29363636363636364,0.7287878787878788,2041,0,82,178],
  [0.6954545454545454,0.40606060606060607,0.7618181818181818,0.746969696969697,2125,0,57,176],
  [0.4709090909090909,0.38333333333333336,0.53,0.6242424242424243,2184,0,51,124]],
  [[0.21818181818181817,0.39090909090909093,0.3181818181818182,0.759090909090909,2237,0,86,190],
  [0.6645454545454546,0.40606060606060607,0.7463636363636363,0.7606060606060606,2325,0,70,183],
  [0.4727272727272727,0.38333333333333336,0.5281818181818182,0.6212121212121212,2397,0,48,122]],
  [[0.2309090909090909,0.3984848484848485,0.3427272727272727,0.7681818181818182,2447,0,96,190],
  [0.6372727272727273,0.40606060606060607,0.7045454545454546,0.7606060606060606,2545,0,58,183],
  [0.47545454545454546,0.38333333333333336,0.5254545454545455,0.6212121212121212,2605,0,43,122]],
  [[0.2690909090909091,0.403030303030303,0.36454545454545456,0.7681818181818182,2650,0,82,188],
  [0.600909090909091,0.4,0.6863636363636364,0.7545454545454545,2734,0,73,183],
  [0.47454545454545455,0.38484848484848483,0.5263636363636364,0.6257575757575757,2809,0,44,124]],
  [[0.2736363636363636,0.3984848484848485,0.38272727272727275,0.7666666666666667,2855,0,94,190],
  [0.5945454545454546,0.4,0.649090909090909,0.7560606060606061,2951,0,47,183],
  [0.47363636363636363,0.38636363636363635,0.5263636363636364,0.6287878787878788,3000,0,45,125]],
  [[0.29545454545454547,0.403030303030303,0.4,0.7515151515151515,3047,0,90,179],
  [0.5890909090909091,0.40606060606060607,0.65,0.75,3139,0,52,177],
  [0.4727272727272727,0.3878787878787879,0.5263636363636364,0.6287878787878788,3193,0,46,124]],
  [[0.32181818181818184,0.40454545454545454,0.4172727272727273,0.7454545454545455,3241,0,82,176],
  [0.5736363636363636,0.41515151515151516,0.6518181818181819,0.7363636363636363,3325,0,67,165],
  [0.4727272727272727,0.3893939393939394,0.5272727272727272,0.6272727272727273,3394,0,47,122]],
  [[0.3236363636363636,0.4,0.4318181818181818,0.7560606060606061,3443,0,93,183],
  [0.5663636363636364,0.42424242424242425,0.6536363636363637,0.7227272727272728,3538,0,75,154],
  [0.47363636363636363,0.3878787878787879,0.5263636363636364,0.6287878787878788,3615,0,45,124]],
  [[0.3527272727272727,0.39090909090909093,0.4490909090909091,0.7560606060606061,3662,0,83,188],
  [0.5618181818181818,0.42727272727272725,0.6509090909090909,0.7181818181818181,3747,0,76,150],
  [0.47545454545454546,0.38636363636363635,0.5263636363636364,0.6287878787878788,3825,0,44,125]],
  [[0.3572727272727273,0.3924242424242424,0.46454545454545454,0.7560606060606061,3871,0,92,187],
  [0.5618181818181818,0.42727272727272725,0.6472727272727272,0.7181818181818181,3965,0,73,150],
  [0.47545454545454546,0.38484848484848483,0.5263636363636364,0.6257575757575757,4040,0,44,124]],
  [[0.3572727272727273,0.39545454545454545,0.46545454545454545,0.7560606060606061,0,194,93,186],
  [0.5618181818181818,0.42727272727272725,0.6472727272727272,0.7181818181818181,95,194,73,150],
  [0.47545454545454546,0.38484848484848483,0.5263636363636364,0.6227272727272727,170,194,44,122]],
  [[0.3563636363636364,0.403030303030303,0.4636363636363636,0.746969696969697,216,194,92,177],
  [0.5618181818181818,0.4287878787878788,0.6472727272727272,0.7181818181818181,310,194,73,149],
  [0.47454545454545455,0.38636363636363635,0.5263636363636364,0.6212121212121212,385,194,44,121]],
  [[0.35454545454545455,0.4090909090909091,0.4636363636363636,0.7348484848484849,431,194,94,168],
  [0.5618181818181818,0.4287878787878788,0.6472727272727272,0.7196969696969697,527,194,73,150],
  [0.47545454545454546,0.3878787878787879,0.5263636363636364,0.6242424242424243,602,194,44,122]],
  [[0.3527272727272727,0.41515151515151516,0.4636363636363636,0.7242424242424242,648,194,95,159],
  [0.5618181818181818,0.4287878787878788,0.6472727272727272,0.7196969696969697,745,194,73,150],
  [0.47545454545454546,0.39090909090909093,0.5272727272727272,0.6272727272727273,820,194,44,122]],
  [[0.3527272727272727,0.4257575757575758,0.4636363636363636,0.7212121212121212,866,194,95,152],
  [0.5618181818181818,0.4303030303030303,0.6472727272727272,0.7196969696969697,963,194,73,149],
  [0.47454545454545455,0.3924242424242424,0.5272727272727272,0.6287878787878788,1038,194,45,122]],
  [[0.3509090909090909,0.42727272727272725,0.4636363636363636,0.7212121212121212,1085,194,97,151],
  [0.5618181818181818,0.4303030303030303,0.6472727272727272,0.7196969696969697,1184,194,73,149],
  [0.47454545454545455,0.3939393939393939,0.5272727272727272,0.6287878787878788,1259,194,45,121]],
  [[0.3509090909090909,0.4287878787878788,0.4636363636363636,0.7212121212121212,1306,194,97,151],
  [0.5618181818181818,0.4303030303030303,0.6472727272727272,0.7196969696969697,1405,194,73,149],
  [0.47545454545454546,0.3924242424242424,0.5272727272727272,0.6287878787878788,1480,194,44,122]],
  [[0.3509090909090909,0.4287878787878788,0.4636363636363636,0.7212121212121212,1526,194,97,151],
  [0.5618181818181818,0.4303030303030303,0.6472727272727272,0.7196969696969697,1625,194,73,149],
  [0.47363636363636363,0.39090909090909093,0.5272727272727272,0.6287878787878788,1700,194,46,122]],
  [[0.3527272727272727,0.4257575757575758,0.4636363636363636,0.7212121212121212,1748,194,95,152],
  [0.5618181818181818,0.4303030303030303,0.6472727272727272,0.7196969696969697,1845,194,73,149],
  [0.47363636363636363,0.3878787878787879,0.5272727272727272,0.6272727272727273,1920,194,46,123]],
  [[0.3527272727272727,0.4303030303030303,0.4636363636363636,0.7196969696969697,1968,194,95,149],
  [0.5618181818181818,0.4303030303030303,0.6472727272727272,0.7181818181818181,2065,194,73,148],
  [0.4727272727272727,0.38636363636363635,0.5263636363636364,0.6242424242424243,2140,194,46,122]],
  [[0.3527272727272727,0.4303030303030303,0.4636363636363636,0.7196969696969697,2188,194,95,149],
  [0.5618181818181818,0.4287878787878788,0.6472727272727272,0.7181818181818181,2285,194,73,149],
  [0.47363636363636363,0.38484848484848483,0.5263636363636364,0.6196969696969697,2360,194,45,121]],
  [[0.3527272727272727,0.4303030303030303,0.4636363636363636,0.7196969696969697,2407,194,95,149],
  [0.5618181818181818,0.4287878787878788,0.6472727272727272,0.7181818181818181,2504,194,73,149],
  [0.4672727272727273,0.38636363636363635,0.5263636363636364,0.6227272727272727,2579,194,51,122]],
  [[0.3527272727272727,0.4287878787878788,0.4636363636363636,0.7196969696969697,2632,194,95,150],
  [0.5618181818181818,0.4287878787878788,0.6472727272727272,0.7181818181818181,2729,194,73,149],
  [0.4581818181818182,0.3893939393939394,0.5272727272727272,0.6257575757575757,2804,194,59,122]],
  [[0.3527272727272727,0.4303030303030303,0.4636363636363636,0.7196969696969697,2865,194,95,149],
  [0.5618181818181818,0.4287878787878788,0.6472727272727272,0.7181818181818181,2962,194,73,149],
  [0.4590909090909091,0.39090909090909093,0.5272727272727272,0.6287878787878788,3037,194,59,122]],
  [[0.3527272727272727,0.4212121212121212,0.4636363636363636,0.7196969696969697,3098,194,95,154],
  [0.5618181818181818,0.4303030303030303,0.6472727272727272,0.7181818181818181,3195,194,73,148],
  [0.4618181818181818,0.3939393939393939,0.5272727272727272,0.6287878787878788,3270,194,56,121]],
  [[0.35363636363636364,0.4121212121212121,0.4636363636363636,0.7272727272727273,3328,194,94,162],
  [0.5618181818181818,0.4303030303030303,0.6472727272727272,0.7181818181818181,3424,194,73,148],
  [0.4690909090909091,0.3939393939393939,0.5272727272727272,0.6272727272727273,3499,194,50,120]],
  [[0.35545454545454547,0.4090909090909091,0.4636363636363636,0.7393939393939394,3551,194,93,170],
  [0.5618181818181818,0.4303030303030303,0.6472727272727272,0.7181818181818181,3646,194,73,148],
  [0.47363636363636363,0.3924242424242424,0.5272727272727272,0.6287878787878788,3721,194,46,122]],
  [[0.3563636363636364,0.4106060606060606,0.4818181818181818,0.7515151515151515,3769,194,108,176],
  [0.5618181818181818,0.4303030303030303,0.6472727272727272,0.7196969696969697,3879,194,73,149],
  [0.47454545454545455,0.39090909090909093,0.5272727272727272,0.6287878787878788,3954,194,45,122]],
  [[0.3572727272727273,0.4166666666666667,0.4918181818181818,0.7560606060606061,0,382,115,175],
  [0.5627272727272727,0.4287878787878788,0.6518181818181819,0.7196969696969697,117,382,76,150],
  [0.47545454545454546,0.3878787878787879,0.5263636363636364,0.6257575757575757,195,382,44,122]],
  [[0.3572727272727273,0.4166666666666667,0.4918181818181818,0.7560606060606061,241,382,115,175],
  [0.5690909090909091,0.4212121212121212,0.6481818181818182,0.7318181818181818,358,382,68,160],
  [0.47363636363636363,0.38484848484848483,0.5263636363636364,0.6212121212121212,428,382,45,122]],
  [[0.3572727272727273,0.41363636363636364,0.4918181818181818,0.7560606060606061,475,382,115,176],
  [0.5790909090909091,0.4121212121212121,0.66,0.7575757575757576,592,382,69,178],
  [0.4727272727272727,0.38333333333333336,0.5254545454545455,0.6212121212121212,663,382,45,122]],
  [[0.3572727272727273,0.4106060606060606,0.4890909090909091,0.7560606060606061,710,382,113,178],
  [0.5863636363636363,0.4015151515151515,0.6654545454545454,0.7575757575757576,825,382,68,183],
  [0.47363636363636363,0.38333333333333336,0.5254545454545455,0.6242424242424243,895,382,44,124]],
  [[0.3572727272727273,0.3984848484848485,0.4636363636363636,0.7560606060606061,941,382,91,184],
  [0.6,0.4015151515151515,0.6754545454545454,0.7621212121212121,1034,382,65,186],
  [0.47454545454545455,0.38484848484848483,0.5263636363636364,0.6272727272727273,1101,382,44,125]],
  [[0.3572727272727273,0.3939393939393939,0.4636363636363636,0.7560606060606061,1147,382,91,186],
  [0.6145454545454545,0.4,0.7163636363636363,0.7560606060606061,1240,382,87,183],
  [0.47454545454545455,0.3878787878787879,0.5263636363636364,0.6287878787878788,1329,382,44,124]],
  [[0.3572727272727273,0.39545454545454545,0.4636363636363636,0.7560606060606061,1375,382,91,186],
  [0.6636363636363637,0.4090909090909091,0.7236363636363636,0.7454545454545455,1468,382,51,173],
  [0.47454545454545455,0.3893939393939394,0.5272727272727272,0.6287878787878788,1521,382,45,123]],
  [[0.3572727272727273,0.39545454545454545,0.46454545454545454,0.7560606060606061,1568,382,92,186],
  [0.6754545454545454,0.4075757575757576,0.7636363636363637,0.7606060606060606,1662,382,76,182],
  [0.4718181818181818,0.3893939393939394,0.5290909090909091,0.6287878787878788,1740,382,49,123]],
  [[0.3572727272727273,0.39545454545454545,0.46636363636363637,0.7560606060606061,1791,382,94,186],
  [0.7154545454545455,0.4075757575757576,0.7754545454545455,0.7606060606060606,1887,382,51,182],
  [0.4709090909090909,0.3878787878787879,0.53,0.6287878787878788,1940,382,51,124]],
  [[0.3563636363636364,0.403030303030303,0.46,0.7606060606060606,1993,382,89,184],
  [0.73,0.396969696969697,0.8172727272727273,0.7606060606060606,2084,382,75,187],
  [0.4709090909090909,0.38484848484848483,0.53,0.6272727272727273,2161,382,51,125]],
  [[0.3463636363636364,0.3893939393939394,0.41818181818181815,0.7606060606060606,2214,382,62,191],
  [0.7636363636363637,0.396969696969697,0.8227272727272728,0.7378787878787879,2278,382,51,176],
  [0.47454545454545455,0.38333333333333336,0.53,0.6227272727272727,2331,382,48,123]],
  [[0.32272727272727275,0.38484848484848483,0.3990909090909091,0.7621212121212121,2381,382,66,194],
  [0.7872727272727272,0.3924242424242424,0.860909090909091,0.7318181818181818,2449,382,63,175],
  [0.47545454545454546,0.38181818181818183,0.5281818181818182,0.6196969696969697,2514,382,45,122]],
  [[0.2772727272727273,0.39090909090909093,0.38181818181818183,0.7575757575757576,2561,382,90,189],
  [0.8127272727272727,0.38484848484848483,0.87,0.7393939393939394,2653,382,49,183],
  [0.47545454545454546,0.38181818181818183,0.5272727272727272,0.6227272727272727,2704,382,44,124]],
  [[0.24909090909090909,0.3924242424242424,0.3472727272727273,0.759090909090909,2750,382,84,189],
  [0.8118181818181818,0.3787878787878788,0.8927272727272727,0.7378787878787879,2836,382,69,185],
  [0.47545454545454546,0.38484848484848483,0.5272727272727272,0.6257575757575757,2907,382,44,124]],
  [[0.22363636363636363,0.38484848484848483,0.3290909090909091,0.759090909090909,2953,382,90,193],
  [0.8109090909090909,0.3787878787878788,0.8918181818181818,0.7318181818181818,3045,382,69,182],
  [0.47545454545454546,0.38636363636363635,0.5281818181818182,0.6287878787878788,3116,382,45,125]],
  [[0.2,0.38181818181818183,0.31272727272727274,0.746969696969697,3163,382,97,188],
  [0.8109090909090909,0.3787878787878788,0.8945454545454545,0.7272727272727273,3262,382,72,179],
  [0.4763636363636364,0.3878787878787879,0.5281818181818182,0.6287878787878788,3336,382,44,124]],
  [[0.17636363636363636,0.38333333333333336,0.2718181818181818,0.7303030303030303,3382,382,82,179],
  [0.8118181818181818,0.3803030303030303,0.8927272727272727,0.7257575757575757,3466,382,69,178],
  [0.4763636363636364,0.3893939393939394,0.5281818181818182,0.6272727272727273,3537,382,44,122]],
  [[0.15363636363636363,0.37727272727272726,0.2681818181818182,0.7378787878787879,3583,382,98,186],
  [0.8127272727272727,0.3803030303030303,0.8909090909090909,0.7257575757575757,3683,382,67,178],
  [0.47545454545454546,0.3878787878787879,0.5281818181818182,0.6287878787878788,3752,382,45,124]],
  [[0.13090909090909092,0.37272727272727274,0.22636363636363635,0.7378787878787879,3799,382,82,188],
  [0.8127272727272727,0.3803030303030303,0.8909090909090909,0.7257575757575757,3883,382,67,178],
  [0.47909090909090907,0.38636363636363635,0.5281818181818182,0.6272727272727273,3952,382,42,124]],
  [[0.11,0.35909090909090907,0.21636363636363637,0.7363636363636363,3996,382,91,194],
  [0.8127272727272727,0.3803030303030303,0.8909090909090909,0.7257575757575757,0,578,67,178],
  [0.47909090909090907,0.38484848484848483,0.5281818181818182,0.6242424242424243,69,578,42,123]],
  [[0.08454545454545455,0.35454545454545455,0.1809090909090909,0.7166666666666667,113,578,83,186],
  [0.8127272727272727,0.3787878787878788,0.8909090909090909,0.7257575757575757,198,578,67,179],
  [0.4781818181818182,0.38333333333333336,0.5281818181818182,0.6212121212121212,267,578,43,122]],
  [[0.06545454545454546,0.3515151515151515,0.17181818181818181,0.7166666666666667,312,578,91,188],
  [0.8127272727272727,0.3787878787878788,0.89,0.7257575757575757,405,578,66,179],
  [0.4772727272727273,0.38181818181818183,0.5272727272727272,0.6212121212121212,473,578,43,123]],
  [[0.06363636363636363,0.3515151515151515,0.17181818181818181,0.7166666666666667,518,578,93,188],
  [0.8163636363636364,0.37727272727272726,0.89,0.7257575757575757,613,578,63,179],
  [0.4763636363636364,0.38333333333333336,0.5272727272727272,0.6242424242424243,678,578,44,124]],
  [[0.07181818181818182,0.35,0.17181818181818181,0.7151515151515152,724,578,86,188],
  [0.82,0.37575757575757573,0.89,0.7257575757575757,812,578,60,180],
  [0.47545454545454546,0.38484848484848483,0.5281818181818182,0.6272727272727273,874,578,45,125]],
  [[0.08,0.353030303030303,0.1809090909090909,0.7106060606060606,921,578,87,184],
  [0.8136363636363636,0.37424242424242427,0.89,0.7257575757575757,1010,578,66,181],
  [0.47545454545454546,0.38636363636363635,0.5281818181818182,0.6287878787878788,1078,578,45,125]],
  [[0.08545454545454545,0.34393939393939393,0.2,0.7121212121212122,1125,578,98,190],
  [0.8118181818181818,0.37272727272727274,0.89,0.7257575757575757,1225,578,67,182],
  [0.47545454545454546,0.38181818181818183,0.5272727272727272,0.6272727272727273,1294,578,44,126]],
  [[0.16727272727272727,0.31666666666666665,0.22818181818181818,0.6924242424242424,1340,578,52,193],
  [0.8118181818181818,0.37272727272727274,0.889090909090909,0.7257575757575757,1394,578,66,182],
  [0.4772727272727273,0.37727272727272726,0.5263636363636364,0.6287878787878788,1462,578,42,129]],
  [[0.1890909090909091,0.30303030303030304,0.2727272727272727,0.6424242424242425,1506,578,72,175],
  [0.8118181818181818,0.37424242424242427,0.889090909090909,0.7257575757575757,1580,578,66,181],
  [0.4781818181818182,0.37272727272727274,0.5272727272727272,0.6287878787878788,1648,578,42,132]],
  [[0.20454545454545456,0.2878787878787879,0.30454545454545456,0.6333333333333333,1692,578,86,178],
  [0.8118181818181818,0.37424242424242427,0.889090909090909,0.7257575757575757,1780,578,66,181],
  [0.4781818181818182,0.3712121212121212,0.5281818181818182,0.6257575757575757,1848,578,43,131]],
  [[0.25272727272727274,0.2772727272727273,0.32181818181818184,0.6348484848484849,1893,578,59,184],
  [0.8118181818181818,0.37575757575757573,0.889090909090909,0.7257575757575757,1954,578,66,180],
  [0.47909090909090907,0.3712121212121212,0.5290909090909091,0.6227272727272727,2022,578,43,129]],
  [[0.26636363636363636,0.2636363636363636,0.3690909090909091,0.6333333333333333,2067,578,88,190],
  [0.8109090909090909,0.37727272727272726,0.889090909090909,0.7257575757575757,2157,578,67,179],
  [0.47909090909090907,0.3696969696969697,0.5290909090909091,0.6196969696969697,2226,578,43,129]],
  [[0.31727272727272726,0.2681818181818182,0.3845454545454545,0.6196969696969697,2271,578,58,181],
  [0.8118181818181818,0.37727272727272726,0.889090909090909,0.7257575757575757,2331,578,66,179],
  [0.4781818181818182,0.3696969696969697,0.5281818181818182,0.6227272727272727,2399,578,43,130]],
  [[0.33636363636363636,0.26515151515151514,0.44181818181818183,0.6348484848484849,2444,578,90,190],
  [0.8118181818181818,0.3787878787878788,0.889090909090909,0.7257575757575757,2536,578,66,179],
  [0.4781818181818182,0.3712121212121212,0.5272727272727272,0.6272727272727273,2604,578,42,132]],
  [[0.3972727272727273,0.28484848484848485,0.4727272727272727,0.6393939393939394,2648,578,65,183],
  [0.8118181818181818,0.3787878787878788,0.889090909090909,0.7257575757575757,2715,578,66,179],
  [0.4772727272727273,0.37272727272727274,0.5254545454545455,0.6287878787878788,2783,578,41,132]],
  [[0.40454545454545454,0.30757575757575756,0.4918181818181818,0.6409090909090909,2826,578,75,172],
  [0.8118181818181818,0.3787878787878788,0.889090909090909,0.7257575757575757,2903,578,66,179],
  [0.4763636363636364,0.37424242424242427,0.5254545454545455,0.6287878787878788,2971,578,42,131]],
  [[0.40454545454545454,0.30757575757575756,0.49272727272727274,0.6409090909090909,3015,578,76,172],
  [0.8118181818181818,0.3787878787878788,0.89,0.7257575757575757,3093,578,67,179],
  [0.4763636363636364,0.37424242424242427,0.5254545454545455,0.6287878787878788,3162,578,42,131]],
  [[0.40454545454545454,0.30454545454545456,0.49363636363636365,0.6409090909090909,3206,578,76,173],
  [0.8127272727272727,0.3803030303030303,0.89,0.7257575757575757,3284,578,66,178],
  [0.4763636363636364,0.37727272727272726,0.5263636363636364,0.6287878787878788,3352,578,43,129]],
  [[0.40454545454545454,0.30454545454545456,0.49727272727272726,0.6409090909090909,3397,578,80,173],
  [0.8127272727272727,0.3803030303030303,0.89,0.7257575757575757,3479,578,66,178],
  [0.4763636363636364,0.38181818181818183,0.5272727272727272,0.6272727272727273,3547,578,44,126]],
  [[0.40454545454545454,0.3015151515151515,0.4909090909090909,0.6409090909090909,3593,578,74,175],
  [0.8127272727272727,0.38181818181818183,0.89,0.7257575757575757,3669,578,66,177],
  [0.4772727272727273,0.38333333333333336,0.5281818181818182,0.6242424242424243,3737,578,44,124]],
  [[0.4009090909090909,0.2818181818181818,0.4672727272727273,0.6393939393939394,3783,578,57,184],
  [0.8127272727272727,0.38181818181818183,0.89,0.7257575757575757,3842,578,66,177],
  [0.4781818181818182,0.38333333333333336,0.5281818181818182,0.6212121212121212,3910,578,43,122]],
  [[0.3790909090909091,0.26212121212121214,0.45454545454545453,0.6378787878787879,3955,578,65,193],
  [0.8127272727272727,0.38181818181818183,0.89,0.7257575757575757,4022,578,66,177],
  [0.47909090909090907,0.38333333333333336,0.5281818181818182,0.6227272727272727,0,773,42,123]],
  [[0.3563636363636364,0.27121212121212124,0.4309090909090909,0.6363636363636364,44,773,64,188],
  [0.8127272727272727,0.38181818181818183,0.8909090909090909,0.7257575757575757,110,773,67,177],
  [0.4772727272727273,0.38333333333333336,0.5281818181818182,0.6242424242424243,179,773,44,124]],
  [[0.3381818181818182,0.27424242424242423,0.40454545454545454,0.6348484848484849,225,773,57,186],
  [0.8127272727272727,0.3803030303030303,0.8909090909090909,0.7257575757575757,284,773,67,178],
  [0.4763636363636364,0.38484848484848483,0.5290909090909091,0.6242424242424243,353,773,45,123]],
  [[0.3054545454545455,0.2681818181818182,0.39181818181818184,0.6348484848484849,400,773,74,189],
  [0.8154545454545454,0.3803030303030303,0.8909090909090909,0.7257575757575757,476,773,65,178],
  [0.47,0.38636363636363635,0.53,0.6242424242424243,543,773,51,122]],
  [[0.29818181818181816,0.27424242424242423,0.3663636363636364,0.6257575757575757,596,773,59,181],
  [0.82,0.3787878787878788,0.8909090909090909,0.7257575757575757,657,773,61,179],
  [0.4772727272727273,0.38181818181818183,0.5363636363636364,0.6257575757575757,720,773,51,126]],
  [[0.2781818181818182,0.2787878787878788,0.34545454545454546,0.6393939393939394,773,773,58,186],
  [0.82,0.37575757575757573,0.8909090909090909,0.7257575757575757,833,773,61,180],
  [0.5018181818181818,0.36363636363636365,0.5590909090909091,0.6287878787878788,896,773,49,137]],
  [[0.2636363636363636,0.2833333333333333,0.3290909090909091,0.6515151515151515,947,773,56,190],
  [0.8127272727272727,0.37424242424242427,0.89,0.7257575757575757,1005,773,66,181],
  [0.5254545454545455,0.3560606060606061,0.5718181818181818,0.6287878787878788,1073,773,40,140]],
  [[0.23636363636363636,0.2863636363636364,0.30727272727272725,0.6515151515151515,1115,773,61,188],
  [0.8127272727272727,0.37424242424242427,0.89,0.7257575757575757,1178,773,66,181],
  [0.5509090909090909,0.353030303030303,0.6027272727272728,0.6166666666666667,1246,773,44,136]],
  [[0.20636363636363636,0.2878787878787879,0.2990909090909091,0.65,1292,773,80,186],
  [0.8127272727272727,0.37424242424242427,0.89,0.7257575757575757,1374,773,66,181],
  [0.5754545454545454,0.35909090909090907,0.6463636363636364,0.6227272727272727,1442,773,61,136]],
  [[0.2081818181818182,0.30303030303030304,0.2690909090909091,0.6545454545454545,1505,773,52,181],
  [0.8118181818181818,0.37424242424242427,0.89,0.7257575757575757,1559,773,67,181],
  [0.61,0.3621212121212121,0.6581818181818182,0.6303030303030303,1628,773,41,138]],
  [[0.1809090909090909,0.3106060606060606,0.2509090909090909,0.6863636363636364,1671,773,60,193],
  [0.8118181818181818,0.37424242424242427,0.89,0.7257575757575757,1733,773,67,181],
  [0.6245454545454545,0.36363636363636365,0.6945454545454546,0.6287878787878788,1802,773,60,137]],
  [[0.17181818181818181,0.3212121212121212,0.2309090909090909,0.6909090909090909,1864,773,51,190],
  [0.8118181818181818,0.37575757575757573,0.889090909090909,0.7257575757575757,1917,773,66,180],
  [0.66,0.3803030303030303,0.7127272727272728,0.6409090909090909,1985,773,45,134]],
  [[0.13454545454545455,0.32727272727272727,0.2190909090909091,0.6909090909090909,2032,773,73,187],
  [0.8118181818181818,0.37575757575757573,0.889090909090909,0.7257575757575757,2107,773,66,180],
  [0.68,0.39090909090909093,0.730909090909091,0.6636363636363637,2175,773,44,140]],
  [[0.08363636363636363,0.3393939393939394,0.19545454545454546,0.6984848484848485,2221,773,96,185],
  [0.8118181818181818,0.37727272727272726,0.889090909090909,0.7257575757575757,2319,773,66,179],
  [0.7018181818181818,0.4,0.7663636363636364,0.6651515151515152,2387,773,55,137]],
  [[0.07636363636363637,0.35,0.17272727272727273,0.7196969696969697,2444,773,83,190],
  [0.8109090909090909,0.37727272727272726,0.889090909090909,0.7257575757575757,2529,773,67,179],
  [0.7263636363636363,0.42272727272727273,0.7754545454545455,0.6772727272727272,2598,773,42,131]],
  [[0.07090909090909091,0.353030303030303,0.17272727272727273,0.7196969696969697,2642,773,87,189],
  [0.81,0.37727272727272726,0.89,0.7257575757575757,2731,773,69,179],
  [0.7445454545454545,0.44242424242424244,0.7927272727272727,0.7303030303030303,2802,773,41,148]],
  [[0.07181818181818182,0.3515151515151515,0.17272727272727273,0.7196969696969697,2845,773,87,190],
  [0.8027272727272727,0.38181818181818183,0.8909090909090909,0.7257575757575757,2934,773,76,177],
  [0.7554545454545455,0.4575757575757576,0.8154545454545454,0.7318181818181818,3012,773,51,141]],
  [[0.07272727272727272,0.35,0.17272727272727273,0.7196969696969697,3065,773,86,190],
  [0.8090909090909091,0.38636363636363635,0.889090909090909,0.7272727272727273,3153,773,69,176],
  [0.7554545454545455,0.45454545454545453,0.82,0.7196969696969697,3224,773,55,137]],
  [[0.07181818181818182,0.3484848484848485,0.17272727272727273,0.7196969696969697,3281,773,87,191],
  [0.8054545454545454,0.3924242424242424,0.8872727272727273,0.7287878787878788,3370,773,70,173],
  [0.7636363636363637,0.45606060606060606,0.8227272727272728,0.7090909090909091,3442,773,51,130]]],"fps":15},
  raw=["dinner/00.webp","dinner/01.webp","dinner/02.webp","dinner/03.webp","dinner/04.webp","dinner/05.webp","dinner/06.webp","dinner/07.webp","dinner/08.webp","dinner/09.webp","dinner/10.webp","dinner/11.webp","dinner/12.webp","dinner/13.webp","dinner/14.webp","dinner/15.webp","dinner/16.webp","dinner/17.webp","dinner/18.webp","dinner/19.webp","dinner/20.webp","dinner/21.webp","dinner/22.webp","dinner/23.webp","dinner/24.webp","dinner/25.webp"];

async function initDinner(stage,job){
 const create=(w=16,h=16)=>{let cv=document.createElement('canvas');cv.width=w;cv.height=h;return cv};

 // The two guide images keep their original coordinate systems. Each of the
 // other sheets is a 4 x 5 grid in both the large and small WebP variants.
 const small = matchMedia('(max-width: 675px), (pointer: coarse) and (max-width: 1024px)').matches;
 const paths = raw.map((path, i) =>
   small && i >= 2 ? path.replace('dinner/', 'dinner/small/') : path
 );
 const images = await loadChapterImages(paths, job);
 if (!images) return null;
 const [slit, actors, ...sheets] = images;
 const w = sheets[0].naturalWidth / 4, h = sheets[0].naturalHeight / 5;
 const ctx = create(w, h).getContext('2d', {willReadFrequently:true});
 let old = -1, last;
 const src = {
   slit, actors, post:sheets.slice(16),
   at(f) {
     const i = Math.max(0, Math.min(315, Math.round(f / 2)));
     if (i !== old) {
       const j = i % 20;
       ctx.drawImage(sheets[Math.floor(i / 20)], (j % 4) * w, Math.floor(j / 4) * h, w, h, 0, 0, w, h);
       last = { w, h, b:ctx.getImageData(0, 0, w, h).data };
       old = i;
     }
     return last;
   }
 };
 return Volume(stage,src,meta,create)
}
return {Diaries,Playback,initDinner}
})();

async function loadKit(stage,job,packed,packMeta){
 const create=(w,h)=>{const el=document.createElement('canvas');el.width=w;el.height=h;return el};
 const im=Object.create(null),planes=Object.create(null);
 // The delta atlases contain stationary-room pixels as transparent alpha.
 // Keep a single small staging canvas per scene. Only rebuild a tile on frame change.
 const keys = Object.keys(packed).filter(key => typeof packed[key] === 'string');
 const images = await loadChapterImages(keys.map(key => packed[key]), job);
 if (!images) return null;
 keys.forEach((key, i) => { im[key] = images[i]; });
 for(const key of Object.keys(packed)){
   if(Array.isArray(packed[key]))im[key]=im[packed[key][0]];
 }
 function frame(key,i){
    const {w,h,count,num,step,cols}=packMeta[key];
    if(!planes[key]){
      const tile=create(w,h);
      planes[key]={tile,ctx:tile.getContext('2d',{alpha:false,willReadFrequently:true}),last:-1}
    }
    const p=planes[key],index=Math.round(Math.max(0,Math.min(i,count))/step);
    if(index!==p.last){
      const k=index%num,sheet=im[key+Math.floor(index/num)];
      p.ctx.drawImage(im[key+'base'],0,0);
      p.ctx.drawImage(sheet,(k%cols)*w,Math.floor(k/cols)*h,w,h,0,0,w,h);
      p.last=index;
    }
    return p.tile
 }
 return [{im,meta:packMeta,frame},create]
}

const OfficeData=(()=>{
// One constructed work morning. Intervals include the start and exclude the end.
// A task is the primary assignment. A request can be sent or received while it continues.
// "desk" means a request made in person, including at the meeting table.
function OfficeData(){
  const names=['Lin','Kai','Jo'], roles=['Team lead','Coordinator','Analyst'];
  const episodes=[
    [
      [90,'Draft the report','lin'],
      [100,'Review the model','lin'],
      [150,'Revise the report','lin'],
      [180,'Lead the discussion','meeting']
    ],
    [
      [20,'Draft the agenda','kai'],
      [30,'Check the figure','kai'],
      [40,'Draft the agenda','kai'],
      [50,'Trace a source','kai'],
      [60,'Share the codebook','kai'],
      [70,'Find last year’s data','kai'],
      [80,'Send slide template','kai'],
      [90,'Update the agenda','kai'],
      [100,'Organise the files','kai'],
      [115,'Export the data','kai'],
      [125,'Send invitations','kai'],
      [135,'Check chart labels','kai'],
      [145,'Format the handout','kai'],
      [150,'Print copies','kai'],
      [170,'Record decisions','meeting'],
      [180,'Share the minutes','kai']
    ],
    [
      [20,'Check the inputs','jo'],
      [30,'Query a figure','kai'],
      [70,'Fit the model','jo'],
      [80,'Rehearse the talk','meeting'],
      [90,'Wait for approval','lin'],
      [100,'Explain the model','lin'],
      [115,'Arrange an export','kai'],
      [145,'Plot the results','jo'],
      [180,'Set up and present','meeting']
    ]
  ].map(rows=>rows.map(([end,task,place],i)=>({start:i?rows[i-1][0]:0,end,task,place})));
  const requests=[
    [8,1,2,'message','continue','Check the units'],
    [20,2,1,'desk','switch','Check a figure'],
    [32,0,2,'message','continue','Check model fit'],
    [40,0,1,'message','switch','Trace a source'],
    [50,2,1,'message','switch','Share the codebook'],
    [60,0,1,'message','switch','Find last year’s data'],
    [68,1,2,'message','defer','Rehearse the talk'],
    [70,2,1,'message','switch','Send slide template'],
    [80,2,0,'desk','defer','Approve the model'],
    [90,0,2,'desk','switch','Explain the model'],
    [100,2,1,'desk','switch','Export the data'],
    [115,0,1,'message','switch','Send invitations'],
    [116,1,2,'message','continue','Plot the results'],
    [125,2,1,'message','switch','Check chart labels'],
    [135,0,1,'message','switch','Format the handout'],
    [145,2,1,'message','switch','Print copies'],
    [150,2,0,'desk','switch','Lead the discussion'],
    [157,0,1,'desk','continue','Note the decision'],
    [170,2,1,'message','switch','Share the minutes']
  ].map(([t,from,to,mode,reply,what])=>({t,from,to,mode,reply,what}));
  function at(i,m){
    const r=episodes[i];
    return r.find(e=>m<e.end)||r[r.length-1];
  }
  function clock(m){
    let t=540+Math.max(0,Math.min(180,Math.floor(m+1e-7)));
    return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
  }
  const metrics=episodes.map((r,i)=>({
    minutes:r.reduce((s,e)=>s+e.end-e.start,0),
    switches:r.reduce((s,e,j)=>s+Number(j>0&&e.task!==r[j-1].task),0),
    longest:Math.max(...r.map(e=>e.end-e.start)),
    received:requests.filter(e=>e.to===i).length
  }));
  return {names,roles,episodes,requests,metrics,at,clock};
}

return OfficeData
})();

const initOffice=(()=>{
function OfficeStudio(canvas,src,create) {
 const C=canvas.getContext("2d",{alpha:false}),N=canvas.width,H=canvas.height,sc=N/1920, PI=Math.PI, {sin,cos,abs,max,min,floor,round,ceil}=Math;
 const clamp=(x,l=0,r=1)=>max(l,min(r,x)),mix=(x,y,f)=>x+f*(y-x),ease=t=>(t=clamp(t),t*t*(3-2*t)),ramp=(x,l,r)=>ease((x-l)/(r-l));
 const color=(a,alpha=1)=>'rgba('+a.join(',')+','+clamp(alpha)+')';
 const dim=1.2, imageData=C.createImageData(N,H), bytes=imageData.data, px=new Uint32Array(bytes.buffer);
 function section(im,x,y,w,h){
  let s=create(w,h);s.width=w;s.height=h;let c=s.getContext('2d',{willReadFrequently:true});
  c.drawImage(im,x,y,w,h,0,0,w,h);return {w,h,b:c.getImageData(0,0,w,h).data}
 }
 // Perspective-correct quadrilaterals. u/w, v/w and 1/w are interpolated in screen space.
 function face(P,img,alpha,lit=1,transparent=false,v0=0,v1=1,u0=0,u1=1){
  if(alpha<.003)return;
  let [A,B,D,E]=P,src=img.b,w=img.w,h=img.h;
  let det=(B.x-A.x)*(E.y-A.y)-(E.x-A.x)*(B.y-A.y);if(abs(det)<.2)return;
  let ux=(E.y-A.y)/det,uy=(A.x-E.x)/det,vx=(A.y-B.y)/det,vy=(B.x-A.x)/det;
  let iz=A.f,dz1=B.f-iz,dz2=E.f-iz,idx=ux*dz1+vx*dz2,idy=uy*dz1+vy*dz2;
  let us=u0*(w-1.01),vs=v0*(h-1.01),su=(u1-u0)*(w-1.01)*B.f,sv=(v1-v0)*(h-1.01)*E.f;
  let dx=ux*su,dy=uy*su,gx=vx*sv,gy=vy*sv;
  let lo=max(0,ceil(min(A.y,B.y,D.y,E.y)-.5)),hi=min(H,ceil(max(A.y,B.y,D.y,E.y)-.5)),stride=w*4;
  for(let y=lo;y<hi;y++){
   let yy=y+.5,ll=1e5,rr=-1e5;
   for(let j=0;j<4;j++){
    let p=P[j],q=P[(j+1)%4];if((p.y<=yy)===(q.y<=yy))continue;
    let xx=p.x+(yy-p.y)*(q.x-p.x)/(q.y-p.y);ll=min(ll,xx);rr=max(rr,xx)
   }
   let start=max(0,ceil(ll-.5)),end=min(N,ceil(rr-.5)),sx=start+.5-A.x,sy=yy-A.y;
   let z=iz+idx*sx+idy*sy,u=dx*sx+dy*sy,v=gx*sx+gy*sy,l=(y*N+start)*4;
   for(let x=start;x<end;x++,l+=4,z+=idx,u+=dx,v+=gx){
    let rz=1/z,xx=us+u*rz,vv=vs+v*rz,ix=xx|0,iy=vv|0,o=(iy*w+ix)*4,du=xx-ix,dv=vv-iy;
    let a=alpha;
    if(transparent){a*=src[o+3]/255;if(a<.002)continue}
    let aa=(1-du)*(1-dv)*a*lit,ab=du*(1-dv)*a*lit,ac=(1-du)*dv*a*lit,ad=du*dv*a*lit,inv=1-a;
    bytes[l]=bytes[l]*inv+src[o]*aa+src[o+4]*ab+src[o+stride]*ac+src[o+stride+4]*ad;
    bytes[l+1]=bytes[l+1]*inv+src[o+1]*aa+src[o+5]*ab+src[o+stride+1]*ac+src[o+stride+5]*ad;
    bytes[l+2]=bytes[l+2]*inv+src[o+2]*aa+src[o+6]*ab+src[o+stride+2]*ac+src[o+stride+6]*ad;
   }
  }
 }
 function spline(t,list){
  let j=0;while(j+2<list.length&&list[j+1][0]<t)j++;let [x,v]=list[j],[u,w]=list[j+1];return mix(v,w,ramp(t,x,u))
 }
 const D=OfficeData(),ink='#f9f0dc',mid='#b3bfc1',faint='#849398',bg='#080e13',rule='#354047',gold='#ebc589',leisure='#f3c677',care='#609f9a',cols=['#ffa183','#91c6f1','#f3d16d','#78dabc'];
 const serif='Georgia, "Times New Roman", serif',sans='"Helvetica Neue",Arial,sans-serif';
 const clock=(c,m)=>D.clock(m);
 function pen(x,y,s,n=28,col=ink,font=sans,anchor='left',weight=400,limit=4000){
    C.font=weight+' '+n+'px '+font;C.textBaseline='middle';C.textAlign=anchor;C.fillStyle=col;
    if(C.measureText(s).width>limit)C.font=weight+' '+n*limit/C.measureText(s).width+'px '+font;
    C.fillText(s,x,y)
 }
 function label(x,y,s,n=20,col=mid,anchor='left',spacing=2.8){
    C.font='bold '+n+'px '+sans;C.textAlign='left';C.textBaseline='middle';C.fillStyle=col;
    const arr=Array.from(s),w=arr.map(a=>C.measureText(a).width),total=w.reduce((a,b)=>a+b)+spacing*(arr.length-1);
    if(anchor==='center')x-=total*.5;if(anchor==='right')x-=total;
    arr.forEach((a,i)=>{C.fillText(a,x,y);x+=w[i]+spacing})
 }
 function alpha(a,fn){if(a<.001)return;C.save();C.globalAlpha*=clamp(a);fn();C.restore()}
 function rect(x,y,w,h,col){if(w<=0||h<=0)return;C.fillStyle=col;C.fillRect(x,y,w,h)}
 function dot(x,y,r,col){C.beginPath();C.arc(x,y,r,0,PI*2);C.fillStyle=col;C.fill()}
 function line(list,col=rule,w=1.5,dash=[]){if(!list.length)return;C.strokeStyle=col;C.lineWidth=w;C.setLineDash(dash);C.lineJoin='round';C.lineCap='round';C.beginPath();C.moveTo(...list[0]);list.slice(1).forEach(a=>C.lineTo(...a));C.stroke();C.setLineDash([])}
 function L(x,y,x2,y2,c,w,d){line([[x,y],[x2,y2]],c,w,d)}
 function tag(x,y,k,n=32){dot(x+7,y,7.5,cols[k]);pen(x+31,y,D.names[k],n,cols[k],sans,'left',500)}
 function id(n,txt,right='SIMULATED TIME DIARIES'){
  label(88,62,n,22,gold);L(139,62,182,62,gold,2);label(203,62,txt,21,ink);
  label(1832,62,right,19,mid,'right',2.3)
 }
 let chap=2,focus=-1,home='A',opt={},S=0,M=0,manual=false;
 const imgCache={},pale='#d2dcdb',mint=cols[3],spot=k=>focus===-1||focus===k?1:.19,workNames=['Lin','Kai','Jo'];
 function backing(w,h){let t=create(w,h);t.width=w;t.height=h;return t}
 function bar(x,y,w,t,a=0,b=180,n=6,passed=true,step=26){
  L(x,y,x+w,y,rule,2.2);let cx=x+w*clamp((t-a)/(b-a));
  if(passed)L(x,y,cx,y,gold,2.7);
  for(let j=0;j<=n;j++){
   let p=x+w*j/n,m=a+(b-a)*j/n;
   L(p,y-6,p,y+10,mid,1.65);pen(p,y+42,clock(chap,m),step,m<t?ink:mid,sans,'center')
  }
  if(passed){dot(cx,y,11,bg);dot(cx,y,7.5,gold)}
 }
 const {tracks,atlas}=src.meta,frame=backing(1100,660),ctx=frame.getContext('2d',{willReadFrequently:true}),im=src.im;
 const keys=[[0,0],[4,0],[5.38,8],[6.12,8],[7,19],[9.1,19.999],[9.69,20],[10.86,20],[11.82,29],[13.07,30],[13.73,32],[14.62,40],[15.85,50],[16.86,60],[17.86,68],[19.375,70],[20.24,79],[22.35,79.999],[22.91,80],[24.47,80],[26.41,89],[27.08,90],[27.97,90],[28.61,99],[30.32,100],[30.84,100],[31.62,114],[32.67,115],[33.07,116],[33.51,125],[33.9,135],[34.15,144],[35.48,145],[35.58,149],[37.86,150],[38.79,150],[39.47,157],[40.48,169],[42.05,170],[44,180]];
 function time(s){
   let i=0;while(i+1<keys.length&&keys[i+1][0]<=s+1e-9)i++;
   if(i+1===keys.length)return 180;
   let [a,x]=keys[i],[b,y]=keys[i+1];
   return mix(x,y,clamp((s-a)/(b-a)))
 }
 function seek(m){
   if(m<=0)return 0;if(m>=180)return 44;
   let i=0;while(i+1<keys.length&&keys[i+1][1]<=m+1e-9)i++;
   let [a,x]=keys[i],[b,y]=keys[i+1];
   if(abs(m-x)<1e-7&&i&&keys[i-1][1]===x)return mix(keys[i-1][0],a,.61);
   return mix(a,b,clamp((m-x)/(y-x)))
 }
 const ix=s=>clamp(round(s*12),0,528);
 const F=m=>ix(seek(m));
 const where={lin:'Lin’s desk',kai:'Kai’s desk',jo:'Jo’s desk',meeting:'Meeting table'};
 function pos(j,k){let t=tracks[j];return [t[2*k],t[2*k+1]]}
 function actor(c,j,k){
    let [l,t,w,h,id,x,y,sw,sh]=atlas[j][k];c.drawImage(im['actors'+id],x,y,sw,sh,l,t,w,h)
 }
 let previous=-1,lastFocus=-1;
 function photo(j){
   if(j!==previous||lastFocus!==focus){
    if(src.hd&&focus<0){ctx.drawImage(src.hd(j),0,0)}
    else {
      ctx.globalAlpha=1;ctx.drawImage(im.room,0,0);
      if(focus>=0){ctx.fillStyle='#070e1355';ctx.fillRect(0,0,1100,660)}
      for(let k of [0,1,2]){
       ctx.globalAlpha=focus<0||focus===k?1:.45;actor(ctx,j,k)
      }
      ctx.globalAlpha=1
    }
    previous=j;lastFocus=focus
   }
   return frame
 }
 function ghostFrame(j,k){
   let [l,t,w,h,id,x,y,sw,sh]=atlas[j][k],key=j+'_'+k;
   if(!imgCache[key]){if(Object.keys(imgCache).length>145)delete imgCache[Object.keys(imgCache)[0]];imgCache[key]=section(im['actors'+id],x,y,sw,sh)}
   return [l/1100,t/660,(l+w)/1100,(t+h)/660,imgCache[key]]
 }
 const sides=Array.from({length:4},(_,i)=>section(im.sides,0,181*i,i<2?1100:660,181));
 const activeRequest=(m)=>D.requests.filter(q=>q.t<=m+1e-7).at(-1);
 const level=t=>time(t);
 const bold=(x,y,s,n=28,color=ink,anchor='left',w=1500)=>pen(x,y,s,n,color,sans,anchor,500,w);
 const Q=D.requests,subtle='#8a9fa8';
 const recent=()=>{let e=activeRequest(M);return e&&M-e.t<=(e.mode==='desk'?7.95:4.7)?e:null};
 const hot=(m)=>Q.find(e=>abs(e.t-m)<.001);
 const chName=(k)=>D.names[k];
 const pair=q=>chName(q.from)+'  →  '+chName(q.to);
 const disposition=q=>({switch:'Switches task',defer:'Defers the request',continue:'Stays on task'})[q.reply];
 const moving=(k,s)=>[[[35.58,37.69]],[[35.78,37.83],[40.48,42.05]],[[7,9.09],[11.82,13.02],[17.86,19.36],[20.24,22.34],[28.61,30.066],[31.62,32.67],[34.15,35.48]]][k].some(([a,b])=>s>a&&s<b);
 function title(title,subtitle){
   id('02',title,subtitle||'SIMULATED DIARIES    /    09:00 – 12:00')
 }
 function arc(p0,p1,colour,amt=1,weight=4,arch=65,dashed=false){
  let [x,y]=p0,[X,Y]=p1,cx=(x+X)*.5,cy=min(y,Y)-arch;
  let v=u=>[x*(1-u)**2+2*u*(1-u)*cx+u*u*X,y*(1-u)**2+2*u*(1-u)*cy+u*u*Y];
  let pts=[];for(let i=0;i<=40;i++)pts.push(v(i/40*amt));
  line(pts,'#06121ec9',weight+4,dashed?[10,9]:[]);line(pts,colour,weight,dashed?[10,9]:[]);
  let [a,b]=pts.at(-1),[u,vv]=pts.at(-2),theta=Math.atan2(b-vv,a-u);
  if(amt>.05){
    for(let c of [-1,1]){let ang=theta+c*.62,xx=a-3.2*weight*cos(ang),yy=b-3.2*weight*sin(ang);
      L(a,b,xx,yy,'#071521',weight+4)
    }
    for(let c of [-1,1]){let ang=theta+c*.62;L(a,b,a-3.2*weight*cos(ang),b-3.2*weight*sin(ang),colour,weight)}
  }
  if(amt<1)dot(a,b,weight*1.6,ink)
 }
 function relay(p,q,prog=1,strength=1){
   if(!q)return;
   let a=p[q.from],b=p[q.to],gap=Math.hypot(a[0]-b[0],a[1]-b[1]);
   alpha(strength,()=>{
    let c=cols[q.from],amt=clamp(prog);
    let d=min(85,max(38,gap*.28)),end=[b[0]+(a[0]>b[0]?10:-10),b[1]-18];
    arc(a,end,c,amt,4.8,d*2.54,q.mode!=='desk');
    if(amt>=.99){
      let a=13+9*(.5+.5*sin(S*6));C.beginPath();C.arc(...b,a,0,PI*2);C.strokeStyle=ink;C.lineWidth=2;C.stroke()
    }
    for(let i of [q.from,q.to]){dot(...p[i],10,bg);dot(...p[i],7,cols[i])}
   })
 }
 function still(c,n,k,scale=1){
   let j=ix(n),[u,v]=pos(j,k),x=u*1100,y=v*660-48;
   return [x,y]
 }
 function room(n){
   let j=ix(n),q=activeRequest(time(n));C.setTransform(sc,0,0,sc,0,0);
   C.drawImage(photo(j),0,0,1100,660);
   const points=[0,1,2].map(i=>still(C,n,i));
   relay(points,q,1,1);
   for(let k of [q.from,q.to]){
    let [x,y]=points[k],dir=k===q.from?1:-1;
    let txt=chName(k),xx=x+dir*31;
    pen(xx+1,y+3,txt,30,bg,sans,dir>0?'left':'right',700);
    pen(xx,y,txt,30,ink,sans,dir>0?'left':'right',700)
   }
 }
 const samples=[0,8,19,20,30,43,57,67,70,79,80,90,98,100,114,115,138,145,150,168,170,178];
 function cube(s,film=false){
  let amount=film?ramp(s,11.8,17.2)*(1-ramp(s,18.35,21.1))*.87+ramp(s,30.85,34.9):1;
  let angle=film?spline(s,[[0,.55],[4.68,-.09],[7,0],[11.93,0],[16,-.76],[18,-.77],[21.65,0],[28.64,0],[30.92,-.078],[34.71,-.71],[39,-.92],[44,-1.18]]):(opt.yaw??-.72),
   pitch=film?spline(s,[[0,.34],[5,.10],[7,0],[11.94,0],[16.25,.41],[18,.38],[21.65,0],[28.58,0],[30.62,.035],[35,.53],[44,.5]]):(opt.pitch??.48);
  const depth=film?mix(1.38,2.38,amount):2.38,cs=cos(angle),sn=sin(angle),su=sin(pitch),cu=cos(pitch);
  let scale=1,cx=0,cy=0,lens=7.4;
  function uv(u,v,m){
    let x=2*u-1,y=dim*(v-.5),z=depth*(.5-m/180),xr=x*cs+z*sn,yp=-x*sn*su+y*cu+z*cs*su,d=-x*sn*cu-y*su+z*cs*cu;
    let f=lens/(lens-d);return {x:cx+scale*xr*f,y:cy+scale*yp*f,f}
  }
  const plane=(m,x=0,y=0,r=1,t=1)=>[uv(x,y,m),uv(r,y,m),uv(r,t,m),uv(x,t,m)];
  const xy=p=>[p.x/sc,p.y/sc],ps=[...plane(0),...plane(180)],xs=ps.map(p=>p.x),ys=ps.map(p=>p.y),l=min(...xs),r=max(...xs),top=min(...ys),bt=max(...ys);
  const opening=film?1-ramp(s,3.77,4.7):0;
  scale=min(1190/(r-l),725/(bt-top))*sc;
  cx=675*sc-scale*(r+l)/2;cy=492*sc-scale*(bt+top)/2;
  let j=ix(s),x=angle>0?0:1,y=pitch>0?0:1;
  px.fill(0xff130e08);
  function wall(a,b,al){
   if(b-a<.1||al<.001)return;
   face([uv(x,0,a),uv(x,1,a),uv(x,1,b),uv(x,0,b)],sides[x?3:2],al,.82,false,a/180,b/180);
   face([uv(0,y,a),uv(1,y,a),uv(1,y,b),uv(0,y,b)],sides[y?1:0],al,.92,false,a/180,b/180)
  }
  wall(M,180,mix(.96,.062,amount));face(plane(M),section(photo(j),0,0,1100,660),1,1.035);
  wall(0,M,.08*amount);
  function shade(v,a){
   for(let k=0;k<3;k++){
    let [l,t,r,b,img]=ghostFrame(F(v),k);
    face(plane(v,l,t,r,b),img,a*spot(k),1.15,true)
   }
  }
  let trail=(opt.ghost!==false?1:0)*amount;
  if(trail>.01){
   for(let v of samples.slice().reverse())if(v<M-1)shade(v,(hot(v)?.55:.26)*ramp(M-v,0,7)*trail);
   if(!film)for(let v of opt.recent||[])if(v.m>M)shade(v.m,v.alpha*.53)
  }
  C.putImageData(imageData,0,0);
  function project(m,k,up=0,index=F(m)){let [a,b]=pos(index,k);return xy(uv(a,b+up,m))}
  alpha(.7,()=>{
   for(let q of [0,180]){let a=plane(q).map(xy);line([...a,a[0]],'#43535a',1.32)}
   for(let a=0;a<4;a++)line([xy(ps[a]),xy(ps[a+4])],'#46545c',1.22)
  });
  let a=plane(M).map(xy);line([...a,a[0]],'#efcb9466',1.5);
  alpha(amount*ramp(abs(sn),.24,.54),()=>{
   for(let t of [0,60,120,180]){
    let pt=xy(uv(angle>0?0:1,1,t));
    dot(...pt,4,t<=M?gold:mid);pen(pt[0],pt[1]+26,D.clock(t),22,t<=M?ink:mid,sans,'center')
   }
  });
  let markers=[0,1,2].map(k=>project(M,k,-.081,j));
  if(trail>.001){
   for(let k of [0,1,2])alpha(.94*spot(k)*trail,()=>{
     let pts=[];
     for(let h=0;h<s;h+=.143){let q=time(h);pts.push(project(q,k,-.081,ix(h)))}
     pts.push(markers[k]);line(pts,'#07151cc9',6.9);line(pts,cols[k],3.8);
     for(let e of D.episodes[k])if(e.start<M-.01)dot(...project(e.start,k,-.081),4.7,cols[k]);
   });
   for(let q of Q.filter(e=>e.mode==='desk'&&e.t<M-3))alpha(.67*trail,()=>{
     let [a,b]=[q.from,q.to].map(k=>project(q.t,k,-.081));if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])>22)arc(a,b,cols[q.from],1,2.9,28)
   })
  }
  let q=recent(),onset=1;
  if(film){
   for(let [a,b,t] of [[9.14,9.63,20],[22.34,22.89,80],[26.61,27.08,90],[29.95,30.3,100]]){
     if(s>=a&&s<=b+.36){q=hot(t);onset=ramp(s,a,b)}
   }
  }
  alpha(1-opening,()=>{
   if(q)relay(markers,q,onset);
   if(film&&q&&[20,80].includes(q.t)){
      let incoming=q.t===20, t0=incoming?9.69:22.91;
      let power=ramp(s,t0-.06,t0+.21)*ramp(s,t0+(incoming?2.02:3.01),t0+(incoming?1.7:2.75));
      alpha(power,()=>{
       const old=incoming?'Draft the agenda':'Draft the report';
       const next=incoming?'Check the figure':'Draft the report';
       const px=114,py=766,wd=1116;
       rect(px,py,wd,66,'#08131bf2');
       bold(px+25,py+33,incoming?'KAI':'LIN',25,cols[q.to]);
       bold(px+131,py+33,old,29,mid);
       const x=px+455,xx=px+589;
       L(x,py+33,xx,py+33,cols[q.to],2.5);dot(xx,py+33,5.9,cols[q.to]);
       pen(px+624,py+33,next,32,ink,serif);
       bold(px+wd-25,py+33,incoming?'Switched':'Continued',27,cols[q.to],'right')
      })
   }
   for(let k=0;k<3;k++)alpha(spot(k),()=>{dot(...markers[k],8.8,bg);dot(...markers[k],6.4,cols[k])})
  });
  alpha(opening,()=>{
   label(1324,288,'THREE COLLEAGUES',21,gold);
   pen(1321,397,'Who can',83,ink,serif);pen(1321,489,'interrupt whom?',78,ink,serif,'left',400,530);
   L(1321,594,1438,594,gold,2.5);pen(1321,666,'One office. Three hours.',34,mid)
  });
  alpha(1-opening,()=>sidebar(s,q&&M>=q.t-.000001?q:null));
  bar(121,952,1676,M)
 }
 function sidebar(s,q){
  pen(1324,173,D.clock(M+((M%1)>.998?.002:0)),83,ink,serif);
  label(1327,248,'CURRENT TASK',20,gold);
  for(let k=0;k<3;k++)alpha(spot(k),()=>{
   let y=318+138*k,ep=D.at(k,M+1e-7),r=q&&k===q.to;
   L(1327,y-35,1827,y-35,r?cols[k]:rule,r?2.1:1.6);
   tag(1327,y+5,k,32);pen(1828,y+4,D.roles[k],25,mid,sans,'right');
   pen(1327,y+65,moving(k,s)?'Walking':ep.task,37,r?cols[k]:ink,serif,'left',400,501)
  });
  L(1327,704,1827,704,rule,1.7);
  if(q){
   let f=q.from,t=q.to;
   bold(1327,757,pair(q),32,ink);
   pen(1827,758,q.mode==='desk'?'In person':'Message',25,mid,sans,'right');
   pen(1327,818,q.what,37,gold,serif,'left',400,505);
   pen(1327,874,q.t===80?'Jo waits for Lin’s decision.':q.t===90?'Lin starts the review.':D.names[t]+({switch:' switches tasks.',defer:' defers the request.',continue:' stays on task.'})[q.reply],28,pale,sans,'left',400,505)
  }else if(M>=171){
   label(1327,763,'MORNING TOTAL',19,gold);
   pen(1327,836,'19 requests',49,ink,serif)
  }else{
   label(1327,763,'REQUESTS RECEIVED',19,gold);
   for(let k of [0,1,2]){let x=1327+178*k;pen(x,834,D.names[k],28,cols[k]);bold(x+117,834,String(Q.filter(e=>e.to===k&&e.t<=M).length),34,ink,'right')}
  }
 }
 function portrait(x,y,k,r){
   let j=ix(5.3),[u,v]=pos(j,k);
   dot(x,y,r+2,cols[k]);dot(x,y,r,'#14202a');
   C.save();C.beginPath();C.arc(x,y,r-1,0,PI*2);C.clip();
   C.translate(x,y+r*.19);C.scale(r/48,r/48);C.translate(-u*1100,-v*660);
   actor(C,j,k);C.restore()
 }
 function plot(s,requests=false,film=false){
   const t=film?180:M,x=303,w=1453,X=m=>x+w*m/180;
   title(requests?'REQUESTS':'TASKS','SIMULATED DIARIES    /    09:00 – 12:00');
   const q=activeRequest(t),selected=q&&requests&&abs(q.t-t)<.005;
   pen(87,157,requests?'Who asks whom?':'Three hours, three ways of working',62,ink,serif);
   pen(1824,155,D.clock(t),57,gold,serif,'right');
   if(!requests){
    pen(90,241,'Each block marks one continuous stretch on a primary task.',33,mid);
    pen(1825,241,'Task switches',29,mid,sans,'right')
   }else{
    pen(90,240,'Arrows point to each recipient. Totals appear on the right.',31,mid);
    L(1190,240,1245,240,gold,3.5);pen(1264,240,'In person',28,mid);
    L(1505,240,1560,240,gold,3.5,[9,8]);pen(1578,240,'Message',28,mid)
   }
   const Y=k=>requests?342+184*k:358+k*202;
   for(let k=0;k<3;k++)alpha(spot(k),()=>{
     let y=Y(k);
     tag(88,y,k,32);
     pen(88,y+47,D.roles[k],22,mid);
     let curr=D.at(k,t+1e-7);
     if(!requests){
      for(let [j,e] of D.episodes[k].entries()){
       const x0=X(e.start),x1=X(e.end),a=x1-x0-4;
       alpha(e.start>=t&&t!==0?.11:.16,()=>rect(x0,y-34,a,68,cols[k]));
       let show=clamp(X(min(e.end,t))-x0,0,a);
       if(show>0)alpha(j%2?.69:.99,()=>rect(x0,y-34,show,68,cols[k]));
       if(a>93&&show>74)pen(x0+show/2,y+2,(e.end<=t?e.end-e.start:floor(t-e.start))+' min',24,bg,sans,'center',600,show-12);
      }
      for(let e of Q)if(e.to===k&&e.t<=t){let u=X(e.t);dot(u,y-45,7,bg);dot(u,y-45,5.7,cols[e.from])}
      let n=D.episodes[k].filter(e=>e.start<=t+.00001).length-1;
      pen(1826,y,n+'',42,cols[k],serif,'right');
      pen(x,y+79,film?['90 minutes on the first draft','11 requests lead to an immediate switch','10 minutes waiting for approval'][k]:where[curr.place]+'    /    '+curr.task,30,pale,sans,'left',400,1060);
      let v=max(...D.episodes[k].map(e=>max(0,min(e.end,t)-e.start)));
      bold(1757,y+79,'Longest stretch   '+floor(v+.00001)+' min',29,cols[k],'right')
     } else{
      L(x,y,X(180),y,rule,2);
      for(let [j,e] of D.episodes[k].entries()){
       let a=X(e.start),b=X(min(e.end,t));
       if(b>a)alpha(j%2?.58:.9,()=>L(a+2,y,b-2,y,cols[k],5.3))
      }
      let incoming=Q.filter(e=>e.t<=t+1e-7&&e.to===k).length;
      pen(1827,y,incoming+'',41,cols[k],serif,'right')
     }
   });
   if(!requests){
    if(t<180)L(X(t),287,X(t),857,ink,2.2,[5,7]);
    bar(x,902,w,t);
    dot(96,1011,6,gold);pen(120,1011,'Dots mark requests in the sender’s colour. A request can arrive without a change of task.',27,mid)
   }else{
    let filtered=Q.filter(e=>e.t<=t+1e-7);
    const arrow=e=>{
     let x0=X(e.t),a=Y(e.from),b=Y(e.to),dir=Math.sign(b-a),col=cols[e.from],is=q===e;
     let al=is?1:focus!==-1&&e.from!==focus&&e.to!==focus?.15:selected?.34:.78;
     alpha(al,()=>{
      if(is){L(x0,a,x0,b,'#0e1823',13);dot(x0,b,17,'#080e13');dot(x0,b,15,ink);dot(x0,b,11,bg)}
      let w=is?5:3;
      L(x0,a,x0,b-dir*10,col,w,e.mode==='desk'?[]:[9,8]);
      dot(x0,a,is?8:6,col);
      for(let sign of [-1,1])L(x0,b-dir*9,x0+sign*(is?10:7),b-dir*(is?25:21),col,w);
      dot(x0,b,5,cols[e.to])
     })
    };
    filtered.forEach(arrow);
    bar(x,788,w,t);
    if(q){
     pen(90,924,D.clock(q.t)+'     '+pair(q),41,ink,serif);pen(90,1008,q.what,32,gold);
     let p=chName(q.to),old=D.at(q.to,q.t-.01).task,next=D.at(q.to,q.t+.01).task;
     pen(772,923,p+({defer:' defers the request',switch:' switches tasks',continue:' continues the same task'})[q.reply],42,cols[q.to],serif);
     pen(772,1008,q.reply==='switch'?old+'    →    '+next:next+(q.t===80?'    ·    Jo waits ten minutes.':''),31,mid,sans,'left',400,1044)
    }else pen(90,943,'The first request arrives at 09:08.',42,ink,serif)
   }
 }
 function results(s){
   title('TASK SWITCHING','SIMULATED DIARIES    /    09:00 – 12:00');
   pen(88,164,'Who has the power to interrupt whom?',68,ink,serif);
   pen(90,246,'All three work the same 180 minutes. Their longest stretches on one task differ.',33,mid);
   const xs=[884,1233,1582];
   for(let k=0;k<3;k++){
    let x=xs[k];portrait(x-48,375,k,55);
    pen(x+29,354,chName(k),41,cols[k],serif);
    pen(x+29,406,D.roles[k],24,mid)
   }
   for(let [i,f] of ['minutes','switches','longest','received'].entries()){
     let y=507+98*i;
     L(90,y-53,1829,y-53,rule,1.7);
     pen(92,y,['Working time','Task switches','Longest stretch on one task','Requests received'][i],34,i===2?ink:pale);
     for(let k=0;k<3;k++){
       let x=xs[k]+26,v=D.metrics[k][f];
       if(i===2)alpha(.99,()=>rect(x-109,y+32,v/90*218,4,cols[k]));
       pen(x,y-3,String(v)+(i%2===0?' min':''),43,i?cols[k]:ink,serif,'center')
     }
   }
   L(90,855,1829,855,rule,1.6);
   pen(90,917,'Kai changes tasks immediately after 11 of 12 requests. Lin makes Jo wait ten minutes.',38,ink,serif,'left',400,1735);
   pen(90,998,'A diary shows who switched. What would tell us who could say “later”?',32,gold)
 }
 function render(s,o={}){
   C.setTransform(sc,0,0,sc,0,0);C.globalAlpha=1;rect(0,0,1920,1080,bg);
   S=s;M=time(s);opt=o;focus=o.focus??-1;let v=o.view||'film';manual=v!=='film';
   if(v==='results'){results(57);return 180}
   if(v==='timeline'||v==='compare'){plot(s,v==='compare');return M}
   if(v==='film'&&s>=44.34){
     if(s>=50.45)results(s);else plot(s,false,true);
   }else{cube(s,!manual);title('AT WORK')}
   if(!manual)for(let t of [44.34,50.45])if(abs(s-t)<.33)alpha(ramp(abs(s-t),.33,0),()=>rect(0,0,1920,1080,bg));
   return M
 }
 return {time,seek,render,room}
}

const packed={"room":"work/00.webp","actors0":"work/01.webp","actors1":"work/02.webp","sides":"work/03.webp"},
  packMeta={"tracks":[[0.2236,0.4445,0.4996,0.3938,0.7768,0.4465,0],
  [0.2236,0.4451,0.4994,0.394,0.7766,0.4462,0],
  [0.2236,0.4456,0.4991,0.3941,0.7765,0.4457,0],
  [0.2235,0.4461,0.4988,0.394,0.7764,0.4452,0],
  [0.2234,0.4464,0.4986,0.3938,0.7764,0.4447,0],
  [0.2231,0.4467,0.4984,0.3934,0.7765,0.4441,0],
  [0.2229,0.4468,0.4982,0.393,0.7766,0.4436,0],
  [0.2226,0.4467,0.4981,0.3924,0.7768,0.4432,0],
  [0.2223,0.4465,0.498,0.3919,0.7771,0.4428,0],
  [0.222,0.4462,0.4981,0.3913,0.7773,0.4426,0],
  [0.2218,0.4458,0.4982,0.3908,0.7776,0.4426,0],
  [0.2216,0.4453,0.4983,0.3904,0.7779,0.4427,0],
  [0.2214,0.4447,0.4985,0.3901,0.7781,0.4429,0],
  [0.2213,0.4442,0.4988,0.3899,0.7783,0.4432,0],
  [0.2213,0.4437,0.499,0.3898,0.7784,0.4437,0],
  [0.2214,0.4432,0.4993,0.3899,0.7785,0.4442,0],
  [0.2215,0.4429,0.4995,0.3902,0.7786,0.4448,0],
  [0.2217,0.4427,0.4998,0.3905,0.7785,0.4454,0],
  [0.222,0.4427,0.5,0.391,0.7784,0.4459,0],
  [0.2222,0.4427,0.5001,0.3915,0.7783,0.4463,0],
  [0.2225,0.4429,0.5002,0.3921,0.7781,0.4466,0],
  [0.2228,0.4433,0.5002,0.3927,0.7778,0.4468,0],
  [0.2231,0.4437,0.5001,0.3932,0.7776,0.4469,0],
  [0.2234,0.4442,0.5,0.3936,0.7773,0.4467,0],
  [0.2236,0.4448,0.4999,0.3939,0.7771,0.4465,0],
  [0.2237,0.4453,0.4996,0.3941,0.7769,0.4461,0],
  [0.2237,0.4458,0.4994,0.3941,0.7767,0.4456,0],
  [0.2237,0.4462,0.4991,0.394,0.7766,0.445,0],
  [0.2236,0.4465,0.4989,0.3937,0.7765,0.4444,0],
  [0.2234,0.4467,0.4986,0.3933,0.7765,0.4439,0],
  [0.2232,0.4467,0.4984,0.3928,0.7766,0.4434,0],
  [0.2229,0.4466,0.4983,0.3922,0.7767,0.443,0],
  [0.2226,0.4463,0.4981,0.3916,0.7769,0.4427,0],
  [0.2223,0.446,0.4981,0.3911,0.7771,0.4425,0],
  [0.222,0.4455,0.4981,0.3906,0.7773,0.4425,0],
  [0.2217,0.445,0.4982,0.3902,0.7775,0.4427,0],
  [0.2215,0.4445,0.4983,0.39,0.7778,0.443,0],
  [0.2213,0.4439,0.4985,0.3898,0.778,0.4434,0],
  [0.2212,0.4435,0.4987,0.3898,0.7782,0.4439,0],
  [0.2212,0.4431,0.499,0.39,0.7783,0.4444,0],
  [0.2213,0.4429,0.4992,0.3903,0.7784,0.445,0],
  [0.2215,0.4427,0.4995,0.3907,0.7784,0.4456,0],
  [0.2217,0.4427,0.4997,0.3912,0.7784,0.4461,0],
  [0.2219,0.4429,0.4999,0.3918,0.7783,0.4465,0],
  [0.2223,0.4431,0.5,0.3923,0.7782,0.4468,0],
  [0.2226,0.4435,0.5001,0.3929,0.778,0.4469,0],
  [0.2229,0.444,0.5002,0.3934,0.7778,0.4469,0],
  [0.2232,0.4445,0.5001,0.3938,0.7776,0.4467,0],
  [0.2235,0.445,0.5,0.394,0.7774,0.4464,0],
  [0.2237,0.4455,0.4999,0.3941,0.7772,0.4459,0],
  [0.2238,0.446,0.4997,0.3941,0.777,0.4454,0],
  [0.2238,0.4463,0.4994,0.3939,0.7768,0.4448,0],
  [0.2238,0.4466,0.4992,0.3935,0.7767,0.4442,0],
  [0.2237,0.4467,0.4989,0.3931,0.7766,0.4437,0],
  [0.2234,0.4466,0.4987,0.3926,0.7766,0.4432,0],
  [0.2232,0.4464,0.4985,0.392,0.7767,0.4428,0],
  [0.2229,0.4461,0.4983,0.3914,0.7768,0.4426,0],
  [0.2225,0.4457,0.4982,0.3909,0.7769,0.4425,0],
  [0.2222,0.4452,0.4981,0.3904,0.7771,0.4425,0],
  [0.2219,0.4447,0.4981,0.3901,0.7772,0.4427,0],
  [0.2216,0.4442,0.4982,0.3899,0.7775,0.4431,0],
  [0.2214,0.4437,0.4983,0.3898,0.7777,0.4435,0],
  [0.2212,0.4433,0.4985,0.3899,0.7779,0.4441,0],
  [0.2211,0.443,0.4987,0.3901,0.778,0.4446,0],
  [0.2212,0.4428,0.4989,0.3904,0.7782,0.4452,0],
  [0.2213,0.4427,0.4992,0.3909,0.7783,0.4458,0],
  [0.2214,0.4428,0.4994,0.3914,0.7783,0.4463,0],
  [0.2217,0.443,0.4996,0.392,0.7783,0.4466,0],
  [0.222,0.4433,0.4998,0.3926,0.7783,0.4469,0],
  [0.2223,0.4438,0.5,0.3931,0.7782,0.447,0],
  [0.2227,0.4442,0.5001,0.3936,0.7781,0.4469,0],
  [0.223,0.4448,0.5001,0.3939,0.7779,0.4466,0],
  [0.2233,0.4453,0.5001,0.3941,0.7777,0.4463,0],
  [0.2236,0.4458,0.5,0.3941,0.7775,0.4458,0],
  [0.2237,0.4462,0.4999,0.394,0.7773,0.4452,0],
  [0.2239,0.4465,0.4997,0.3938,0.7771,0.4446,0],
  [0.2239,0.4466,0.4995,0.3934,0.777,0.444,0],
  [0.2238,0.4467,0.4993,0.3929,0.7768,0.4435,0],
  [0.2237,0.4465,0.499,0.3923,0.7768,0.443,0],
  [0.2234,0.4463,0.4988,0.3918,0.7767,0.4427,0],
  [0.2231,0.4459,0.4986,0.3912,0.7767,0.4425,0],
  [0.2228,0.4455,0.4984,0.3907,0.7768,0.4424,0],
  [0.2225,0.4449,0.4983,0.3903,0.7769,0.4425,0],
  [0.2221,0.4444,0.4982,0.39,0.777,0.4428,0],
  [0.2218,0.4439,0.4982,0.3898,0.7772,0.4432,0],
  [0.2215,0.4435,0.4982,0.3898,0.7749,0.4392,0],
  [0.2213,0.4431,0.4983,0.3899,0.7637,0.4224,0],
  [0.2212,0.4429,0.4984,0.3902,0.7564,0.3981,0],
  [0.2211,0.4428,0.4986,0.3906,0.7521,0.3804,0],
  [0.2211,0.4428,0.4989,0.3911,0.7475,0.3673,0],
  [0.2213,0.4429,0.4991,0.3916,0.7425,0.3586,0],
  [0.2215,0.4432,0.4993,0.3922,0.7367,0.3559,0],
  [0.2217,0.4436,0.4996,0.3928,0.7306,0.3552,0],
  [0.222,0.444,0.4998,0.3933,0.7246,0.3539,0],
  [0.2224,0.4445,0.4999,0.3937,0.7187,0.352,0],
  [0.2227,0.445,0.5,0.394,0.7128,0.3495,0],
  [0.2231,0.4455,0.5001,0.3942,0.7067,0.3472,0],
  [0.2234,0.446,0.5001,0.3941,0.7003,0.3451,0],
  [0.2236,0.4463,0.5,0.394,0.6938,0.3423,0],
  [0.2238,0.4466,0.4999,0.3937,0.6873,0.3397,0],
  [0.2239,0.4467,0.4998,0.3932,0.6809,0.3379,0],
  [0.2239,0.4466,0.4996,0.3927,0.6744,0.3372,0],
  [0.2238,0.4464,0.4993,0.3921,0.6679,0.3376,0],
  [0.2236,0.4461,0.4991,0.3915,0.6615,0.3386,0],
  [0.2234,0.4457,0.4989,0.391,0.6551,0.3399,0],
  [0.2231,0.4452,0.4986,0.3905,0.6487,0.3411,0],
  [0.2227,0.4447,0.4984,0.3901,0.6421,0.3419,0],
  [0.2224,0.4441,0.4983,0.3899,0.6356,0.3418,0],
  [0.222,0.4437,0.4982,0.3898,0.6292,0.3416,0],
  [0.2217,0.4433,0.4982,0.3898,0.6228,0.3414,0],
  [0.2215,0.443,0.4982,0.39,0.6223,0.3415,0],
  [0.2213,0.4428,0.4983,0.3903,0.6223,0.3416,0],
  [0.2211,0.4427,0.4984,0.3908,0.6224,0.3417,0],
  [0.2211,0.4428,0.4986,0.3913,0.6224,0.3418,0],
  [0.2212,0.4431,0.4992,0.3919,0.6225,0.3419,0],
  [0.2213,0.4434,0.5012,0.3924,0.6225,0.3419,0],
  [0.2215,0.4438,0.5042,0.3925,0.6225,0.342,0],
  [0.2218,0.4443,0.5071,0.3919,0.6225,0.342,0],
  [0.2221,0.4448,0.5094,0.3911,0.6225,0.342,0],
  [0.2225,0.4453,0.5107,0.3905,0.6225,0.342,0],
  [0.2228,0.4458,0.511,0.3904,0.6225,0.3419,0],
  [0.2231,0.4462,0.5111,0.3903,0.6225,0.3419,0],
  [0.2234,0.4465,0.511,0.3901,0.6224,0.3418,0],
  [0.2236,0.4467,0.5108,0.3898,0.6224,0.3417,0],
  [0.2238,0.4467,0.5104,0.3894,0.6224,0.3416,0],
  [0.2239,0.4466,0.51,0.3891,0.6223,0.3415,0],
  [0.2239,0.4463,0.5095,0.3887,0.6223,0.3414,0],
  [0.2237,0.4459,0.5089,0.3884,0.6222,0.3413,0],
  [0.2236,0.4454,0.5084,0.3882,0.6222,0.3413,0],
  [0.2233,0.4449,0.5079,0.388,0.6222,0.3412,0],
  [0.223,0.4444,0.5075,0.3879,0.6222,0.3411,0],
  [0.2227,0.4439,0.5072,0.3879,0.6222,0.3411,0],
  [0.2223,0.4434,0.507,0.3879,0.6222,0.3411,0],
  [0.222,0.443,0.5069,0.3881,0.6222,0.3411,0],
  [0.2217,0.4428,0.507,0.3884,0.6222,0.3412,0],
  [0.2214,0.4427,0.507,0.3888,0.6223,0.3412,0],
  [0.2213,0.4427,0.5067,0.3894,0.6223,0.3413,0],
  [0.2212,0.4429,0.5062,0.3903,0.6224,0.3414,0],
  [0.2211,0.4432,0.5053,0.3912,0.6224,0.3415,0],
  [0.2212,0.4436,0.5041,0.3922,0.6225,0.3417,0],
  [0.2214,0.444,0.5028,0.393,0.6225,0.3418,0],
  [0.2216,0.4446,0.5015,0.3936,0.6225,0.3419,0],
  [0.2219,0.4451,0.5004,0.394,0.6243,0.3424,0],
  [0.2222,0.4456,0.4998,0.3941,0.6414,0.3495,0],
  [0.2225,0.4461,0.4999,0.3942,0.6621,0.3392,0],
  [0.2229,0.4464,0.5,0.394,0.6735,0.3436,0],
  [0.2232,0.4467,0.5001,0.3937,0.6848,0.3495,0],
  [0.2234,0.4468,0.5002,0.3933,0.6958,0.3542,0],
  [0.2236,0.4467,0.5001,0.3928,0.7068,0.3565,0],
  [0.2238,0.4465,0.5,0.3922,0.7177,0.3574,0],
  [0.2238,0.4462,0.4999,0.3916,0.7286,0.3592,0],
  [0.2238,0.4457,0.4997,0.3911,0.7396,0.3634,0],
  [0.2237,0.4452,0.4995,0.3906,0.7508,0.3691,0],
  [0.2235,0.4446,0.4992,0.3902,0.7629,0.3809,0],
  [0.2232,0.4441,0.499,0.3899,0.7763,0.4003,0],
  [0.2229,0.4436,0.4987,0.3898,0.7838,0.4278,0],
  [0.2226,0.4432,0.4985,0.3898,0.777,0.4432,0],
  [0.2223,0.4428,0.4983,0.3899,0.7766,0.4443,0],
  [0.222,0.4427,0.4982,0.3902,0.7766,0.4448,0],
  [0.2217,0.4426,0.4981,0.3907,0.7768,0.4454,0],
  [0.2215,0.4427,0.4981,0.3912,0.7769,0.446,0],
  [0.2213,0.443,0.4982,0.3917,0.7771,0.4464,0],
  [0.2212,0.4433,0.4983,0.3923,0.7773,0.4467,0],
  [0.2212,0.4438,0.4984,0.3929,0.7776,0.4469,0],
  [0.2213,0.4443,0.4986,0.3934,0.7778,0.4469,0],
  [0.2215,0.4448,0.4989,0.3938,0.778,0.4468,0],
  [0.2217,0.4454,0.4991,0.394,0.7782,0.4465,0],
  [0.2219,0.4459,0.4994,0.3942,0.7784,0.4461,0],
  [0.2223,0.4463,0.4996,0.3941,0.7785,0.4456,0],
  [0.2226,0.4466,0.4998,0.3939,0.7785,0.445,0],
  [0.2229,0.4468,0.5,0.3936,0.7785,0.4444,0],
  [0.2232,0.4468,0.5001,0.3931,0.7784,0.4438,0],
  [0.2234,0.4467,0.5002,0.3926,0.7782,0.4433,0],
  [0.2236,0.4464,0.5002,0.392,0.7781,0.4429,0],
  [0.2237,0.446,0.5001,0.3914,0.7778,0.4426,0],
  [0.2237,0.4455,0.5,0.3909,0.7776,0.4425,0],
  [0.2237,0.445,0.4998,0.3904,0.7773,0.4425,0],
  [0.2236,0.4444,0.4996,0.39,0.7771,0.4427,0],
  [0.2234,0.4438,0.4993,0.3898,0.7769,0.443,0],
  [0.2231,0.4433,0.499,0.3898,0.7767,0.4434,0],
  [0.2229,0.4429,0.4988,0.3898,0.7766,0.4439,0],
  [0.2226,0.4427,0.4985,0.3901,0.7765,0.4445,0],
  [0.2223,0.4425,0.4983,0.3904,0.7765,0.4451,0],
  [0.222,0.4426,0.4982,0.3909,0.7765,0.4456,0],
  [0.2217,0.4427,0.4981,0.3914,0.7766,0.4461,0],
  [0.2215,0.443,0.4981,0.392,0.7768,0.4465,0],
  [0.2214,0.4435,0.4981,0.3926,0.777,0.4468,0],
  [0.2213,0.444,0.4982,0.3931,0.7773,0.4469,0],
  [0.2213,0.4445,0.4984,0.3936,0.7775,0.4469,0],
  [0.2214,0.4451,0.4986,0.3939,0.7778,0.4467,0],
  [0.2216,0.4456,0.4988,0.3941,0.778,0.4463,0],
  [0.2218,0.4461,0.4991,0.3942,0.7783,0.4459,0],
  [0.222,0.4465,0.4994,0.3941,0.7784,0.4453,0],
  [0.2223,0.4468,0.4996,0.3938,0.7786,0.4447,0],
  [0.2226,0.4469,0.4998,0.3934,0.7786,0.4442,0],
  [0.2229,0.4469,0.5,0.3929,0.7786,0.4436,0],
  [0.2231,0.4467,0.5002,0.3923,0.7785,0.4432,0],
  [0.2233,0.4463,0.5002,0.3918,0.7784,0.4428,0],
  [0.2235,0.4459,0.5002,0.3912,0.7782,0.4426,0],
  [0.2236,0.4453,0.5002,0.3907,0.7779,0.4425,0],
  [0.2236,0.4447,0.5,0.3902,0.7776,0.4426,0],
  [0.2236,0.4441,0.4998,0.3899,0.7774,0.4428,0],
  [0.2235,0.4436,0.4996,0.3898,0.7771,0.4432,0],
  [0.2233,0.4431,0.4993,0.3898,0.7768,0.4436,0],
  [0.2231,0.4427,0.4991,0.3899,0.7766,0.4442,0],
  [0.2228,0.4425,0.4988,0.3902,0.7765,0.4447,0],
  [0.2226,0.4424,0.4985,0.3906,0.7764,0.4453,0],
  [0.2223,0.4425,0.4983,0.3911,0.7763,0.4458,0],
  [0.222,0.4428,0.4982,0.3916,0.7764,0.4463,0],
  [0.2218,0.4431,0.4981,0.3922,0.7765,0.4466,0],
  [0.2216,0.4436,0.498,0.3928,0.7767,0.4468,0],
  [0.2215,0.4442,0.498,0.3933,0.777,0.4469,0],
  [0.2214,0.4447,0.4981,0.3937,0.7772,0.4467,0],
  [0.2214,0.4453,0.4983,0.394,0.7775,0.4465,0],
  [0.2215,0.4459,0.4985,0.3942,0.7778,0.4461,0],
  [0.2216,0.4464,0.4988,0.3941,0.7756,0.4415,0],
  [0.2218,0.4467,0.499,0.394,0.7523,0.4191,0],
  [0.2221,0.4469,0.4993,0.3936,0.7328,0.3955,0],
  [0.2223,0.447,0.4996,0.3932,0.7142,0.3807,0],
  [0.2226,0.4469,0.4998,0.3927,0.6942,0.3647,0],
  [0.2228,0.4466,0.5,0.3921,0.6731,0.3607,0],
  [0.223,0.4462,0.5002,0.3915,0.6522,0.3688,0],
  [0.2232,0.4457,0.5003,0.3909,0.6466,0.385,0],
  [0.2234,0.4451,0.5003,0.3905,0.6505,0.4051,0],
  [0.2235,0.4445,0.5002,0.3901,0.6496,0.4328,0],
  [0.2235,0.4439,0.5001,0.3898,0.6467,0.4577,0],
  [0.2235,0.4433,0.4999,0.3897,0.6427,0.4752,0],
  [0.2234,0.4429,0.4996,0.3898,0.6397,0.4994,0],
  [0.2232,0.4426,0.4994,0.39,0.639,0.5273,0],
  [0.223,0.4424,0.4991,0.3903,0.6405,0.5468,0],
  [0.2228,0.4424,0.4988,0.3908,0.6468,0.5683,0],
  [0.2226,0.4425,0.4985,0.3913,0.6466,0.5957,0],
  [0.2223,0.4428,0.4983,0.3919,0.6462,0.6151,0],
  [0.2221,0.4432,0.4981,0.3925,0.6476,0.6221,0],
  [0.2219,0.4438,0.498,0.393,0.6477,0.622,0],
  [0.2217,0.4443,0.498,0.3935,0.6479,0.6221,0],
  [0.2216,0.445,0.498,0.3939,0.648,0.6222,0],
  [0.2216,0.4456,0.4981,0.3941,0.6483,0.6224,0],
  [0.2216,0.4461,0.4983,0.3942,0.6485,0.6226,0],
  [0.2216,0.4466,0.4985,0.3941,0.6487,0.6228,0],
  [0.2217,0.4469,0.4987,0.3939,0.6488,0.6231,0],
  [0.2219,0.4471,0.499,0.3935,0.649,0.6234,0],
  [0.2221,0.4471,0.4993,0.393,0.6491,0.6237,0],
  [0.2223,0.4469,0.4996,0.3924,0.647,0.623,0],
  [0.2225,0.4466,0.4999,0.3918,0.6298,0.6144,0],
  [0.2227,0.4461,0.5001,0.3912,0.6129,0.6058,0],
  [0.2229,0.4455,0.5002,0.3907,0.5967,0.5958,0],
  [0.2231,0.4449,0.5003,0.3903,0.5813,0.5807,0],
  [0.2233,0.4443,0.5003,0.39,0.5643,0.5702,0],
  [0.2233,0.4437,0.5002,0.3898,0.5466,0.5682,0],
  [0.2234,0.4431,0.5001,0.3897,0.5282,0.5643,0],
  [0.2234,0.4427,0.4999,0.3899,0.5094,0.5596,0],
  [0.2233,0.4424,0.4997,0.3901,0.4908,0.561,0],
  [0.2232,0.4423,0.4994,0.3905,0.4722,0.5611,0],
  [0.223,0.4423,0.4991,0.391,0.4536,0.5517,0],
  [0.2229,0.4425,0.4988,0.3916,0.435,0.5447,0],
  [0.2226,0.4429,0.4985,0.3922,0.4164,0.5468,0],
  [0.2224,0.4434,0.4983,0.3927,0.3978,0.5462,0],
  [0.2222,0.4439,0.4981,0.3933,0.3793,0.5387,0],
  [0.222,0.4445,0.498,0.3937,0.3611,0.536,0],
  [0.2219,0.4452,0.4979,0.394,0.359,0.5187,0],
  [0.2218,0.4458,0.498,0.3942,0.3604,0.4928,0],
  [0.2217,0.4463,0.4981,0.3942,0.3594,0.469,0],
  [0.2217,0.4467,0.4982,0.394,0.3568,0.4534,0],
  [0.2217,0.447,0.4985,0.3937,0.3524,0.4347,0],
  [0.2217,0.4471,0.4987,0.3933,0.3463,0.4107,0],
  [0.2219,0.4471,0.499,0.3927,0.3391,0.4018,0],
  [0.222,0.4468,0.4993,0.3922,0.3365,0.3834,0],
  [0.2222,0.4465,0.4996,0.3916,0.3339,0.3632,0],
  [0.2224,0.4459,0.4999,0.391,0.3337,0.3617,0],
  [0.2226,0.4453,0.5001,0.3905,0.3337,0.3618,0],
  [0.2228,0.4447,0.5002,0.3901,0.3337,0.3618,0],
  [0.223,0.4441,0.5003,0.3898,0.3336,0.3616,0],
  [0.2231,0.4435,0.5003,0.3897,0.3336,0.3614,0],
  [0.2232,0.4429,0.5003,0.3898,0.3336,0.361,0],
  [0.2233,0.4426,0.5001,0.39,0.3335,0.3607,0],
  [0.2233,0.4423,0.4999,0.3903,0.3334,0.3602,0],
  [0.2233,0.4423,0.4997,0.3907,0.3334,0.3598,0],
  [0.2232,0.4423,0.4994,0.3912,0.3334,0.3594,0],
  [0.2231,0.4426,0.4991,0.3918,0.3333,0.359,0],
  [0.2229,0.443,0.4988,0.3924,0.3333,0.3587,0],
  [0.2227,0.4435,0.4985,0.393,0.3333,0.3585,0],
  [0.2226,0.4441,0.4983,0.3935,0.3333,0.3584,0],
  [0.2224,0.4447,0.4981,0.3939,0.3333,0.3584,0],
  [0.2222,0.4454,0.498,0.3941,0.3333,0.3585,0],
  [0.222,0.446,0.4979,0.3942,0.3334,0.3587,0],
  [0.2219,0.4465,0.498,0.3942,0.3334,0.359,0],
  [0.2218,0.4469,0.4981,0.3939,0.3335,0.3594,0],
  [0.2217,0.4471,0.4982,0.3936,0.3335,0.3598,0],
  [0.2217,0.4472,0.4985,0.3931,0.3336,0.3603,0],
  [0.2217,0.4471,0.4987,0.3925,0.3336,0.3607,0],
  [0.2218,0.4468,0.499,0.3919,0.3337,0.3611,0],
  [0.2219,0.4463,0.4993,0.3913,0.3337,0.3615,0],
  [0.2221,0.4458,0.4996,0.3907,0.3337,0.3617,0],
  [0.2223,0.4452,0.4999,0.3903,0.3337,0.3619,0],
  [0.2225,0.4445,0.5001,0.3899,0.3337,0.3619,0],
  [0.2226,0.4439,0.5002,0.3897,0.3337,0.3618,0],
  [0.2228,0.4433,0.5003,0.3897,0.3337,0.3617,0],
  [0.223,0.4428,0.5003,0.3898,0.3336,0.3614,0],
  [0.2231,0.4424,0.5003,0.3901,0.3336,0.361,0],
  [0.2232,0.4423,0.5001,0.3904,0.3335,0.3605,0],
  [0.2233,0.4422,0.4999,0.3909,0.3334,0.3601,0],
  [0.2233,0.4424,0.4997,0.3915,0.3334,0.3596,0],
  [0.2232,0.4427,0.4994,0.3921,0.3333,0.3592,0],
  [0.2231,0.4431,0.4991,0.3927,0.3333,0.3588,0],
  [0.223,0.4437,0.4988,0.3932,0.3333,0.3585,0],
  [0.2229,0.4443,0.4985,0.3937,0.3333,0.3583,0],
  [0.2227,0.4449,0.4983,0.394,0.3333,0.3582,0],
  [0.2225,0.4456,0.4981,0.3942,0.3333,0.3583,0],
  [0.2223,0.4462,0.498,0.3942,0.3333,0.3584,0],
  [0.2221,0.4466,0.4979,0.3941,0.3334,0.3587,0],
  [0.222,0.447,0.498,0.3938,0.3334,0.3591,0],
  [0.2219,0.4472,0.4981,0.3934,0.3335,0.3595,0],
  [0.2218,0.4472,0.4982,0.3928,0.3335,0.36,0],
  [0.2217,0.447,0.4985,0.3922,0.3336,0.3605,0],
  [0.2217,0.4467,0.4987,0.3916,0.3336,0.3609,0],
  [0.2221,0.4462,0.499,0.391,0.3337,0.3613,0],
  [0.2237,0.4453,0.4993,0.3905,0.3337,0.3617,0],
  [0.2258,0.444,0.4996,0.3901,0.3337,0.3619,0],
  [0.2278,0.4424,0.4999,0.3898,0.3337,0.362,0],
  [0.2293,0.4408,0.5001,0.3897,0.3337,0.362,0],
  [0.2301,0.4395,0.5002,0.3897,0.3337,0.3619,0],
  [0.2303,0.4388,0.5003,0.3899,0.3337,0.3616,0],
  [0.2302,0.4384,0.5003,0.3902,0.3336,0.3613,0],
  [0.2302,0.4382,0.5003,0.3906,0.3336,0.3609,0],
  [0.2302,0.4382,0.5001,0.3912,0.3335,0.3604,0],
  [0.2304,0.4384,0.4999,0.3918,0.3334,0.3599,0],
  [0.2305,0.4387,0.4997,0.3924,0.3334,0.3594,0],
  [0.2307,0.4391,0.4994,0.3929,0.3333,0.359,0],
  [0.2309,0.4396,0.4991,0.3935,0.3333,0.3586,0],
  [0.2311,0.4402,0.4988,0.3939,0.3333,0.3583,0],
  [0.2313,0.4408,0.4985,0.3942,0.3333,0.3582,0],
  [0.2315,0.4415,0.4983,0.3943,0.3333,0.3582,0],
  [0.2316,0.442,0.4981,0.3942,0.3333,0.3583,0],
  [0.2317,0.4425,0.498,0.394,0.3333,0.3585,0],
  [0.2317,0.4428,0.4979,0.3937,0.3334,0.3588,0],
  [0.2317,0.443,0.498,0.3932,0.3334,0.3592,0],
  [0.2316,0.4431,0.4981,0.3926,0.3335,0.3597,0],
  [0.2315,0.4429,0.4982,0.392,0.3335,0.3602,0],
  [0.2313,0.4426,0.4985,0.3914,0.3336,0.3606,0],
  [0.231,0.4422,0.4987,0.3908,0.3336,0.3611,0],
  [0.2308,0.4417,0.499,0.3903,0.3337,0.3615,0],
  [0.2305,0.4411,0.4993,0.3899,0.3337,0.3618,0],
  [0.2303,0.4405,0.4996,0.3897,0.3337,0.362,0],
  [0.2294,0.4404,0.4999,0.3896,0.337,0.3424,0],
  [0.228,0.4408,0.5001,0.3897,0.3443,0.3098,0],
  [0.2262,0.4414,0.5002,0.3899,0.3563,0.2797,0],
  [0.2244,0.4418,0.5003,0.3903,0.3655,0.2507,0],
  [0.2232,0.4421,0.5003,0.3908,0.3737,0.2304,0],
  [0.223,0.4423,0.5002,0.3914,0.4009,0.2234,0],
  [0.2232,0.4426,0.5001,0.392,0.4274,0.2275,0],
  [0.2233,0.443,0.4999,0.3926,0.4536,0.2254,0],
  [0.2234,0.4435,0.4997,0.3932,0.4799,0.2252,0],
  [0.2234,0.4441,0.4994,0.3937,0.5059,0.2269,0],
  [0.2234,0.4447,0.4991,0.3941,0.5321,0.2206,0],
  [0.2233,0.4454,0.4988,0.3943,0.558,0.2328,0],
  [0.2232,0.446,0.4985,0.3943,0.5829,0.2375,0],
  [0.223,0.4465,0.4983,0.3942,0.6054,0.2484,0],
  [0.2228,0.4469,0.4981,0.394,0.616,0.2722,0],
  [0.2225,0.4471,0.498,0.3935,0.6202,0.2958,0],
  [0.2223,0.4472,0.498,0.393,0.6183,0.3213,0],
  [0.2221,0.4471,0.498,0.3924,0.6223,0.3408,0],
  [0.2219,0.4468,0.4981,0.3917,0.6223,0.3413,0],
  [0.2217,0.4463,0.4983,0.3911,0.6224,0.3418,0],
  [0.2216,0.4458,0.4997,0.3906,0.6224,0.3423,0],
  [0.2215,0.4452,0.5029,0.3898,0.6225,0.3427,0],
  [0.2215,0.4445,0.506,0.3884,0.6225,0.3431,0],
  [0.2216,0.4439,0.5078,0.3872,0.6226,0.3433,0],
  [0.2217,0.4433,0.5081,0.3869,0.6226,0.3435,0],
  [0.2219,0.4428,0.5083,0.3869,0.6226,0.3435,0],
  [0.2221,0.4425,0.5085,0.3871,0.6226,0.3434,0],
  [0.2223,0.4423,0.5088,0.3874,0.6225,0.3432,0],
  [0.2225,0.4422,0.5091,0.3878,0.6225,0.3429,0],
  [0.2228,0.4424,0.5094,0.3883,0.6225,0.3424,0],
  [0.223,0.4427,0.5097,0.3889,0.6224,0.342,0],
  [0.2232,0.4431,0.5099,0.3895,0.6224,0.3415,0],
  [0.2234,0.4437,0.5101,0.39,0.6223,0.341,0],
  [0.2235,0.4443,0.5097,0.3908,0.6223,0.3405,0],
  [0.2235,0.445,0.5083,0.3921,0.6222,0.3402,0],
  [0.2235,0.4456,0.5058,0.3934,0.6222,0.3399,0],
  [0.2234,0.4461,0.5028,0.3942,0.6291,0.3417,0],
  [0.2233,0.4466,0.5,0.3942,0.6574,0.3421,0],
  [0.2231,0.4469,0.4984,0.3939,0.6704,0.3443,0],
  [0.2229,0.4471,0.4982,0.3934,0.6833,0.3507,0],
  [0.2226,0.4471,0.498,0.3928,0.696,0.3556,0],
  [0.2223,0.4469,0.498,0.3921,0.7086,0.3574,0],
  [0.2221,0.4466,0.498,0.3915,0.7212,0.3579,0],
  [0.2218,0.4461,0.4981,0.3908,0.7339,0.3604,0],
  [0.2216,0.4456,0.4983,0.3903,0.7467,0.3658,0],
  [0.2215,0.4449,0.4985,0.3899,0.7602,0.3757,0],
  [0.2214,0.4443,0.4987,0.3896,0.7755,0.3965,0],
  [0.2214,0.4437,0.499,0.3895,0.7854,0.4281,0],
  [0.2215,0.4431,0.4993,0.3895,0.7786,0.4439,0],
  [0.2216,0.4427,0.4996,0.3898,0.7787,0.4446,0],
  [0.2217,0.4424,0.4998,0.3901,0.7786,0.4452,0],
  [0.222,0.4423,0.5,0.3906,0.7785,0.4458,0],
  [0.2222,0.4423,0.5001,0.3912,0.7783,0.4464,0],
  [0.2225,0.4425,0.5002,0.3919,0.7781,0.4468,0],
  [0.2228,0.4429,0.5002,0.3925,0.7779,0.4471,0],
  [0.223,0.4434,0.5002,0.3931,0.7776,0.4472,0],
  [0.2233,0.4439,0.5001,0.3937,0.7773,0.4471,0],
  [0.2235,0.4446,0.4999,0.3941,0.777,0.4469,0],
  [0.2236,0.4452,0.4997,0.3944,0.7768,0.4465,0],
  [0.2236,0.4458,0.4994,0.3945,0.7766,0.446,0],
  [0.2236,0.4463,0.4991,0.3944,0.7765,0.4453,0],
  [0.2235,0.4467,0.4989,0.3941,0.7764,0.4447,0],
  [0.2234,0.447,0.4986,0.3937,0.7764,0.444,0],
  [0.2232,0.4471,0.4984,0.3932,0.7765,0.4434,0],
  [0.2229,0.447,0.4982,0.3925,0.7766,0.4428,0],
  [0.2226,0.4468,0.4981,0.3919,0.7768,0.4424,0],
  [0.2223,0.4464,0.498,0.3912,0.7768,0.4417,0],
  [0.222,0.4459,0.4981,0.3906,0.7612,0.4263,0],
  [0.2218,0.4453,0.4982,0.3901,0.7375,0.4002,0],
  [0.2216,0.4447,0.4983,0.3897,0.7156,0.3845,0],
  [0.2214,0.444,0.4985,0.3895,0.6926,0.368,0],
  [0.2213,0.4434,0.4987,0.3894,0.6686,0.3666,0],
  [0.2213,0.4429,0.499,0.3895,0.6453,0.3759,0],
  [0.2213,0.4426,0.4993,0.3898,0.6418,0.3924,0],
  [0.2215,0.4423,0.4995,0.3903,0.6458,0.419,0],
  [0.2217,0.4423,0.4997,0.3908,0.6445,0.4501,0],
  [0.2219,0.4424,0.4999,0.3914,0.6414,0.471,0],
  [0.2222,0.4427,0.5001,0.3921,0.6389,0.4971,0],
  [0.2225,0.4431,0.5002,0.3928,0.6393,0.5284,0],
  [0.2228,0.4436,0.5002,0.3934,0.6446,0.5491,0],
  [0.2231,0.4442,0.5001,0.3939,0.6495,0.5771,0],
  [0.2234,0.4448,0.5,0.3943,0.6468,0.605,0],
  [0.2236,0.4455,0.4999,0.3945,0.6482,0.6224,0],
  [0.2237,0.446,0.4997,0.3945,0.648,0.6221,0],
  [0.2265,0.4413,0.4994,0.3944,0.6478,0.6219,0],
  [0.2463,0.4258,0.4992,0.394,0.6476,0.6218,0],
  [0.2639,0.404,0.4977,0.3916,0.6475,0.6218,0],
  [0.2782,0.391,0.4831,0.382,0.6474,0.6218,0],
  [0.2933,0.3817,0.4607,0.3669,0.6474,0.622,0],
  [0.309,0.3725,0.4418,0.3554,0.6475,0.6222,0],
  [0.3256,0.3737,0.4225,0.3429,0.6476,0.6225,0],
  [0.341,0.3817,0.4025,0.3319,0.6477,0.6228,0],
  [0.3506,0.3886,0.3822,0.3401,0.6479,0.6231,0],
  [0.3499,0.4035,0.3691,0.3537,0.6481,0.6234,0],
  [0.3506,0.424,0.3762,0.3739,0.6483,0.6237,0],
  [0.3512,0.448,0.3806,0.3999,0.6485,0.624,0],
  [0.3504,0.4662,0.3815,0.4267,0.6487,0.6242,0],
  [0.3494,0.4809,0.381,0.4449,0.6489,0.6243,0],
  [0.3491,0.5016,0.3811,0.4679,0.649,0.6244,0],
  [0.3504,0.5255,0.3834,0.4964,0.6491,0.6243,0],
  [0.3535,0.5433,0.3897,0.5154,0.6491,0.6242,0],
  [0.3587,0.5568,0.4006,0.5271,0.6491,0.624,0],
  [0.3685,0.5702,0.4219,0.5359,0.6491,0.6238,0],
  [0.3856,0.5798,0.4414,0.543,0.649,0.6235,0],
  [0.4012,0.5861,0.4606,0.547,0.6488,0.6232,0],
  [0.4165,0.5922,0.4802,0.5583,0.6486,0.6229,0],
  [0.4323,0.6038,0.5003,0.5679,0.6484,0.6226,0],
  [0.4494,0.6135,0.5203,0.571,0.6482,0.6223,0],
  [0.4659,0.6204,0.5346,0.5899,0.648,0.6221,0],
  [0.4704,0.6224,0.5461,0.6102,0.6478,0.622,0],
  [0.4703,0.6222,0.5591,0.6256,0.6476,0.6219,0],
  [0.4702,0.6222,0.5588,0.6256,0.6475,0.6219,0],
  [0.4701,0.6221,0.5585,0.6256,0.6475,0.622,0],
  [0.4699,0.6222,0.5583,0.6256,0.6475,0.6222,0],
  [0.4697,0.6223,0.5581,0.6257,0.6475,0.6224,0],
  [0.4695,0.6224,0.5579,0.6259,0.6476,0.6227,0],
  [0.4693,0.6226,0.5578,0.626,0.6477,0.6229,0],
  [0.4691,0.6229,0.5578,0.6262,0.6479,0.6232,0],
  [0.4689,0.6231,0.5578,0.6264,0.6481,0.6235,0],
  [0.4688,0.6234,0.558,0.6266,0.6483,0.6238,0],
  [0.4687,0.6236,0.5581,0.6267,0.6485,0.624,0],
  [0.4687,0.6238,0.5583,0.6269,0.6487,0.6241,0],
  [0.4687,0.624,0.5586,0.627,0.6489,0.6242,0],
  [0.4688,0.6241,0.5588,0.627,0.649,0.6242,0],
  [0.4689,0.6241,0.5591,0.627,0.6491,0.6241,0],
  [0.4691,0.6241,0.5594,0.627,0.6491,0.624,0],
  [0.4692,0.624,0.5596,0.6269,0.6491,0.6238,0],
  [0.4694,0.6239,0.5598,0.6267,0.6491,0.6236,0],
  [0.4697,0.6237,0.5599,0.6266,0.649,0.6233,0],
  [0.4699,0.6234,0.56,0.6264,0.6488,0.623,0],
  [0.47,0.6231,0.56,0.6262,0.6486,0.6228,0],
  [0.4702,0.6229,0.5599,0.626,0.6484,0.6225,0],
  [0.4703,0.6226,0.5598,0.6259,0.6482,0.6223,0],
  [0.4704,0.6224,0.5596,0.6257,0.648,0.6222,0],
  [0.4704,0.6222,0.5594,0.6256,0.6478,0.6221,0],
  [0.4703,0.622,0.5591,0.6256,0.6477,0.6221,0],
  [0.4702,0.622,0.5589,0.6256,0.6476,0.6221,0],
  [0.4701,0.622,0.5586,0.6256,0.6475,0.6222,0],
  [0.4699,0.622,0.5583,0.6258,0.6475,0.6224,0],
  [0.4697,0.6222,0.5581,0.6259,0.6475,0.6226,0],
  [0.4695,0.6224,0.558,0.6261,0.6476,0.6228,0],
  [0.4693,0.6227,0.5578,0.6262,0.6477,0.6231,0],
  [0.4691,0.623,0.5512,0.6236,0.6479,0.6233,0],
  [0.4689,0.6233,0.5218,0.6098,0.648,0.6236,0],
  [0.4688,0.6236,0.4944,0.5882,0.6482,0.6237,0],
  [0.4687,0.6238,0.4701,0.5692,0.6485,0.6239,0],
  [0.4687,0.6241,0.4427,0.5634,0.6486,0.624,0],
  [0.4687,0.6242,0.4149,0.5477,0.6488,0.624,0],
  [0.4688,0.6243,0.3962,0.5289,0.649,0.624,0],
  [0.4689,0.6243,0.3826,0.4931,0.6491,0.6239,0],
  [0.469,0.6242,0.3773,0.4697,0.6491,0.6238,0],
  [0.4692,0.6241,0.3735,0.4315,0.6491,0.6236,0],
  [0.4694,0.6239,0.3707,0.4049,0.6491,0.6234,0],
  [0.4696,0.6236,0.3722,0.3678,0.649,0.6232,0],
  [0.4698,0.6233,0.3745,0.3393,0.6488,0.6229,0],
  [0.47,0.623,0.382,0.3135,0.6487,0.6227,0],
  [0.4702,0.6227,0.4141,0.319,0.6485,0.6226,0],
  [0.4703,0.6224,0.4454,0.3334,0.6483,0.6224,0],
  [0.4704,0.6221,0.4766,0.3509,0.648,0.6223,0],
  [0.4704,0.622,0.5025,0.3748,0.6479,0.6223,0],
  [0.4703,0.6218,0.501,0.3893,0.6477,0.6223,0],
  [0.4703,0.6218,0.4991,0.3909,0.6476,0.6223,0],
  [0.4701,0.6219,0.4989,0.3903,0.6475,0.6225,0],
  [0.47,0.622,0.4987,0.3898,0.6475,0.6226,0],
  [0.4698,0.6222,0.4985,0.3894,0.6475,0.6228,0],
  [0.4695,0.6225,0.4983,0.3892,0.6476,0.623,0],
  [0.4693,0.6228,0.4982,0.3893,0.6477,0.6232,0],
  [0.4691,0.6231,0.4982,0.3895,0.6478,0.6234,0],
  [0.469,0.6235,0.4982,0.3898,0.648,0.6235,0],
  [0.4688,0.6238,0.4982,0.3904,0.6482,0.6237,0],
  [0.4687,0.624,0.4984,0.391,0.6484,0.6237,0],
  [0.4687,0.6243,0.4985,0.3917,0.6486,0.6238,0],
  [0.4687,0.6244,0.4987,0.3924,0.6488,0.6238,0],
  [0.4687,0.6244,0.499,0.3931,0.6489,0.6238,0],
  [0.4689,0.6244,0.4992,0.3937,0.649,0.6237,0],
  [0.469,0.6243,0.4995,0.3942,0.6491,0.6236,0],
  [0.4692,0.6241,0.4997,0.3945,0.6491,0.6234,0],
  [0.4694,0.6238,0.4999,0.3947,0.6491,0.6233,0],
  [0.4696,0.6235,0.5,0.3946,0.649,0.6231,0],
  [0.4698,0.6232,0.5001,0.3944,0.6488,0.6229,0],
  [0.47,0.6228,0.5001,0.394,0.6487,0.6228,0],
  [0.4702,0.6225,0.5001,0.3935,0.6485,0.6226,0],
  [0.4703,0.6222,0.5,0.3928,0.6483,0.6226,0],
  [0.4704,0.6219,0.4999,0.3921,0.6481,0.6225,0],
  [0.4704,0.6218,0.4997,0.3913,0.6479,0.6225]],"atlas":[[[208,247,76,215,0,4,4,49,138],
  [511,226,76,201,0,58,4,49,129],
  [818,261,75,200,0,112,4,48,128]],
  [[209,248,74,214,0,165,4,48,137],
  [512,227,75,200,0,218,4,48,128],
  [818,261,75,200,0,271,4,48,128]],
  [[210,248,72,214,0,324,4,47,137],
  [513,227,73,200,0,376,4,47,128],
  [818,261,74,200,0,428,4,48,128]],
  [[211,249,71,214,0,481,4,46,137],
  [513,227,73,200,0,532,4,47,128],
  [818,260,74,201,0,584,4,48,129]],
  [[210,249,71,214,0,637,4,46,137],
  [512,226,74,200,0,688,4,48,128],
  [817,260,74,201,0,741,4,48,129]],
  [[209,249,72,214,0,794,4,47,137],
  [511,226,75,200,0,846,4,48,128],
  [817,260,74,202,0,899,4,48,130]],
  [[208,249,74,214,0,952,4,48,137],
  [510,226,76,200,0,1005,4,49,128],
  [816,259,75,203,0,1059,4,48,130]],
  [[207,249,76,214,0,1112,4,49,137],
  [509,226,78,200,0,1166,4,50,128],
  [815,259,76,203,0,1221,4,49,130]],
  [[206,249,78,214,0,1275,4,50,137],
  [509,225,78,201,0,1330,4,50,129],
  [815,259,76,203,0,1385,4,49,130]],
  [[206,249,78,214,0,1439,4,50,137],
  [509,225,78,201,0,1494,4,50,129],
  [815,259,77,203,0,1549,4,50,130]],
  [[206,248,79,215,0,1604,4,51,138],
  [509,224,78,202,0,1660,4,50,130],
  [816,259,77,203,0,1715,4,50,130]],
  [[207,248,77,215,0,1770,4,50,138],
  [511,224,76,202,0,1825,4,49,130],
  [817,259,77,203,0,1879,4,50,130]],
  [[209,247,75,217,0,1934,4,48,139],
  [512,224,75,202,0,1987,4,48,130],
  [818,259,76,203,0,2040,4,49,130]],
  [[209,247,74,217,0,2094,4,48,139],
  [513,224,74,202,0,2147,4,48,130],
  [818,259,76,203,0,2200,4,49,130]],
  [[210,246,72,218,0,2254,4,47,140],
  [513,224,74,202,0,2306,4,48,130],
  [818,259,75,203,0,2359,4,48,130]],
  [[210,246,72,218,0,2412,4,47,140],
  [513,224,73,201,0,2464,4,47,129],
  [818,260,74,202,0,2516,4,48,130]],
  [[210,246,71,218,0,2569,4,46,140],
  [512,224,74,201,0,2620,4,48,129],
  [818,260,74,202,0,2673,4,48,130]],
  [[210,246,71,218,0,2726,4,46,140],
  [511,224,74,201,0,2777,4,48,129],
  [817,261,75,200,0,2830,4,48,128]],
  [[208,246,73,218,0,2883,4,47,140],
  [510,225,75,200,0,2935,4,48,128],
  [816,261,76,200,0,2988,4,49,128]],
  [[207,246,75,218,0,4,149,48,140],
  [509,225,77,200,0,57,149,50,128],
  [815,261,77,200,0,112,149,50,128]],
  [[206,247,77,217,0,167,149,50,139],
  [509,225,77,200,0,222,149,50,128],
  [815,261,77,200,0,277,149,50,128]],
  [[206,247,78,217,0,332,149,50,139],
  [509,226,78,199,0,387,149,50,128],
  [815,261,78,200,0,442,149,50,128]],
  [[206,247,78,218,0,497,149,50,140],
  [509,226,79,199,0,552,149,51,128],
  [815,261,79,200,0,608,149,51,128]],
  [[207,248,77,217,0,664,149,50,139],
  [510,226,78,199,0,719,149,50,128],
  [816,261,79,200,0,774,149,51,128]],
  [[209,248,76,217,0,830,149,49,139],
  [511,227,78,198,0,884,149,50,127],
  [816,261,79,200,0,939,149,51,128]],
  [[210,248,74,217,0,995,149,48,139],
  [512,227,77,198,0,1048,149,50,127],
  [817,261,77,200,0,1103,149,50,128]],
  [[211,249,72,216,0,1158,149,47,139],
  [512,227,76,198,0,1210,149,49,127],
  [818,261,75,200,0,1264,149,48,128]],
  [[211,249,72,216,0,1317,149,47,139],
  [512,226,75,200,0,1369,149,48,128],
  [818,260,74,200,0,1422,149,48,128]],
  [[210,249,72,216,0,1475,149,47,139],
  [512,226,74,200,0,1527,149,48,128],
  [818,260,73,200,0,1580,149,47,128]],
  [[209,249,73,216,0,1632,149,47,139],
  [511,226,74,200,0,1684,149,48,128],
  [818,259,73,201,0,1737,149,47,129]],
  [[208,249,74,216,0,1789,149,48,139],
  [510,226,74,200,0,1842,149,48,128],
  [817,259,74,201,0,1895,149,48,129]],
  [[206,248,76,217,0,1948,149,49,139],
  [510,225,75,201,0,2002,149,48,129],
  [816,259,75,201,0,2055,149,48,129]],
  [[206,248,77,217,0,2108,149,50,139],
  [509,225,76,201,0,2163,149,49,129],
  [816,259,75,201,0,2217,149,48,129]],
  [[206,248,77,217,0,2270,149,50,139],
  [509,225,77,201,0,2325,149,50,129],
  [815,259,78,201,0,2380,149,50,129]],
  [[207,248,77,217,0,2435,149,50,139],
  [510,224,78,202,0,2490,149,50,130],
  [815,259,79,201,0,2545,149,51,129]],
  [[208,247,76,218,0,2601,149,49,140],
  [510,224,78,202,0,2655,149,50,130],
  [816,259,79,201,0,2710,149,51,129]],
  [[209,247,76,218,0,2766,149,49,140],
  [511,224,78,202,0,2820,149,50,130],
  [816,259,79,200,0,2875,149,51,128]],
  [[209,247,75,218,0,2931,149,48,140],
  [512,224,77,202,0,2984,149,50,130],
  [817,259,77,200,0,4,294,50,128]],
  [[210,247,74,218,0,59,294,48,140],
  [512,224,76,203,0,112,294,49,130],
  [818,260,75,199,0,166,294,48,128]],
  [[210,247,73,218,0,219,294,47,140],
  [512,224,75,203,0,271,294,48,130],
  [818,260,74,199,0,324,294,48,128]],
  [[209,247,73,218,0,377,294,47,140],
  [512,224,73,203,0,429,294,47,130],
  [818,260,74,199,0,481,294,48,128]],
  [[209,247,72,217,0,534,294,47,139],
  [512,224,73,203,0,586,294,47,130],
  [818,261,74,198,0,638,294,48,127]],
  [[208,247,73,217,0,691,294,47,139],
  [511,225,74,202,0,743,294,48,130],
  [817,261,75,198,0,796,294,48,127]],
  [[207,247,74,217,0,849,294,48,139],
  [511,225,74,202,0,902,294,48,130],
  [816,261,76,198,0,955,294,49,127]],
  [[207,247,75,217,0,1009,294,48,139],
  [510,225,76,202,0,1062,294,49,130],
  [816,261,76,198,0,1116,294,49,127]],
  [[207,247,75,217,0,1170,294,48,139],
  [510,226,77,201,0,1223,294,50,129],
  [815,261,78,198,0,1278,294,50,127]],
  [[207,247,76,217,0,1333,294,49,139],
  [509,226,79,201,0,1387,294,51,129],
  [815,261,79,198,0,1443,294,51,127]],
  [[208,247,76,217,0,1499,294,49,139],
  [509,226,80,202,0,1553,294,52,130],
  [815,261,80,198,0,1610,294,52,127]],
  [[209,248,76,216,0,1667,294,49,139],
  [510,227,80,201,0,1721,294,52,129],
  [815,261,80,198,0,1778,294,52,127]],
  [[209,248,76,216,0,1835,294,49,139],
  [510,227,79,201,0,1889,294,51,129],
  [816,261,78,198,0,1945,294,50,127]],
  [[209,248,75,215,0,2000,294,48,138],
  [511,227,77,201,0,2053,294,50,129],
  [817,260,75,199,0,2108,294,48,128]],
  [[209,248,74,215,0,2161,294,48,138],
  [512,226,75,202,0,2214,294,48,130],
  [818,260,73,199,0,2267,294,47,128]],
  [[209,248,74,215,0,2319,294,48,138],
  [512,226,74,202,0,2372,294,48,130],
  [818,260,73,199,0,2425,294,47,128]],
  [[209,248,73,215,0,2477,294,47,138],
  [512,226,73,202,0,2529,294,47,130],
  [818,259,73,200,0,2581,294,47,128]],
  [[208,248,73,215,0,2633,294,47,138],
  [512,226,73,202,0,2685,294,47,130],
  [818,259,73,200,0,2737,294,47,128]],
  [[208,248,73,215,0,2789,294,47,138],
  [511,225,73,203,0,2841,294,47,130],
  [817,259,74,200,0,2893,294,48,128]],
  [[208,248,74,215,0,2946,294,48,138],
  [511,225,74,203,0,2999,294,48,130],
  [816,259,76,200,0,4,439,49,128]],
  [[208,248,74,215,0,58,439,48,138],
  [510,225,77,203,0,111,439,50,130],
  [816,259,76,200,0,166,439,49,128]],
  [[208,248,75,215,0,220,439,48,138],
  [509,224,79,204,0,273,439,51,131],
  [815,259,78,200,0,329,439,50,128]],
  [[208,248,76,215,0,384,439,49,138],
  [509,224,79,204,0,438,439,51,131],
  [815,259,78,200,0,494,439,50,128]],
  [[208,248,76,214,0,549,439,49,137],
  [509,224,80,204,0,603,439,52,131],
  [815,259,78,200,0,660,439,50,128]],
  [[208,247,77,215,0,715,439,50,138],
  [510,224,78,204,0,770,439,50,131],
  [816,259,77,201,0,825,439,50,129]],
  [[208,247,76,215,0,880,439,49,138],
  [511,224,77,204,0,934,439,50,131],
  [817,260,75,200,0,989,439,48,128]],
  [[209,247,74,215,0,1042,439,48,138],
  [512,224,74,204,0,1095,439,48,131],
  [818,260,74,200,0,1148,439,48,128]],
  [[209,247,74,215,0,1201,439,48,138],
  [512,224,73,204,0,1254,439,47,131],
  [818,260,74,200,0,1306,439,48,128]],
  [[209,246,72,216,0,1359,439,47,139],
  [513,224,72,204,0,1411,439,47,131],
  [818,261,74,199,0,1463,439,48,128]],
  [[210,246,71,216,0,1516,439,46,139],
  [513,225,72,203,0,1567,439,47,130],
  [818,261,74,199,0,1619,439,48,128]],
  [[210,246,71,216,0,1672,439,46,139],
  [512,225,73,203,0,1723,439,47,130],
  [817,261,75,199,0,1775,439,48,128]],
  [[210,246,71,216,0,1828,439,46,139],
  [511,226,75,202,0,1879,439,48,130],
  [816,261,76,199,0,1932,439,49,128]],
  [[209,246,73,216,0,1986,439,47,139],
  [510,226,76,202,0,2038,439,49,130],
  [815,261,77,199,0,2092,439,50,128]],
  [[208,247,75,215,0,2147,439,48,138],
  [509,226,78,202,0,2200,439,50,130],
  [815,261,77,200,0,2255,439,50,128]],
  [[207,247,77,215,0,2310,439,50,138],
  [509,226,79,201,0,2365,439,51,129],
  [814,261,78,200,0,2421,439,50,128]],
  [[206,247,78,215,0,2476,439,50,138],
  [509,227,79,200,0,2531,439,51,128],
  [815,261,78,200,0,2587,439,50,128]],
  [[206,248,79,214,0,2642,439,51,137],
  [509,227,79,200,0,2698,439,51,128],
  [815,261,78,200,0,2754,439,50,128]],
  [[207,248,78,214,0,2809,439,50,137],
  [510,227,78,200,0,2864,439,50,128],
  [816,260,77,201,0,2919,439,50,129]],
  [[208,249,76,213,0,2974,439,49,137],
  [511,226,76,201,0,4,583,49,129],
  [817,260,76,201,0,58,583,49,129]],
  [[209,249,75,213,0,112,583,48,137],
  [512,226,75,201,0,165,583,48,129],
  [818,260,75,201,0,218,583,48,129]],
  [[210,249,73,213,0,271,583,47,137],
  [513,226,73,201,0,323,583,47,129],
  [818,259,74,202,0,375,583,48,130]],
  [[211,249,71,214,0,428,583,46,137],
  [513,226,73,201,0,479,583,47,129],
  [819,259,73,202,0,531,583,47,130]],
  [[211,249,71,214,0,583,583,46,137],
  [512,225,74,202,0,634,583,48,130],
  [818,259,73,202,0,687,583,47,130]],
  [[210,249,71,214,0,739,583,46,137],
  [512,225,74,201,0,790,583,48,129],
  [817,259,74,203,0,843,583,48,130]],
  [[209,249,73,214,0,896,583,47,137],
  [510,224,76,202,0,948,583,49,130],
  [816,259,75,203,0,1002,583,48,130]],
  [[208,248,74,215,0,1055,583,48,138],
  [509,224,77,202,0,1108,583,50,130],
  [815,259,76,203,0,1163,583,49,130]],
  [[206,248,77,215,0,1217,583,50,138],
  [509,224,78,202,0,1272,583,50,130],
  [815,259,76,203,0,1327,583,49,130]],
  [[206,247,78,216,0,1381,583,50,139],
  [509,224,78,202,0,1436,583,50,130],
  [815,259,77,203,0,1491,583,50,130]],
  [[206,247,78,216,0,1546,583,50,139],
  [509,224,78,202,0,1601,583,50,130],
  [819,256,76,203,0,1656,583,49,130]],
  [[207,246,77,217,0,1710,583,50,139],
  [510,224,77,202,0,1765,583,50,130],
  [813,246,82,123,0,1820,583,53,79]],
  [[208,246,76,217,0,1878,583,49,139],
  [511,224,76,202,0,1932,583,49,130],
  [804,230,76,137,0,1986,583,49,88]],
  [[209,246,74,218,0,2040,583,48,140],
  [512,224,75,202,0,2093,583,48,130],
  [799,219,73,141,0,2146,583,47,91]],
  [[210,246,72,218,0,2198,583,47,140],
  [513,225,74,201,0,2250,583,48,129],
  [784,210,86,147,0,2303,583,56,95]],
  [[209,246,73,218,0,2364,583,47,140],
  [513,225,74,200,0,2416,583,48,128],
  [771,205,92,153,0,2469,583,59,98]],
  [[210,246,71,218,0,2533,583,46,140],
  [512,225,74,200,0,2584,583,48,128],
  [762,203,96,155,0,2637,583,62,100]],
  [[210,246,71,218,0,2704,583,46,140],
  [512,226,74,199,0,2755,583,48,128],
  [756,202,95,155,0,2808,583,61,100]],
  [[209,247,72,217,0,2874,583,47,139],
  [510,226,75,199,0,2926,583,48,128],
  [739,202,104,201,0,2979,583,67,129]],
  [[207,247,75,217,0,4,728,48,139],
  [509,226,76,199,0,57,728,49,128],
  [738,200,97,203,0,111,728,63,130]],
  [[206,248,77,216,0,179,728,50,139],
  [509,227,77,198,0,234,728,50,127],
  [752,199,73,154,0,289,728,47,99]],
  [[205,248,79,216,0,341,728,51,139],
  [508,227,78,198,0,397,728,50,127],
  [749,197,65,155,0,452,728,42,100]],
  [[206,249,78,216,0,499,728,50,139],
  [509,227,78,198,0,554,728,50,127],
  [738,196,63,155,0,609,728,41,100]],
  [[207,249,77,216,0,655,728,50,139],
  [510,227,78,198,0,710,728,50,127],
  [727,194,71,183,0,765,728,46,118]],
  [[208,249,77,216,0,816,728,50,139],
  [511,226,78,199,0,871,728,50,128],
  [719,192,74,190,0,926,728,48,122]],
  [[210,249,74,216,0,979,728,48,139],
  [512,226,77,199,0,1032,728,50,128],
  [713,191,75,192,0,1087,728,48,123]],
  [[211,249,73,216,0,1140,728,47,139],
  [512,226,76,199,0,1192,728,49,128],
  [702,190,79,194,0,1246,728,51,125]],
  [[211,249,72,216,0,1302,728,47,139],
  [512,225,75,200,0,1354,728,48,128],
  [691,191,83,216,0,1407,728,54,139]],
  [[211,249,71,216,0,1466,728,46,139],
  [512,225,74,201,0,1517,728,48,129],
  [683,191,84,214,0,1570,728,54,137]],
  [[210,248,71,217,0,1629,728,46,139],
  [512,225,73,201,0,1680,728,47,129],
  [677,192,82,208,0,1732,728,53,134]],
  [[208,248,73,217,0,1790,728,47,139],
  [511,224,74,202,0,1842,728,48,130],
  [674,193,78,204,0,1895,728,50,131]],
  [[207,247,74,218,0,1950,728,48,140],
  [510,224,74,202,0,2003,728,48,130],
  [674,193,71,210,0,2056,728,46,135]],
  [[206,247,76,218,0,2107,728,49,140],
  [510,224,75,202,0,2161,728,48,130],
  [671,193,65,217,0,2214,728,42,139]],
  [[206,246,77,219,0,2261,728,50,141],
  [509,224,77,202,0,2316,728,50,130],
  [664,193,65,219,0,2371,728,42,141]],
  [[206,246,77,219,0,2418,728,50,141],
  [510,224,77,202,0,2473,728,50,130],
  [657,193,66,220,0,2528,728,43,141]],
  [[207,246,77,219,0,2576,728,50,141],
  [510,224,78,202,0,2631,728,50,130],
  [647,193,68,220,0,2686,728,44,141]],
  [[209,246,75,219,0,2735,728,48,141],
  [511,224,78,202,0,2788,728,50,130],
  [631,193,84,220,0,2843,728,54,141]],
  [[209,246,75,219,0,2902,728,48,141],
  [511,224,78,202,0,2955,728,50,130],
  [627,193,88,220,0,3010,728,57,141]],
  [[210,246,74,219,0,4,874,48,141],
  [512,225,76,202,0,57,874,49,130],
  [627,193,88,220,0,111,874,57,141]],
  [[210,247,73,218,0,173,874,47,140],
  [511,225,76,202,0,225,874,49,130],
  [627,193,88,220,0,279,874,57,141]],
  [[209,247,73,218,0,341,874,47,140],
  [510,226,76,201,0,393,874,49,129],
  [626,193,89,220,0,447,874,57,141]],
  [[209,247,73,217,0,509,874,47,139],
  [507,226,80,201,0,561,874,52,129],
  [626,194,89,219,0,618,874,57,141]],
  [[208,248,73,216,0,680,874,47,139],
  [504,225,85,202,0,732,874,55,130],
  [626,194,89,219,0,792,874,57,141]],
  [[208,248,73,216,0,854,874,47,139],
  [504,225,93,201,0,906,874,60,129],
  [627,194,88,219,0,971,874,57,141]],
  [[207,248,75,216,0,1033,874,48,139],
  [503,224,100,202,0,1086,874,64,130],
  [627,194,88,219,0,1155,874,57,141]],
  [[207,249,75,215,0,1217,874,48,138],
  [504,224,100,202,0,1270,874,64,130],
  [627,193,88,220,0,1339,874,57,141]],
  [[207,249,76,215,0,1401,874,49,138],
  [504,224,100,202,0,1455,874,64,130],
  [627,193,88,220,0,1524,874,57,141]],
  [[208,249,76,215,0,1586,874,49,138],
  [503,224,102,202,0,1640,874,66,130],
  [631,193,84,220,0,1711,874,54,141]],
  [[208,249,77,215,0,1770,874,50,138],
  [503,224,102,202,0,1825,874,66,130],
  [640,193,75,220,0,1896,874,48,141]],
  [[209,249,76,215,0,1949,874,49,138],
  [504,223,100,203,0,2003,874,64,130],
  [652,193,64,220,0,2072,874,41,141]],
  [[209,248,76,216,0,2118,874,49,139],
  [503,223,101,203,0,2172,874,65,130],
  [657,193,66,220,0,2242,874,43,141]],
  [[209,248,75,215,0,2290,874,48,138],
  [504,223,99,204,0,2343,874,64,131],
  [657,193,66,220,0,2412,874,43,141]],
  [[209,248,74,215,0,2460,874,48,138],
  [504,223,99,204,0,2513,874,64,131],
  [656,193,65,220,0,2582,874,42,141]],
  [[209,247,73,216,0,2629,874,47,139],
  [504,223,98,204,0,2681,874,63,131],
  [656,193,65,220,0,2749,874,42,141]],
  [[209,247,72,216,0,2796,874,47,139],
  [504,222,98,205,0,2848,874,63,132],
  [655,193,66,220,0,2916,874,43,141]],
  [[208,247,73,216,0,2964,874,47,139],
  [504,222,97,205,0,4,1020,63,132],
  [655,193,66,220,0,72,1020,43,141]],
  [[208,247,73,216,0,120,1020,47,139],
  [504,222,97,205,0,172,1020,63,132],
  [655,193,66,220,0,240,1020,43,141]],
  [[208,247,74,216,0,288,1020,48,139],
  [504,222,98,205,0,341,1020,63,132],
  [655,193,66,220,0,409,1020,43,141]],
  [[208,247,75,216,0,457,1020,48,139],
  [503,223,99,204,0,510,1020,64,131],
  [655,193,66,220,0,579,1020,43,141]],
  [[208,247,76,216,0,627,1020,49,139],
  [502,223,100,204,0,681,1020,64,131],
  [655,193,66,220,0,750,1020,43,141]],
  [[208,247,76,215,0,798,1020,49,138],
  [502,223,99,204,0,852,1020,64,131],
  [655,193,66,220,0,921,1020,43,141]],
  [[208,247,76,215,0,969,1020,49,138],
  [502,223,96,204,0,1023,1020,62,131],
  [656,193,65,220,0,1090,1020,42,141]],
  [[208,247,76,215,0,1137,1020,49,138],
  [503,224,90,203,0,1191,1020,58,130],
  [656,193,65,220,0,1254,1020,42,141]],
  [[208,247,76,215,0,1301,1020,49,138],
  [504,225,87,203,0,1355,1020,56,130],
  [656,193,65,220,0,1416,1020,42,141]],
  [[209,247,74,215,0,1463,1020,48,138],
  [506,226,82,202,0,1516,1020,53,130],
  [657,193,64,220,0,1574,1020,41,141]],
  [[209,247,73,215,0,1620,1020,47,138],
  [508,226,78,202,0,1672,1020,50,130],
  [657,193,64,220,0,1727,1020,41,141]],
  [[210,248,71,214,0,1773,1020,46,137],
  [510,226,76,202,0,1824,1020,49,130],
  [657,193,64,220,0,1878,1020,41,141]],
  [[210,248,71,214,0,1924,1020,46,137],
  [511,226,75,202,0,1975,1020,48,130],
  [659,194,64,219,0,2028,1020,41,141]],
  [[210,248,71,214,0,2074,1020,46,137],
  [511,227,74,201,0,2125,1020,48,129],
  [667,197,85,221,0,2178,1020,55,142]],
  [[209,248,73,214,0,2238,1020,47,137],
  [510,227,76,201,0,2290,1020,49,129],
  [669,190,102,221,0,2344,1020,66,142]],
  [[208,248,75,214,0,2415,1020,48,137],
  [509,227,78,201,0,2468,1020,50,129],
  [674,193,114,217,0,2523,1020,73,139]],
  [[207,248,77,214,0,2601,1020,50,137],
  [509,226,79,201,0,2656,1020,51,129],
  [688,197,112,211,0,2712,1020,72,136]],
  [[206,248,78,214,0,2789,1020,50,137],
  [509,226,79,201,0,2844,1020,51,129],
  [709,200,96,205,0,2900,1020,62,132]],
  [[206,248,79,214,0,2967,1020,51,137],
  [509,226,79,201,0,4,1167,51,129],
  [734,202,72,197,0,60,1167,47,127]],
  [[207,248,78,214,0,112,1167,50,137],
  [510,225,78,202,0,167,1167,50,130],
  [754,202,64,152,0,222,1167,41,98]],
  [[207,248,77,214,0,268,1167,50,137],
  [511,225,76,202,0,323,1167,49,130],
  [771,204,59,151,0,377,1167,38,97]],
  [[208,248,76,214,0,420,1167,49,137],
  [512,225,75,202,0,474,1167,48,130],
  [783,206,59,150,0,527,1167,38,96]],
  [[210,248,73,214,0,570,1167,47,137],
  [513,224,73,203,0,622,1167,47,130],
  [795,210,62,150,0,674,1167,40,96]],
  [[211,248,71,214,0,719,1167,46,137],
  [513,224,73,203,0,770,1167,47,130],
  [808,218,75,147,0,822,1167,48,95]],
  [[211,248,70,215,0,875,1167,45,138],
  [513,224,73,203,0,925,1167,47,130],
  [812,231,87,134,0,977,1167,56,86]],
  [[211,247,70,216,0,1038,1167,45,139],
  [512,224,73,202,0,1088,1167,47,130],
  [808,249,83,119,0,1140,1167,54,77]],
  [[210,247,71,216,0,1199,1167,46,139],
  [511,224,75,202,0,1250,1167,48,130],
  [816,259,75,202,0,1303,1167,48,130]],
  [[208,247,74,216,0,1356,1167,48,139],
  [510,224,76,202,0,1409,1167,49,130],
  [816,260,75,202,0,1463,1167,48,130]],
  [[207,247,76,216,0,1516,1167,49,139],
  [509,224,77,202,0,1570,1167,50,130],
  [815,260,76,202,0,1625,1167,49,130]],
  [[206,246,77,217,0,1679,1167,50,139],
  [509,224,78,202,0,1734,1167,50,130],
  [815,260,77,202,0,1789,1167,50,130]],
  [[206,246,78,217,0,1844,1167,50,139],
  [509,225,78,201,0,1899,1167,50,129],
  [815,261,77,201,0,1954,1167,50,129]],
  [[206,246,78,217,0,2009,1167,50,139],
  [510,225,77,201,0,2064,1167,50,129],
  [815,261,78,201,0,2119,1167,50,129]],
  [[208,246,76,217,0,2174,1167,49,139],
  [511,225,77,201,0,2228,1167,50,129],
  [816,261,78,201,0,2283,1167,50,129]],
  [[209,246,75,218,0,2338,1167,48,140],
  [512,226,76,200,0,2391,1167,49,128],
  [817,261,77,201,0,2445,1167,50,129]],
  [[209,247,74,217,0,2500,1167,48,139],
  [513,226,75,200,0,2553,1167,48,128],
  [818,261,76,201,0,2606,1167,49,129]],
  [[210,247,72,217,0,2660,1167,47,139],
  [513,226,74,199,0,2712,1167,48,128],
  [818,261,75,201,0,2765,1167,48,129]],
  [[210,247,72,217,0,2818,1167,47,139],
  [512,227,74,198,0,2870,1167,48,127],
  [818,261,74,201,0,2923,1167,48,129]],
  [[210,248,71,216,0,2976,1167,46,139],
  [512,227,74,198,0,4,1312,48,127],
  [817,261,75,200,0,57,1312,48,128]],
  [[209,248,72,216,0,110,1312,47,139],
  [511,227,74,198,0,162,1312,48,127],
  [817,261,75,200,0,215,1312,48,128]],
  [[208,249,74,215,0,268,1312,48,138],
  [510,227,75,198,0,321,1312,48,127],
  [816,260,76,201,0,374,1312,49,129]],
  [[206,249,76,215,0,428,1312,49,138],
  [509,226,77,199,0,482,1312,50,128],
  [815,260,77,201,0,537,1312,50,129]],
  [[205,249,78,215,0,592,1312,50,138],
  [509,226,77,199,0,647,1312,50,128],
  [815,259,77,202,0,702,1312,50,130]],
  [[205,249,79,215,0,757,1312,51,138],
  [509,226,78,199,0,813,1312,50,128],
  [815,259,78,202,0,868,1312,50,130]],
  [[206,249,78,216,0,923,1312,50,139],
  [510,225,78,200,0,978,1312,50,128],
  [816,259,78,202,0,1033,1312,50,130]],
  [[207,249,78,216,0,1088,1312,50,139],
  [511,225,77,200,0,1143,1312,50,128],
  [817,259,78,202,0,1198,1312,50,130]],
  [[209,249,76,216,0,1253,1312,49,139],
  [512,225,77,200,0,1307,1312,50,128],
  [817,259,78,202,0,1362,1312,50,130]],
  [[211,248,73,217,0,1417,1312,47,139],
  [512,224,76,201,0,1469,1312,49,129],
  [818,259,76,202,0,1523,1312,49,130]],
  [[211,248,72,217,0,1577,1312,47,139],
  [513,224,74,201,0,1629,1312,48,129],
  [818,259,75,202,0,1682,1312,48,130]],
  [[211,247,71,218,0,1735,1312,46,140],
  [513,224,73,202,0,1786,1312,47,130],
  [818,259,73,201,0,1838,1312,47,129]],
  [[210,247,71,218,0,1890,1312,46,140],
  [512,224,73,202,0,1941,1312,47,130],
  [818,259,73,201,0,1993,1312,47,129]],
  [[209,246,72,219,0,2045,1312,47,141],
  [511,224,74,202,0,2097,1312,48,130],
  [818,259,73,201,0,2150,1312,47,129]],
  [[208,246,73,219,0,2202,1312,47,141],
  [511,224,73,202,0,2254,1312,47,130],
  [816,260,75,200,0,2306,1312,48,128]],
  [[207,246,74,219,0,2359,1312,48,141],
  [510,224,74,202,0,2412,1312,48,130],
  [816,260,75,200,0,2465,1312,48,128]],
  [[206,246,76,219,0,2518,1312,49,141],
  [509,224,76,202,0,2572,1312,49,130],
  [815,261,77,199,0,2626,1312,50,128]],
  [[206,246,77,219,0,2681,1312,50,141],
  [509,225,78,201,0,2736,1312,50,129],
  [815,261,78,199,0,2791,1312,50,128]],
  [[207,246,76,219,0,2846,1312,49,141],
  [510,225,78,201,0,2900,1312,50,129],
  [815,261,80,199,0,2955,1312,52,128]],
  [[208,246,76,219,0,3012,1312,49,141],
  [510,226,79,200,0,4,1458,51,128],
  [815,261,80,199,0,60,1458,52,128]],
  [[209,247,75,218,0,117,1458,48,140],
  [511,226,78,200,0,170,1458,50,128],
  [816,262,79,197,0,225,1458,51,127]],
  [[209,247,75,218,0,281,1458,48,140],
  [511,226,78,200,0,334,1458,50,128],
  [817,262,77,197,0,389,1458,50,127]],
  [[210,248,74,217,0,444,1458,48,139],
  [512,227,76,200,0,497,1458,49,128],
  [818,261,75,198,0,551,1458,48,127]],
  [[210,248,73,217,0,604,1458,47,139],
  [512,227,75,200,0,656,1458,48,128],
  [818,261,74,198,0,709,1458,48,127]],
  [[210,249,72,216,0,762,1458,47,139],
  [512,227,73,200,0,814,1458,47,128],
  [818,261,74,198,0,866,1458,48,127]],
  [[209,249,73,215,0,919,1458,47,138],
  [511,227,74,200,0,971,1458,48,128],
  [818,260,74,199,0,1024,1458,48,128]],
  [[208,249,73,215,0,1077,1458,47,138],
  [511,226,74,201,0,1129,1458,48,129],
  [817,260,75,199,0,1182,1458,48,128]],
  [[207,250,75,214,0,1235,1458,48,137],
  [510,226,75,201,0,1288,1458,48,129],
  [817,260,75,199,0,1341,1458,48,128]],
  [[207,249,75,215,0,1394,1458,48,138],
  [510,226,76,201,0,1447,1458,49,129],
  [816,259,77,200,0,1501,1458,50,128]],
  [[207,249,76,215,0,1556,1458,49,138],
  [510,225,77,202,0,1610,1458,50,130],
  [815,259,78,200,0,1665,1458,50,128]],
  [[207,249,77,215,0,1720,1458,50,138],
  [510,225,78,203,0,1775,1458,50,130],
  [815,259,79,200,0,1830,1458,51,128]],
  [[208,248,77,216,0,1886,1458,50,139],
  [510,225,79,203,0,1941,1458,51,130],
  [815,259,79,200,0,1997,1458,51,128]],
  [[209,248,76,216,0,2053,1458,49,139],
  [510,224,79,204,0,2107,1458,51,131],
  [816,259,78,200,0,2163,1458,50,128]],
  [[209,247,76,217,0,2218,1458,49,139],
  [511,224,78,204,0,2272,1458,50,131],
  [817,259,76,200,0,2327,1458,49,128]],
  [[209,247,75,216,0,2381,1458,48,139],
  [511,224,77,204,0,2434,1458,50,131],
  [817,259,75,200,0,2489,1458,48,128]],
  [[209,246,74,217,0,2542,1458,48,139],
  [512,224,74,204,0,2595,1458,48,131],
  [818,259,73,200,0,2648,1458,47,128]],
  [[209,246,73,217,0,2700,1458,47,139],
  [512,224,73,204,0,2752,1458,47,131],
  [818,259,73,200,0,2804,1458,47,128]],
  [[209,246,72,217,0,2856,1458,47,139],
  [512,224,73,204,0,2908,1458,47,131],
  [818,260,73,199,0,2960,1458,47,128]],
  [[209,246,72,217,0,3012,1458,47,139],
  [512,224,73,204,0,4,1603,47,131],
  [818,260,73,199,0,56,1603,47,128]],
  [[209,246,72,217,0,108,1603,47,139],
  [511,224,73,204,0,160,1603,47,131],
  [817,260,74,199,0,212,1603,48,128]],
  [[208,246,73,217,0,265,1603,47,139],
  [511,225,75,203,0,317,1603,48,130],
  [816,261,76,198,0,370,1603,49,127]],
  [[208,246,74,217,0,424,1603,48,139],
  [510,225,77,203,0,477,1603,50,130],
  [815,261,78,198,0,532,1603,50,127]],
  [[208,247,75,216,0,587,1603,48,139],
  [509,225,79,203,0,640,1603,51,130],
  [815,261,79,198,0,696,1603,51,127]],
  [[208,247,76,216,0,752,1603,49,139],
  [509,226,80,202,0,806,1603,52,130],
  [814,261,80,198,0,863,1603,52,127]],
  [[208,248,76,214,0,920,1603,49,137],
  [509,226,80,202,0,974,1603,52,130],
  [815,261,79,199,0,1031,1603,51,128]],
  [[208,248,77,214,0,1087,1603,50,137],
  [510,226,79,202,0,1142,1603,51,130],
  [816,261,77,199,0,1198,1603,50,128]],
  [[208,248,76,214,0,1253,1603,49,137],
  [511,227,77,201,0,1307,1603,50,129],
  [817,261,75,199,0,1362,1603,48,128]],
  [[209,249,75,213,0,1415,1603,48,137],
  [511,227,76,201,0,1468,1603,49,129],
  [818,261,74,199,0,1522,1603,48,128]],
  [[209,249,74,213,0,1575,1603,48,137],
  [512,227,74,201,0,1628,1603,48,129],
  [821,258,73,112,0,1681,1603,47,72]],
  [[209,249,73,213,0,1733,1603,47,137],
  [512,226,73,202,0,1785,1603,47,130],
  [800,244,84,124,0,1837,1603,54,80]],
  [[210,249,71,213,0,1896,1603,46,137],
  [512,226,73,202,0,1947,1603,47,130],
  [778,229,67,140,0,1999,1603,43,90]],
  [[209,249,72,213,0,2047,1603,47,137],
  [512,226,73,202,0,2099,1603,47,130],
  [757,219,65,138,0,2151,1603,42,89]],
  [[209,249,73,213,0,2198,1603,47,137],
  [511,226,75,202,0,2250,1603,48,130],
  [733,208,66,219,0,2303,1603,43,141]],
  [[208,248,74,214,0,2351,1603,48,137],
  [510,225,77,203,0,2404,1603,50,130],
  [701,206,80,221,0,2459,1603,52,142]],
  [[208,248,75,214,0,2516,1603,48,137],
  [509,225,78,203,0,2569,1603,50,130],
  [669,211,100,224,0,2624,1603,64,144]],
  [[207,248,77,214,0,2693,1603,50,137],
  [509,225,79,202,0,2748,1603,51,130],
  [670,221,95,228,0,2804,1603,61,146]],
  [[206,247,78,215,0,2870,1603,50,138],
  [509,224,79,203,0,2925,1603,51,130],
  [671,234,87,236,0,2981,1603,56,152]],
  [[207,247,78,215,0,4,1760,50,138],
  [509,224,79,203,0,59,1760,51,130],
  [670,252,85,239,0,115,1760,55,153]],
  [[207,247,77,215,0,175,1760,50,138],
  [511,224,76,203,0,230,1760,49,130],
  [667,268,89,226,0,284,1760,57,145]],
  [[208,247,76,215,0,346,1760,49,138],
  [512,224,75,203,0,400,1760,48,130],
  [664,280,91,214,0,453,1760,59,137]],
  [[209,246,74,216,0,517,1760,48,139],
  [513,224,73,203,0,570,1760,47,130],
  [660,296,93,212,0,622,1760,60,136]],
  [[210,246,72,216,0,687,1760,47,139],
  [513,224,73,203,0,739,1760,47,130],
  [660,314,91,194,0,791,1760,59,125]],
  [[211,246,70,217,0,855,1760,45,139],
  [513,224,73,203,0,905,1760,47,130],
  [659,327,90,181,0,957,1760,58,116]],
  [[211,247,70,216,0,1020,1760,45,139],
  [512,224,74,202,0,1070,1760,48,130],
  [662,341,94,167,0,1123,1760,61,107]],
  [[210,247,71,216,0,1189,1760,46,139],
  [511,225,75,201,0,1240,1760,48,129],
  [674,360,87,226,0,1293,1760,56,145]],
  [[209,247,73,216,0,1354,1760,47,139],
  [510,225,76,201,0,1406,1760,49,129],
  [676,374,84,220,0,1460,1760,54,141]],
  [[208,247,74,216,0,1519,1760,48,139],
  [509,226,77,200,0,1572,1760,50,128],
  [678,378,79,221,0,1627,1760,51,142]],
  [[206,247,77,216,0,1683,1760,50,139],
  [509,226,78,200,0,1738,1760,50,128],
  [678,378,75,221,0,1793,1760,48,142]],
  [[206,247,78,216,0,1846,1760,50,139],
  [508,226,79,200,0,1901,1760,51,128],
  [677,378,73,221,0,1957,1760,47,142]],
  [[206,248,78,215,0,2009,1760,50,138],
  [509,226,79,200,0,2064,1760,51,128],
  [675,378,73,221,0,2120,1760,47,142]],
  [[207,248,77,215,0,2172,1760,50,138],
  [510,227,78,199,0,2227,1760,50,128],
  [673,378,75,221,0,2282,1760,48,142]],
  [[208,248,76,215,0,2335,1760,49,138],
  [511,227,77,199,0,2389,1760,50,128],
  [671,378,77,221,0,2444,1760,50,142]],
  [[210,248,74,216,0,2499,1760,48,139],
  [512,227,76,199,0,2552,1760,49,128],
  [668,378,82,221,0,2606,1760,53,142]],
  [[210,248,73,216,0,2664,1760,47,139],
  [513,226,74,200,0,2716,1760,48,128],
  [666,379,86,220,0,2769,1760,56,141]],
  [[210,249,72,215,0,2830,1760,47,138],
  [513,226,74,199,0,2882,1760,48,128],
  [663,379,93,220,0,2935,1760,60,141]],
  [[210,249,72,215,0,3000,1760,47,138],
  [512,226,74,199,0,4,1918,48,128],
  [662,379,98,220,0,57,1918,63,141]],
  [[210,249,71,215,0,125,1918,46,138],
  [511,226,74,199,0,176,1918,48,128],
  [658,378,103,220,0,229,1918,66,141]],
  [[208,249,74,215,0,300,1918,48,138],
  [510,225,75,200,0,353,1918,48,128],
  [639,373,104,219,0,406,1918,67,141]],
  [[207,248,75,216,0,478,1918,48,139],
  [509,225,77,200,0,531,1918,50,128],
  [637,367,74,213,0,586,1918,48,137]],
  [[206,248,77,216,0,639,1918,50,139],
  [509,224,77,201,0,694,1918,50,129],
  [626,361,73,147,0,749,1918,47,95]],
  [[205,248,79,216,0,801,1918,51,139],
  [509,224,77,201,0,857,1918,50,129],
  [610,351,65,157,0,912,1918,42,101]],
  [[206,248,78,217,0,959,1918,50,139],
  [510,224,77,201,0,1014,1918,50,129],
  [592,344,60,164,0,1069,1918,39,105]],
  [[207,247,77,218,0,1113,1918,50,140],
  [510,224,78,201,0,1168,1918,50,129],
  [570,343,63,165,0,1223,1918,41,106]],
  [[209,247,75,218,0,1269,1918,48,140],
  [511,224,77,201,0,1322,1918,50,129],
  [542,340,70,168,0,1377,1918,45,108]],
  [[210,247,74,218,0,1427,1918,48,140],
  [512,224,76,201,0,1480,1918,49,129],
  [520,337,80,171,0,1534,1918,52,110]],
  [[211,246,72,219,0,1591,1918,47,141],
  [513,224,75,201,0,1643,1918,48,129],
  [498,338,93,170,0,1696,1918,60,109]],
  [[211,246,71,219,0,1761,1918,46,141],
  [513,224,74,109,0,1812,1918,48,70],
  [487,338,77,170,0,1865,1918,50,109]],
  [[211,246,71,219,0,1920,1918,46,141],
  [512,225,74,201,0,1971,1918,48,129],
  [466,332,64,176,0,2024,1918,41,113]],
  [[210,246,71,219,0,2070,1918,46,141],
  [512,225,73,201,0,2121,1918,47,129],
  [443,327,72,191,0,2173,1918,47,123]],
  [[208,246,73,219,0,2225,1918,47,141],
  [511,225,73,201,0,2277,1918,47,129],
  [420,329,75,195,0,2329,1918,48,125]],
  [[207,246,74,219,0,2382,1918,48,141],
  [510,226,75,200,0,2435,1918,48,128],
  [409,328,62,197,0,2488,1918,40,127]],
  [[206,246,76,219,0,2533,1918,49,141],
  [509,226,76,200,0,2587,1918,49,128],
  [383,323,80,203,0,2641,1918,52,130]],
  [[206,247,77,218,0,2698,1918,50,140],
  [509,226,77,200,0,2753,1918,50,128],
  [342,322,122,205,0,2808,1918,79,132]],
  [[206,247,77,218,0,2892,1918,50,140],
  [509,227,79,199,0,2947,1918,51,128],
  [344,309,111,200,0,4,2064,72,128]],
  [[207,248,77,217,0,81,2064,50,139],
  [510,227,79,199,0,136,2064,51,128],
  [354,291,90,214,0,192,2064,58,137]],
  [[209,248,76,217,0,255,2064,49,139],
  [510,227,79,199,0,309,2064,51,128],
  [354,275,82,230,0,365,2064,53,148]],
  [[210,249,74,216,0,423,2064,48,139],
  [511,227,78,199,0,476,2064,50,128],
  [352,265,78,227,0,531,2064,50,146]],
  [[210,249,74,216,0,586,2064,48,139],
  [512,226,76,201,0,639,2064,49,129],
  [347,252,85,212,0,693,2064,55,136]],
  [[210,249,73,216,0,753,2064,47,139],
  [512,226,75,201,0,805,2064,48,129],
  [338,237,95,224,0,858,2064,61,144]],
  [[210,249,72,216,0,924,2064,47,139],
  [512,226,74,201,0,976,2064,48,129],
  [345,233,66,207,0,1029,2064,43,133]],
  [[209,249,73,215,0,1077,2064,47,138],
  [512,225,73,202,0,1129,2064,47,130],
  [342,221,59,215,0,1181,2064,38,138]],
  [[208,249,73,215,0,1224,2064,47,138],
  [511,225,74,202,0,1276,2064,48,130],
  [338,208,68,218,0,1329,2064,44,140]],
  [[207,249,74,215,0,1378,2064,48,138],
  [511,225,74,202,0,1431,2064,48,130],
  [339,207,63,218,0,1484,2064,41,140]],
  [[207,248,75,216,0,1530,2064,48,139],
  [510,224,76,203,0,1583,2064,49,130],
  [323,207,75,218,0,1637,2064,48,140]],
  [[207,248,75,216,0,1690,2064,48,139],
  [510,224,76,203,0,1743,2064,49,130],
  [311,207,87,218,0,1797,2064,56,140]],
  [[207,247,76,217,0,1858,2064,49,139],
  [510,224,77,203,0,1912,2064,50,130],
  [309,206,89,219,0,1967,2064,57,141]],
  [[208,247,76,217,0,2029,2064,49,139],
  [510,224,79,204,0,2083,2064,51,131],
  [308,206,89,219,0,2139,2064,57,141]],
  [[209,246,75,218,0,2201,2064,48,140],
  [510,224,79,204,0,2254,2064,51,131],
  [308,206,89,219,0,2310,2064,57,141]],
  [[209,246,75,218,0,2372,2064,48,140],
  [511,224,78,204,0,2425,2064,50,131],
  [309,206,88,219,0,2480,2064,57,141]],
  [[210,246,74,218,0,2542,2064,48,140],
  [511,224,77,204,0,2595,2064,50,131],
  [309,205,88,220,0,2650,2064,57,141]],
  [[210,245,73,218,0,2712,2064,47,140],
  [512,224,75,204,0,2764,2064,48,131],
  [309,205,88,220,0,2817,2064,57,141]],
  [[209,245,73,218,0,2879,2064,47,140],
  [512,225,74,203,0,2931,2064,48,130],
  [309,205,88,220,0,2984,2064,57,141]],
  [[209,246,73,217,0,4,2217,47,139],
  [512,225,73,203,0,56,2217,47,130],
  [308,205,89,220,0,108,2217,57,141]],
  [[209,246,72,217,0,170,2217,47,139],
  [512,226,73,202,0,222,2217,47,130],
  [308,204,89,221,0,274,2217,57,142]],
  [[209,246,72,217,0,336,2217,47,139],
  [511,226,73,202,0,388,2217,47,130],
  [308,204,89,221,0,440,2217,57,142]],
  [[208,247,73,216,0,502,2217,47,139],
  [511,226,74,202,0,554,2217,48,130],
  [309,204,88,221,0,607,2217,57,142]],
  [[208,248,74,215,0,669,2217,48,138],
  [510,227,77,201,0,722,2217,50,129],
  [309,204,88,221,0,777,2217,57,142]],
  [[208,248,75,215,0,839,2217,48,138],
  [509,227,79,201,0,892,2217,51,129],
  [314,204,83,221,0,948,2217,54,142]],
  [[208,249,76,214,0,1007,2217,49,137],
  [509,227,80,201,0,1061,2217,52,129],
  [325,205,72,220,0,1118,2217,47,141]],
  [[208,249,77,213,0,1170,2217,50,137],
  [509,227,80,201,0,1225,2217,52,129],
  [338,205,61,220,0,1282,2217,40,141]],
  [[208,250,77,212,0,1327,2217,50,136],
  [509,227,80,201,0,1382,2217,52,129],
  [338,205,67,220,0,1439,2217,43,141]],
  [[208,250,77,212,0,1487,2217,50,136],
  [510,226,78,202,0,1542,2217,50,130],
  [338,205,66,220,0,1597,2217,43,141]],
  [[208,250,76,212,0,1645,2217,49,136],
  [511,226,76,202,0,1699,2217,49,130],
  [339,206,64,219,0,1753,2217,41,141]],
  [[209,249,74,213,0,1799,2217,48,137],
  [512,226,74,202,0,1852,2217,48,130],
  [339,206,64,219,0,1905,2217,41,141]],
  [[209,249,73,213,0,1951,2217,47,137],
  [513,225,72,203,0,2003,2217,47,130],
  [339,206,65,219,0,2055,2217,42,141]],
  [[210,249,71,213,0,2102,2217,46,137],
  [513,225,72,203,0,2153,2217,47,130],
  [337,206,67,219,0,2205,2217,43,141]],
  [[210,248,71,214,0,2253,2217,46,137],
  [512,224,73,204,0,2304,2217,47,131],
  [333,206,71,219,0,2356,2217,46,141]],
  [[209,247,72,215,0,2407,2217,47,138],
  [512,224,73,204,0,2459,2217,47,131],
  [332,206,72,219,0,2511,2217,47,141]],
  [[209,247,73,215,0,2563,2217,47,138],
  [511,224,75,204,0,2615,2217,48,131],
  [332,206,72,219,0,2668,2217,47,141]],
  [[208,246,75,216,0,2720,2217,48,139],
  [510,224,77,204,0,2773,2217,50,131],
  [332,206,72,219,0,2828,2217,47,141]],
  [[208,246,75,216,0,2880,2217,48,139],
  [509,224,79,203,0,2933,2217,51,130],
  [332,206,72,219,0,2989,2217,47,141]],
  [[207,246,77,216,0,4,2364,50,139],
  [509,224,79,203,0,59,2364,51,130],
  [332,206,72,219,0,115,2364,47,141]],
  [[207,246,78,216,0,167,2364,50,139],
  [509,224,79,203,0,222,2364,51,130],
  [332,206,72,219,0,278,2364,47,141]],
  [[207,246,77,216,0,330,2364,50,139],
  [510,224,77,203,0,385,2364,50,130],
  [332,206,72,219,0,440,2364,47,141]],
  [[208,246,76,216,0,492,2364,49,139],
  [511,225,76,202,0,546,2364,49,130],
  [332,205,71,220,0,600,2364,46,141]],
  [[209,246,74,216,0,651,2364,48,139],
  [512,225,74,202,0,704,2364,48,130],
  [332,205,71,220,0,757,2364,46,141]],
  [[210,246,72,216,0,808,2364,47,139],
  [513,225,73,202,0,860,2364,47,130],
  [332,205,71,220,0,912,2364,46,141]],
  [[211,247,71,215,0,963,2364,46,138],
  [513,226,73,201,0,1014,2364,47,129],
  [332,205,71,220,0,1066,2364,46,141]],
  [[211,247,70,216,0,1117,2364,45,139],
  [512,226,74,201,0,1167,2364,48,129],
  [332,204,70,221,0,1220,2364,45,142]],
  [[210,248,71,215,0,1270,2364,46,138],
  [511,226,75,200,0,1321,2364,48,128],
  [332,204,70,221,0,1374,2364,45,142]],
  [[209,248,73,215,0,1424,2364,47,138],
  [510,227,76,199,0,1476,2364,49,128],
  [332,204,70,221,0,1530,2364,45,142]],
  [[208,249,74,214,0,1580,2364,48,137],
  [509,227,77,199,0,1633,2364,50,128],
  [332,204,70,221,0,1688,2364,45,142]],
  [[206,249,77,214,0,1738,2364,50,137],
  [509,227,78,199,0,1793,2364,50,128],
  [332,204,70,221,0,1848,2364,45,142]],
  [[206,249,78,214,0,1898,2364,50,137],
  [508,227,79,199,0,1953,2364,51,128],
  [332,204,70,221,0,2009,2364,45,142]],
  [[206,249,79,214,0,2059,2364,51,137],
  [509,226,78,200,0,2115,2364,50,128],
  [332,205,71,220,0,2170,2364,46,141]],
  [[206,249,79,214,0,2221,2364,51,137],
  [510,226,78,200,0,2277,2364,50,128],
  [332,205,71,220,0,2332,2364,46,141]],
  [[208,249,76,214,0,2383,2364,49,137],
  [511,226,77,200,0,2437,2364,50,128],
  [332,205,71,220,0,2492,2364,46,141]],
  [[209,249,75,215,0,2543,2364,48,138],
  [512,225,76,201,0,2596,2364,49,129],
  [332,205,71,220,0,2650,2364,46,141]],
  [[210,248,73,216,0,2701,2364,47,139],
  [513,225,74,201,0,2753,2364,48,129],
  [332,206,72,219,0,2806,2364,47,141]],
  [[210,248,72,216,0,2858,2364,47,139],
  [513,225,74,200,0,2910,2364,48,128],
  [332,206,72,219,0,2963,2364,47,141]],
  [[210,248,71,216,0,3015,2364,46,139],
  [513,224,73,201,0,4,2511,47,129],
  [333,206,71,219,0,56,2511,46,141]],
  [[207,250,74,214,0,107,2511,48,137],
  [512,224,73,201,0,160,2511,47,129],
  [336,207,68,218,0,212,2511,44,140]],
  [[204,252,81,211,0,261,2511,52,136],
  [511,224,74,201,0,318,2511,48,129],
  [338,207,66,218,0,371,2511,43,140]],
  [[202,253,91,209,0,419,2511,59,134],
  [510,224,76,201,0,483,2511,49,129],
  [338,207,66,218,0,537,2511,43,140]],
  [[200,253,99,209,0,585,2511,64,134],
  [509,224,77,201,0,654,2511,50,129],
  [337,207,67,218,0,709,2511,43,140]],
  [[200,253,102,209,0,757,2511,66,134],
  [509,224,77,201,0,828,2511,50,129],
  [337,206,67,219,0,883,2511,43,141]],
  [[200,253,103,209,0,931,2511,66,134],
  [509,224,78,201,0,1002,2511,50,129],
  [338,206,66,219,0,1057,2511,43,141]],
  [[201,253,102,209,0,1105,2511,66,134],
  [510,224,78,201,0,1176,2511,50,129],
  [338,206,66,219,0,1231,2511,43,141]],
  [[202,253,101,209,0,1279,2511,65,134],
  [511,225,77,200,0,1349,2511,50,128],
  [338,206,67,219,0,1404,2511,43,141]],
  [[204,253,99,209,0,1452,2511,64,134],
  [512,225,77,200,0,1521,2511,50,128],
  [336,205,63,220,0,1576,2511,41,141]],
  [[205,253,97,209,0,1622,2511,63,134],
  [512,225,76,200,0,1690,2511,49,128],
  [318,205,79,220,0,1744,2511,51,141]],
  [[205,254,97,208,0,1800,2511,63,134],
  [512,226,75,199,0,1868,2511,48,128],
  [309,205,88,220,0,1921,2511,57,141]],
  [[205,254,97,208,0,1983,2511,63,134],
  [512,226,74,200,0,2051,2511,48,128],
  [308,204,89,221,0,2104,2511,57,142]],
  [[203,254,99,208,0,2166,2511,64,134],
  [512,226,73,200,0,2235,2511,47,128],
  [308,204,89,221,0,2287,2511,57,142]],
  [[202,255,100,208,0,2349,2511,64,134],
  [511,227,74,199,0,2418,2511,48,128],
  [308,204,89,221,0,2471,2511,57,142]],
  [[201,255,101,208,0,2533,2511,65,134],
  [510,227,75,199,0,2603,2511,48,128],
  [309,204,88,221,0,2656,2511,57,142]],
  [[200,255,102,208,0,2718,2511,66,134],
  [509,227,76,199,0,2789,2511,49,128],
  [309,204,88,221,0,2843,2511,57,142]],
  [[200,255,103,208,0,2905,2511,66,134],
  [509,227,77,199,0,2976,2511,50,128],
  [309,204,88,221,0,4,2658,57,142]],
  [[200,256,103,206,0,66,2658,66,132],
  [509,226,78,200,0,137,2658,50,128],
  [308,204,89,221,0,192,2658,57,142]],
  [[201,256,102,206,0,254,2658,66,132],
  [510,226,78,200,0,325,2658,50,128],
  [308,205,89,220,0,380,2658,57,141]],
  [[202,256,101,206,0,442,2658,65,132],
  [510,226,79,200,0,512,2658,51,128],
  [308,205,89,220,0,568,2658,57,141]],
  [[203,256,100,206,0,630,2658,64,132],
  [511,225,78,201,0,699,2658,50,129],
  [309,205,88,220,0,754,2658,57,141]],
  [[204,256,99,206,0,816,2658,64,132],
  [512,225,77,201,0,885,2658,50,129],
  [309,206,88,219,0,940,2658,57,141]],
  [[204,256,98,206,0,1002,2658,63,132],
  [512,224,76,203,0,1070,2658,49,130],
  [311,206,86,219,0,1124,2658,56,141]],
  [[203,255,99,207,0,1185,2658,64,133],
  [512,224,74,203,0,1254,2658,48,130],
  [325,206,72,219,0,1307,2658,47,141]],
  [[202,255,100,207,0,1359,2658,64,133],
  [512,224,73,203,0,1428,2658,47,130],
  [338,207,65,218,0,1480,2658,42,140]],
  [[202,254,99,208,0,1527,2658,64,134],
  [512,224,73,203,0,1596,2658,47,130],
  [338,207,67,218,0,1648,2658,43,140]],
  [[201,254,95,208,0,1696,2658,61,134],
  [511,224,74,203,0,1762,2658,48,130],
  [342,194,60,216,0,1815,2658,39,139]],
  [[202,252,86,211,0,1859,2658,56,136],
  [511,224,75,203,0,1920,2658,48,130],
  [332,171,102,222,0,1973,2658,66,143]],
  [[203,249,80,214,0,2044,2658,52,137],
  [510,224,76,203,0,2101,2658,49,130],
  [344,150,91,213,0,2155,2658,59,137]],
  [[205,247,77,217,0,2219,2658,50,139],
  [510,224,77,203,0,2274,2658,50,130],
  [347,130,107,227,0,2329,2658,69,146]],
  [[208,246,75,218,0,2403,2658,48,140],
  [510,224,78,204,0,2456,2658,50,131],
  [357,118,98,220,0,2511,2658,63,141]],
  [[209,246,75,218,0,2579,2658,48,140],
  [510,225,79,203,0,2632,2658,51,130],
  [397,114,98,224,0,2688,2658,63,144]],
  [[209,246,75,218,0,2756,2658,48,140],
  [510,225,79,203,0,2809,2658,51,130],
  [413,117,104,214,0,2865,2658,67,137]],
  [[209,246,75,218,0,2937,2658,48,140],
  [511,226,78,202,0,2990,2658,50,130],
  [468,115,60,205,0,4,2809,39,132]],
  [[209,246,75,217,0,48,2809,48,139],
  [511,226,77,202,0,101,2809,50,130],
  [485,115,71,197,0,156,2809,46,127]],
  [[209,247,74,216,0,207,2809,48,139],
  [512,227,74,201,0,260,2809,48,129],
  [524,116,67,151,0,313,2809,43,97]],
  [[209,247,73,216,0,361,2809,47,139],
  [512,227,73,201,0,413,2809,47,129],
  [541,112,93,197,0,465,2809,60,127]],
  [[209,247,72,216,0,530,2809,47,139],
  [512,227,73,201,0,582,2809,47,129],
  [567,120,102,204,0,634,2809,66,131]],
  [[208,248,73,215,0,705,2809,47,138],
  [512,227,72,201,0,757,2809,47,129],
  [600,123,69,203,0,809,2809,45,130]],
  [[208,248,73,215,0,859,2809,47,138],
  [511,227,74,201,0,911,2809,48,129],
  [634,131,59,228,0,964,2809,38,146]],
  [[208,249,74,214,0,1007,2809,48,137],
  [510,227,76,201,0,1060,2809,49,129],
  [633,146,79,217,0,1114,2809,51,139]],
  [[208,249,75,214,0,1170,2809,48,137],
  [510,226,77,202,0,1223,2809,50,130],
  [638,162,88,228,0,1278,2809,57,146]],
  [[208,249,76,214,0,1340,2809,49,137],
  [509,226,79,202,0,1394,2809,51,130],
  [652,180,71,224,0,1450,2809,46,144]],
  [[208,250,77,212,0,1501,2809,50,136],
  [509,226,80,202,0,1556,2809,52,130],
  [652,193,63,220,0,1613,2809,41,141]],
  [[207,249,78,213,0,1659,2809,50,137],
  [509,225,80,203,0,1714,2809,52,130],
  [633,193,82,220,0,1771,2809,53,141]],
  [[208,249,77,213,0,1829,2809,50,137],
  [510,225,78,203,0,1884,2809,50,130],
  [626,193,89,220,0,1939,2809,57,141]],
  [[208,249,76,213,0,2001,2809,49,137],
  [510,224,77,204,0,2055,2809,50,131],
  [627,194,88,219,0,2110,2809,57,141]],
  [[209,248,74,214,0,2172,2809,48,137],
  [507,224,80,204,0,2225,2809,52,131],
  [627,194,88,219,0,2282,2809,57,141]],
  [[209,248,73,214,0,2344,2809,47,137],
  [505,223,86,204,0,2396,2809,56,131],
  [626,194,89,219,0,2457,2809,57,141]],
  [[210,247,71,215,0,2519,2809,46,138],
  [505,222,95,205,0,2570,2809,61,132],
  [626,194,89,219,0,2636,2809,57,141]],
  [[210,247,71,215,0,2698,2809,46,138],
  [505,222,97,204,0,2749,2809,63,131],
  [626,194,89,219,0,2817,2809,57,141]],
  [[210,246,71,216,0,2879,2809,46,139],
  [505,222,97,204,0,2930,2809,63,131],
  [626,194,89,219,0,2998,2809,57,141]],
  [[209,246,72,216,1,4,4,47,139],
  [504,222,98,204,1,56,4,63,131],
  [629,194,86,219,1,124,4,56,141]],
  [[209,245,73,217,1,185,4,47,139],
  [503,222,100,204,1,237,4,64,131],
  [635,194,80,219,1,306,4,52,141]],
  [[208,245,75,217,1,363,4,48,139],
  [502,222,101,204,1,416,4,65,131],
  [643,194,72,219,1,486,4,47,141]],
  [[207,245,77,217,1,538,4,50,139],
  [502,223,102,203,1,593,4,66,130],
  [653,194,63,219,1,664,4,41,141]],
  [[207,246,77,216,1,710,4,50,139],
  [502,223,102,203,1,765,4,66,130],
  [656,193,65,220,1,836,4,42,141]],
  [[207,246,78,216,1,883,4,50,139],
  [503,223,101,203,1,938,4,65,130],
  [655,193,68,220,1,1008,4,44,141]],
  [[207,247,77,215,1,1057,4,50,138],
  [503,224,101,202,1,1112,4,65,130],
  [655,193,67,220,1,1182,4,43,141]],
  [[208,247,76,215,1,1230,4,49,138],
  [504,224,97,202,1,1284,4,63,130],
  [655,193,65,220,1,1352,4,42,141]],
  [[210,248,73,214,1,1399,4,47,137],
  [505,225,89,201,1,1451,4,57,129],
  [655,192,65,221,1,1513,4,42,142]],
  [[210,248,72,214,1,1560,4,47,137],
  [507,226,81,200,1,1612,4,52,128],
  [655,192,65,221,1,1669,4,42,142]],
  [[211,249,71,214,1,1716,4,46,137],
  [509,227,78,200,1,1767,4,50,128],
  [663,193,66,221,1,1822,4,43,142]],
  [[210,249,71,214,1,1870,4,46,137],
  [510,227,75,200,1,1921,4,48,128],
  [671,192,91,219,1,1974,4,59,141]],
  [[209,250,72,213,1,2038,4,47,137],
  [511,226,75,200,1,2090,4,48,128],
  [672,194,113,216,1,2143,4,73,139]],
  [[208,250,74,213,1,2221,4,48,137],
  [510,226,76,200,1,2274,4,49,128],
  [686,198,113,210,1,2328,4,73,135]],
  [[207,250,76,213,1,2406,4,49,137],
  [509,226,78,200,1,2460,4,50,128],
  [710,201,95,204,1,2515,4,61,131]],
  [[206,249,78,214,1,2581,4,50,137],
  [509,225,78,201,1,2636,4,50,129],
  [738,202,70,194,1,2691,4,45,125]],
  [[205,249,80,214,1,2741,4,52,137],
  [509,225,78,201,1,2798,4,50,129],
  [761,203,61,151,1,2853,4,40,97]],
  [[206,248,79,215,1,2898,4,51,138],
  [509,224,78,202,1,2954,4,50,130],
  [776,204,60,152,1,3009,4,39,98]],
  [[207,248,77,215,1,4,151,50,138],
  [511,224,76,202,1,59,151,49,130],
  [790,208,62,150,1,113,151,40,96]],
  [[209,247,75,217,1,158,151,48,139],
  [512,224,75,202,1,211,151,48,130],
  [805,214,71,150,1,264,151,46,96]],
  [[210,247,73,217,1,315,151,47,139],
  [513,224,74,202,1,367,151,48,130],
  [814,228,85,137,1,420,151,55,88]],
  [[210,246,72,218,1,480,151,47,140],
  [513,224,74,202,1,532,151,48,130],
  [810,249,83,119,1,585,151,54,77]],
  [[210,246,72,218,1,644,151,47,140],
  [513,224,73,201,1,696,151,47,129],
  [818,260,75,202,1,748,151,48,130]],
  [[210,246,71,218,1,801,151,46,140],
  [512,224,74,201,1,852,151,48,129],
  [818,260,74,202,1,905,151,48,130]],
  [[210,246,71,218,1,958,151,46,140],
  [511,224,74,201,1,1009,151,48,129],
  [817,260,76,201,1,1062,151,49,129]],
  [[208,246,73,218,1,1116,151,47,140],
  [510,224,75,201,1,1168,151,48,129],
  [816,261,76,200,1,1221,151,49,128]],
  [[207,246,75,218,1,1275,151,48,140],
  [509,225,77,200,1,1328,151,50,128],
  [815,261,77,200,1,1383,151,50,128]],
  [[206,246,77,218,1,1438,151,50,140],
  [509,225,77,200,1,1493,151,50,128],
  [815,261,77,200,1,1548,151,50,128]],
  [[206,247,77,217,1,1603,151,50,139],
  [509,226,78,199,1,1658,151,50,128],
  [815,262,78,199,1,1713,151,50,128]],
  [[206,247,78,218,1,1768,151,50,140],
  [509,226,79,199,1,1823,151,51,128],
  [815,262,79,199,1,1879,151,51,128]],
  [[207,248,77,217,1,1935,151,50,139],
  [510,226,78,199,1,1990,151,50,128],
  [816,262,79,199,1,2045,151,51,128]],
  [[209,248,75,217,1,2101,151,48,139],
  [511,227,78,198,1,2154,151,50,127],
  [816,261,79,200,1,2209,151,51,128]],
  [[210,248,74,217,1,2265,151,48,139],
  [512,227,77,198,1,2318,151,50,127],
  [817,261,77,200,1,2373,151,50,128]],
  [[211,249,72,216,1,2428,151,47,139],
  [512,227,76,198,1,2480,151,49,127],
  [818,261,75,200,1,2534,151,48,128]],
  [[211,249,72,216,1,2587,151,47,139],
  [512,227,75,199,1,2639,151,48,128],
  [818,260,74,200,1,2692,151,48,128]],
  [[210,249,72,216,1,2745,151,47,139],
  [512,227,74,199,1,2797,151,48,128],
  [818,260,73,200,1,2850,151,47,128]],
  [[209,249,73,216,1,2902,151,47,139],
  [511,226,74,200,1,2954,151,48,128],
  [818,259,73,201,1,3007,151,47,129]],
  [[208,249,74,216,1,4,296,48,139],
  [510,226,75,200,1,57,296,48,128],
  [817,259,74,201,1,110,296,48,129]],
  [[206,249,76,216,1,163,296,49,139],
  [510,226,75,200,1,217,296,48,128],
  [816,259,75,201,1,270,296,48,129]],
  [[206,248,77,217,1,323,296,50,139],
  [509,225,76,201,1,378,296,49,129],
  [816,259,75,201,1,432,296,48,129]],
  [[206,248,77,217,1,485,296,50,139],
  [509,225,77,201,1,540,296,50,129],
  [816,258,77,202,1,595,296,50,130]],
  [[206,248,78,217,1,650,296,50,139],
  [510,224,78,202,1,705,296,50,130],
  [810,248,83,121,1,760,296,54,78]],
  [[208,247,77,218,1,819,296,50,140],
  [510,224,79,202,1,874,296,51,130],
  [783,232,75,133,1,930,296,48,86]],
  [[209,247,76,218,1,983,296,49,140],
  [511,224,78,202,1,1037,296,50,130],
  [759,221,64,138,1,1092,296,41,89]],
  [[210,247,74,218,1,1138,296,48,140],
  [512,224,77,202,1,1191,296,50,130],
  [728,211,72,219,1,1246,296,47,141]],
  [[210,247,74,218,1,1298,296,48,140],
  [512,224,76,203,1,1351,296,49,130],
  [693,210,84,220,1,1405,296,54,141]],
  [[210,247,73,218,1,1464,296,47,140],
  [512,224,75,203,1,1516,296,48,130],
  [665,216,100,223,1,1569,296,64,143]],
  [[209,246,73,219,1,1638,296,47,141],
  [512,224,73,203,1,1690,296,47,130],
  [668,226,86,232,1,1742,296,56,149]],
  [[209,246,72,218,1,1803,296,47,140],
  [512,224,73,203,1,1855,296,47,130],
  [664,243,87,240,1,1907,296,56,154]],
  [[208,246,73,218,1,1968,296,47,140],
  [511,224,74,203,1,2020,296,48,130],
  [663,263,88,230,1,2073,296,57,148]],
  [[207,247,74,217,1,2135,296,48,139],
  [511,225,74,202,1,2188,296,48,130],
  [661,277,90,216,1,2241,296,58,139]],
  [[207,247,75,217,1,2304,296,48,139],
  [510,225,76,202,1,2357,296,49,130],
  [658,295,92,213,1,2411,296,59,137]],
  [[207,247,75,217,1,2475,296,48,139],
  [510,226,77,201,1,2528,296,50,129],
  [660,315,88,193,1,2583,296,57,124]],
  [[208,247,75,217,1,2645,296,48,139],
  [510,226,78,201,1,2698,296,50,129],
  [660,329,92,179,1,2753,296,59,115]],
  [[208,247,76,217,1,2817,296,49,139],
  [509,226,80,202,1,2871,296,52,130],
  [668,347,90,230,1,2928,296,58,148]],
  [[209,247,76,217,1,2991,296,49,139],
  [510,227,80,201,1,4,455,52,129],
  [663,367,98,222,1,61,455,63,143]],
  [[209,248,76,216,1,129,455,49,139],
  [510,227,79,201,1,183,455,51,129],
  [659,378,105,221,1,239,455,68,142]],
  [[209,248,75,215,1,312,455,48,138],
  [511,227,77,201,1,365,455,50,129],
  [660,378,104,221,1,420,455,67,142]],
  [[206,245,74,216,1,492,455,48,139],
  [512,227,75,201,1,545,455,48,129],
  [661,378,104,221,1,598,455,67,142]],
  [[213,237,85,131,1,670,455,55,84],
  [512,227,74,201,1,730,455,48,129],
  [663,378,102,221,1,783,455,66,142]],
  [[234,228,84,139,1,854,455,54,89],
  [513,225,73,202,1,913,455,47,130],
  [665,378,100,221,1,965,455,64,142]],
  [[254,222,80,142,1,1034,455,52,91],
  [503,219,82,114,1,1091,455,53,73],
  [667,378,99,221,1,1149,455,64,142]],
  [[282,216,68,146,1,1218,455,44,94],
  [477,209,87,123,1,1267,455,56,79],
  [670,378,97,221,1,1328,455,63,142]],
  [[304,211,64,178,1,1396,455,41,114],
  [456,202,78,140,1,1442,455,50,90],
  [673,378,94,221,1,1497,455,61,142]],
  [[322,211,70,224,1,1563,455,45,144],
  [435,194,72,156,1,1613,455,47,100],
  [675,378,92,221,1,1665,455,59,142]],
  [[340,212,63,229,1,1729,455,41,147],
  [402,187,87,220,1,1775,455,56,141],
  [677,378,87,221,1,1836,455,56,142]],
  [[341,213,76,228,1,1897,455,49,146],
  [389,192,85,220,1,1951,455,55,141],
  [678,378,83,221,1,2011,455,54,142]],
  [[337,221,93,240,1,2070,455,60,154],
  [379,200,89,223,1,2135,455,57,143],
  [678,378,78,221,1,2197,455,50,142]],
  [[340,234,91,250,1,2252,455,59,160],
  [387,213,75,231,1,2316,455,48,148],
  [678,379,74,220,1,2369,455,48,141]],
  [[340,249,90,246,1,2422,455,58,158],
  [386,230,78,238,1,2485,455,50,153],
  [677,379,72,220,1,2540,455,47,141]],
  [[341,261,88,234,1,2592,455,57,150],
  [392,248,72,226,1,2654,455,47,145],
  [675,379,73,220,1,2706,455,47,141]],
  [[342,271,85,224,1,2758,455,55,144],
  [391,260,72,214,1,2818,455,47,137],
  [673,379,76,220,1,2870,455,49,141]],
  [[345,285,80,237,1,2924,455,52,152],
  [382,275,82,223,1,2981,455,53,143],
  [670,379,79,220,1,4,620,51,141]],
  [[345,300,80,237,1,60,620,52,152],
  [384,294,82,222,1,117,620,53,143],
  [668,379,82,220,1,175,620,53,141]],
  [[345,312,92,225,1,233,620,59,144],
  [397,307,89,212,1,297,620,57,136],
  [665,379,88,220,1,359,620,57,141]],
  [[342,322,114,218,1,421,620,73,140],
  [396,315,114,206,1,499,620,73,132],
  [663,379,93,220,1,577,620,60,141]],
  [[349,332,115,220,1,642,620,74,141],
  [412,320,104,200,1,721,620,67,128],
  [661,379,98,220,1,793,620,63,141]],
  [[370,341,104,216,1,861,620,67,139],
  [439,325,78,193,1,933,620,50,124],
  [660,378,102,221,1,988,620,66,142]],
  [[394,346,79,209,1,1059,620,51,134],
  [476,328,60,180,1,1115,620,39,116],
  [659,378,106,221,1,1159,620,68,142]],
  [[420,349,65,217,1,1232,620,42,139],
  [497,335,61,173,1,1279,620,40,111],
  [659,378,107,221,1,1324,620,69,142]],
  [[434,355,73,227,1,1398,620,47,146],
  [519,341,64,167,1,1450,620,41,107],
  [660,378,107,221,1,1496,620,69,142]],
  [[445,366,94,219,1,1570,620,61,141],
  [519,344,93,164,1,1636,620,60,105],
  [662,378,105,221,1,1701,620,68,142]],
  [[461,370,101,219,1,1774,620,65,141],
  [536,356,96,152,1,1844,620,62,98],
  [664,378,103,221,1,1911,620,66,142]],
  [[466,372,103,219,1,1982,620,66,141],
  [558,369,87,217,1,2053,620,56,139],
  [666,378,101,221,1,2114,620,65,142]],
  [[465,372,105,219,1,2184,620,68,141],
  [571,379,90,217,1,2257,620,58,139],
  [669,378,98,221,1,2320,620,63,142]],
  [[466,372,105,219,1,2388,620,68,141],
  [571,379,90,217,1,2461,620,58,139],
  [671,378,97,221,1,2524,620,63,142]],
  [[467,371,103,220,1,2592,620,66,141],
  [570,379,91,217,1,2663,620,59,139],
  [674,378,93,221,1,2727,620,60,142]],
  [[469,371,100,220,1,2792,620,64,141],
  [569,379,91,217,1,2861,620,59,139],
  [676,378,89,221,1,2925,620,57,142]],
  [[473,371,94,220,1,2987,620,61,141],
  [568,379,92,217,1,4,777,59,139],
  [677,378,86,221,1,68,777,56,142]],
  [[478,371,87,220,1,129,777,56,141],
  [568,380,92,216,1,190,777,59,139],
  [678,379,81,220,1,254,777,52,141]],
  [[482,371,81,220,1,311,777,52,141],
  [568,380,92,216,1,368,777,59,139],
  [678,379,77,220,1,432,777,50,141]],
  [[482,370,78,221,1,487,777,50,142],
  [568,380,92,216,1,542,777,59,139],
  [677,379,74,220,1,606,777,48,141]],
  [[482,370,75,221,1,659,777,48,142],
  [568,380,92,216,1,712,777,59,139],
  [676,379,73,220,1,776,777,47,141]],
  [[483,370,72,221,1,828,777,47,142],
  [568,380,92,216,1,880,777,59,139],
  [674,379,74,220,1,944,777,48,141]],
  [[481,369,72,222,1,997,777,47,143],
  [569,380,90,216,1,1049,777,58,139],
  [672,379,76,220,1,1112,777,49,141]],
  [[477,369,75,222,1,1166,777,48,143],
  [569,380,90,216,1,1219,777,58,139],
  [669,379,80,220,1,1282,777,52,141]],
  [[474,369,77,222,1,1339,777,50,143],
  [569,380,90,216,1,1394,777,58,139],
  [667,379,84,220,1,1457,777,54,141]],
  [[471,368,80,223,1,1516,777,52,143],
  [569,380,90,216,1,1573,777,58,139],
  [664,379,90,220,1,1636,777,58,141]],
  [[469,368,83,223,1,1699,777,54,143],
  [570,380,90,216,1,1758,777,58,139],
  [662,379,96,220,1,1821,777,62,141]],
  [[467,368,87,223,1,1888,777,56,143],
  [570,380,90,216,1,1949,777,58,139],
  [661,379,101,220,1,2012,777,65,141]],
  [[466,368,90,223,1,2082,777,58,143],
  [570,380,91,216,1,2145,777,59,139],
  [660,379,106,220,1,2209,777,68,141]],
  [[465,368,94,223,1,2282,777,61,143],
  [570,380,91,216,1,2348,777,59,139],
  [660,379,108,220,1,2412,777,70,141]],
  [[465,368,97,223,1,2487,777,63,143],
  [570,380,92,216,1,2555,777,59,139],
  [660,379,108,220,1,2619,777,70,141]],
  [[465,368,99,223,1,2694,777,64,143],
  [570,380,92,216,1,2763,777,59,139],
  [661,378,107,221,1,2827,777,69,142]],
  [[464,369,102,222,1,2901,777,66,143],
  [570,380,92,216,1,2972,777,59,139],
  [663,378,104,221,1,4,925,67,142]],
  [[464,369,105,222,1,76,925,68,143],
  [570,380,92,216,1,149,925,59,139],
  [665,378,102,221,1,213,925,66,142]],
  [[463,369,107,222,1,284,925,69,143],
  [570,380,91,216,1,358,925,59,139],
  [667,378,100,221,1,422,925,64,142]],
  [[463,369,108,222,1,491,925,70,143],
  [569,379,92,217,1,566,925,59,139],
  [670,378,97,221,1,630,925,63,142]],
  [[464,369,107,222,1,698,925,69,143],
  [569,379,92,217,1,772,925,59,139],
  [672,377,94,222,1,836,925,61,143]],
  [[467,369,103,222,1,902,925,66,143],
  [568,379,92,217,1,973,925,59,139],
  [674,377,90,222,1,1037,925,58,143]],
  [[471,369,98,222,1,1100,925,63,143],
  [568,379,92,217,1,1168,925,59,139],
  [676,377,86,222,1,1232,925,56,143]],
  [[475,370,92,221,1,1293,925,59,142],
  [568,379,92,217,1,1357,925,59,139],
  [678,377,81,222,1,1421,925,52,143]],
  [[479,370,86,221,1,1478,925,56,142],
  [569,380,91,216,1,1539,925,59,139],
  [678,378,78,221,1,1603,925,50,142]],
  [[481,370,81,221,1,1658,925,52,142],
  [569,380,91,216,1,1715,925,59,139],
  [678,378,75,221,1,1779,925,48,142]],
  [[482,370,77,221,1,1832,925,50,142],
  [569,380,91,216,1,1887,925,59,139],
  [677,378,73,221,1,1951,925,47,142]],
  [[481,371,75,220,1,2003,925,48,141],
  [569,380,91,216,1,2056,925,59,139],
  [675,378,73,221,1,2120,925,47,142]],
  [[481,371,73,220,1,2172,925,47,141],
  [562,378,91,216,1,2224,925,59,139],
  [673,378,75,221,1,2288,925,48,142]],
  [[479,372,74,219,1,2341,925,48,141],
  [542,369,82,218,1,2394,925,53,140],
  [671,379,77,220,1,2452,925,50,141]],
  [[477,372,70,219,1,2507,925,45,141],
  [515,356,65,152,1,2557,925,42,98],
  [668,379,80,220,1,2604,925,52,141]],
  [[474,373,77,218,1,2661,925,50,140],
  [487,344,61,164,1,2716,925,40,105],
  [666,379,85,220,1,2761,925,55,141]],
  [[470,373,82,218,1,2821,925,53,140],
  [450,340,68,168,1,2879,925,44,108],
  [663,379,92,220,1,2928,925,59,141]],
  [[467,373,86,218,1,2992,925,56,140],
  [406,330,93,193,1,4,1073,60,124],
  [662,379,98,220,1,69,1073,63,141]],
  [[465,373,90,218,1,137,1073,58,140],
  [389,317,102,204,1,200,1073,66,131],
  [660,379,104,220,1,271,1073,67,141]],
  [[464,373,93,218,1,343,1073,60,140],
  [392,292,69,226,1,408,1073,45,145],
  [660,379,107,220,1,458,1073,69,141]],
  [[463,373,97,218,1,532,1073,63,140],
  [376,276,80,213,1,600,1073,52,137],
  [660,379,108,220,1,657,1073,70,141]],
  [[463,373,99,218,1,732,1073,64,140],
  [368,250,91,231,1,801,1073,59,148],
  [661,379,107,220,1,865,1073,69,141]],
  [[463,372,102,219,1,939,1073,66,141],
  [365,232,92,230,1,1010,1073,59,148],
  [662,379,105,220,1,1074,1073,68,141]],
  [[463,372,104,219,1,1147,1073,67,141],
  [366,208,89,218,1,1219,1073,57,140],
  [664,379,102,220,1,1281,1073,66,141]],
  [[463,371,106,220,1,1352,1073,68,141],
  [361,189,100,227,1,1425,1073,64,146],
  [666,379,100,220,1,1494,1073,64,141]],
  [[463,370,108,221,1,1563,1073,70,142],
  [375,174,82,224,1,1638,1073,53,144],
  [668,379,97,220,1,1696,1073,63,141]],
  [[464,370,107,221,1,1764,1073,69,142],
  [404,177,91,220,1,1838,1073,59,141],
  [671,378,94,221,1,1902,1073,61,142]],
  [[466,369,105,222,1,1968,1073,68,143],
  [456,187,72,144,1,2041,1073,47,93],
  [673,378,91,221,1,2093,1073,59,142]],
  [[469,368,101,223,1,2157,1073,65,143],
  [490,198,69,134,1,2227,1073,45,86],
  [675,378,88,221,1,2277,1073,57,142]],
  [[473,368,96,223,1,2339,1073,62,143],
  [498,214,84,118,1,2406,1073,54,76],
  [677,378,84,221,1,2465,1073,54,142]],
  [[476,367,90,224,1,2524,1073,58,144],
  [510,223,76,110,1,2587,1073,49,71],
  [678,378,81,221,1,2641,1073,52,142]],
  [[480,367,84,224,1,2698,1073,54,144],
  [512,224,73,109,1,2757,1073,47,70],
  [678,378,78,221,1,2809,1073,50,142]],
  [[482,367,79,224,1,2864,1073,51,144],
  [512,224,73,109,1,2920,1073,47,70],
  [678,378,74,221,1,2972,1073,48,142]],
  [[483,367,75,224,1,4,1226,48,144],
  [512,224,73,109,1,57,1226,47,70],
  [676,378,72,221,1,109,1226,47,142]],
  [[483,367,73,224,1,161,1226,47,144],
  [511,224,74,109,1,213,1226,48,70],
  [675,378,73,221,1,266,1226,47,142]],
  [[481,367,73,224,1,318,1226,47,144],
  [511,223,75,110,1,370,1226,48,71],
  [672,378,76,221,1,423,1226,49,142]],
  [[478,368,74,223,1,477,1226,48,143],
  [510,223,77,110,1,530,1226,50,71],
  [670,378,78,221,1,585,1226,50,142]],
  [[475,368,76,223,1,640,1226,49,143],
  [509,224,79,109,1,694,1226,51,70],
  [667,379,81,220,1,750,1226,52,141]],
  [[471,369,80,222,1,807,1226,52,143],
  [509,224,80,109,1,864,1226,52,70],
  [664,379,87,220,1,921,1226,56,141]],
  [[467,369,85,222,1,982,1226,55,143],
  [510,224,79,109,1,1042,1226,51,70],
  [662,379,95,220,1,1098,1226,61,141]],
  [[464,370,90,221,1,1164,1226,58,142],
  [510,225,78,108,1,1227,1226,50,70],
  [661,379,100,220,1,1282,1226,64,141]],
  [[462,370,94,221,1,1351,1226,61,142],
  [511,225,76,108,1,1417,1226,49,70],
  [660,379,104,220,1,1471,1226,67,141]],
  [[462,371,96,220,1,1543,1226,62,141],
  [512,225,74,108,1,1610,1226,48,70],
  [660,379,105,220,1,1663,1226,68,141]],
  [[462,371,98,220,1,1736,1226,63,141],
  [512,226,73,107,1,1804,1226,47,69],
  [660,378,106,221,1,1856,1226,68,142]],
  [[463,371,100,220,1,1929,1226,64,141],
  [513,226,72,107,1,1998,1226,47,69],
  [661,378,105,221,1,2050,1226,68,142]],
  [[463,371,103,220,1,2123,1226,66,141],
  [512,227,73,106,1,2194,1226,47,68],
  [663,378,103,221,1,2246,1226,66,142]],
  [[463,371,105,220,1,2317,1226,68,141],
  [511,227,74,105,1,2390,1226,48,68],
  [665,378,100,221,1,2443,1226,64,142]],
  [[463,371,106,220,1,2512,1226,68,141],
  [510,227,76,105,1,2585,1226,49,68],
  [667,378,98,221,1,2639,1226,63,142]],
  [[464,371,107,220,1,2707,1226,69,141],
  [509,227,78,106,1,2781,1226,50,68],
  [669,378,97,221,1,2836,1226,63,142]],
  [[466,371,105,220,1,2904,1226,68,141],
  [508,227,80,106,1,2977,1226,52,68],
  [672,378,94,221,1,4,1375,61,142]],
  [[469,371,101,220,1,70,1375,65,141],
  [509,227,79,106,1,140,1375,51,68],
  [674,378,92,221,1,196,1375,59,142]],
  [[472,371,97,220,1,260,1375,63,141],
  [509,226,79,107,1,328,1375,51,69],
  [676,378,89,221,1,384,1375,57,142]],
  [[475,371,93,220,1,446,1375,60,141],
  [510,226,78,107,1,511,1375,50,69],
  [678,378,85,221,1,566,1375,55,142]],
  [[478,371,87,220,1,626,1375,56,141],
  [511,225,76,108,1,687,1375,49,70],
  [678,378,81,221,1,741,1375,52,142]],
  [[481,371,82,220,1,798,1375,53,141],
  [512,225,75,108,1,856,1375,48,70],
  [678,378,76,221,1,909,1375,49,142]]]};
async function init(stage,job){
 const args=await loadKit(stage,job,packed,packMeta);if(!args)return null;
 const engine=OfficeStudio(stage,...args);

 return engine
}
return init
})();

const initHome=(()=>{
function HomeStudio(canvas,src,create) {
 const C=canvas.getContext("2d",{alpha:false}),N=canvas.width,H=canvas.height,sc=N/1920, PI=Math.PI, {sin,cos,abs,max,min,floor,round,ceil}=Math;
 const clamp=(x,l=0,r=1)=>max(l,min(r,x)),mix=(x,y,f)=>x+f*(y-x),ease=t=>(t=clamp(t),t*t*(3-2*t)),ramp=(x,l,r)=>ease((x-l)/(r-l));
 const color=(a,alpha=1)=>'rgba('+a.join(',')+','+clamp(alpha)+')';
 const dim=1.2, imageData=C.createImageData(N,H), bytes=imageData.data, px=new Uint32Array(bytes.buffer);
 function section(im,x,y,w,h){
  let s=create(w,h);s.width=w;s.height=h;let c=s.getContext('2d',{willReadFrequently:true});
  c.drawImage(im,x,y,w,h,0,0,w,h);return {w,h,b:c.getImageData(0,0,w,h).data}
 }
 // Perspective-correct quadrilaterals. u/w, v/w and 1/w are interpolated in screen space.
 function face(P,img,alpha,lit=1,transparent=false,v0=0,v1=1,u0=0,u1=1){
  if(alpha<.003)return;
  let [A,B,D,E]=P,src=img.b,w=img.w,h=img.h;
  let det=(B.x-A.x)*(E.y-A.y)-(E.x-A.x)*(B.y-A.y);if(abs(det)<.2)return;
  let ux=(E.y-A.y)/det,uy=(A.x-E.x)/det,vx=(A.y-B.y)/det,vy=(B.x-A.x)/det;
  let iz=A.f,dz1=B.f-iz,dz2=E.f-iz,idx=ux*dz1+vx*dz2,idy=uy*dz1+vy*dz2;
  let us=u0*(w-1.01),vs=v0*(h-1.01),su=(u1-u0)*(w-1.01)*B.f,sv=(v1-v0)*(h-1.01)*E.f;
  let dx=ux*su,dy=uy*su,gx=vx*sv,gy=vy*sv;
  let lo=max(0,ceil(min(A.y,B.y,D.y,E.y)-.5)),hi=min(H,ceil(max(A.y,B.y,D.y,E.y)-.5)),stride=w*4;
  for(let y=lo;y<hi;y++){
   let yy=y+.5,ll=1e5,rr=-1e5;
   for(let j=0;j<4;j++){
    let p=P[j],q=P[(j+1)%4];if((p.y<=yy)===(q.y<=yy))continue;
    let xx=p.x+(yy-p.y)*(q.x-p.x)/(q.y-p.y);ll=min(ll,xx);rr=max(rr,xx)
   }
   let start=max(0,ceil(ll-.5)),end=min(N,ceil(rr-.5)),sx=start+.5-A.x,sy=yy-A.y;
   let z=iz+idx*sx+idy*sy,u=dx*sx+dy*sy,v=gx*sx+gy*sy,l=(y*N+start)*4;
   for(let x=start;x<end;x++,l+=4,z+=idx,u+=dx,v+=gx){
    let rz=1/z,xx=us+u*rz,vv=vs+v*rz,ix=xx|0,iy=vv|0,o=(iy*w+ix)*4,du=xx-ix,dv=vv-iy;
    let a=alpha;
    if(transparent){a*=src[o+3]/255;if(a<.002)continue}
    let aa=(1-du)*(1-dv)*a*lit,ab=du*(1-dv)*a*lit,ac=(1-du)*dv*a*lit,ad=du*dv*a*lit,inv=1-a;
    bytes[l]=bytes[l]*inv+src[o]*aa+src[o+4]*ab+src[o+stride]*ac+src[o+stride+4]*ad;
    bytes[l+1]=bytes[l+1]*inv+src[o+1]*aa+src[o+5]*ab+src[o+stride+1]*ac+src[o+stride+5]*ad;
    bytes[l+2]=bytes[l+2]*inv+src[o+2]*aa+src[o+6]*ab+src[o+stride+2]*ac+src[o+stride+6]*ad;
   }
  }
 }
 function spline(t,list){
  let j=0;while(j+2<list.length&&list[j+1][0]<t)j++;let [x,v]=list[j],[u,w]=list[j+1];return mix(v,w,ramp(t,x,u))
 }
 const D=entries(),ink='#f9f0dc',mid='#b3bfc1',faint='#849398',bg='#080e13',rule='#354047',gold='#ebc589',leisure='#f3c677',care='#609f9a',cols=['#ffa183','#91c6f1','#f3d16d','#78dabc'];
 const serif='Georgia, "Times New Roman", serif',sans='"Helvetica Neue",Arial,sans-serif';
 const clock=D.clock;
 function pen(x,y,s,n=28,col=ink,font=sans,anchor='left',weight=400,limit=4000){
    C.font=weight+' '+n+'px '+font;C.textBaseline='middle';C.textAlign=anchor;C.fillStyle=col;
    if(C.measureText(s).width>limit)C.font=weight+' '+n*limit/C.measureText(s).width+'px '+font;
    C.fillText(s,x,y)
 }
 function label(x,y,s,n=20,col=mid,anchor='left',spacing=2.8){
    C.font='bold '+n+'px '+sans;C.textAlign='left';C.textBaseline='middle';C.fillStyle=col;
    const arr=Array.from(s),w=arr.map(a=>C.measureText(a).width),total=w.reduce((a,b)=>a+b)+spacing*(arr.length-1);
    if(anchor==='center')x-=total*.5;if(anchor==='right')x-=total;
    arr.forEach((a,i)=>{C.fillText(a,x,y);x+=w[i]+spacing})
 }
 function alpha(a,fn){if(a<.001)return;C.save();C.globalAlpha*=clamp(a);fn();C.restore()}
 function rect(x,y,w,h,col){if(w<=0||h<=0)return;C.fillStyle=col;C.fillRect(x,y,w,h)}
 function dot(x,y,r,col){C.beginPath();C.arc(x,y,r,0,PI*2);C.fillStyle=col;C.fill()}
 function line(list,col=rule,w=1.5,dash=[]){if(!list.length)return;C.strokeStyle=col;C.lineWidth=w;C.setLineDash(dash);C.lineJoin='round';C.lineCap='round';C.beginPath();C.moveTo(...list[0]);list.slice(1).forEach(a=>C.lineTo(...a));C.stroke();C.setLineDash([])}
 function L(x,y,x2,y2,c,w,d){line([[x,y],[x2,y2]],c,w,d)}
 function tag(x,y,k,n=32){dot(x+7,y,7.5,cols[k]);pen(x+31,y,D.people[chap][k],n,cols[k],sans,'left',500)}
 function id(n,txt,right='SIMULATED TIME DIARIES'){
  label(88,62,n,22,gold);L(139,62,182,62,gold,2);label(203,62,txt,21,ink);
  label(1832,62,right,19,mid,'right',2.3)
 }
 let chap=2,focus=-1,home='A',opt={},S=0,M=0,manual=false;
 const imgCache={},pale='#d2dcdb',mint=cols[3],spot=k=>focus===-1||focus===k?1:.19,workNames=['Lin','Kai','Jo'];
 function backing(w,h){let t=create(w,h);t.width=w;t.height=h;return t}
 function bar(x,y,w,t,a=0,b=D.minutes(chap),n=5,passed=true,step=26){
  L(x,y,x+w,y,rule,2.2);let cx=x+w*clamp((t-a)/(b-a));
  if(passed)L(x,y,cx,y,gold,2.7);
  for(let j=0;j<=n;j++){
   let p=x+w*j/n,m=a+(b-a)*j/n;
   L(p,y-6,p,y+10,mid,1.65);pen(p,y+42,clock(chap,m),step,m<t?ink:mid,sans,'center')
  }
  if(passed){dot(cx,y,11,bg);dot(cx,y,7.5,gold)}
 }
 function loc(x,y,key){label(x,y,key,19,gold)}
 function inside(t,a,b){return t>=a&&t<b}
 function switchFade(s,stops,d=.32){
   for(let t of stops)if(abs(s-t)<d)alpha(ramp(abs(s-t),d,0),()=>rect(0,0,1920,1080,bg))
 }
 function sprites(key){
   if(imgCache[key])return imgCache[key];
   let a=src.meta[key],b=src.im[key+'cast'];
   let poses=a.dolls.map(d=>d.map(e=>{
     if(!e)return null;
     let [x,y,r,t,u,v,w,h]=e;
     return {x,y,r,t,u,v,w,h,im:b,bitmap:section(b,u,v,w,h)}
   }));
   let sides=[],slit=src.im[key+'side'];if(slit){let h=slit.height/4;for(let j=0;j<4;j++)sides.push(section(slit,0,j*h,j<2?1100:660,h))}
   return imgCache[key]={poses,sides}
 }
 function cast(key,index,k){
   const a=sprites(key).poses;return a[clamp(round(index/12),0,a.length-1)][k]
 }
 function time(t){return clamp(t<=8?t*7.5:60+(t-8)*20/3,0,300)}
 function seek(m){return clamp(m<=60?m/7.5:8+(m-60)*.15,0,44)}
 function entries(){
   // One clock for prop positions, activity labels, paid minutes and each chart.
   const people={2:['Lin','Kai','Jo']}, base=[480,420,420],plans=[[],[[120,150],[210,240]],[[150,180],[270,300]]];
   const clock=(_,m)=>{let q=1020+clamp(floor(m+.000001),0,300);return floor(q/60)+':'+String(q%60).padStart(2,'0')};
   const worked=(k,m)=>plans[k].reduce((v,[l,r])=>v+clamp(m-l,0,r-l),base[k]);
   function work(k,m){
     const q=clamp(m+1e-7,0,300-1e-6),interval=plans[k].find(([a,b])=>q>=a&&q<b);
     const paid=!!interval,mixed=paid&&k===2,elapsed=interval?q-interval[0]:0;
     const act=q<60?'Train home':k===2?paid?'With child + work messages':'With child':paid?'Laptop work':'Reading';
     return {act,paid,mixed,elapsed,place:q<60?'Train':'Home'}
   }
   function pose(k,m){
     const e=work(k,m),tri=x=>1-Math.abs((x%2+2)%2-1),s=seek(m)-8;
     if(!k)return round(120*tri(s/5));
     // In frames 0–26 devices lie flat. At 52–102 the lid is up or the phone is in Jo's hand.
     if(!e.paid)return round(26*tri(s/1.25+k*.71));
     const u=e.elapsed;
     if(u<2)return 52+round(10*u/2);
     if(u>28&&m<266)return 96+round(6*(u-28)/2);
     return 62+round(34*tri((u-2)/8.67));
   }
   return {clock,plans,people,base,worked,work,pose,minutes:()=>300}
 }
 function tileImage(k,m){return src.frame('LKJ'[k],D.pose(k,m))}
 const flat=backing(1100,660),flatCtx=flat.getContext('2d',{willReadFrequently:true});
 function trainIndex(m){return round(46+28*clamp(m/60))}
 function currentPlane(ch,s,h){
    if(M<60)return src.frame('T',trainIndex(M));
    const a=flatCtx;a.fillStyle=bg;a.fillRect(0,0,1100,660);
    for(let k=0;k<3;k++){
      let im=tileImage(k,M),w=im.width;
      a.drawImage(im,.13*w,.065*w,.74*w,.863*w,k*368,0,364,660)
    }
    return flat
 }
 let skin;
 function border(){
   if(skin)return skin;
   let cv=backing(1100,400),c=cv.getContext('2d',{willReadFrequently:true});
   for(let i=0;i<100;i++){
     let m=i*300/99;
     let train=m<60,img=train?src.frame('T',trainIndex(m)):tileImage(0,m),left=img;
     for(let j=0;j<2;j++){
       if(!train){
         for(let k=0;k<3;k++){
          let tile=tileImage(k,m);
          c.drawImage(tile,0,tile.height*(j?.82:.095),tile.width,2,k*367,i+j*100,367,1)
         }
       }else c.drawImage(img,0,img.height*(j?.82:.095),img.width,2,0,i+j*100,1100,1)
     }
     for(let j=0;j<2;j++){
       let tile=train?img:tileImage(j*2,m);
       c.save();c.translate(0,i+200+j*100);c.rotate(-PI/2);
       c.drawImage(tile,tile.width*(j?.936:.066),0,2,tile.height,-1,0,1,660);c.restore()
     }
   }
   return skin=[0,1,2,3].map(j=>section(cv,0,j*100,j<2?1100:660,100))
 }
 function record(q,k){
   if(q<60){
     const u=(trainIndex(q)-60)/60,xx=(1368*u-229*sin(PI*.5*u))/1100;
     return {x:.32+k*.164+xx,y:.54+.03*k+.067*u}
   }
   const b=cast('LKJ'[k],D.pose(k,q),k);if(!b)return {x:(k+.5)/3,y:.5};
   const px=(b.x+b.r)/2,py=(b.y+b.t)/2;
   return {x:(k*368+364*(px-.13)/.74)/1100,y:(py-.065)/.863,b,w:(b.r-b.x)*364/(.74*1100),h:(b.t-b.y)/.863}
 }
 const axisX=m=>280+1500*m/300;
 function sidePos(k,m){return [axisX(m),[343,554,765][k]]}

 function boxScene(s,o){
   const {angle,pitch,depth,amount,turn=0}=o,cs=cos(angle),sn=sin(angle),su=sin(pitch),cu=cos(pitch),K=chap===3?4:3,duration=D.minutes(chap);
   let scale=1,cx=0,cy=0,lens=7.4/max(.001,1-turn),glass=1-turn;
   function uv(u,v,m){
    let x=2*u-1,y=dim*(v-.5),z=depth*(.5-m/duration),xr=x*cs+z*sn,yp=-x*sn*su+y*cu+z*cs*su,d=-x*sn*cu-y*su+z*cs*cu;
    let f=lens/(lens-d);return {x:cx+scale*xr*f,y:cy+scale*yp*f,f}
   }
   function photo(m,x=0,y=0,r=1,t=1){return [uv(x,y,m),uv(r,y,m),uv(r,t,m),uv(x,t,m)]}
   const xy=p=>[p.x/sc,p.y/sc],ps=[...photo(0),...photo(duration)],xs=ps.map(p=>p.x),ys=ps.map(p=>p.y),l=min(...xs),r=max(...xs),top=min(...ys),bt=max(...ys);
   scale=min((o.w||1180)/(r-l),(o.h||718)/(bt-top))*sc;
   cx=(o.x||680)*sc-scale*(r+l)/2;cy=(o.y||505)*sc-scale*(bt+top)/2;

   function boxSide(a,b,opacity){
     if(b-a<.1||opacity<.004)return;
     let x=angle>0?0:1,y=pitch>0?0:1,S=border();
     face([uv(x,0,a),uv(x,1,a),uv(x,1,b),uv(x,0,b)],S[x?3:2],opacity,.8,false,a/duration,b/duration);
     face([uv(0,y,a),uv(1,y,a),uv(1,y,b),uv(0,y,b)],S[y?1:0],opacity,.92,false,a/duration,b/duration)
   }
   let history=manual?opt.ghost!==false:true,trail=(o.trail??1)*Number(history);
   let samples=Array.from({length:21},(_,j)=>j*15);
   if(glass>.001){
     px.fill(0xff130e08);
     let shot=currentPlane(chap,s,home);
     let img=section(shot,0,0,shot.width,shot.height);
     boxSide(M,duration,glass*mix(.92,.065,amount));
     face(photo(M),img,glass**.67,focus===-1||M<60?1.025:.62);
     boxSide(0,M,.086*glass*amount);
     const shade=(m,a,snap=false)=>{
       for(let k=0;k<K;k++){
         let p=record(m,k);if(!p||!p.b)continue;
         let b=p.b.bitmap;
         face(photo(m,p.x-p.w/2,p.y-p.h/2,p.x+p.w/2,p.y+p.h/2),b,a*spot(k)*glass,1.22,true)
       }
     };
     if(trail>.001){
       for(let q of [...samples].reverse()){
         if(q>=M)continue;
         let major=q%30===0;
         let opacity=major?.57:.114;
         shade(q,opacity*trail*ramp(M-q,0,22))
       }
       if(manual)for(let q of opt.recent||[])if(q.m>M)shade(q.m,q.alpha*.49)
     }
     if(focus>=0&&M>=60)shade(M,.73);
     C.putImageData(imageData,0,0);
   }
   alpha(glass,()=>{
     let poly=(t,c,w)=>{let Q=photo(t).map(xy);line([...Q,Q[0]],c,w)};
     alpha(.76,()=>{poly(0,'#4b565c',1.12);poly(duration,'#4b565c',1.1);for(let i=0;i<4;i++)line([xy(ps[i]),xy(ps[i+4])],'#405059',1.15)});
     alpha(.33+.43*amount,()=>poly(M,'#ffdea7',1.45));
     let steps=5;
     alpha(amount*ramp(abs(sn),.24,.54),()=>{
       for(let j=0;j<=steps;j++){
        let q=j*60;
        let [x,y]=xy(uv(angle>0?0:1,1,q));
        dot(x,y,4,q<=M?gold:mid);pen(x,y+28,clock(chap,q),21,q<=M?ink:mid,sans,'center')
       }
     })
   });
   let smoothJoin=ramp(turn,.04,.97);
   function project(q,k,segment=q){
     const p=record(q,k);
     if(!p)return null;
     let v=xy(uv(p.x,p.y,q));
     let end=sidePos(k,segment);
     return [mix(v[0],axisX(q),smoothJoin),mix(v[1],end[1],smoothJoin)]
   }
   for(let k=0;k<K;k++)alpha(spot(k)*trail*(.48+.52*turn),()=>{
     let step=chap===3?20:30,pts=[];
     for(let q=0;q<M;q+=step){
       let end=min(q+step,M),a=project(q,k),z=project(end,k,q);
       if(a)pts.push(a);
       if(z&&a){
          if(q+step<=M&&chap===3){
            let prev=project(end-.0001,k,q);pts.push([mix(prev[0],axisX(end),smoothJoin),prev[1]])
          }
          pts.push(z)
       }
     }
     let endpoint=project(M,k);if(endpoint)pts.push(endpoint);
     line(pts,'#050e19',6.2);line(pts,cols[k],3.6);
     for(let q=0;q<=M;q+=60){
       let p=project(q,k);if(p)dot(...p,4.5,cols[k])
     }
     if(endpoint)dot(...endpoint,6,ink)
   })
 }
 function cornerTime(x,y,c=ink){pen(x,y,clock(chap,M),60,c,serif,'right')}
 function identity(title,right){
   id('03',title,right||'SIMULATED DIARIES')
 }
 function duration(v){return Math.floor(v/60)+'h'+(v%60?' '+Math.floor(v%60)+'m':'')}
 function workKey(x,y,v,col){rect(x,y-9,34,18,col);pen(x+47,y,v,25,ink)}
 function stripe(x,y,w,h,c){
   rect(x,y,w,h,c);C.save();C.beginPath();C.rect(x,y,w,h);C.clip();
   for(let j=-h;j<w;j+=12)L(x+j,y+h,x+j+h,y,bg,2.8);
   C.restore()
 }
 function paytrack(k,x,y,w,h,t,start=60,finish=300){
    const X=v=>x+clamp((v-start)/(finish-start))*w;
    rect(x,y,w,h,'#23343c');
    if(start===0)rect(x,y,w/5,h,'#3c484e');
    for(let [a,b] of D.plans[k]){
     const l=X(a),r=X(b),end=max(0,X(min(t,b))-l),c=cols[k];
     alpha(.18,()=>rect(l,y,r-l,h,c));
     if(k===2)stripe(l,y,end,h,c);else rect(l,y,end,h,c)
    }
 }
 function cube(s,open=0){
   boxScene(s,{angle:manual?(opt.yaw??-.7):mix(.47,.066,ramp(s,0,4.6)),pitch:manual?(opt.pitch??.48):mix(.32,.05,ramp(s,0,4.6)),depth:manual?2.34:1.46,amount:manual?1:0,trail:manual?1:0});
   identity('AFTER WORK','SIMULATED DIARIES    /    17:00 – 22:00');
   if(open){
     loc(1321,270,'THREE COMMUTERS');pen(1315,389,'When does',84,ink,serif);
     pen(1315,484,'work end?',84,ink,serif);L(1321,574,1438,574,gold,2);
     pen(1321,654,'All three leave at five.',36,mid,sans,'left',400,503)
   }else{
     pen(1322,221,clock(2,M),84,ink,serif);
     label(1328,302,M<60?'ON THE TRAIN':'AT HOME',20,gold);
     for(let k=0;k<3;k++)alpha(spot(k),()=>{
       let e=D.work(k,M),y=401+k*165;
       L(1328,y-44,1815,y-44,rule);tag(1328,y,k,32);
       pen(1328,y+61,e.act,38,ink,serif,'left',400,487);
       pen(1815,y,duration(floor(D.worked(k,M)+.00001))+' worked',26,mid,sans,'right')
     })
   }
   bar(121,946,1676,M)
 }
 function train(s){
   const im=src.frame('T',round(42+66*clamp((s-4)/4)));
   identity('AFTER WORK','SIMULATED DIARIES    /    THE COMMUTE');
   C.drawImage(im,0,im.height*.056,im.width,im.height*.838,88,116,1744,784);
   let g=C.createLinearGradient(0,552,0,900);
   g.addColorStop(0,'rgba(8,14,19,0)');g.addColorStop(1,'rgba(8,14,19,.94)');rect(88,552,1744,348,g);
   pen(128,824,'Lin has worked eight hours. Kai and Jo have worked seven.',46,ink,serif,'left',400,1435);
   pen(1794,828,clock(2,M),55,ink,serif,'right');bar(121,946,1676,M)
 }
 function rooms(){
   identity('AFTER WORK','SIMULATED DIARIES    /    AT HOME');
   pen(86,157,'Who goes back to work?',63,ink,serif);cornerTime(1828,152,gold);
   for(let k=0;k<3;k++)alpha(spot(k),()=>{
     const x=88+k*590,w=562,im=tileImage(k,M),e=D.work(k,M),w0=im.width,clip=[.091,.091,.087][k],d=.818;
     C.drawImage(im,w0*clip,w0*.106,w0*d,w0*d,x,224,w,w);
     const g=C.createLinearGradient(0,653,0,786);
     g.addColorStop(0,'rgba(8,14,19,0)');g.addColorStop(1,'rgba(8,14,19,.99)');rect(x,653,w,133,g);
     pen(x+21,744,workNames[k],41,cols[k],serif);
     pen(x+w-21,746,e.act,31,ink,sans,'right',500,w-131);
     if(e.paid){
       let text=k===1?'LAPTOP WORK':'WORK MESSAGES',ww=k===1?219:268;
       rect(x+16,240,ww,47,bg);dot(x+39,263,7,cols[k]);
       label(x+57,264,text,18.5,cols[k],'left',1.8);
       L(x,784,x+w,784,cols[k],4)
     }
     let u=D.worked(k,M)-D.base[k];
     paytrack(k,x,815,w,20,M);
     let pos=x+w*(M-60)/240;
     L(pos,808,pos,842,ink,2.4);
     label(x,885,'EVENING WORK',19,mid);
     pen(x+w,885,min(60,floor(u+1e-5))+' min',31,e.paid?cols[k]:ink,sans,'right')
   });
   bar(121,951,1676,M,60,300,4)
 }
 function timeline(){
   identity('AFTER WORK','SIMULATED DIARIES    /    30-MINUTE INTERVALS');
   pen(87,154,manual?'Where does work enter the evening?':'One hour at home, in two different ways',59,ink,serif,'left',400,1410);
   if(manual)cornerTime(1826,154,gold);
   const x=280,w=1500,X=v=>x+w*v/300;
   label(X(0),242,'COMMUTE',19,mid);label(X(60)+14,242,'AT HOME',19,mid);
   for(let j=1;j<=9;j++)L(X(j*30),260,X(j*30),849,j===2?'#56666e':rule,1.55,[4,8]);
   for(let k=0;k<3;k++)alpha(spot(k),()=>{
     const y=343+211*k;tag(88,y,k,30);
     paytrack(k,x,y-27,w,54,M,0,300);
     const e=D.work(k,M),desc=manual?e.act:['Reading from 18:00 to 22:00','Two half-hours of laptop work between reading sessions','Two half-hours of work messages while with a child'][k];
     pen(x,y+76,desc,30,pale,sans,'left',400,1030);
     pen(1780,y+76,floor(D.worked(k,M)-D.base[k]+.00001)+' min of work at home',31,cols[k],serif,'right')
   });
   bar(x,896,w,M,0,300,5,manual);
   if(manual)L(X(M),270,X(M),860,gold,2,[6,6]);
   stripe(90,1005,48,23,cols[2]);pen(156,1017,'Stripes show paid work during family time. Each minute counts once toward paid hours.',26,mid)
 }
 function summary(){
   identity('AFTER WORK','SIMULATED DIARIES    /    PAID WORK');
   pen(88,153,M>=300?'Eight hours each. Three different endings.':'How much work has each person done?',62,ink,serif,'left',400,1370);
   pen(1831,155,'By '+clock(2,M),42,gold,serif,'right');
   const x0=328,w=1054;
   for(let [x,t] of [[88,'WORKER'],[x0,'PAID HOURS'],[1440,'TOTAL'],[1828,'LAST PAID INTERVAL']])label(x,266,t,19,mid,x===1828?'right':x===1440?'center':'left',1.7);
   for(let k=0;k<3;k++)alpha(spot(k),()=>{
     const y=354+178*k,paid=D.worked(k,M),eve=floor(paid-D.base[k]+.00001),last=D.plans[k].reduce((v,[a,b])=>M+1e-7>=a?min(b,M):v,0);
     L(88,y-51,1831,y-51,rule,1.3);tag(88,y,k,37);
     let width=(w-112)/480;rect(x0,y-18,480*width,36,'#20313a');
     rect(x0,y-18,D.base[k]*width,36,'#90a3ab');
     if(k===2)stripe(x0+D.base[k]*width,y-18,eve*width,36,cols[k]);else rect(x0+D.base[k]*width,y-18,eve*width,36,cols[k]);
     for(let j=1;j<8;j++)L(x0+j*60*width,y-18,x0+j*60*width,y+18,bg,2.8);
     pen(x0,y+65,(D.base[k]/60)+' h at the office    +    '+eve+' min '+['at home','on a laptop at home','of messages during family time'][k],29,pale);
     pen(1440,y,duration(floor(paid+1e-5)),42,ink,serif,'center',400,194);
     pen(1827,y,clock(2,last),56,cols[k],serif,'right');
     pen(1827,y+63,D.work(k,M).paid?(M>=300?'Diary ends here':'In progress'):'Interval ended',24,mid,sans,'right')
   });
   L(88,863,1832,863,rule);
   if(manual)bar(123,942,1674,M);
   else {
    pen(88,928,'Jo is still answering messages in the final interval.',36,pale);
    pen(88,1007,'Who could have waited until morning?',43,ink,serif)
   }
 }
 function render(s,o={}){
    opt=o;S=s;M=time(s);focus=o.focus??-1;
    const v=o.view||'film';manual=v!=='film';
    C.setTransform(sc,0,0,sc,0,0);C.globalAlpha=1;C.imageSmoothingEnabled=true;
    rect(0,0,1920,1080,bg);
    if(v==='film'){
      if(s<4)cube(s,1);else if(s<8)train(s);else if(s<44)rooms();else if(s<51)timeline();else summary();
      switchFade(s,[4,8,44,51],.29)
    }else if(v==='cube')cube(s);
    else if(v==='rooms'){if(M<60)cube(s);else rooms()}
    else if(v==='timeline')timeline();
    else if(v==='compare')summary();
    return M
 }
 return {render,seek,time,diary:D}
}


const packed={"Tbase":"evening/00.webp","T0":"evening/01.webp","T1":"evening/02.webp","T2":"evening/03.webp","T3":"evening/04.webp","Lbase":"evening/05.webp","Lcast":"evening/06.webp","L0":"evening/07.webp","L1":"evening/08.webp","L2":"evening/09.webp","Kbase":"evening/10.webp","Kcast":"evening/11.webp","K0":"evening/12.webp","K1":"evening/13.webp","K2":["L2"],"Jbase":"evening/14.webp","Jcast":"evening/15.webp","J0":"evening/16.webp","J1":"evening/17.webp","J2":["L2"]},
  packMeta={"T":{"count":120,"w":608,"h":365,"step":2,"num":16,"cols":4,"sheets":4,"dolls":[]},"L":{"count":120,"w":354,"h":354,"step":2,"num":30,"cols":6,"sheets":3,"dolls":[[[0.38472222222222224,0.20416666666666666,0.6638888888888889,1,2,2,88,252],null,null,null],
  [[0.38333333333333336,0.20416666666666666,0.6625,1,94,2,88,252],null,null,null],
  [[0.3819444444444444,0.20277777777777778,0.6611111111111111,1,186,2,88,253],null,null,null],
  [[0.4041666666666667,0.2,0.6569444444444444,1,278,2,80,253],null,null,null],
  [[0.37777777777777777,0.20277777777777778,0.6555555555555556,1,362,2,88,253],null,null,null],
  [[0.3763888888888889,0.20833333333333334,0.6555555555555556,1,454,2,88,251],null,null,null],
  [[0.3763888888888889,0.20694444444444443,0.6569444444444444,1,546,2,89,251],null,null,null],
  [[0.37916666666666665,0.2125,0.6597222222222222,1,639,2,89,249],null,null,null],
  [[0.38055555555555554,0.21944444444444444,0.6611111111111111,1,732,2,89,247],null,null,null],
  [[0.38333333333333336,0.20972222222222223,0.6625,1,825,2,88,250],null,null,null],
  [[0.38472222222222224,0.20416666666666666,0.6638888888888889,1,917,2,88,252],null,null,null]]},"K":{"count":120,"w":354,"h":354,"step":2,"num":30,"cols":6,"sheets":3,"dolls":[[null,[0.3125,0.30972222222222223,0.7222222222222222,1,2,2,130,219],null,null],
  [null,[0.3125,0.3055555555555556,0.7208333333333333,1,136,2,129,220],null,null],
  [null,[0.3125,0.2986111111111111,0.7180555555555556,1,269,2,128,222],null,null],
  [null,[0.3125,0.29583333333333334,0.7180555555555556,1,401,2,128,223],null,null],
  [null,[0.3125,0.30277777777777776,0.6402777777777777,1,533,2,104,221],null,null],
  [null,[0.3125,0.3138888888888889,0.6291666666666667,1,641,2,100,217],null,null],
  [null,[0.3125,0.30694444444444446,0.6291666666666667,1,745,2,100,220],null,null],
  [null,[0.3125,0.2972222222222222,0.6291666666666667,1,849,2,100,223],null,null],
  [null,[0.3125,0.2986111111111111,0.6291666666666667,1,953,2,100,222],null,null],
  [null,[0.3125,0.30416666666666664,0.6402777777777777,1,1057,2,104,220],null,null],
  [null,[0.3125,0.30972222222222223,0.7222222222222222,1,1165,2,130,219],null,null]]},"J":{"count":120,"w":354,"h":354,"step":2,"num":30,"cols":6,"sheets":3,"dolls":[[null,null,[0.46805555555555556,0.29305555555555557,0.7958333333333333,1,2,2,104,224],null],
  [null,null,[0.44583333333333336,0.2972222222222222,0.7958333333333333,1,110,2,111,223],null],
  [null,null,[0.4652777777777778,0.3,0.7958333333333333,1,225,2,105,222],null],
  [null,null,[0.4638888888888889,0.29305555555555557,0.8097222222222222,1,334,2,110,224],null],
  [null,null,[0.45555555555555555,0.27361111111111114,0.8208333333333333,1,448,2,116,230],null],
  [null,null,[0.4666666666666667,0.2708333333333333,0.8236111111111111,1,568,2,113,231],null],
  [null,null,[0.46805555555555556,0.26666666666666666,0.8236111111111111,1,685,2,113,232],null],
  [null,null,[0.46805555555555556,0.2638888888888889,0.8236111111111111,1,802,2,113,233],null],
  [null,null,[0.46944444444444444,0.26944444444444443,0.8236111111111111,1,919,2,112,231],null],
  [null,null,[0.4597222222222222,0.275,0.8208333333333333,1,1035,2,114,230],null],
  [null,null,[0.46805555555555556,0.29305555555555557,0.7958333333333333,1,1153,2,104,224],null]]}};
async function init(stage,job){
 const args=await loadKit(stage,job,packed,packMeta);if(!args)return null;
 const engine=HomeStudio(stage,...args);

 return engine
}
return init
})();

const initFamily=(()=>{
function makeData(){
 const people={2:['Lin','Kai','Jo'],3:['Mother','Father','Older child','Younger child']},short=['M','F','O','Y'];
 const minutes=(c)=>c===2?840:120,base=c=>c===2?480:840;
 const clock=(c,m)=>{const t=base(c)+Math.max(0,Math.min(minutes(c),Math.floor(m+.00001)));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
 const plans=[
  [[0,240],[300,540]],
  [[60,240],[300,540],[660,690],[750,780]],
  [[60,240],[300,540],[690,720],[810,840]]
 ];
 function work(i,m){
  m=Math.min(839.999,Math.max(0,m));
  const paid=plans[i].some(([a,b])=>m>=a&&m<b),mixed=i===2&&paid&&m>=600;
  let place=m<60&&i>0?'Off site':m<540?'Office':m<600?'Train':'Home';
  let act=paid&&!mixed?(place==='Home'?'Laptop work':'Desk work'):place==='Off site'?'Before work':place==='Office'?'Lunch':place==='Train'?'Commute':i===2?'With child':'Reading';
  return {place,act,paid,mixed,second:mixed?'Work messages':''}
 }
 function worked(i,m){return plans[i].reduce((sum,[a,b])=>sum+Math.max(0,Math.min(m,b)-a),0)}
 // Each row is a 20-minute state in three zones, each person appears exactly once.
 const rooms=['Sofa','Desk','Rug'],activities=[['Reading','Desk work','Helping with blocks'],['Reading','Desk work','Helping with blocks'],['Reading','Study','Building with blocks'],['Reading','Drawing','Building with blocks']];
 const homeA=[['MO','F','Y'],['O','F','MY'],['O','MF','Y'],['MO','F','Y'],['O','F','MY'],['M','F','OY']];
 const homeB=[...homeA.slice(0,3),['FO','M','Y'],['O','M','FY'],['M','F','OY']];
 const homes={A:homeA,B:homeB};
 function family(h,i,m){
  const j=Math.min(5,Math.max(0,Math.floor((m+1e-8)/20))),room=homes[h][j].findIndex(a=>a.includes(short[i]));
  return {room,place:rooms[room],act:activities[i][room]}
 }
 const dyads=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
 function paired(h,a,b,m){return family(h,a,m).room===family(h,b,m).room}
 function net(h,m){
  let strengths=[0,0,0,0],total=0;
  const links=dyads.map(([a,b])=>{
    let w=0;for(let j=0;j<6;j++)if(paired(h,a,b,j*20))w+=Math.max(0,Math.min(20,m-j*20));
    strengths[a]+=w;strengths[b]+=w;total+=w;
    return {a,b,w,now:paired(h,a,b,m)}
  });return {links,strengths,total,gap:strengths[0]-strengths[1]}
 }
 // Diary clock pauses while people move. The camera never changes a diary duration.
 const wk=[[0,0],[4,0],[7.4,60],[9.4,60],[12.4,240],[14.8,300],[17.3,540],[20,540],[25,600],[44,840]];
 const fa=[[0,0],[4,0]];for(let i=0;i<6;i++){if(i<5)fa.push([6.4+4*i,20*(i+1)]);fa.push([8+4*i,20*(i+1)])}
 function mapping(ch,x,inv){
  let keys=ch===2?wk:fa,j=inv?1:0,i=0;
  while(i+1<keys.length&&keys[i+1][j]<=x+.0000001)i++;
  if(i+1===keys.length)return keys[i][1-j];
  let a=keys[i],b=keys[i+1];return a[1-j]+(b[1-j]-a[1-j])*Math.max(0,(x-a[j])/(b[j]-a[j]))
 }
 function seek(ch,m){return mapping(ch,m,true)}
 function time(ch,s){return mapping(ch,s,false)}
 function evening(k,s){
    const m=time(2,s),tri=x=>1-Math.abs((x%2+2)%2-1);
    let phase=tri((s-25)*.57+k*.53);
    if(!k)return Math.round(120*tri((s-25)/5));
    let i=plans[k].slice(2).findIndex(([a,b])=>m>=a&&m<b);
    if(i<0)return Math.round(35*phase);
    let [a,b]=plans[k][i],elapsed=m-a;
    if(elapsed<6)return 36+Math.round(elapsed/6*21);
    if(elapsed>24&&b<840)return 100+Math.round((elapsed-24)/6*20);
    return 57+Math.round(41*tri((elapsed-6)/9))
 }
 return {people,short,minutes,clock,plans,work,worked,rooms,homes,family,dyads,paired,net,seek,time,evening}
}

function Studio(canvas,src,create) {
 const C=canvas.getContext("2d",{alpha:false}),N=canvas.width,H=canvas.height,sc=N/1920, PI=Math.PI, {sin,cos,abs,max,min,floor,round,ceil}=Math;
 const clamp=(x,l=0,r=1)=>max(l,min(r,x)),mix=(x,y,f)=>x+f*(y-x),ease=t=>(t=clamp(t),t*t*(3-2*t)),ramp=(x,l,r)=>ease((x-l)/(r-l));
 const color=(a,alpha=1)=>'rgba('+a.join(',')+','+clamp(alpha)+')';
 const dim=1.2, imageData=C.createImageData(N,H), bytes=imageData.data, px=new Uint32Array(bytes.buffer);
 function section(im,x,y,w,h){
  let s=create(w,h);s.width=w;s.height=h;let c=s.getContext('2d',{willReadFrequently:true});
  c.drawImage(im,x,y,w,h,0,0,w,h);return {w,h,b:c.getImageData(0,0,w,h).data}
 }
 // Perspective-correct quadrilaterals. u/w, v/w and 1/w are interpolated in screen space.
 function face(P,img,alpha,lit=1,transparent=false,v0=0,v1=1,u0=0,u1=1){
  if(alpha<.003)return;
  let [A,B,D,E]=P,src=img.b,w=img.w,h=img.h;
  let det=(B.x-A.x)*(E.y-A.y)-(E.x-A.x)*(B.y-A.y);if(abs(det)<.2)return;
  let ux=(E.y-A.y)/det,uy=(A.x-E.x)/det,vx=(A.y-B.y)/det,vy=(B.x-A.x)/det;
  let iz=A.f,dz1=B.f-iz,dz2=E.f-iz,idx=ux*dz1+vx*dz2,idy=uy*dz1+vy*dz2;
  let us=u0*(w-1.01),vs=v0*(h-1.01),su=(u1-u0)*(w-1.01)*B.f,sv=(v1-v0)*(h-1.01)*E.f;
  let dx=ux*su,dy=uy*su,gx=vx*sv,gy=vy*sv;
  let lo=max(0,ceil(min(A.y,B.y,D.y,E.y)-.5)),hi=min(H,ceil(max(A.y,B.y,D.y,E.y)-.5)),stride=w*4;
  for(let y=lo;y<hi;y++){
   let yy=y+.5,ll=1e5,rr=-1e5;
   for(let j=0;j<4;j++){
    let p=P[j],q=P[(j+1)%4];if((p.y<=yy)===(q.y<=yy))continue;
    let xx=p.x+(yy-p.y)*(q.x-p.x)/(q.y-p.y);ll=min(ll,xx);rr=max(rr,xx)
   }
   let start=max(0,ceil(ll-.5)),end=min(N,ceil(rr-.5)),sx=start+.5-A.x,sy=yy-A.y;
   let z=iz+idx*sx+idy*sy,u=dx*sx+dy*sy,v=gx*sx+gy*sy,l=(y*N+start)*4;
   for(let x=start;x<end;x++,l+=4,z+=idx,u+=dx,v+=gx){
    let rz=1/z,xx=us+u*rz,vv=vs+v*rz,ix=xx|0,iy=vv|0,o=(iy*w+ix)*4,du=xx-ix,dv=vv-iy;
    let a=alpha;
    if(transparent){a*=src[o+3]/255;if(a<.002)continue}
    let aa=(1-du)*(1-dv)*a*lit,ab=du*(1-dv)*a*lit,ac=(1-du)*dv*a*lit,ad=du*dv*a*lit,inv=1-a;
    bytes[l]=bytes[l]*inv+src[o]*aa+src[o+4]*ab+src[o+stride]*ac+src[o+stride+4]*ad;
    bytes[l+1]=bytes[l+1]*inv+src[o+1]*aa+src[o+5]*ab+src[o+stride+1]*ac+src[o+stride+5]*ad;
    bytes[l+2]=bytes[l+2]*inv+src[o+2]*aa+src[o+6]*ab+src[o+stride+2]*ac+src[o+stride+6]*ad;
   }
  }
 }
 function spline(t,list){
  let j=0;while(j+2<list.length&&list[j+1][0]<t)j++;let [x,v]=list[j],[u,w]=list[j+1];return mix(v,w,ramp(t,x,u))
 }
 const D=makeData(),ink='#f9f0dc',mid='#b3bfc1',faint='#849398',bg='#080e13',rule='#354047',gold='#ebc589',leisure='#f3c677',care='#609f9a',cols=['#ffa183','#91c6f1','#f3d16d','#78dabc'];
 const serif='Georgia, "Times New Roman", serif',sans='"Helvetica Neue",Arial,sans-serif';
 const clock=D.clock;
 function pen(x,y,s,n=28,col=ink,font=sans,anchor='left',weight=400,limit=4000){
    C.font=weight+' '+n+'px '+font;C.textBaseline='middle';C.textAlign=anchor;C.fillStyle=col;
    if(C.measureText(s).width>limit)C.font=weight+' '+n*limit/C.measureText(s).width+'px '+font;
    C.fillText(s,x,y)
 }
 function label(x,y,s,n=20,col=mid,anchor='left',spacing=2.8){
    C.font='bold '+n+'px '+sans;C.textAlign='left';C.textBaseline='middle';C.fillStyle=col;
    const arr=Array.from(s),w=arr.map(a=>C.measureText(a).width),total=w.reduce((a,b)=>a+b)+spacing*(arr.length-1);
    if(anchor==='center')x-=total*.5;if(anchor==='right')x-=total;
    arr.forEach((a,i)=>{C.fillText(a,x,y);x+=w[i]+spacing})
 }
 function alpha(a,fn){if(a<.001)return;C.save();C.globalAlpha*=clamp(a);fn();C.restore()}
 function rect(x,y,w,h,col){if(w<=0||h<=0)return;C.fillStyle=col;C.fillRect(x,y,w,h)}
 function dot(x,y,r,col){C.beginPath();C.arc(x,y,r,0,PI*2);C.fillStyle=col;C.fill()}
 function line(list,col=rule,w=1.5,dash=[]){if(!list.length)return;C.strokeStyle=col;C.lineWidth=w;C.setLineDash(dash);C.lineJoin='round';C.lineCap='round';C.beginPath();C.moveTo(...list[0]);list.slice(1).forEach(a=>C.lineTo(...a));C.stroke();C.setLineDash([])}
 function L(x,y,x2,y2,c,w,d){line([[x,y],[x2,y2]],c,w,d)}
 function tag(x,y,k,n=32){dot(x+7,y,7.5,cols[k]);pen(x+31,y,D.people[chap][k],n,cols[k],sans,'left',500)}
 function id(n,txt,right='SIMULATED TIME DIARIES'){
  label(88,62,n,22,gold);L(139,62,182,62,gold,2);label(203,62,txt,21,ink);
  label(1832,62,right,19,mid,'right',2.3)
 }
 let chap=2,focus=-1,home='A',opt={},S=0,M=0,manual=false;
 const imgCache={},pale='#d2dcdb',mint=cols[3],spot=k=>focus===-1||focus===k?1:.19,workNames=['Lin','Kai','Jo'];
 function backing(w,h){let t=create(w,h);t.width=w;t.height=h;return t}
 function bar(x,y,w,t,a=0,b=D.minutes(chap),n=chap===2?7:6,passed=true,step=26){
  L(x,y,x+w,y,rule,2.2);let cx=x+w*clamp((t-a)/(b-a));
  if(passed)L(x,y,cx,y,gold,2.7);
  for(let j=0;j<=n;j++){
   let p=x+w*j/n,m=a+(b-a)*j/n;
   L(p,y-6,p,y+10,mid,1.65);pen(p,y+42,clock(chap,m),step,m<t?ink:mid,sans,'center')
  }
  if(passed){dot(cx,y,11,bg);dot(cx,y,7.5,gold)}
 }
 function loc(x,y,key){label(x,y,key,19,gold)}
 function inside(t,a,b){return t>=a&&t<b}
 function switchFade(s,stops,d=.32){
   for(let t of stops)if(abs(s-t)<d)alpha(ramp(abs(s-t),d,0),()=>rect(0,0,1920,1080,bg))
 }
 function sprites(key){
   if(imgCache[key])return imgCache[key];
   let a=src.meta[key],b=src.im[key+'cast'];
   let poses=a.dolls.map(d=>d.map(e=>{
     if(!e)return null;
     let [x,y,r,t,u,v,w,h]=e;
     return {x,y,r,t,u,v,w,h,im:b,bitmap:section(b,u,v,w,h)}
   }));
   let sides=[],slit=src.im[key+'side'];if(slit){let h=slit.height/4;for(let j=0;j<4;j++)sides.push(section(slit,0,j*h,j<2?1100:660,h))}
   return imgCache[key]={poses,sides}
 }
 function cast(key,index,k){
   const a=sprites(key).poses;return a[clamp(round(index/12),0,a.length-1)][k]
 }
 function cut(b,x,y,h){
   if(!b)return;let w=h*b.w/b.h;
   C.drawImage(b.im,b.u,b.v,b.w,b.h,x-w/2,y-h*.5,w,h)
 }
 function doll(k,x,y,h,house='A',j=0){
   cut(chap===2?cast('O',174,k):cast(house,j*96+24,k),x,y,h)
 }
 function visibleFrame(ch,s,h){
   if(ch===3)return [h,clamp(round((s-4)*24),0,576)];
   if(s<20)return ['O',clamp(round((s-4)*24),0,384)];
   if(s<25)return ['T',round((s-20)*24)];
   return ['E',s]
 }
 function tileImage(k,s){return src.frame('LKJ'[k],D.evening(k,s))}
 const flat=backing(1100,660),flatCtx=flat.getContext('2d',{willReadFrequently:true});
 function currentPlane(ch,s,h){
   const [key,n]=visibleFrame(ch,s,h);
   if(key==='E'){
     const a=flatCtx;a.fillStyle=bg;a.fillRect(0,0,1100,660);
     for(let k=0;k<3;k++){
       let im=tileImage(k,n),w=im.width; a.drawImage(im,.224*w,0,.552*w,w,k*368,0,364,660)
     }return flat
   }return src.frame(key,n)
 }
 function record(q,k){
   let s=D.seek(chap,q);
   let [key,n]=visibleFrame(chap,s,home);
   if(key==='T')return {x:.31+k*.19,y:.48};
   if(key==='E'){
    let b=cast('LKJ'[k],D.evening(k,n),k);if(!b)return {x:(k+.5)/3,y:.5};
    let x=(k+.50)/3+(k===2?.04:0),y=(b.y+b.t)/2;
    return {x,y,b,w:(b.r-b.x)*.43,h:(b.t-b.y)*.72}
   }
   let b=cast(key,n,k);if(!b)return null;
   return {x:(b.x+b.r)/2,y:(b.y+b.t)/2,b,w:b.r-b.x,h:b.t-b.y}
 }
 const axisX=m=>280+1500*m/D.minutes(chap);
 function sidePos(k,m){
   if(chap===3)return [axisX(m),[277,414,551][D.family(home,k,m).room]+[-26,-9,9,26][k]];
   return [axisX(m),[343,554,765][k]];
 }
 function boxScene(s,o){
   const {angle,pitch,depth,amount,turn=0}=o,cs=cos(angle),sn=sin(angle),su=sin(pitch),cu=cos(pitch),K=chap===3?4:3,duration=D.minutes(chap);
   let scale=1,cx=0,cy=0,lens=7.4/max(.001,1-turn),glass=1-turn;
   function uv(u,v,m){
    let x=2*u-1,y=dim*(v-.5),z=depth*(.5-m/duration),xr=x*cs+z*sn,yp=-x*sn*su+y*cu+z*cs*su,d=-x*sn*cu-y*su+z*cs*cu;
    let f=lens/(lens-d);return {x:cx+scale*xr*f,y:cy+scale*yp*f,f}
   }
   function photo(m,x=0,y=0,r=1,t=1){return [uv(x,y,m),uv(r,y,m),uv(r,t,m),uv(x,t,m)]}
   const xy=p=>[p.x/sc,p.y/sc],ps=[...photo(0),...photo(duration)],xs=ps.map(p=>p.x),ys=ps.map(p=>p.y),l=min(...xs),r=max(...xs),top=min(...ys),bt=max(...ys);
   scale=min((o.w||1180)/(r-l),(o.h||718)/(bt-top))*sc;
   cx=(o.x||680)*sc-scale*(r+l)/2;cy=(o.y||505)*sc-scale*(bt+top)/2;
   let core=chap===2?'O':home;
   function boxSide(a,b,opacity){
     if(b-a<.1||opacity<.004)return;
     let x=angle>0?0:1,y=pitch>0?0:1,S=sprites(core).sides;
     face([uv(x,0,a),uv(x,1,a),uv(x,1,b),uv(x,0,b)],S[x?3:2],opacity,.8,false,a/duration,b/duration);
     face([uv(0,y,a),uv(1,y,a),uv(1,y,b),uv(0,y,b)],S[y?1:0],opacity,.92,false,a/duration,b/duration)
   }
   let history=manual?opt.ghost!==false:true,trail=(o.trail??1)*Number(history);
   let samples=chap===3?[0,8,15,20,27,35,40,48,55,60,68,75,80,88,95,100,108,116,120]:Array.from({length:29},(_,j)=>30*j);
   if(glass>.001){
     px.fill(0xff130e08);
     let shot=currentPlane(chap,s,home);
     let img=section(shot,0,0,shot.width,shot.height);
     boxSide(M,duration,glass*mix(.92,.065,amount));
     face(photo(M),img,glass**.67,focus===-1?1.025:.62);
     boxSide(0,M,.086*glass*amount);
     const shade=(m,a,snap=false)=>{
       for(let k=0;k<K;k++){
         let p=record(m,k);if(!p||!p.b)continue;
         let b=p.b.bitmap;
         face(photo(m,p.x-p.w/2,p.y-p.h/2,p.x+p.w/2,p.y+p.h/2),b,a*spot(k)*glass,1.22,true)
       }
     };
     if(trail>.001){
       for(let q of [...samples].reverse()){
         if(q>=M)continue;
         let major=chap===3?q%20===0:q%120===0||q===660||q===750;
         let opacity=major?.57:.114;
         shade(q,opacity*trail*ramp(M-q,0,chap===3?8:65))
       }
       if(manual)for(let q of opt.recent||[])if(q.m>M)shade(q.m,q.alpha*.49)
     }
     if(focus>=0)shade(M,.73);
     C.putImageData(imageData,0,0);
   }
   alpha(glass,()=>{
     let poly=(t,c,w)=>{let Q=photo(t).map(xy);line([...Q,Q[0]],c,w)};
     alpha(.76,()=>{poly(0,'#4b565c',1.12);poly(duration,'#4b565c',1.1);for(let i=0;i<4;i++)line([xy(ps[i]),xy(ps[i+4])],'#405059',1.15)});
     alpha(.33+.43*amount,()=>poly(M,'#ffdea7',1.45));
     let steps=chap===3?3:4;
     alpha(amount*ramp(abs(sn),.24,.54),()=>{
       for(let j=0;j<=steps;j++){
        let q=chap===3?j*40:[0,240,480,660,840][j];
        let [x,y]=xy(uv(angle>0?0:1,1,q));
        dot(x,y,4,q<=M?gold:mid);pen(x,y+28,clock(chap,q),21,q<=M?ink:mid,sans,'center')
       }
     })
   });
   let smoothJoin=ramp(turn,.04,.97);
   function project(q,k,segment=q){
     const p=record(q,k);
     if(!p)return null;
     let v=xy(uv(p.x,p.y,q));
     let end=sidePos(k,segment);
     return [mix(v[0],axisX(q),smoothJoin),mix(v[1],end[1],smoothJoin)]
   }
   for(let k=0;k<K;k++)alpha(spot(k)*trail*(.48+.52*turn),()=>{
     let step=chap===3?20:30,pts=[];
     for(let q=0;q<M;q+=step){
       let end=min(q+step,M),a=project(q,k),z=project(end,k,q);
       if(a)pts.push(a);
       if(z&&a){
          if(q+step<=M&&chap===3){
            let prev=project(end-.0001,k,q);pts.push([mix(prev[0],axisX(end),smoothJoin),prev[1]])
          }
          pts.push(z)
       }
     }
     let endpoint=project(M,k);if(endpoint)pts.push(endpoint);
     line(pts,'#050e19',6.2);line(pts,cols[k],3.6);
     for(let q=0;q<=M;q+=chap===3?20:120){
       let p=project(q,k);if(p)dot(...p,4.5,cols[k])
     }
     if(endpoint)dot(...endpoint,6,ink)
   })
 }
 function marker(k,x,y,r,other=false){
    dot(x,y,r+4,bg);dot(x,y,r,cols[k]);dot(x,y,r-3,'#13242d');
    C.save();C.beginPath();C.arc(x,y,r-4,0,PI*2);C.clip();
    const shot=chap===2?cast('O',180,k):cast('A',k===0?30:k===1?130:k===2?26:28,k);
    let h=r*[4.4,3.7,3.73,3.14][k];cut(shot,x,y-r*.84+h*.5,h);C.restore()
 }
 function cornerTime(x,y,c=ink){pen(x,y,clock(chap,M),60,c,serif,'right')}
 function identity(title,right){
   id('04',title,right||'SIMULATED DIARIES')
 }
 function duration(v){return Math.floor(v/60)+'h'+(v%60?' '+Math.floor(v%60)+'m':'')}
 function workKey(x,y,v,col){rect(x,y-9,34,18,col);pen(x+47,y,v,25,ink)}
 function stripe(x,y,w,h,c){
   rect(x,y,w,h,c);C.save();C.beginPath();C.rect(x,y,w,h);C.clip();
   for(let j=-h;j<w;j+=12)L(x+j,y+h,x+j+h,y,bg,2.8);
   C.restore()
 }
 function paytrack(k,x,y,w,h,t=840,start=0,finish=840,show=false){
    const X=v=>x+clamp((v-start)/(finish-start))*w;
    rect(x,y,w,h,'#21313a');
    if(start===0){rect(X(240),y,X(300)-X(240),h,'#111b23');rect(X(540),y,X(600)-X(540),h,'#354651')}
    for(let [a,b] of D.plans[k]){
     if(a>=finish||b<=start)continue;
     let l=X(a),r=X(b),end=Math.max(0,X(Math.min(t,b))-l),c=cols[k];
     alpha(.18,()=>rect(l,y,r-l,h,c));
     if(k===2&&a>=600)stripe(l,y,end,h,c);
     else rect(l,y,end,h,c);
     if(show&&(r-l)>110&&t>=b)pen((l+r)/2,y+h/2,duration(b-a),25,bg,sans,'center',600)
    }
 }
 function workInfo(s,open){
    identity('WORK','SIMULATED DIARIES    /    08:00 – 22:00');
    alpha(open,()=>{
      loc(1321,282,'THREE EMPLOYEES');pen(1315,400,'When does',84,ink,serif);
      pen(1315,495,'work end?',84,ink,serif);
      L(1321,600,1438,600,gold,2);
      pen(1321,673,'Each works eight hours.',35,mid,sans,'left',400,500)
    });
    alpha(1-open,()=>{
      pen(1322,221,clock(2,M),87,ink,serif);
      label(1328,302,s<20?'AT THE OFFICE':s<25?'ON THE TRAIN':'AT HOME',20,gold);
      for(let k=0;k<3;k++)alpha(spot(k),()=>{
        let e=D.work(k,M),y=401+k*165;
        L(1328,y-44,1815,y-44,rule);
        tag(1328,y,k,32);
        let text=e.mixed?'Child + work messages':e.act;
        if(s>=7.4&&s<9.4&&k)text='Arriving';
        if(s>=17.3&&s<20)text='Leaving the office';
        pen(1328,y+61,text,39,ink,serif,'left',400,487);
        let q=D.worked(k,M);
        pen(1815,y,duration(floor(q+.00001)),26,mid,sans,'right')
      });
    });
    bar(121,946,1676,M)
 }
 function office(s){
    let open=ramp(s,5,3.7);
    boxScene(s,{angle:spline(s,[[0,.49],[5.5,-.18],[10,-.03],[12.3,-.15],[14.6,-.32],[17.3,-.735],[20,-.79]]),pitch:spline(s,[[0,.39],[5,.24],[11,.115],[16.65,.414],[20,.48]]),depth:1.45+.6*ramp(s,11,17.2),amount:ramp(s,3.3,14.9),trail:ramp(s,14.2,17.7)*.73,w:1208,h:752});
    workInfo(s,open)
 }
 function train(s){
   let im=src.frame('T',round((s-20)*24));
   identity('WORK','SIMULATED DIARIES    /    THE COMMUTE');
   C.drawImage(im,0,36,1100,543,88,116,1744,784);
   let g=C.createLinearGradient(0,583,0,900);
   g.addColorStop(0,'rgba(8,14,19,0)');g.addColorStop(1,'rgba(8,14,19,.94)');rect(88,583,1744,317,g);
   pen(128,828,'They all leave the office at five.',55,ink,serif);
   pen(1794,828,clock(2,M),55,ink,serif,'right');
   bar(121,946,1676,M)
 }
 function evening(s){
   identity('WORK','SIMULATED DIARIES    /    AT HOME');
   pen(86,157,'Who goes back to work?',63,ink,serif);
   cornerTime(1828,152,gold);
   for(let k=0;k<3;k++){
     const x=88+k*590,w=562,im=tileImage(k,s),e=D.work(k,M);
     C.drawImage(im,x,224,w,w);
     let g=C.createLinearGradient(0,610,0,786);
     g.addColorStop(0,'rgba(8,14,19,0)');g.addColorStop(1,'rgba(8,14,19,.91)');rect(x,610,w,176,g);
     pen(x+24,733,workNames[k],44,cols[k],serif);
     pen(x+w-21,736,e.mixed?'With child + work messages':e.act,29,ink,sans,'right',500,w-179);
     let u=D.worked(k,M)-D.worked(k,600);
     paytrack(k,x,815,w,20,M,600,840);
     let pos=x+w*(M-600)/240;
     L(pos,808,pos,842,ink,2.4);
     label(x,887,'EVENING WORK',19,mid);
     pen(x+w,887,Math.min(60,floor(u+1e-5))+' min',31,e.paid?cols[k]:ink,sans,'right')
   }
   bar(121,951,1676,M,600,840,4)
 }
 function workTimeline(s,manualView=false){
   let now=manualView?M:840;
   identity('WORK','SIMULATED DIARIES    /    PAID WORK');
   pen(87,154,'Eight hours each. Three different endings.',60,ink,serif,'left',400,1410);
   if(manualView)cornerTime(1826,154,gold);
   const x=280,w=1500,X=v=>x+w*v/840;
   label(X(0),242,'OFFICE HOURS',19,mid);
   label(X(600),242,'AT HOME',19,mid);
   for(let m of [540,600])L(X(m),225,X(m),857,rule,1.8,[6,7]);
   for(let k=0;k<3;k++)alpha(spot(k),()=>{
      let y=343+211*k,name=D.people[2][k];
      tag(88,y,k,30);
      paytrack(k,x,y-27,w,54,now,0,840,true);
      let finish=D.plans[k].at(-1)[1];
      let desc=k===0?'No paid work at home':k===1?'Two half-hours on a laptop':'Two half-hours of messages while with a child';
      if(manualView){let e=D.work(k,M);desc=e.place+'   /   '+e.act+(e.second?' + '+e.second:'')}
      pen(x,y+81,desc,29,pale,sans,'left',400,974);
      pen(1780,y+81,manualView?duration(floor(D.worked(k,M)+.00001))+' worked':'Last paid interval ends at '+clock(2,finish),33,cols[k],serif,'right')
   });
   bar(x,896,w,now,0,840,7,manualView);
   if(manualView)L(X(now),270,X(now),860,gold,2,[6,6]);
   stripe(90,1005,48,23,cols[2]);pen(156,1017,'Striped time includes paid work alongside family time. It counts once toward the eight hours.',26,mid)
 }
 function workSummary(){
   identity('WORK','SIMULATED DIARIES    /    30-MINUTE INTERVALS');
   pen(88,153,'When does work end?',64,ink,serif);
   pen(1831,155,'Work logged by '+clock(2,M),36,gold,serif,'right');
   for(let k=0;k<3;k++){
     let x=88+591*k,im=tileImage(k,[27.5,31,43][k]);
     C.drawImage(im,0,im.height*.11,im.width,im.height*.643,x,241,560,360);
     tag(x,658,k,34);pen(x+560,658,duration(floor(D.worked(k,M)+.00001))+' worked',31,ink,sans,'right');
     let end=D.plans[k].at(-1)[1];
     paytrack(k,x,717,560,27,M);let head=x+560*M/840; L(head,711,head,751,ink,2);pen(x,817,'Last finish',30,mid);pen(x+560,813,clock(2,end),67,cols[k],serif,'right');
     pen(x,896,['No work at home','1 hour of laptop work','1 hour of work during family time'][k],31,ink,sans,'left',400,552)
   }
   L(88,949,1832,949,rule);pen(88,1015,'What would we need to ask to learn who chose these hours?',33,mid,serif)
 }
 function workFilm(s){
   if(s<20)office(s);
   else if(s<25)train(s);
   else if(s<44)evening(s);
   else if(s<50.5){
      let turn=ramp(s,47.1,50.2);
      boxScene(44,{angle:mix(-.46,-PI/2,ramp(s,44,50.2)),pitch:mix(.28,PI/2,ramp(s,44.65,50.2)),depth:2.4+turn*.76,amount:1,turn,w:1217,h:730,x:690+340*turn});
      alpha(1-ramp(turn,0,.43),()=>{
        identity('WORK','SIMULATED DIARIES    /    08:00 – 22:00');
        loc(1333,249,'PAID WORK');pen(1328,349,'Eight hours',76,ink,serif);
        pen(1328,441,'for each.',76,ink,serif);
        for(let k=0;k<3;k++){let y=593+95*k;tag(1333,y,k,32);pen(1826,y,clock(2,D.plans[k].at(-1)[1]),36,cols[k],serif,'right')}
        label(1826,533,'LAST FINISH',18,mid,'right');
        bar(121,951,1676,840)
      });
      alpha(ramp(turn,.62,1),()=>workTimeline(s))
   }else workTimeline(s);
   switchFade(s,[20,25,44],.4)
 }
 function moving(s){return s>4&&s<24&&(s-4)%4>=2.4}
 function who(h,t){
    const {a,b}=D.net(h,t).links.find(e=>e.now);
    return {a,b,place:D.family(h,a,t).place,names:D.people[3][a]+' + '+D.people[3][b].toLowerCase()}
 }
 function familyInfo(s,open,byHand=false){
    identity('FAMILY','SIMULATED DIARIES    /    HOME '+home);
    alpha(open,()=>{
      loc(1302,260,'A SUNDAY AFTERNOON');
      pen(1298,379,'Together,',80,ink,serif);
      pen(1298,475,'but with whom?',77,ink,serif,'left',400,555);
      L(1304,584,1424,584,gold,2);
      pen(1304,662,'Four people. Two hours.',36,mid,sans,'left',400,526)
    });
    alpha(1-open,()=>{
      let q=who(home,M),fly=moving(s);
      pen(1321,192,clock(3,M),76,ink,serif);
      label(1826,200,fly?'MOVING':q.place.toUpperCase(),22,gold,'right');
      L(1326,267,1826,267,rule);
      pen(1324,326,fly?'Changing places':q.names,41,ink,serif,'left',400,500);
      let row=k=>431+k*124;
      if(!fly){
        let y1=row(q.a),y2=row(q.b);
        line([[1366,y1],[1304,y1],[1304,y2],[1366,y2]],gold,3.4);
        dot(1304,(y1+y2)/2,5.7,gold)
      }
      for(let k=0;k<4;k++)alpha(spot(k),()=>{
        let y=row(k),e=D.family(home,k,M),now=q.a===k||q.b===k;
        marker(k,1374,y,44);
        pen(1440,y-20,D.people[3][k],30,cols[k],sans,'left',500);
        pen(1440,y+25,e.place+'  /  '+e.act,26,now?ink:mid,sans,'left',400,392);
      })
    });
    bar(121,947,1676,M)
 }
 function familyTimeline(m,byHand=false){
    let h=home;
    identity('FAMILY','SIMULATED DIARIES    /    HOME '+h);
    pen(86,148,'Who shares each part of the room?',60,ink,serif);
    pen(1830,147,clock(3,m),57,gold,serif,'right');
    const x=axisX,ys=[277,414,551],n=byHand?m:120;
    for(let i=0;i<3;i++){
       let y=ys[i];pen(89,y,D.rooms[i],37,pale,serif);
       rect(x(0),y-52,1500,104,'#101c24');
    }
    for(let j=0;j<7;j++){
       let a=x(20*j);L(a,222,a,949,rule,1.4,[5,7]);
    }
    for(let k=0;k<4;k++)alpha(spot(k),()=>{
       const track=t=>{
         let pts=[];
         for(let j=0;j<6&&j*20<t;j++){
            let y=sidePos(k,j*20)[1];pts.push([x(j*20),y],[x(min(t,j*20+20)),y]);
         }
         return [...pts,sidePos(k,t)]
       };
       alpha(.25,()=>line(track(120),cols[k],4));
       let p=track(n);line(p,bg,7);line(p,cols[k],4.6);
       for(let q=0;q<=n;q+=20)dot(...sidePos(k,q),5,cols[k]);
       if(byHand)dot(...sidePos(k,n),8,ink);
       let y=698+k*67;
       tag(66,y,k,25);
       for(let j=0;j<6;j++){
         let t=j*20,e=D.family(h,k,t);
         let v=x(t)+3,w=244;
         alpha(.075,()=>rect(v,y-26,w,52,cols[k]));
         alpha(.18,()=>rect(v,y-26,w*clamp((n-t)/20),52,cols[k]));
         pen(v+w/2,y,e.room===2?(k<2?'Helping with blocks':'Building with blocks'):e.act,23,t<n?ink:mid,sans,'center',400,221)
       }
    });
    if(byHand)L(x(n),211,x(n),951,gold,2.3);
    bar(280,962,1500,n,0,120,6,byHand);
 }
 function homeFilm(s){
    let turn=ramp(s,28,31.4),open=ramp(s,4.8,3.6),tilt=ramp(s,20.6,28);
    boxScene(s,{angle:spline(s,[[0,.5],[5.8,-.087],[10,.032],[14,.14],[18,-.084],[21,-.04],[24.8,-.436],[28,-.785],[31.4,-PI/2]]),pitch:spline(s,[[0,.372],[6,.092],[12,.023],[20,.079],[28,.48],[31.4,PI/2]]),depth:1.52+.81*tilt+turn*.75,amount:ramp(s,3,6),trail:.78*ramp(s,21.6,26),turn,w:1205,h:737,x:677+352*turn,y:503-83*turn});
    alpha(1-ramp(turn,0,.42),()=>familyInfo(s,open));
    alpha(ramp(turn,.70,1),()=>familyTimeline(M));
 }
 function homeReplay(s){
    let replay=12+(s-35)*16/12,idx=clamp(round(24*(replay-4)),0,576),t=D.time(3,replay),fly=moving(replay);
    identity('FAMILY','SIMULATED DIARIES    /    TIME WITH OTHERS');
    pen(86,155,'What if the parents switch places?',58,ink,serif);
    pen(1828,152,clock(3,t),62,gold,serif,'right');
    for(let i=0;i<2;i++){
      let h='AB'[i],x=88+892*i,w=852,q=who(h,t),v=D.net(h,t);
      C.drawImage(src.frame(h,idx),x,231,w,511);
      let g=C.createLinearGradient(0,622,0,742);g.addColorStop(0,'rgba(8,14,19,0)');g.addColorStop(1,'rgba(8,14,19,.95)');rect(x,622,w,120,g);
      label(x+24,702,'HOME '+h,21,gold);
      pen(x+w-24,700,fly?'Changing places':q.names+'   /   '+q.place,31,ink,sans,'right',400,655);
      for(let k=0;k<2;k++){
        let y=804+k*78;tag(x,y,k,29);
        rect(x+163,y-10,524,20,'#20323c');rect(x+163,y-10,524*v.strengths[k]/120,20,cols[k]);
        pen(x+w,y,floor(v.strengths[k]+.0001)+' min',30,ink,sans,'right')
      }
    }
    bar(120,959,1680,t,40,120,4);
 }
 function pairSummary(t,byHand=false){
    identity('FAMILY','SIMULATED DIARIES    /    20-MINUTE INTERVALS');
    pen(86,157,'Who is at the centre of family life?',61,ink,serif,'left',400,1479);
    pen(1830,157,clock(3,t),56,gold,serif,'right');
    L(961,243,961,865,rule);
    for(let i=0;i<2;i++){
      let h='AB'[i],cx=515+i*890,q=D.net(h,t);
      label(cx,257,'HOME '+h,24,gold,'center',3);
      pen(cx,314,floor(q.total+.00001)+' pair-minutes together',30,mid,sans,'center');
      const pos=k=>[cx+(k%2===0?-148:148),k<2?461:687];
      for(let {a,b,w,now} of q.links){
         if(!w)continue;
         let p=pos(a),z=pos(b);
         alpha(.88,()=>line([p,z],w>20?'#efc989':'#97aeb8',w*.438))
      }
      for(let k=0;k<4;k++){
         let [x,y]=pos(k),d=k%2===0?-1:1,a=d<0?'right':'left';
         marker(k,x,y,62);
         pen(x+d*86,y-27,D.people[3][k],29,cols[k],sans,a,500,184);
         pen(x+d*86,y+30,floor(q.strengths[k]+.00001)+' min',38,ink,serif,a,400,175)
      }
      L(cx-390,799,cx+390,799,rule);
      label(cx-390,853,'MOTHER MINUS FATHER',19,mid);
      pen(cx+390,850,(q.gap>0?'+':'')+floor(q.gap+.00001)+' min',45,q.gap?cols[0]:ink,serif,'right')
    }
    L(92,942,156,942,'#97aeb8',8.75);
    pen(178,942,'20 min',26,pale);
    L(335,942,399,942,'#efc989',17.5);
    pen(426,942,'40 min',26,pale);
    pen(589,942,'Each link adds up the time two people spend in the same part of the room.',29,pale,sans,'left',400,1240);
    pen(88,1015,'Sharing a space alone cannot tell us who interacted or provided care.',32,mid,serif)
 }
 function familyFilm(s){
    if(s<35){if(s<31.5)homeFilm(s);else familyTimeline(M)}
    else if(s<47)homeReplay(s);
    else pairSummary(120*ramp(s,47.15,51.75));
    switchFade(s,[35,47],.35)
 }

 function render(s,o={}){
    chap=o.chap||2;home=o.home||'A';focus=o.focus??-1;opt=o;S=s;M=D.time(chap,s);let v=o.view||'film';manual=v!=='film';
    C.setTransform(sc,0,0,sc,0,0);C.globalAlpha=1;C.imageSmoothingEnabled=true;
    rect(0,0,1920,1080,bg);
    if(v==='film'){if(chap===2)workFilm(s);else familyFilm(s)}
    if(v==='cube'){
       boxScene(s,{angle:o.yaw??-.71,pitch:o.pitch??.48,depth:2.34,amount:1,trail:1});
       if(chap===2)workInfo(s,0);else familyInfo(s,0,true)
    }
    if(v==='timeline'){if(chap===2)workTimeline(s,true);else familyTimeline(M,true)}
    if(v==='compare'){if(chap===2)workSummary();else pairSummary(M,true)}
    return M
 }
 return {render,seek:D.seek,time:D.time}
}

const packed={"Abase":"family/00.webp","Acast":"family/01.webp","Aside":"family/02.webp","A0":"family/03.webp","A1":"family/04.webp","A2":"family/05.webp","A3":"family/06.webp","A4":"family/07.webp","A5":"family/08.webp","A6":"family/09.webp","A7":"family/10.webp","A8":"family/11.webp","A9":"family/12.webp","A10":"family/13.webp","A11":"family/14.webp","A12":"family/15.webp","A13":"family/16.webp","A14":"family/17.webp","A15":"family/18.webp","A16":"family/19.webp","A17":"family/20.webp","A18":"family/21.webp","Bbase":["Abase"],"Bcast":"family/22.webp","Bside":"family/23.webp","B0":["A0"],"B1":["A1"],"B2":["A2"],"B3":["A3"],"B4":["A4"],"B5":["A5"],"B6":["A6"],"B7":"family/24.webp","B8":"family/25.webp","B9":"family/26.webp","B10":"family/27.webp","B11":"family/28.webp","B12":"family/29.webp","B13":"family/30.webp","B14":"family/31.webp","B15":["A15"],"B16":["A16"],"B17":["A17"],"B18":["A18"]},
  packMeta={"A":{"count":576,"w":608,"h":365,"step":2,"num":16,"cols":4,"sheets":19,"dolls":[[[0.17454545454545456,0.36515151515151517,0.25363636363636366,0.7363636363636363,2,2,59,167],
  [0.5009090909090909,0.30606060606060603,0.5718181818181818,0.6348484848484849,65,2,53,148],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.7090909090909091,122,2,45,126],
  [0.8109090909090909,0.6151515151515151,0.8772727272727273,0.7893939393939394,171,2,50,78]],
  [[0.17454545454545456,0.3621212121212121,0.2545454545454545,0.7363636363636363,225,2,60,168],
  [0.5009090909090909,0.30757575757575756,0.5718181818181818,0.6348484848484849,289,2,53,147],
  [0.10181818181818182,0.4287878787878788,0.1618181818181818,0.7,346,2,45,122],
  [0.8109090909090909,0.6166666666666667,0.8772727272727273,0.7893939393939394,395,2,50,78]],
  [[0.17454545454545456,0.36515151515151517,0.2545454545454545,0.7363636363636363,449,2,60,167],
  [0.5,0.3090909090909091,0.57,0.6348484848484849,513,2,52,146],
  [0.1009090909090909,0.42727272727272725,0.1618181818181818,0.706060606060606,569,2,46,125],
  [0.8109090909090909,0.6045454545454545,0.8772727272727273,0.7893939393939394,619,2,50,83]],
  [[0.17454545454545456,0.36515151515151517,0.25363636363636366,0.7363636363636363,673,2,59,167],
  [0.5009090909090909,0.30757575757575756,0.5718181818181818,0.6348484848484849,736,2,53,147],
  [0.1009090909090909,0.4257575757575758,0.1618181818181818,0.7075757575757575,793,2,46,126],
  [0.8109090909090909,0.6121212121212121,0.8772727272727273,0.7893939393939394,843,2,50,80]],
  [[0.17454545454545456,0.36363636363636365,0.25181818181818183,0.7363636363636363,897,2,58,167],
  [0.5009090909090909,0.30606060606060603,0.5709090909090909,0.6348484848484849,959,2,52,148],
  [0.1009090909090909,0.4287878787878788,0.1618181818181818,0.703030303030303,1015,2,46,123],
  [0.8109090909090909,0.6196969696969697,0.8772727272727273,0.7893939393939394,1065,2,50,76]],
  [[0.17727272727272728,0.36666666666666664,0.25545454545454543,0.7363636363636363,1119,2,58,166],
  [0.5,0.30757575757575756,0.5709090909090909,0.6348484848484849,1181,2,53,147],
  [0.10272727272727272,0.4303030303030303,0.1618181818181818,0.7090909090909091,1238,2,44,125],
  [0.8109090909090909,0.6075757575757575,0.8772727272727273,0.7893939393939394,1286,2,50,82]],
  [[0.3336363636363636,0.4,0.4118181818181818,0.7696969696969697,1340,2,58,166],
  [0.5009090909090909,0.3090909090909091,0.5718181818181818,0.6348484848484849,1402,2,53,146],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.706060606060606,1459,2,45,124],
  [0.8109090909090909,0.6106060606060606,0.8772727272727273,0.7893939393939394,1508,2,50,80]],
  [[0.5790909090909091,0.39545454545454545,0.6654545454545454,0.7560606060606061,1562,2,65,162],
  [0.5009090909090909,0.30757575757575756,0.5709090909090909,0.6348484848484849,1631,2,52,147],
  [0.10181818181818182,0.4287878787878788,0.1618181818181818,0.7045454545454546,1687,2,45,124],
  [0.8109090909090909,0.6181818181818182,0.8772727272727273,0.7893939393939394,1736,2,50,77]],
  [[0.7272727272727273,0.5424242424242425,0.8481818181818181,0.8136363636363636,1790,2,90,122],
  [0.5,0.30606060606060603,0.5709090909090909,0.6348484848484849,1884,2,53,148],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7090909090909091,1941,2,46,125],
  [0.8109090909090909,0.6075757575757575,0.8772727272727273,0.7893939393939394,1991,2,50,82]],
  [[0.7272727272727273,0.5318181818181819,0.8481818181818181,0.8136363636363636,2045,2,90,126],
  [0.5009090909090909,0.30757575757575756,0.5709090909090909,0.6348484848484849,2139,2,52,147],
  [0.1,0.4318181818181818,0.1618181818181818,0.703030303030303,2195,2,46,122],
  [0.8109090909090909,0.6060606060606061,0.8772727272727273,0.7893939393939394,2245,2,50,82]],
  [[0.7272727272727273,0.5606060606060606,0.8481818181818181,0.8136363636363636,2299,2,90,114],
  [0.5009090909090909,0.3090909090909091,0.5709090909090909,0.6348484848484849,2393,2,52,146],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7045454545454546,2449,2,46,123],
  [0.8109090909090909,0.6166666666666667,0.8772727272727273,0.7893939393939394,2499,2,50,78]],
  [[0.7272727272727273,0.5484848484848485,0.8481818181818181,0.8136363636363636,2553,2,90,119],
  [0.4990909090909091,0.30757575757575756,0.57,0.6348484848484849,2647,2,53,147],
  [0.10272727272727272,0.4287878787878788,0.1618181818181818,0.7090909090909091,2704,2,44,126],
  [0.8109090909090909,0.6090909090909091,0.8772727272727273,0.7893939393939394,2752,2,50,81]],
  [[0.7272727272727273,0.5333333333333333,0.8481818181818181,0.8136363636363636,2806,2,90,126],
  [0.5018181818181818,0.30606060606060603,0.5718181818181818,0.6348484848484849,2900,2,52,148],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.7015151515151515,2956,2,45,122],
  [0.8109090909090909,0.6060606060606061,0.8772727272727273,0.7893939393939394,3005,2,50,82]],
  [[0.7218181818181818,0.5196969696969697,0.8181818181818182,0.803030303030303,2,174,72,127],
  [0.5,0.30757575757575756,0.5709090909090909,0.6348484848484849,78,174,53,147],
  [0.10181818181818182,0.4303030303030303,0.16272727272727272,0.7045454545454546,135,174,46,123],
  [0.8190909090909091,0.6181818181818182,0.8772727272727273,0.7893939393939394,185,174,44,77]],
  [[0.5181818181818182,0.4090909090909091,0.6018181818181818,0.7727272727272727,233,174,63,163],
  [0.5,0.3090909090909091,0.5690909090909091,0.6348484848484849,300,174,52,146],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7090909090909091,356,174,46,125],
  [0.8109090909090909,0.6106060606060606,0.8772727272727273,0.7893939393939394,406,174,50,80]],
  [[0.3572727272727273,0.32575757575757575,0.44181818181818183,0.6787878787878788,460,174,63,158],
  [0.5018181818181818,0.30757575757575756,0.5727272727272728,0.6348484848484849,527,174,53,147],
  [0.1,0.4287878787878788,0.1618181818181818,0.7015151515151515,584,174,46,122],
  [0.8109090909090909,0.6045454545454545,0.8772727272727273,0.7893939393939394,634,174,50,83]],
  [[0.4163636363636364,0.27121212121212124,0.49727272727272726,0.6121212121212121,688,174,61,153],
  [0.4990909090909091,0.30606060606060603,0.57,0.6348484848484849,753,174,53,148],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7075757575757575,810,174,46,124],
  [0.8109090909090909,0.6181818181818182,0.8772727272727273,0.7893939393939394,860,174,50,77]],
  [[0.4163636363636364,0.27121212121212124,0.49727272727272726,0.6121212121212121,914,174,61,153],
  [0.5009090909090909,0.30757575757575756,0.5709090909090909,0.6348484848484849,979,174,52,147],
  [0.10181818181818182,0.4303030303030303,0.1618181818181818,0.7075757575757575,1035,174,45,124],
  [0.8109090909090909,0.6151515151515151,0.8772727272727273,0.7893939393939394,1084,174,50,78]],
  [[0.4163636363636364,0.2727272727272727,0.4918181818181818,0.6121212121212121,1138,174,56,152],
  [0.5018181818181818,0.3106060606060606,0.5727272727272728,0.6348484848484849,1198,174,53,146],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.703030303030303,1255,174,45,123],
  [0.8109090909090909,0.6045454545454545,0.8772727272727273,0.7893939393939394,1304,174,50,83]],
  [[0.4172727272727273,0.27121212121212124,0.49636363636363634,0.6121212121212121,1358,174,59,153],
  [0.4990909090909091,0.3090909090909091,0.57,0.6348484848484849,1421,174,53,146],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.7090909090909091,1478,174,45,126],
  [0.8109090909090909,0.6151515151515151,0.8772727272727273,0.7893939393939394,1527,174,50,78]],
  [[0.41818181818181815,0.2696969696969697,0.49818181818181817,0.6121212121212121,1581,174,60,154],
  [0.5018181818181818,0.30606060606060603,0.5718181818181818,0.6348484848484849,1645,174,52,148],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7045454545454546,1701,174,46,123],
  [0.8109090909090909,0.6151515151515151,0.8772727272727273,0.7893939393939394,1751,174,50,78]],
  [[0.41545454545454547,0.2696969696969697,0.4909090909090909,0.6106060606060606,1805,174,56,153],
  [0.5009090909090909,0.30757575757575756,0.5718181818181818,0.6348484848484849,1865,174,53,147],
  [0.1009090909090909,0.4318181818181818,0.1618181818181818,0.7045454545454546,1922,174,46,122],
  [0.8109090909090909,0.6045454545454545,0.8772727272727273,0.7893939393939394,1972,174,50,83]],
  [[0.3327272727272727,0.28484848484848485,0.41818181818181815,0.6515151515151515,2026,174,64,165],
  [0.5,0.3090909090909091,0.57,0.6348484848484849,2094,174,52,146],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7090909090909091,2150,174,46,125],
  [0.8109090909090909,0.6136363636363636,0.8772727272727273,0.7893939393939394,2200,174,50,79]],
  [[0.2545454545454545,0.3575757575757576,0.32545454545454544,0.7303030303030303,2254,174,53,167],
  [0.5009090909090909,0.30757575757575756,0.5718181818181818,0.6348484848484849,2311,174,53,147],
  [0.10181818181818182,0.4287878787878788,0.1618181818181818,0.703030303030303,2368,174,45,123],
  [0.8109090909090909,0.6181818181818182,0.8772727272727273,0.7893939393939394,2417,174,50,77]],
  [[0.17454545454545456,0.36515151515151517,0.25181818181818183,0.7363636363636363,2471,174,58,167],
  [0.5,0.30606060606060603,0.5709090909090909,0.6348484848484849,2533,174,53,148],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.7045454545454546,2590,174,45,124],
  [0.8109090909090909,0.6075757575757575,0.8772727272727273,0.7893939393939394,2639,174,50,82]],
  [[0.17454545454545456,0.3621212121212121,0.25363636363636366,0.7363636363636363,2693,174,59,168],
  [0.5,0.3090909090909091,0.5709090909090909,0.6348484848484849,2756,174,53,146],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.7090909090909091,2813,174,45,126],
  [0.8109090909090909,0.6121212121212121,0.8772727272727273,0.7893939393939394,2862,174,50,80]],
  [[0.17454545454545456,0.36666666666666664,0.2545454545454545,0.7363636363636363,2916,174,60,166],
  [0.5009090909090909,0.3090909090909091,0.5718181818181818,0.6348484848484849,2980,174,53,146],
  [0.10181818181818182,0.42727272727272725,0.1618181818181818,0.7015151515151515,2,346,45,123],
  [0.8109090909090909,0.6181818181818182,0.8772727272727273,0.7893939393939394,51,346,50,77]],
  [[0.17454545454545456,0.36666666666666664,0.2545454545454545,0.7363636363636363,105,346,60,166],
  [0.5009090909090909,0.30757575757575756,0.5709090909090909,0.6348484848484849,169,346,52,147],
  [0.1009090909090909,0.4257575757575758,0.1618181818181818,0.706060606060606,225,346,46,126],
  [0.8109090909090909,0.6060606060606061,0.8772727272727273,0.7893939393939394,275,346,50,82]],
  [[0.17454545454545456,0.36363636363636365,0.25272727272727274,0.7363636363636363,329,346,58,167],
  [0.5,0.30606060606060603,0.5709090909090909,0.6348484848484849,391,346,53,148],
  [0.1009090909090909,0.4287878787878788,0.1618181818181818,0.7090909090909091,448,346,46,126],
  [0.8109090909090909,0.6106060606060606,0.8772727272727273,0.7893939393939394,498,346,50,80]],
  [[0.17727272727272728,0.36818181818181817,0.25545454545454543,0.7363636363636363,552,346,58,165],
  [0.5009090909090909,0.3090909090909091,0.5718181818181818,0.6348484848484849,614,346,53,146],
  [0.10181818181818182,0.4303030303030303,0.1618181818181818,0.7015151515151515,671,346,45,122],
  [0.8109090909090909,0.6196969696969697,0.8772727272727273,0.7893939393939394,720,346,50,76]],
  [[0.3336363636363636,0.40454545454545454,0.4118181818181818,0.7696969696969697,774,346,58,164],
  [0.5009090909090909,0.3090909090909091,0.5709090909090909,0.6348484848484849,836,346,52,146],
  [0.10272727272727272,0.4287878787878788,0.1618181818181818,0.7075757575757575,892,346,44,125],
  [0.8109090909090909,0.6090909090909091,0.8772727272727273,0.7893939393939394,940,346,50,81]],
  [[0.5790909090909091,0.39545454545454545,0.6654545454545454,0.7560606060606061,994,346,65,162],
  [0.5,0.30757575757575756,0.5709090909090909,0.6348484848484849,1063,346,53,147],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.706060606060606,1120,346,45,124],
  [0.8109090909090909,0.6090909090909091,0.8772727272727273,0.7893939393939394,1169,346,50,81]],
  [[0.7272727272727273,0.5636363636363636,0.8481818181818181,0.8136363636363636,1223,346,90,112],
  [0.5018181818181818,0.30757575757575756,0.5718181818181818,0.6348484848484849,1317,346,52,147],
  [0.10181818181818182,0.4303030303030303,0.1618181818181818,0.703030303030303,1373,346,45,122],
  [0.8109090909090909,0.6196969696969697,0.8772727272727273,0.7893939393939394,1422,346,50,76]],
  [[0.7272727272727273,0.5424242424242425,0.8481818181818181,0.8136363636363636,1476,346,90,122],
  [0.5,0.3090909090909091,0.5709090909090909,0.6348484848484849,1570,346,53,146],
  [0.1009090909090909,0.4318181818181818,0.1618181818181818,0.7090909090909091,1627,346,46,124],
  [0.8109090909090909,0.6075757575757575,0.8772727272727273,0.7893939393939394,1677,346,50,82]],
  [[0.7272727272727273,0.5333333333333333,0.8481818181818181,0.8136363636363636,1731,346,90,126],
  [0.5,0.3090909090909091,0.57,0.6348484848484849,1825,346,52,146],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7045454545454546,1881,346,46,123],
  [0.8109090909090909,0.6045454545454545,0.8772727272727273,0.7893939393939394,1931,346,50,83]],
  [[0.7272727272727273,0.5590909090909091,0.8481818181818181,0.8136363636363636,1985,346,90,114],
  [0.5009090909090909,0.30757575757575756,0.5718181818181818,0.6348484848484849,2079,346,53,147],
  [0.10181818181818182,0.4287878787878788,0.1618181818181818,0.7045454545454546,2136,346,45,124],
  [0.8109090909090909,0.6181818181818182,0.8772727272727273,0.7893939393939394,2185,346,50,77]],
  [[0.7272727272727273,0.5515151515151515,0.8481818181818181,0.8136363636363636,2239,346,90,118],
  [0.4990909090909091,0.30757575757575756,0.57,0.6348484848484849,2333,346,53,147],
  [0.10272727272727272,0.4303030303030303,0.1618181818181818,0.7090909090909091,2390,346,44,125],
  [0.8109090909090909,0.6121212121212121,0.8772727272727273,0.7893939393939394,2438,346,50,80]],
  [[0.7163636363636363,0.5045454545454545,0.8154545454545454,0.8015151515151515,2492,346,74,133],
  [0.5009090909090909,0.3090909090909091,0.5709090909090909,0.6348484848484849,2570,346,52,146],
  [0.1,0.43787878787878787,0.1618181818181818,0.7090909090909091,2626,346,46,122],
  [0.8172727272727273,0.6060606060606061,0.8772727272727273,0.7893939393939394,2676,346,45,82]],
  [[0.53,0.40606060606060607,0.6163636363636363,0.7545454545454545,2725,346,65,156],
  [0.5009090909090909,0.3090909090909091,0.5709090909090909,0.6348484848484849,2794,346,52,146],
  [0.2909090909090909,0.553030303030303,0.34363636363636363,0.8227272727272728,2850,346,39,121],
  [0.8109090909090909,0.6166666666666667,0.8772727272727273,0.7893939393939394,2893,346,50,78]],
  [[0.27545454545454545,0.396969696969697,0.3718181818181818,0.753030303030303,2947,346,72,160],
  [0.4990909090909091,0.30606060606060603,0.57,0.6348484848484849,2,517,53,148],
  [0.5809090909090909,0.5303030303030303,0.639090909090909,0.8181818181818182,59,517,44,129],
  [0.8109090909090909,0.6136363636363636,0.8772727272727273,0.7893939393939394,107,517,50,79]],
  [[0.17454545454545456,0.36515151515151517,0.25363636363636366,0.7363636363636363,161,517,59,167],
  [0.5018181818181818,0.30757575757575756,0.5718181818181818,0.6348484848484849,224,517,52,147],
  [0.730909090909091,0.5757575757575758,0.8154545454545454,0.7560606060606061,280,517,63,81],
  [0.8172727272727273,0.6045454545454545,0.8772727272727273,0.7893939393939394,347,517,45,83]],
  [[0.17454545454545456,0.36515151515151517,0.25181818181818183,0.7363636363636363,396,517,58,167],
  [0.5,0.3090909090909091,0.5709090909090909,0.6348484848484849,458,517,53,146],
  [0.730909090909091,0.5878787878787879,0.8154545454545454,0.7560606060606061,515,517,63,75],
  [0.8154545454545454,0.6151515151515151,0.8772727272727273,0.7893939393939394,582,517,46,78]],
  [[0.17454545454545456,0.36666666666666664,0.25181818181818183,0.7363636363636363,632,517,58,166],
  [0.5,0.3090909090909091,0.57,0.6348484848484849,694,517,52,146],
  [0.730909090909091,0.5863636363636363,0.8172727272727273,0.7560606060606061,750,517,65,76],
  [0.8254545454545454,0.6151515151515151,0.8772727272727273,0.7893939393939394,819,517,39,78]],
  [[0.17454545454545456,0.36666666666666664,0.25272727272727274,0.7363636363636363,862,517,58,166],
  [0.5018181818181818,0.30606060606060603,0.5727272727272728,0.6348484848484849,924,517,53,148],
  [0.730909090909091,0.5696969696969697,0.8154545454545454,0.7560606060606061,981,517,63,84],
  [0.8181818181818182,0.603030303030303,0.8772727272727273,0.7893939393939394,1048,517,44,84]],
  [[0.17454545454545456,0.36515151515151517,0.2545454545454545,0.7363636363636363,1096,517,60,167],
  [0.5,0.30757575757575756,0.5709090909090909,0.6348484848484849,1160,517,53,147],
  [0.730909090909091,0.5848484848484848,0.8154545454545454,0.7560606060606061,1217,517,63,77],
  [0.8145454545454546,0.6136363636363636,0.8772727272727273,0.7893939393939394,1284,517,47,79]],
  [[0.17454545454545456,0.36666666666666664,0.2545454545454545,0.7363636363636363,1335,517,60,166],
  [0.5,0.3090909090909091,0.5709090909090909,0.6348484848484849,1399,517,53,146],
  [0.730909090909091,0.5924242424242424,0.8163636363636364,0.7560606060606061,1456,517,64,73],
  [0.8190909090909091,0.6166666666666667,0.8772727272727273,0.7893939393939394,1524,517,44,78]],
  [[0.17454545454545456,0.36818181818181817,0.25363636363636366,0.7363636363636363,1572,517,59,165],
  [0.5009090909090909,0.30757575757575756,0.5718181818181818,0.6348484848484849,1635,517,53,147],
  [0.730909090909091,0.5742424242424242,0.8154545454545454,0.7560606060606061,1692,517,63,82],
  [0.8163636363636364,0.6015151515151516,0.8772727272727273,0.7893939393939394,1759,517,46,84]],
  [[0.17454545454545456,0.36515151515151517,0.25272727272727274,0.7363636363636363,1809,517,58,167],
  [0.5,0.30606060606060603,0.57,0.6348484848484849,1871,517,52,148],
  [0.730909090909091,0.5818181818181818,0.8154545454545454,0.7560606060606061,1927,517,63,78],
  [0.8154545454545454,0.6106060606060606,0.8772727272727273,0.7893939393939394,1994,517,46,80]],
  [[0.17454545454545456,0.36363636363636365,0.25181818181818183,0.7363636363636363,2044,517,58,167],
  [0.5,0.30757575757575756,0.5709090909090909,0.6348484848484849,2106,517,53,147],
  [0.730909090909091,0.5909090909090909,0.8172727272727273,0.7560606060606061,2163,517,65,74],
  [0.8254545454545454,0.6181818181818182,0.8772727272727273,0.7893939393939394,2232,517,39,77]]]},"B":{"count":576,"w":608,"h":365,"step":2,"num":16,"cols":4,"sheets":19,"dolls":[[[0.17454545454545456,0.36515151515151517,0.25363636363636366,0.7363636363636363,2,2,59,167],
  [0.5009090909090909,0.30606060606060603,0.5718181818181818,0.6348484848484849,65,2,53,148],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.7090909090909091,122,2,45,126],
  [0.8109090909090909,0.6151515151515151,0.8772727272727273,0.7893939393939394,171,2,50,78]],
  [[0.17454545454545456,0.3621212121212121,0.2545454545454545,0.7363636363636363,225,2,60,168],
  [0.5009090909090909,0.30757575757575756,0.5718181818181818,0.6348484848484849,289,2,53,147],
  [0.10181818181818182,0.4287878787878788,0.1618181818181818,0.7,346,2,45,122],
  [0.8109090909090909,0.6166666666666667,0.8772727272727273,0.7893939393939394,395,2,50,78]],
  [[0.17454545454545456,0.36515151515151517,0.2545454545454545,0.7363636363636363,449,2,60,167],
  [0.5,0.3090909090909091,0.57,0.6348484848484849,513,2,52,146],
  [0.1009090909090909,0.42727272727272725,0.1618181818181818,0.706060606060606,569,2,46,125],
  [0.8109090909090909,0.6045454545454545,0.8772727272727273,0.7893939393939394,619,2,50,83]],
  [[0.17454545454545456,0.36515151515151517,0.25363636363636366,0.7363636363636363,673,2,59,167],
  [0.5009090909090909,0.30757575757575756,0.5718181818181818,0.6348484848484849,736,2,53,147],
  [0.1009090909090909,0.4257575757575758,0.1618181818181818,0.7075757575757575,793,2,46,126],
  [0.8109090909090909,0.6121212121212121,0.8772727272727273,0.7893939393939394,843,2,50,80]],
  [[0.17454545454545456,0.36363636363636365,0.25181818181818183,0.7363636363636363,897,2,58,167],
  [0.5009090909090909,0.30606060606060603,0.5709090909090909,0.6348484848484849,959,2,52,148],
  [0.1009090909090909,0.4287878787878788,0.1618181818181818,0.703030303030303,1015,2,46,123],
  [0.8109090909090909,0.6196969696969697,0.8772727272727273,0.7893939393939394,1065,2,50,76]],
  [[0.17727272727272728,0.36666666666666664,0.25545454545454543,0.7363636363636363,1119,2,58,166],
  [0.5,0.30757575757575756,0.5709090909090909,0.6348484848484849,1181,2,53,147],
  [0.10272727272727272,0.4303030303030303,0.1618181818181818,0.7090909090909091,1238,2,44,125],
  [0.8109090909090909,0.6075757575757575,0.8772727272727273,0.7893939393939394,1286,2,50,82]],
  [[0.3336363636363636,0.4,0.4118181818181818,0.7696969696969697,1340,2,58,166],
  [0.5009090909090909,0.3090909090909091,0.5718181818181818,0.6348484848484849,1402,2,53,146],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.706060606060606,1459,2,45,124],
  [0.8109090909090909,0.6106060606060606,0.8772727272727273,0.7893939393939394,1508,2,50,80]],
  [[0.5790909090909091,0.39545454545454545,0.6654545454545454,0.7560606060606061,1562,2,65,162],
  [0.5009090909090909,0.30757575757575756,0.5709090909090909,0.6348484848484849,1631,2,52,147],
  [0.10181818181818182,0.4287878787878788,0.1618181818181818,0.7045454545454546,1687,2,45,124],
  [0.8109090909090909,0.6181818181818182,0.8772727272727273,0.7893939393939394,1736,2,50,77]],
  [[0.7272727272727273,0.5424242424242425,0.8481818181818181,0.8136363636363636,1790,2,90,122],
  [0.5,0.30606060606060603,0.5709090909090909,0.6348484848484849,1884,2,53,148],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7090909090909091,1941,2,46,125],
  [0.8109090909090909,0.6075757575757575,0.8772727272727273,0.7893939393939394,1991,2,50,82]],
  [[0.7272727272727273,0.5318181818181819,0.8481818181818181,0.8136363636363636,2045,2,90,126],
  [0.5009090909090909,0.30757575757575756,0.5709090909090909,0.6348484848484849,2139,2,52,147],
  [0.1,0.4318181818181818,0.1618181818181818,0.703030303030303,2195,2,46,122],
  [0.8109090909090909,0.6060606060606061,0.8772727272727273,0.7893939393939394,2245,2,50,82]],
  [[0.7272727272727273,0.5606060606060606,0.8481818181818181,0.8136363636363636,2299,2,90,114],
  [0.5009090909090909,0.3090909090909091,0.5709090909090909,0.6348484848484849,2393,2,52,146],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7045454545454546,2449,2,46,123],
  [0.8109090909090909,0.6166666666666667,0.8772727272727273,0.7893939393939394,2499,2,50,78]],
  [[0.7272727272727273,0.5484848484848485,0.8481818181818181,0.8136363636363636,2553,2,90,119],
  [0.4990909090909091,0.30757575757575756,0.57,0.6348484848484849,2647,2,53,147],
  [0.10272727272727272,0.4287878787878788,0.1618181818181818,0.7090909090909091,2704,2,44,126],
  [0.8109090909090909,0.6090909090909091,0.8772727272727273,0.7893939393939394,2752,2,50,81]],
  [[0.7272727272727273,0.5333333333333333,0.8481818181818181,0.8136363636363636,2806,2,90,126],
  [0.5018181818181818,0.30606060606060603,0.5718181818181818,0.6348484848484849,2900,2,52,148],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.7015151515151515,2956,2,45,122],
  [0.8109090909090909,0.6060606060606061,0.8772727272727273,0.7893939393939394,3005,2,50,82]],
  [[0.7218181818181818,0.5196969696969697,0.8181818181818182,0.803030303030303,2,174,72,127],
  [0.5,0.30757575757575756,0.5709090909090909,0.6348484848484849,78,174,53,147],
  [0.10181818181818182,0.4303030303030303,0.16272727272727272,0.7045454545454546,135,174,46,123],
  [0.8190909090909091,0.6181818181818182,0.8772727272727273,0.7893939393939394,185,174,44,77]],
  [[0.5181818181818182,0.4090909090909091,0.6018181818181818,0.7727272727272727,233,174,63,163],
  [0.5,0.3090909090909091,0.5690909090909091,0.6348484848484849,300,174,52,146],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7090909090909091,356,174,46,125],
  [0.8109090909090909,0.6106060606060606,0.8772727272727273,0.7893939393939394,406,174,50,80]],
  [[0.3572727272727273,0.32575757575757575,0.44181818181818183,0.6787878787878788,460,174,63,158],
  [0.5018181818181818,0.30757575757575756,0.5727272727272728,0.6348484848484849,527,174,53,147],
  [0.1,0.4287878787878788,0.1618181818181818,0.7015151515151515,584,174,46,122],
  [0.8109090909090909,0.6045454545454545,0.8772727272727273,0.7893939393939394,634,174,50,83]],
  [[0.4163636363636364,0.27121212121212124,0.49727272727272726,0.6121212121212121,688,174,61,153],
  [0.4990909090909091,0.30606060606060603,0.57,0.6348484848484849,753,174,53,148],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7075757575757575,810,174,46,124],
  [0.8109090909090909,0.6181818181818182,0.8772727272727273,0.7893939393939394,860,174,50,77]],
  [[0.4163636363636364,0.27121212121212124,0.49727272727272726,0.6121212121212121,914,174,61,153],
  [0.5009090909090909,0.30757575757575756,0.5709090909090909,0.6348484848484849,979,174,52,147],
  [0.10181818181818182,0.4303030303030303,0.1618181818181818,0.7075757575757575,1035,174,45,124],
  [0.8109090909090909,0.6151515151515151,0.8772727272727273,0.7893939393939394,1084,174,50,78]],
  [[0.4163636363636364,0.2727272727272727,0.4918181818181818,0.6121212121212121,1138,174,56,152],
  [0.5018181818181818,0.3106060606060606,0.5727272727272728,0.6348484848484849,1198,174,53,146],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.703030303030303,1255,174,45,123],
  [0.8109090909090909,0.6045454545454545,0.8772727272727273,0.7893939393939394,1304,174,50,83]],
  [[0.4172727272727273,0.27121212121212124,0.49636363636363634,0.6121212121212121,1358,174,59,153],
  [0.4990909090909091,0.3090909090909091,0.57,0.6348484848484849,1421,174,53,146],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.7090909090909091,1478,174,45,126],
  [0.8109090909090909,0.6151515151515151,0.8772727272727273,0.7893939393939394,1527,174,50,78]],
  [[0.41818181818181815,0.2696969696969697,0.49818181818181817,0.6121212121212121,1581,174,60,154],
  [0.5018181818181818,0.30606060606060603,0.5718181818181818,0.6348484848484849,1645,174,52,148],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7045454545454546,1701,174,46,123],
  [0.8109090909090909,0.6151515151515151,0.8772727272727273,0.7893939393939394,1751,174,50,78]],
  [[0.4163636363636364,0.2681818181818182,0.49272727272727274,0.6121212121212121,1805,174,57,154],
  [0.4954545454545455,0.30303030303030304,0.5727272727272728,0.6287878787878788,1866,174,58,146],
  [0.1009090909090909,0.4318181818181818,0.1618181818181818,0.7045454545454546,1928,174,46,122],
  [0.8109090909090909,0.6045454545454545,0.8772727272727273,0.7893939393939394,1978,174,50,83]],
  [[0.43363636363636365,0.23787878787878788,0.48818181818181816,0.6090909090909091,2032,174,41,167],
  [0.35454545454545455,0.1803030303030303,0.44727272727272727,0.5287878787878788,2077,174,69,156],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7090909090909091,2150,174,46,125],
  [0.8109090909090909,0.6136363636363636,0.8772727272727273,0.7893939393939394,2200,174,50,79]],
  [[0.5118181818181818,0.24393939393939393,0.5954545454545455,0.5969696969696969,2254,174,63,158],
  [0.26,0.3787878787878788,0.32,0.7287878787878788,2321,174,45,157],
  [0.10181818181818182,0.4287878787878788,0.1618181818181818,0.703030303030303,2370,174,45,123],
  [0.8109090909090909,0.6181818181818182,0.8772727272727273,0.7893939393939394,2419,174,50,77]],
  [[0.5009090909090909,0.2878787878787879,0.57,0.6348484848484849,2473,174,52,156],
  [0.17454545454545456,0.38181818181818183,0.2545454545454545,0.7363636363636363,2529,174,60,159],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.7045454545454546,2593,174,45,124],
  [0.8109090909090909,0.6075757575757575,0.8772727272727273,0.7893939393939394,2642,174,50,82]],
  [[0.5009090909090909,0.2878787878787879,0.57,0.6348484848484849,2696,174,52,156],
  [0.17454545454545456,0.38333333333333336,0.25545454545454543,0.7363636363636363,2752,174,61,158],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.7090909090909091,2817,174,45,126],
  [0.8109090909090909,0.6121212121212121,0.8772727272727273,0.7893939393939394,2866,174,50,80]],
  [[0.5018181818181818,0.28939393939393937,0.5718181818181818,0.6348484848484849,2920,174,52,155],
  [0.17454545454545456,0.38333333333333336,0.2545454545454545,0.7363636363636363,2976,174,60,158],
  [0.10181818181818182,0.42727272727272725,0.1618181818181818,0.7015151515151515,2,345,45,123],
  [0.8109090909090909,0.6181818181818182,0.8772727272727273,0.7893939393939394,51,345,50,77]],
  [[0.5009090909090909,0.28939393939393937,0.57,0.6348484848484849,105,345,52,155],
  [0.17454545454545456,0.3803030303030303,0.25363636363636366,0.7363636363636363,161,345,59,160],
  [0.1009090909090909,0.4257575757575758,0.1618181818181818,0.706060606060606,224,345,46,126],
  [0.8109090909090909,0.6060606060606061,0.8772727272727273,0.7893939393939394,274,345,50,82]],
  [[0.5,0.2878787878787879,0.57,0.6348484848484849,328,345,52,156],
  [0.17454545454545456,0.3803030303030303,0.25272727272727274,0.7363636363636363,384,345,58,160],
  [0.1009090909090909,0.4287878787878788,0.1618181818181818,0.7090909090909091,446,345,46,126],
  [0.8109090909090909,0.6106060606060606,0.8772727272727273,0.7893939393939394,496,345,50,80]],
  [[0.5018181818181818,0.2878787878787879,0.5709090909090909,0.6348484848484849,550,345,52,156],
  [0.17636363636363636,0.3878787878787879,0.25727272727272726,0.7363636363636363,606,345,61,156],
  [0.10181818181818182,0.4303030303030303,0.1618181818181818,0.7015151515151515,671,345,45,122],
  [0.8109090909090909,0.6196969696969697,0.8772727272727273,0.7893939393939394,720,345,50,76]],
  [[0.5009090909090909,0.2909090909090909,0.57,0.6348484848484849,774,345,52,154],
  [0.3336363636363636,0.4121212121212121,0.4118181818181818,0.7696969696969697,830,345,58,160],
  [0.10272727272727272,0.4287878787878788,0.1618181818181818,0.7075757575757575,892,345,44,125],
  [0.8109090909090909,0.6090909090909091,0.8772727272727273,0.7893939393939394,940,345,50,81]],
  [[0.5,0.28939393939393937,0.57,0.6348484848484849,994,345,52,155],
  [0.5790909090909091,0.3984848484848485,0.6654545454545454,0.7560606060606061,1050,345,65,160],
  [0.10272727272727272,0.4287878787878788,0.16272727272727272,0.706060606060606,1119,345,45,124],
  [0.8109090909090909,0.6090909090909091,0.8772727272727273,0.7893939393939394,1168,345,50,81]],
  [[0.5027272727272727,0.2878787878787879,0.5718181818181818,0.6348484848484849,1222,345,52,156],
  [0.7272727272727273,0.5727272727272728,0.8481818181818181,0.8136363636363636,1278,345,90,108],
  [0.10181818181818182,0.4303030303030303,0.1618181818181818,0.703030303030303,1372,345,45,122],
  [0.8109090909090909,0.6196969696969697,0.8772727272727273,0.7893939393939394,1421,345,50,76]],
  [[0.5009090909090909,0.2878787878787879,0.57,0.6348484848484849,1475,345,52,156],
  [0.7272727272727273,0.5575757575757576,0.8481818181818181,0.8136363636363636,1531,345,90,115],
  [0.1009090909090909,0.4318181818181818,0.1618181818181818,0.7090909090909091,1625,345,46,124],
  [0.8109090909090909,0.6075757575757575,0.8772727272727273,0.7893939393939394,1675,345,50,82]],
  [[0.5009090909090909,0.28939393939393937,0.57,0.6348484848484849,1729,345,52,155],
  [0.7272727272727273,0.55,0.8481818181818181,0.8136363636363636,1785,345,90,118],
  [0.1009090909090909,0.4303030303030303,0.1618181818181818,0.7045454545454546,1879,345,46,123],
  [0.8109090909090909,0.6045454545454545,0.8772727272727273,0.7893939393939394,1929,345,50,83]],
  [[0.5027272727272727,0.28939393939393937,0.5718181818181818,0.6348484848484849,1983,345,52,155],
  [0.7272727272727273,0.5727272727272728,0.8481818181818181,0.8136363636363636,2039,345,90,108],
  [0.10181818181818182,0.4287878787878788,0.1618181818181818,0.7045454545454546,2133,345,45,124],
  [0.8109090909090909,0.6181818181818182,0.8772727272727273,0.7893939393939394,2182,345,50,77]],
  [[0.4990909090909091,0.2878787878787879,0.5690909090909091,0.6348484848484849,2236,345,52,156],
  [0.7272727272727273,0.5606060606060606,0.8481818181818181,0.8136363636363636,2292,345,90,114],
  [0.10272727272727272,0.4303030303030303,0.1618181818181818,0.7090909090909091,2386,345,44,125],
  [0.8109090909090909,0.6121212121212121,0.8772727272727273,0.7893939393939394,2434,345,50,80]],
  [[0.49727272727272726,0.2818181818181818,0.5709090909090909,0.6287878787878788,2488,345,55,156],
  [0.7236363636363636,0.5106060606060606,0.8236363636363636,0.7909090909090909,2547,345,75,126],
  [0.1,0.43787878787878787,0.1618181818181818,0.7090909090909091,2626,345,46,122],
  [0.8109090909090909,0.6060606060606061,0.8772727272727273,0.7893939393939394,2676,345,50,82]],
  [[0.35454545454545455,0.17727272727272728,0.4490909090909091,0.5287878787878788,2730,345,71,158],
  [0.62,0.3424242424242424,0.7,0.6954545454545454,2805,345,60,158],
  [0.2909090909090909,0.553030303030303,0.34363636363636363,0.8227272727272728,2869,345,39,121],
  [0.8109090909090909,0.6166666666666667,0.8772727272727273,0.7893939393939394,2912,345,50,78]],
  [[0.2636363636363636,0.37424242424242427,0.32,0.7287878787878788,2966,345,42,159],
  [0.5690909090909091,0.24242424242424243,0.65,0.5984848484848485,2,509,61,160],
  [0.5809090909090909,0.5303030303030303,0.6381818181818182,0.8181818181818182,67,509,43,129],
  [0.8109090909090909,0.6136363636363636,0.8772727272727273,0.7893939393939394,114,509,50,79]],
  [[0.17454545454545456,0.36515151515151517,0.25363636363636366,0.7363636363636363,168,509,59,167],
  [0.5018181818181818,0.30757575757575756,0.5718181818181818,0.6348484848484849,231,509,52,147],
  [0.730909090909091,0.5757575757575758,0.8154545454545454,0.7560606060606061,287,509,63,81],
  [0.8172727272727273,0.6045454545454545,0.8772727272727273,0.7893939393939394,354,509,45,83]],
  [[0.17454545454545456,0.36515151515151517,0.25181818181818183,0.7363636363636363,403,509,58,167],
  [0.5,0.3090909090909091,0.5709090909090909,0.6348484848484849,465,509,53,146],
  [0.730909090909091,0.5878787878787879,0.8154545454545454,0.7560606060606061,522,509,63,75],
  [0.8154545454545454,0.6151515151515151,0.8772727272727273,0.7893939393939394,589,509,46,78]],
  [[0.17454545454545456,0.36666666666666664,0.25181818181818183,0.7363636363636363,639,509,58,166],
  [0.5,0.3090909090909091,0.57,0.6348484848484849,701,509,52,146],
  [0.730909090909091,0.5863636363636363,0.8172727272727273,0.7560606060606061,757,509,65,76],
  [0.8254545454545454,0.6151515151515151,0.8772727272727273,0.7893939393939394,826,509,39,78]],
  [[0.17454545454545456,0.36666666666666664,0.25272727272727274,0.7363636363636363,869,509,58,166],
  [0.5018181818181818,0.30606060606060603,0.5727272727272728,0.6348484848484849,931,509,53,148],
  [0.730909090909091,0.5696969696969697,0.8154545454545454,0.7560606060606061,988,509,63,84],
  [0.8181818181818182,0.603030303030303,0.8772727272727273,0.7893939393939394,1055,509,44,84]],
  [[0.17454545454545456,0.36515151515151517,0.2545454545454545,0.7363636363636363,1103,509,60,167],
  [0.5,0.30757575757575756,0.5709090909090909,0.6348484848484849,1167,509,53,147],
  [0.730909090909091,0.5848484848484848,0.8154545454545454,0.7560606060606061,1224,509,63,77],
  [0.8145454545454546,0.6136363636363636,0.8772727272727273,0.7893939393939394,1291,509,47,79]],
  [[0.17454545454545456,0.36666666666666664,0.2545454545454545,0.7363636363636363,1342,509,60,166],
  [0.5,0.3090909090909091,0.5709090909090909,0.6348484848484849,1406,509,53,146],
  [0.730909090909091,0.5924242424242424,0.8163636363636364,0.7560606060606061,1463,509,64,73],
  [0.8190909090909091,0.6166666666666667,0.8772727272727273,0.7893939393939394,1531,509,44,78]],
  [[0.17454545454545456,0.36818181818181817,0.25363636363636366,0.7363636363636363,1579,509,59,165],
  [0.5009090909090909,0.30757575757575756,0.5718181818181818,0.6348484848484849,1642,509,53,147],
  [0.730909090909091,0.5742424242424242,0.8154545454545454,0.7560606060606061,1699,509,63,82],
  [0.8163636363636364,0.6015151515151516,0.8772727272727273,0.7893939393939394,1766,509,46,84]],
  [[0.17454545454545456,0.36515151515151517,0.25272727272727274,0.7363636363636363,1816,509,58,167],
  [0.5,0.30606060606060603,0.57,0.6348484848484849,1878,509,52,148],
  [0.730909090909091,0.5818181818181818,0.8154545454545454,0.7560606060606061,1934,509,63,78],
  [0.8154545454545454,0.6106060606060606,0.8772727272727273,0.7893939393939394,2001,509,46,80]],
  [[0.17454545454545456,0.36363636363636365,0.25181818181818183,0.7363636363636363,2051,509,58,167],
  [0.5,0.30757575757575756,0.5709090909090909,0.6348484848484849,2113,509,53,147],
  [0.730909090909091,0.5909090909090909,0.8172727272727273,0.7560606060606061,2170,509,65,74],
  [0.8254545454545454,0.6181818181818182,0.8772727272727273,0.7893939393939394,2239,509,39,77]]]}};
async function init(stage,job){
 const args=await loadKit(stage,job,packed,packMeta);if(!args)return null;
 const engine=Studio(stage,...args);

 return {seek:m=>engine.seek(3,m),time:s=>engine.time(3,s),render:(s,o)=>engine.render(s,{...o,chap:3})};

 return engine
}
return init
})();
