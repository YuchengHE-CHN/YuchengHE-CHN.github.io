const ready=(async()=>{
 const $=id=>document.getElementById(id),stage=$('space'),slider=$('time'),score=$('score'),people=[...$('people').querySelectorAll('button')];
 const w=window.innerWidth;stage.width=w<675?960:w<1150?1280:1536;stage.height=stage.width*9/16;
 const views=['film','cube','timeline','pairs','duo','rooms','compare','results'],dur=[0,72,60,60,60],offset=[0,0,72,132,192],D=Diaries(),P=Playback(),work=OfficeData(),end=252;
 const chapters=[1,2,3,4],requests=work.requests;
 const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),choose=(en,zh)=>chinese?zh:en,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const fmt=x=>String(Math.floor((x+.000001)/60)).padStart(2,'0')+':'+String(Math.floor(x+.000001)%60).padStart(2,'0');
 // An unfragmented link opens the entire film. A chapter link plays just that scene.
 const fromHash=()=>({'#s1':1,'#s2':2,'#s3':3,'#s4':4})[location.hash.toLowerCase()]||0;
 let chap=fromHash()||1,view='film',focus=-1,home='A',yaw=-.79,pitch=.44,ghost=true,poses=[],chinese=false;
 let s=0,m=0,running=false,sound=true,drag=null,dirty=true,last=performance.now(),painted=-100,playlist=!fromHash(),engine=null,loaded=0,pre=null,switchId=0,busy=false;
 const cover=$('cover'), choices=[...cover.querySelectorAll('[data-chapter]')];
 let tryAutoplay=!reduced && !document.hidden && !navigator.connection?.saveData;
 const movie=()=>view==='film',late=()=>chap===1&&(view==='duo'||view==='compare'),stats=()=>chap===1&&view==='compare'||chap===2&&view==='results',track=()=>view==='cube'||view==='timeline';
 const minM=()=>view==='rooms'?60:0,maxM=()=>[0,80,180,300,120][chap],stop=()=>movie()?dur[chap]:late()?56:[0,29.85,44,44,28][chap];
 const globalSec=()=>offset[chap]+s,elapsed=()=>movie()?playlist?globalSec():s:m;
 const wall=x=>chap===1?D.clock(x,late()?80:0):fmt([0,0,540,1020,840][chap]+Math.floor(x+1e-5));
 const minute=()=>chap===1?(late()||movie()&&s>=36.95?P.second(s):P.first(s)).m:loaded===chap&&engine?engine.time(s):0;
 const frame=x=>chap===1?(late()?P.seekB(x):P.seek(x)):engine.seek(x);
 const names=()=>chap===1?choose(D.names,['母亲','父亲','孩子']):chap<4?work.names:choose(['Mother','Father','Older child','Younger child'],['母亲','父亲','大孩子','小孩子']);
 const officeMode=()=>chap===2&&!movie()&&!stats(),eventMode=()=>officeMode()||view==='rooms';
 const moments=()=>officeMode()?requests:[...new Set([60,...engine.diary.plans.flat(2),300])].sort((a,b)=>a-b).map(t=>({t}));
 function roomText(){
  const D3=engine.diary,marks=moments(),idx=marks.filter(q=>q.t<=m+1e-6).length-1,from=marks[idx].t,to=marks[idx+1]?.t;
  const lines=choose(['Reading','Reading','With child'],['读书','读书','陪孩子']);
  if(D3.work(1,m).paid)lines[1]=choose('Laptop work','电脑工作');
  if(D3.work(2,m).paid)lines[2]=choose('With child + work messages','陪孩子并回复工作消息');
  const label=to?wall(from)+'–'+wall(to):choose('22:00 · Diary ends','22:00 · 日记结束');
  const text=label+'　'+lines.map((act,i)=>work.names[i]+' · '+act).join('　');
  if($('requestLine').textContent!==text)$('requestLine').textContent=text;
  $('prevRequest').disabled=m<=60.000001;$('nextRequest').disabled=m>=299.999999
 }
 const allows=id=>((id!=='duo'&&id!=='pairs')||chap===1)&&(id!=='rooms'||chap===3)&&(id!=='results'||chap===2);
 const desc=(h,k,t)=>{
  let z=D.entry(h,k,t+.000001),words={prep:'备菜',serve:'上菜',read:'读书',eat:'吃饭',wash:'洗碗',help:'陪画画',draw:'画画',sit:'坐在一起',art:'做手工',assist:'陪做手工'},where={Kitchen:'厨房',Table:'餐桌',Sofa:'沙发'};
  return choose(z.place+' · '+z.act,where[z.place]+' · '+words[z.key])
 };
 const aria=(id,a)=>{$(id).title=a;$(id).setAttribute('aria-label',a)},active=(e,yes)=>e.setAttribute('aria-pressed',String(yes));
 function switches(){
  aria('audio',sound?choose('Mute soundtrack','关闭原声'):choose('Play soundtrack','打开原声'));active($('audio'),sound);
  $('waves').setAttribute('d',sound?'M16 8Q20 12 16 16M19 5Q26 12 19 19':'M16 9l6 6m0-6l-6 6');
  $('trails').textContent=ghost?choose('Trails on','残影开'):choose('Trails off','残影关');active($('trails'),ghost);
  aria('play',running?choose('Pause','暂停'):choose('Play','播放'));
  $('symbol').setAttribute('d',running?'M4 3H8V17H4ZM12 3H16V17H12Z':'M5 2L18 10L5 18Z');
  $('alltext').textContent=playlist?(running?choose('Pause all','暂停连播'):globalSec()>=end?choose('Replay all','重新连播'):choose('Resume all','继续连播')):choose('Play all','全部连播');
  active($('playall'),playlist);aria('playall',$('alltext').textContent+' · 4:12');
  people.forEach((el,i)=>active(el,focus===i));for(let key of ['A','B'])active($('home'+key),key===home)
 }
 // Some static servers return an empty conditional response while the browser
 // seeks in an M4A. Retry the same file once as a whole and resume at film time.
 let recovering=false;
 function audioUnavailable(){
   sound=false;switches();
   $('audio-status').textContent=choose('Soundtrack unavailable. You can keep watching or try the sound button again.','配乐暂时不可用，可以继续观看或点击声音按钮重试。');
   $('audio-status').hidden=false;
 }
 async function recoverScore(){
   if(recovering)return;
   if(score.src.startsWith('blob:')){audioUnavailable();return}
   recovering=true;
   try{
     const response=await fetch(score.src,{cache:'reload'});
     if(!response.ok)throw new Error('Soundtrack HTTP '+response.status);
     score.src=URL.createObjectURL(await response.blob());
   }catch{
     audioUnavailable();
   }finally{
     recovering=false;
   }
   syncAudio();
 }
 score.addEventListener('error',recoverScore);
 function syncAudio(){
  if(!sound||!running||busy||stats()||!cover.hidden){score.pause();return}
  if(recovering)return;
  $('audio-status').hidden=true;
  try{if(Math.abs(score.currentTime-globalSec())>.035)score.currentTime=globalSec()}catch{}
  if(score.paused)score.play().catch(error=>{
    if(!sound||!running||recovering||error.name==='AbortError')return;
    if(score.error){recoverScore();return}
    if(error.name!=='NotAllowedError'){audioUnavailable();return}
    hold();
    $('audio-status').textContent=choose('Press play to start the soundtrack.','请按播放键开启配乐。');
    $('audio-status').hidden=false;
  });
 }
 function mark(){
  slider.min=String(minM());slider.max=String(movie()?(playlist?end:dur[chap]):maxM());slider.step=movie()?'.05':'1';
  slider.setAttribute('aria-label',movie()?choose('Film time','影片进度'):choose('Diary time','日记时间'));
  let marks=$('marks');marks.innerHTML='';marks.className=playlist?'all':'';
  const count=movie()?6:chap===1||view==='rooms'?4:chap===3?5:6;
  const lower=minM(),span=Number(slider.max)-lower;
  const values=playlist?[...offset.slice(1),end]:Array.from({length:count+1},(_,i)=>lower+span*i/count);
  values.forEach((val,i)=>{
   let el=document.createElement('button');
   if(playlist&&i===chap-1){el.className='at';el.setAttribute('aria-current','step')}
   if(playlist&&i<4)el.innerHTML=fmt(val)+'<span> · '+$('s'+(i+1)+'label').textContent+'</span>';
   else el.textContent=movie()?fmt(val):wall(val);
   if(playlist&&i===0)el.style.transform='translateX(-8%)';
   if(playlist&&i<4)el.setAttribute('aria-label',fmt(val)+' · '+$('s'+(i+1)+'label').textContent);
   el.style.setProperty('--x',100*(val-lower)/span+'%');el.onclick=()=>seek(val);marks.appendChild(el)
  })
 }
 const askCN={'Check the units':'核对单位','Check a figure':'核对数字','Check model fit':'检查模型拟合','Trace a source':'查找出处','Share the codebook':'分享编码手册','Find last year’s data':'查找去年的数据','Rehearse the talk':'排练汇报','Send slide template':'发送幻灯片模板','Approve the model':'审批模型','Explain the model':'解释模型','Export the data':'导出数据','Send invitations':'发送邀请','Plot the results':'绘制结果图','Check chart labels':'核对图表标签','Format the handout':'排版讲义','Print copies':'打印材料','Lead the discussion':'主持讨论','Note the decision':'记录决定','Share the minutes':'分享会议纪要'};
 function requestText(){
  const idx=requests.filter(q=>q.t<=m+1e-6).length-1,q=requests[idx];
  const reply=choose({switch:'switched tasks',defer:'deferred',continue:'kept working'},{switch:'切换任务',defer:'暂缓响应',continue:'继续当前任务'});
  const text=!q?choose('09:00 · All three start work','09:00 · 三人同时开始工作'):(idx+1)+' / '+requests.length+'　'+wall(q.t)+'　'+work.names[q.from]+' → '+work.names[q.to]+'　'+choose(q.what,askCN[q.what]||q.what)+' · '+reply[q.reply];
  if($('requestLine').textContent!==text){
   $('requestLine').textContent=text;
   $('requestLine').title=q?(q.mode==='desk'?choose('In person','当面提出'):choose('Message','消息'))+' · '+choose('Most recent request','最近一条请求'):''
  }
  $('prevRequest').disabled=m<=requests[0].t+.00001;
  $('nextRequest').disabled=m>=requests[requests.length-1].t-.00001
 }
 function requestMove(direction){
   if(!eventMode()||busy)return;
   const events=moments(),list=direction>0?events:events.slice().reverse();
   const next=list.find(q=>direction*(q.t-m)>.00001);
   if(next){focus=-1;help(false);hold();jump(next.t);poses=[];switches()}
 }
 $('prevRequest').onclick=()=>requestMove(-1);
 $('nextRequest').onclick=()=>requestMove(1);
 function describe(){
  document.documentElement.lang=choose('en','zh-Hans');$('lang').textContent=choose('中文','EN');
  aria('overview',choose('Back to the essay cover','返回作品封面'));
  aria('info',choose('How to read the diaries','如何阅读时间日记'));aria('close',choose('Close','关闭'));aria('replay',playlist?choose('Replay all','重播全部'):choose('Replay','重播'));
  const sections=choose(['Dinner','At work','After work','Family'],['晚餐','上班时','下班后','家庭共在']);
  for(let i of chapters){$('s'+i+'label').textContent=sections[i-1];active($('s'+i),i===chap)}
  document.querySelector('.chapters').setAttribute('aria-label',choose('Chapters','章节'));
  document.querySelector('nav').setAttribute('aria-label',choose('Views','视图'));
  const tabs=choose(['Film','Time cube','Timelines','Shared settings','Two homes','At home',['','Results','Requests','Summary','Networks'][chap],'Results'],['影片','时间立方体','时间轴','同地点','两家对照','居家活动',['','结果','工作请求','总结','共在网络'][chap],'结果']);
  views.forEach((id,i)=>{$(id).textContent=tabs[i];active($(id),id===view);$(id).hidden=!allows(id)});
  $('cast').hidden=$('people').hidden=!track();$('trails').hidden=view!=='cube';$('homes').hidden=chap!==4||!track();$('homeLabel').textContent=choose('Home','家庭');
  $('requests').hidden=!eventMode();$('requestLine').title='';
  $('prevLabel').textContent=officeMode()?choose('Previous request','上个请求'):choose('Previous change','上个变化');$('nextLabel').textContent=officeMode()?choose('Next request','下个请求'):choose('Next change','下个变化');
  aria('prevRequest',$('prevLabel').textContent+' [');aria('nextRequest',$('nextLabel').textContent+' ]');
  let ids=names();people.forEach((el,i)=>{el.hidden=i>=ids.length;el.textContent=ids[i]||'';
    el.title=chap===2&&i<3?choose(work.roles[i],['团队主管','协调员','分析师'][i]):el.textContent});
  $('tip').hidden=true;$('activity').hidden=!(chap===1&&track());$('main').setAttribute('data-dinner',String(!$('activity').hidden||eventMode()));
  $('transport').hidden=stats();$('keyboard').hidden=stats();$('hint').hidden=track();
  $('hint').textContent=movie()?(playlist?choose('Chapter '+chap+' of 4  ·  Simulated diaries','第 '+chap+' / 4 章　·　模拟时间日记'):choose(dur[chap]+' seconds  ·  Simulated time diaries',dur[chap]+' 秒　·　模拟时间日记')):chap===1?(late()?choose('19:20–20:40  ·  Two homes','19:20–20:40　·　两个家庭'):choose('18:00–19:20  ·  One family','18:00–19:20　·　一个家庭')):chap===2?choose('09:00–12:00  ·  Three employees','09:00–12:00　·　三名职员'):chap===3?choose((view==='rooms'?'18:00':'17:00')+'–22:00  ·  Three evenings',(view==='rooms'?'18:00':'17:00')+'–22:00　·　三个人的夜晚'):choose('Two homes  ·  Two hours each','两个家庭　·　各两小时');
  $('caption').textContent={
   film:playlist?choose('Select a chapter below to jump to its opening.','点击下方章节刻度，跳转到该章开头。'):choose('Choose the time cube to follow one person through the day.','切换到时间立方体，追踪一个人的位置和活动。'),
   cube:choose('Drag to turn. Rewind for trails. Tap a name to follow one person.','拖动画面旋转，回拉时间轴留下残影。点选姓名单独追踪。'),
   timeline:choose('Drag across the timeline to seek. Select a name to isolate one person.','拖动图内时间轴定位，点选姓名单独追踪。'),
   pairs:'',duo:'',results:choose('An episode lasts while the primary task stays the same. A request can arrive without a task switch.','主任务不变，就记作一个连续片段。收到请求未必切换任务。'),rooms:choose('Follow the book, laptop and phone. The evening work bars count paid minutes only.','观察书本、电脑和手机的变化。晚间工作条只累计有偿劳动。'),
   compare:chap===1?choose('Longest stretch of reading per parent   ·   A  40 min   /   B  10 min','每位家长最长连续阅读　·　A 40 分钟　/　B 10 分钟'):chap===2?choose('Select an arrow to see how the recipient responded.','点击箭头查看收到请求的人是否切换任务。'):chap===3?choose('Each person logs eight hours across the full day. Work messages count once.','完整工作日里三人各工作八小时。工作消息所占时间只计入一次。'):choose('Links show time spent in the same area. A conversation may or may not have taken place.','连线表示两人在同一区域共处，无法据此判断两人是否交谈。')
  }[view];
  $('keyboard').textContent=choose('Space to play   ·   ←  → to step','空格播放　·　← → 前后移动');
  stage.setAttribute('aria-label',choose(['','A family at dinner','Requests at work','After work with Lin, Kai and Jo','Two families on a Sunday afternoon'][chap],['','一家人的晚餐','工作中的请求与任务切换','Lin、Kai 和 Jo 下班后的日记','两个家庭的星期日下午'][chap])+' · '+tabs[views.indexOf(view)]);
  stage.style.touchAction=view==='cube'||view==='timeline'||chap===2&&view==='compare'?'none':'pan-y';
  if(view==='cube')stage.setAttribute('data-cube','');else stage.removeAttribute('data-cube');
  stage.style.cursor=view==='results'?'default':view==='cube'?'':view==='timeline'||chap===2&&view==='compare'||chap===1&&!movie()?'crosshair':'pointer';
  $('guide').textContent=choose('Reading the diaries','如何阅读时间日记');
  $('detail').innerHTML=[
   choose('All four scenes use simulated diaries. Play all runs the four films in sequence. The film clock shows elapsed time. The interactive views use local diary time.','四个场景都使用模拟日记。全部连播会按顺序播放四章。影片时间轴显示播放时长，互动视图显示日记里的实际时刻。'),
   choose('Time runs into the depth of the cube. Drag to rotate. Rewind to see fading traces. Select a name to follow one person and select it again to restore everyone.','立方体的纵深表示时间。拖动画面调整视角，回拉时间轴查看渐隐残影。点选姓名单独追踪，再点一次恢复全员。'),
   chap===2?choose('Work episodes vary in length. Arrows point from the requester to the recipient. Use the request buttons to move between events. Each arrow records a request, which may or may not lead to a change of task.','工作片段的长度各不相同。箭头从提出请求的人指向收到请求的人。用上个请求和下个请求逐个查看。收到请求后，有人切换任务，有人继续手头的工作。'):choose('The animations reconstruct movement between entries. The diary intervals last '+[0,10,0,30,20][chap]+' minutes.','人物移动由相邻记录重建。本章日记每 '+[0,10,0,30,20][chap]+' 分钟记录一次。'),
   chap===1?choose('The first diary follows dinner from 18:00 to 19:20. Two homes compares two possible routines from 19:20 to 20:40. Look at how long each parent reads before switching tasks.','第一段跟随一家人从 18:00 到 19:20。两家对照展示 19:20 到 20:40 两种分工安排，观察每位家长能连续读多久。'):chap===2?choose('Lin leads the team, Kai coordinates the work and Jo is an analyst. Compare who can defer a request. The longest episode counts minutes on one primary task, including any exchange that leaves the task unchanged. These examples cannot establish an effect of rank.','Lin 是团队主管，Kai 负责协调，Jo 是分析师。比较三人推迟响应的机会。最长连续片段按主任务计算，期间可能收到请求而没有切换任务。仅凭这个例子无法证明差异由职位高低造成。'):chap===3?choose('All three employees log eight hours. Jo reports work messages as a secondary activity. The diary ends at 22:00 while Jo is still working.','三人都记录了八小时工作。Jo 在陪伴孩子时把工作消息记作次要活动。到 22:00 日记结束时，Jo 仍在工作。'):choose('Switch between A and B to see who shares each area. Network links add up shared minutes. Identifying who actually provided care requires activity reports.','切换家庭 A 和 B，比较同一时刻谁和谁在一起。共在网络按两人在同一区域的累计时长画线。判断谁提供了照料还需要活动记录。')
  ].map(x=>'<p>'+x+'</p>').join('');
  mark();switches();dirty=true
 }
 function help(open){if(open&&running)hold();$('help').hidden=!open;$('info').setAttribute('aria-expanded',String(open))}
 function hold(){running=false;syncAudio();switches()}
 function jump(x,trail=false){
   if(movie()){s=clamp(x,0,dur[chap]);m=minute()}
   else {
     let old=m;m=clamp(Math.round(x),minM(),maxM());
     if(trail&&view==='cube'&&ghost&&m<old){
       const now=performance.now(),n=Math.min(10,Math.max(1,Math.ceil((old-m)/(maxM()/55))));
       for(let i=0;i<n;i++)poses.push({m:old-(old-m)*i/n,t:now});
       poses=poses.slice(-10)
     }else if(!trail)poses=[];
     s=stats()?(chap===1?61:57):frame(m)
   }
   dirty=true
 }
 const build=(n,job)=>[null,initDinner,initOffice,initHome,initFamily][n](stage,job);
 function warm(n){
   if(!pre||pre.n!==n){
    if(pre)pre.cancelled=true;
    const job=pre={n,value:null,cancelled:false,onProgress(done,total){
      if(pre===job&&busy&&chap===n){
        $('load').textContent=choose('Loading ','正在载入')+$('s'+n+'label').textContent+' · '+Math.round(100*done/total)+'%';
      }
    }};
    job.promise=build(n,job).then(x=>job.value=x);
    job.promise.catch(()=>{if(pre===job)pre=null})
   }
   return pre
 }
 function resetPose(){focus=-1;home='A';ghost=true;poses=[];drag=null;yaw=chap===1?-.79:-.7;pitch=chap===1?.44:.48}
 function fail(err){
  running=false;busy=true;score.pause();switches();$('load').hidden=true;
  $('main').setAttribute('aria-busy','false');
  $('load-error').querySelector('span').textContent=choose('This scene could not load. Check your connection.','场景未能载入，请检查网络连接。');
  $('retry').textContent=choose('Try again','重试');
  $('load-error').hidden=false;console.error(err)
 }
 function updateURL(n){
   const hash=n?'#s'+n:'';
   if(location.hash!==hash)history.replaceState(null,'',location.pathname+location.search+hash);
 }
 function setChapter(n,all,t,run,writeHash=true){
  const token=++switchId;
  if(writeHash)updateURL(all?0:n);
  $('load-error').hidden=true;
  chap=n;view='film';playlist=all;resetPose();help(false);running=run;jump(t);describe();
  const finish=x=>{
    if(switchId!==token)return;
    engine=x;loaded=n;busy=false;m=clamp(minute(),minM(),maxM());if(pre&&pre.n===n)pre=null;
    last=performance.now();dirty=true;painted=-100;
    $('load').hidden=true;$('main').setAttribute('aria-busy','false');
    switches();syncAudio()
  };
  if(engine&&loaded===n){if(pre&&(!all||pre.n!==n+1)){pre.cancelled=true;pre=null}finish(engine);return Promise.resolve()}
  const job=warm(n);
  if(job.value){finish(job.value);return Promise.resolve()}
  busy=true;score.pause();engine=null;loaded=0;$('main').setAttribute('aria-busy','true');$('load').hidden=false;
  $('load').textContent=choose('Loading ','正在载入')+$('s'+n+'label').textContent+'…';
  return job.promise.then(finish).catch(e=>{if(token===switchId)fail(e)})
 }
 function selectChapter(n,write=true){
  if(chap===n&&!playlist&&movie()&&s<dur[n]&&loaded===n){if(!running)play();return Promise.resolve()}
  return setChapter(n,false,0,!reduced,write)
 }
 function setGlobal(v,run){
   let z=clamp(v,0,end),n=z<72?1:z<132?2:z<192?3:4;
   if(chap!==n||!playlist)return setChapter(n,true,z-offset[n],run);
   jump(z-offset[n]);running=run;last=performance.now();switches();syncAudio()
 }
 function seek(v){
  if(stats())return;
  hold();if(playlist)return setGlobal(v,false);
  jump(v,true)
 }
 function play(start=false){
   if(stats()){selectView(chap===1?'duo':'compare');start=true}
   if(!start&&running){hold();return}
   help(false);
   if(playlist&&(start||globalSec()>=end-.001))return setGlobal(0,true);
   if(start||s>=stop()-.001){jump(0);poses=[]}
   running=true;last=performance.now();dirty=true;switches();syncAudio()
 }
 function selectView(id){
   if((id===view&&!playlist)||!allows(id)||busy)return;
   const before=view,wasLate=late(),wasAll=playlist,old=s;
   if(pre){pre.cancelled=true;pre=null}
   hold();help(false);playlist=false;view=id;poses=[];drag=null;
   if(id==='film'){focus=-1;home='A';jump(wasAll?old:0);describe();if(!reduced&&!wasAll)play();return}
   if(!track())focus=-1;
   let position=m;
   if(chap===1){
    if(stats())position=80;
    else if(late())position=before==='film'&&old>=40&&old<56?P.second(old).m:15;
    else if(wasLate||before==='film'&&(old>36.95||m<2))position=view==='timeline'?80:60;
   }else if(id==='results'||id==='compare'&&chap!==2)position=maxM();
   else if(chap===2&&(before==='results'||before==='film'&&m<2||id==='compare'&&m>=180))position=requests.find(q=>q.mode==='desk'&&q.reply==='switch').t;
   else if(id==='rooms'&&m<60)position=60;
   else if(before==='film'&&m<2)position=chap===3?133:74;
   jump(position);describe()
 }
 views.forEach(id=>$(id).onclick=()=>selectView(id));
 for(let n of chapters)$('s'+n).onclick=()=>selectChapter(n);
 window.addEventListener('hashchange',()=>{
   cancelAutoplay();
   if(!cover.hidden)showCover();
   else setChapter(fromHash()||1,!fromHash(),0,!reduced,false);
 });
 $('retry').onclick=()=>setChapter(chap,playlist,s,true);
 $('playall').onclick=()=>playlist?play():setChapter(1,true,0,true);
 $('play').onclick=()=>play();$('replay').onclick=()=>play(true);
 $('lang').onclick=()=>{chinese=!chinese;describe()};
 $('audio').onclick=()=>{sound=!sound;$('audio-status').hidden=true;syncAudio();switches()};
 $('info').onclick=()=>help($('help').hidden);$('close').onclick=()=>help(false);
 $('trails').onclick=()=>{ghost=!ghost;poses=[];switches();dirty=true};
 for(let key of ['A','B'])$('home'+key).onclick=()=>{home=key;switches();dirty=true;poses=[]};
 people.forEach((el,i)=>el.onclick=()=>{focus=focus===i?-1:i;dirty=true;switches()});
 slider.oninput=()=>seek(+slider.value);
 const xy=e=>{let b=stage.getBoundingClientRect();return [(e.clientX-b.left)/b.width*1920,(e.clientY-b.top)/b.height*1080]};
 function pointer(e,select){
  let [x,y]=xy(e),z=NaN,k=-1,h=0,tip=$('tip');
  if(view==='cube'&&y>888)z=(x-116)/1688*80;
  if(view==='pairs'&&x>=990&&y>300&&y<871)z=(x-1014)*80/767;
  if(view==='timeline'&&y>201){z=(x-288)/1500*80;k=y>745?clamp(Math.round((y-805)/75),0,2):-1}
  if(view==='duo'&&y>741||stats()&&y>390&&y<670){h=x<960?1:2;z=(x-(h===1?219:1130))/701*80;k=y<(stats()?513:855)?0:1}
  if(!Number.isFinite(z)||z< -2||z>82){tip.hidden=true;return}
  z=clamp(Math.round(z),0,80);if(select&&!stats())seek(z);
  if(track()&&k<0&&focus>=0)k=focus;
  tip.textContent=wall(z)+(k>=0?'   '+names()[k]+' · '+desc(h,k,z):'');tip.hidden=false;
  tip.style.left=clamp(x/19.2,2,k>=0?(w<600?33:62):82)+'%';tip.style.top=clamp(y/10.8-10,1,89)+'%'
 }
 function graphBounds(){
   if(chap===1||movie()||stats())return null;
   if(view==='cube')return [121,1676,890,1040];
   if(view==='timeline')return chap===2?[303,1453,268,971]:[280,1500,210,1030];
   if(view==='rooms')return [121,1676,910,1040];
   if(view==='compare'&&chap===2)return [303,1453,302,876];
   if(view==='compare'&&chap===3)return [123,1674,890,1040];
   return null
 }
 function graphSeek(e,select,force=false){
   let bounds=graphBounds(),tip=$('tip');
   if(!bounds)return false;
   const [x,y]=xy(e),[left,width,top,bottom]=bounds;
   if(!force&&(y<top||y>bottom||x<left-12||x>left+width+12)){tip.hidden=true;return false}
   let val=clamp(Math.round(minM()+(x-left)/width*(maxM()-minM())),minM(),maxM()),label='';
   if(chap===2&&view==='compare'&&y<763){
     const nearby=requests.filter(q=>Math.abs(q.t-val)<=1&&q.t<=m+1e-6).sort((a,b)=>Math.abs(a.t-val)-Math.abs(b.t-val))[0];
     if(nearby&&!force){val=nearby.t;label=' · '+work.names[nearby.from]+' → '+work.names[nearby.to]}
   }
   if(select)seek(val);
   tip.textContent=wall(val)+label;tip.hidden=false;
   tip.style.left=clamp(x/19.2,2,label?(w<600?50:77):82)+'%';tip.style.top=clamp(y/10.8-10,1,89)+'%';
   return true
 }
 stage.addEventListener('pointerdown',e=>{
  if(e.button>0||busy)return;
  if(!$('help').hidden){help(false);return}
  if(view==='results')return;
  if(movie()){play();return}
  const graph=chap!==1&&graphSeek(e,true);
  if(chap!==1&&!graph&&view!=='cube'){play();return}
  hold();stage.setPointerCapture?.(e.pointerId);
  drag={x:e.clientX,y:e.clientY,yaw,pitch,graph,w:stage.getBoundingClientRect().width||1280,rotate:!graph&&view==='cube'&&(chap!==1||xy(e)[1]<=888)};
  if(!drag.rotate&&chap===1)pointer(e,true)
 });
 stage.addEventListener('pointermove',e=>{
  if(drag?.rotate){
   yaw=clamp(drag.yaw+(e.clientX-drag.x)*4/drag.w,-1.35,1.35);
   pitch=clamp(drag.pitch-(e.clientY-drag.y)*3/drag.w,-.3,1.1);dirty=true
  }else if(!movie()&&chap===1)pointer(e,!!drag);
  else if(!busy&&!movie()&&chap!==1)graphSeek(e,!!drag?.graph,!!drag?.graph)
 });
 for(let type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,()=>{drag=null;$('tip').hidden=true});
 stage.addEventListener('pointerleave',()=>{$('tip').hidden=true});
 document.addEventListener('keydown',e=>{
   if(!cover.hidden)return;
   if(e.key==='Escape'){help(false);return}
   if(e.altKey||e.ctrlKey||e.metaKey||!$('help').hidden||busy)return;
   if(eventMode()&&(e.key==='['||e.key===']')){e.preventDefault();requestMove(e.key==='['?-1:1);return}
   if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();play()}
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(elapsed()+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?10:1))}
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAutoplay();if(running)hold()}});
 window.addEventListener('pagehide',()=>{cancelAutoplay();hold()});
 function render(now){
  let recent=poses.map(p=>({m:p.m,alpha:clamp(1-(now-p.t)/1500,0,1)}));
  if(chap===1){
    const echoes=Array(81).fill(0);for(let p of recent)echoes[Math.round(p.m)]=p.alpha;
    const current=engine.render(s,movie()?{}:{manual:true,together:view==='pairs',side:view==='timeline',part:late()?1:0,summary:stats(),focus,ghost,yaw,pitch,recent:echoes});
    m=current.m;
    if(track()){
     let line=names().map((name,i)=>'<span><b style="color:'+['#ffa183','#91c6f1','#f3d16d'][i]+'">'+name+'</b>'+(current.moving?choose('Changeover','场景切换'):desc(0,i,m))+'</span>').join('');
     if($('activity').innerHTML!==line)$('activity').innerHTML=line
    }
    if(view==='pairs')$('caption').textContent=current.links===3?choose('Three people at the table','三人都在餐桌旁'):current.links===0?choose('Three different settings','三人在不同位置'):choose('One pair in the same setting','两人在同一位置');
    if(view==='duo')$('caption').textContent=current.moving?choose('Parents change places','家长交接'):choose('Reading','正在读书')+'   ·   A   '+names()[D.entry(1,0,m+.000001).key==='read'?0:1]+'      /      B   '+names()[D.entry(2,0,m+.000001).key==='read'?0:1];
  }else {
   engine.render(s,{chap,view,focus,home,yaw,pitch,ghost,recent});
   if(officeMode())requestText();else if(view==='rooms')roomText()
  }
  const v=elapsed(),clock=movie()?fmt(v):wall(m);
  slider.value=String(movie()?v:Math.floor(m+.00001));slider.setAttribute('aria-valuetext',clock);
  $('stamp').textContent=clock;$('fill').style.width=100*(v-minM())/(Number(slider.max)-minM())+'%';
 }
 function tick(now){
   const dt=clamp((now-last)/1000,0,end);last=now;
   if(!busy&&running){
    if(playlist&&chap<4&&s>dur[chap]-8&&pre?.n!==chap+1)warm(chap+1);
    if(playlist&&chap<4&&s+dt>=stop()){
      setGlobal(globalSec()+dt,true)
    }else{
      s=Math.min(stop(),s+dt);m=clamp(minute(),minM(),maxM());
      if(s>=stop())hold();else if(sound&&score.readyState>=2&&Math.abs(score.currentTime-globalSec())>.45)syncAudio();
      dirty=true
    }
   }
   if(poses.length){poses=poses.filter(({t})=>now-t<1500);dirty=true}
   if(!busy&&engine&&dirty&&(!running||now-painted>=31)){painted=now;dirty=false;render(now)}
   animationFrame=requestAnimationFrame(tick)
 }
 // Keep the cover interactive during loading. A rejected automatic play leaves
 // the clock at zero and never replaces the visitor's preference with mute.
 function cancelAutoplay(){
   if(!tryAutoplay)return;
   tryAutoplay=false;
   score.pause();
 }
 function showCover(){
   cancelAnimationFrame(animationFrame);
   const n=fromHash();
   const selected=choices[(n||3)-1];
   $('essay-label').hidden=!!n;
   $('chapter-label').hidden=!n;
   if(n){
     const name=selected.querySelector(choose('.label .en','.label .zh')).textContent;
     $('chapter-label').textContent='0'+n+' · '+name;
   }
   $('art').src=selected.dataset.image;
   $('duration').textContent=n?selected.querySelector('small').textContent:'4:12';
   $('whole').hidden=!n;
   choices.forEach(button=>{
     if(+button.dataset.chapter===n)button.setAttribute('aria-current','true');
     else button.removeAttribute('aria-current');
   });
   active($('english'),!chinese);active($('chinese'),chinese);
   document.documentElement.lang=choose('en','zh-Hans');
   $('main').hidden=true;cover.hidden=false;
 }
 function showPlayer(){
   cover.hidden=true;$('main').hidden=false;
   $('audio-status').hidden=true;
   window.scrollTo(0,0);
   stage.focus({preventScroll:true});
   animationFrame=requestAnimationFrame(tick);
 }
 function start(n,audible){
   cancelAutoplay();
   sound=audible;
   showPlayer();
   setChapter(n||1,!n,0,true);
   if(sound&&busy){
     // Unlock this same audio element inside the click on browsers that require
     // a user gesture. Only start the score for real once the scene is ready.
     score.play().catch(()=>{});
     score.pause();
   }
 }
 $('start').onclick=()=>start(fromHash(),true);
 $('muted').onclick=()=>start(fromHash(),false);
 $('whole').onclick=()=>start(0,sound);
 choices.forEach(button=>button.onclick=()=>start(+button.dataset.chapter,sound));
 for(const language of ['english','chinese']){
   $(language).onclick=()=>{cancelAutoplay();chinese=language==='chinese';showCover()};
 }
 $('overview').onclick=()=>{
   hold();help(false);updateURL(0);showCover();
   window.scrollTo(0,0);$(sound?'start':'muted').focus({preventScroll:true});
 };
 let animationFrame;
 showCover();
 if(tryAutoplay){
   await setChapter(chap,playlist,0,false,false);
   if(tryAutoplay&&engine&&!document.hidden){
     try {
       score.currentTime=globalSec();
       await score.play();
       if(tryAutoplay){
         tryAutoplay=false;
         showPlayer();
         play();
       }
     } catch {cancelAutoplay()}
   }
 }
 return {seek,selectView,selectChapter,play,tick,state:()=>({chap,view,s,m,running,focus,home,ghost,yaw,pitch,recent:poses.length,chinese,playlist,busy,loaded,elapsed:elapsed()})}
})().catch(error=>{
 document.getElementById('summary').textContent='The diaries could not load. Please refresh the page or try another browser.';
 console.error(error);
});
