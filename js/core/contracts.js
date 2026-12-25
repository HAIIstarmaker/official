/* 通告合約：單次表現、帳務、危機。只操作程式建立的通告；不改成員技能公式。 */
(function(){
  'use strict';
  const SM=window.SM,U=SM.util;
  const grades=['D','C','B','A','S'],ratios={S:1,A:.9,B:.8,C:.5,D:0};
  const valid=(x,lo,hi)=>Number.isInteger(x)&&x>=lo&&x<=hi;
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const avg=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
  const fail=error=>({ok:false,status:'invalid',error,applied:[],rejected:[],warnings:[]});
  const W=()=>SM.World;
  const get=(w,id)=>Object.hasOwn(w.通告紀錄||{},id)?w.通告紀錄[id]:null;
  const table={
    綜藝:[['綜藝'],['魅力','表演']],代言:[['魅力'],['表演']],商演:[['歌唱','表演'],['魅力']],
    音樂:[['歌唱'],[]],電視劇:[['表演'],['魅力']],電影:[['表演'],['魅力']],戲劇:[['表演'],['魅力']],
    音樂劇:[['歌唱','表演'],['舞蹈','魅力']]
  };
  const partnerKey=offer=>{const key=String(offer.partnerId||('partner:'+(offer.programId?'program:'+offer.programId:offer.partner||offer.n||'未知合作方'))).slice(0,180);return ['__proto__','constructor','prototype'].includes(key)?'partner:'+key:key;};
  const relations=w=>w.合作方關係||={};
  function relation(w,key,create=false){
    const t=create?relations(w):w.合作方關係;
    return t&&Object.hasOwn(t,key)?t[key]:create?(Object.defineProperty(t,key,{value:{favor:50,blacklist:{},discount:{}},enumerable:true,writable:true,configurable:true}),t[key]):{favor:50,blacklist:{},discount:{}};
  }
  function metadata(st,w,offer,members){
    const partnerId=partnerKey(offer),r=relation(w,partnerId),required=(Array.isArray(offer.requiredMembers)?offer.requiredMembers:[]).filter(n=>members.includes(n));
    const leader=members.find(n=>required.includes(n)&&st.成員[n]?.定位?.some(p=>/隊長|C位|中心/i.test(p)))||members.find(n=>st.成員[n]?.定位?.some(p=>/隊長|C位|中心/i.test(p)))||null;
    const discounted=members.some(n=>Object.hasOwn(r.discount||{},n)&&r.discount[n]);
    return {partnerId,contract:{originalPay:offer.pay,pay:discounted?Math.round(offer.pay*.8):offer.pay,originalMembers:[...members],required:[...new Set(required)],leader,announced:offer.announced===true,private:offer.private===true,strict:offer.strict===true,discounted,cap:'S',late:{}}};
  }
  function accepted(w,gig){
    const r=relation(w,gig.partnerId,true);
    if(gig.contract.discounted)for(const n of gig.members)delete r.discount[n];
  }
  function blocked(st,w,member,key,gigId){
    const d=W().dateOf(st),until=relation(w,key).blacklist?.[member];
    return !!(d&&until&&until.year===d.year&&d.day<until.day&&(!gigId||until.exceptGig!==gigId));
  }
  function mark(w,gig,fields){
    Object.assign(gig,fields);const offer=w.通告.find(x=>x.id===gig.id);if(offer)Object.assign(offer,U.clone(fields));
  }
  function book(st,w,delta,reason,applied){
    const before=st.公司.資金;st.公司.資金+=delta;w.本月收入+=delta;
    if(delta)applied.push({path:'公司.資金',before,after:st.公司.資金,delta,reason});
  }
  function favor(w,gig,delta){const r=relation(w,gig.partnerId,true);r.favor=clamp(r.favor+delta,0,100);}
  function gradeOf(x){return x>=10?'S':x>=8?'A':x>=6?'B':x>=4?'C':'D';}
  function matchesFit(member,gig){
    return !!gig.fit && Array.isArray(member?.定位) && member.定位.includes(gig.fit);
  }
  function score(gig,activity,assessment,members={}){
    const c=gig.contract,rule=table[gig.type];if(!c||!rule)return fail('缺少已確認合約或評分分類');
    const rows=assessment.members||[],details=[];
    for(const n of activity.members){
      const row=rows.find(r=>r.member===n),scores=row?.contractScores||row?.scores||{};
      const [core0,other0]=rule,core=gig.type==='商演'&&activity.type==='舞台演出'?['歌唱','舞蹈']:core0,other=gig.type==='商演'&&activity.type==='舞台演出'?['表演','魅力']:other0,ks=Object.keys(scores);
      if(ks.some(k=>![...core,...other].includes(k)||!valid(scores[k],1,10)))return fail(n+'：合約評分欄位無效');
      const cs=core.filter(k=>valid(scores[k],1,10)).map(k=>scores[k]);
      if(!cs.length&&gig.type==='音樂'&&valid(assessment.awardEvidence?.singingScore,1,10))cs.push(assessment.awardEvidence.singingScore);
      if(!cs.length)return fail(n+'：需要本次核心能力評分');
      const os=other.filter(k=>valid(scores[k],1,10)).map(k=>scores[k]);
      const adj=row?.contractAdjust??0;
      if(![-1,0,1].includes(adj)||(adj!==0&&!String(row.contractReason||'').trim()))return fail(n+'：微調必須為 -1、0、1 且說明原因');
      const fitBonus=matchesFit(members[n],gig)?0.3:0;
      const base=os.length?avg(cs)*.7+avg(os)*.3:avg(cs);
      details.push({member:n,fitBonus,score:clamp(base+adj+fitBonus,1,10),adjust:adj,reason:String(row?.contractReason||'').slice(0,160)});
    }
    const short=details.length>1&&details.some(x=>x.score<3)?1:0;
    const boost=details.length>1&&details.some(x=>x.member===c.leader&&x.score>=9)?1:0;
    const raw=clamp(avg(details.map(x=>x.score))-short+boost,1,10);
    const late=Object.values(c.late||{}),cap=late.length?Math.min(grades.indexOf(c.cap),2):grades.indexOf(c.cap);
    const grade=grades[Math.min(grades.indexOf(gradeOf(Math.round(raw))),cap)];
    const bonus=grade==='S'?(assessment.contractBonus??10):0;
    if(grade==='S'&&!valid(bonus,10,20))return fail('S 級額外獎金須為10～20%');
    return {ok:true,details,raw,score:Math.round(raw),grade,bonus,lateRate:late.length?Math.max(...late.map(x=>x.rate)):0};
  }
  function pay(st,w,gig,activity,assessment){
    if(gig.payment?.tailPaid||gig.payment?.closed)return fail('合約已結算');
    if(!gig.contract||gig.payment?.depositPaid!==true||!Number.isSafeInteger(gig.payment.deposit))return fail('舊合約缺少已確認的付款紀錄');
    const result=score(gig,activity,assessment,st.成員);if(!result.ok)return result;
    const p=gig.payment,c=gig.contract,applied=[];
    if(gig.spot){ // 臨時工作：照劇情談好的金額，不打折；說好之後才付的記成待收款
      const d=W().dateOf(st),tail=gig.received??gig.pay,later=gig.pay-tail;
      book(st,w,tail,'臨時工作酬勞',applied);
      if(later>0)(w.待收款||=[]).push({id:gig.id,n:gig.n,amount:later,year:d.year,day:d.day+(gig.dueDays||30)});
      favor(w,gig,{S:12,A:6,B:2,C:-4,D:-10}[result.grade]);
      const payment={...p,tailPaid:true,closed:true,tail,bonus:0,total:tail,later,dueDays:gig.dueDays,spot:true};
      mark(w,gig,{payment,tailStatus:later?'pending':'paid',completion:result});
      w.本月事件.push('「'+gig.n+'」完成 '+result.grade+' 級'+(gig.pay?'，收到 $'+tail+(later?'，還有 $'+later+' 之後付':''):'，沒有酬勞')+'。');
      return {ok:true,applied,result,payment};
    }
    const due=Math.round((c.pay-p.deposit)*ratios[result.grade]);
    const tail=due-Math.round(due*result.lateRate/100),bonus=Math.round(c.originalPay*result.bonus/100);
    book(st,w,tail+bonus,'通告尾款及獎金',applied);
    const ranges={S:[10,15,12],A:[5,8,6],B:[1,3,2],C:[-5,-3,-4],D:[-12,-8,-10]};const [lo,hi,def]=ranges[result.grade];favor(w,gig,bounded(assessment.contractFavor,lo,hi,def));
    const payment={...p,tailPaid:true,closed:true,tail,bonus,total:p.deposit+tail+bonus-(p.penalty||0)};
    mark(w,gig,{payment,tailStatus:'paid',completion:result});
    w.本月事件.push('「'+gig.n+'」完成 '+result.grade+' 級，尾款 $'+tail+'、獎金 $'+bonus+'。');
    return {ok:true,applied,result,payment};
  }
  function overdue(st,w,skipDay=false){
    const d=W().dateOf(st);if(!d)return [];
    const slot=W().SLOTS.indexOf(st.世界.時段);
    return Object.values(w.通告紀錄||{}).filter(g=>g.contract&&g.status==='accepted'&&g.year===d.year&&(g.day<d.day||g.day===d.day&&(skipDay||W().SLOTS.indexOf(g.slot)<=slot)));
  }
  // 出席事實取自遊戲時鐘與正式活動紀錄，不由 AI 重複判斷。
  function attendance(st,w,gig){
    if(!gig?.contract)return null;
    if(gig.attendance)return gig.attendance;
    const d=W().dateOf(st),a=w.活動紀錄?.[gig.activityId];
    if(d&&gig.status==='accepted'&&a?.status==='planned'&&(gig.year<d.year||gig.year===d.year&&gig.day<d.day))
      return {type:'缺席',status:'pending',year:gig.year,day:gig.day,slot:gig.slot,members:[...a.members]};
    return null;
  }
  function markMissed(st,w,includeToday=false){
    const d=W().dateOf(st);if(!d)return [];
    const marked=[];
    for(const gig of Object.values(w.通告紀錄||{})){
      const a=w.活動紀錄?.[gig.activityId];
      if(!gig.contract||gig.attendance||gig.status!=='accepted'||a?.status!=='planned'||!(gig.year<d.year||gig.year===d.year&&(gig.day<d.day||includeToday&&gig.day===d.day)))continue;
      mark(w,gig,{attendance:{type:'缺席',status:'pending',year:gig.year,day:gig.day,slot:gig.slot,members:[...a.members]}});
      delete st.世界.通告行程?.[gig.id];marked.push(gig.id);
    }
    return marked;
  }
  function pendingCrises(st,w){return Object.values(w.通告紀錄||{}).filter(g=>attendance(st,w,g)?.status==='pending');}
  // 遲到從活動完成當日起算，缺席從隔日被確認起算；第三個可處理日結束即結算。
  const crisisDeadline=f=>f&&Number.isInteger(f.day)?f.day+(f.type==='缺席'?3:2):null;
  function crisisDaysLeft(st,w,gig){
    const d=W().dateOf(st),f=attendance(st,w,gig),deadline=crisisDeadline(f);
    return d&&f?.status==='pending'&&deadline!=null&&f.year===d.year?Math.max(0,deadline-d.day+1):0;
  }
  // 僅使用既有 no-action 判定；完整狀態一次提交，事件 ID 防止重複扣款。
  function settleExpired(st,w,{closing=false,final=false}={}){
    const d=W().dateOf(st);if(!d||st.世界.已結束)return {ok:true,events:[]};
    const pending=pendingCrises(st,w);if(!pending.length)return {ok:true,events:[]};
    let ss=st,ww=w;const events=[];
    for(const g of pending){
      const f=attendance(ss,ww,g),limit=crisisDeadline(f);
      if(!final&&!(f.year<d.year||f.year===d.year&&limit!=null&&(closing?d.day>=limit:d.day>limit)))continue;
      const req={gigId:g.id,type:f.type,members:f.members,action:'none',cause:'player'};
      const r=resolve(ss,ww,req,{...confirmedAssessment(ss,ww,req),automatic:true,evidence:final?'年度結束，自動不處理結算':'三天內未處理，自動結算'});
      if(!r.ok)return {ok:false,error:r.error,events:[]};
      ss=r.state;ww=r.world;events.push(r.event);
    }
    if(events.length){Object.assign(st,ss);Object.assign(w,ww);}
    return {ok:true,events};
  }
  function controls(st,w,gig){
    const a=w.活動紀錄?.[gig?.activityId],d=W().dateOf(st),fact=attendance(st,w,gig);
    if(fact)return {status:fact.status==='running'?'進行中':fact.type,execute:false,cancel:false,crisis:fact.status==='pending'&&crisisDaysLeft(st,w,gig)>0};
    if(a?.status==='settled')return {status:'已完成',execute:false,cancel:false,crisis:false};
    if(a?.status==='cancelled')return {status:'已取消',execute:false,cancel:false,crisis:false};
    if(a?.status==='running')return {status:'進行中',execute:false,cancel:false,crisis:false};
    const valid=!!(d&&gig?.contract&&gig.status==='accepted'&&a?.status==='planned'&&!a.dateNeedsReview&&gig.year===d.year);
    return {status:null,execute:valid&&gig.day===d.day,cancel:valid&&gig.day>d.day,crisis:false};
  }
  const bounded=(x,lo,hi,def)=>valid(x,lo,hi)?x:def;
  function resolve(st0,w0,req,assessment){
    const st=U.clone(st0),w=U.clone(w0),gig=get(w,req.gigId),d=W().dateOf(st);
    const a=gig&&w.活動紀錄?.[gig.activityId],c=gig?.contract,p=gig?.payment;
    const fact=attendance(st,w,gig),scheduled=!!fact&&fact.status==='pending'&&fact.type===req.type;
    const lateCompleted=scheduled&&req.type==='遲到'&&gig?.status==='completed'&&a?.status==='settled'&&p?.tailPaid===true;
    if(st.世界.已結束||!d||!gig||!c||!a||!p||(!lateCompleted&&(p.closed||gig.status!=='accepted'||a.status!=='planned'))||(!scheduled&&gig.year!==d.year)||fact&&!scheduled)return fail('沒有可處理的已接取合約');
    const members=req.members;if(!Array.isArray(members)||!members.length||new Set(members).size!==members.length||members.some(n=>!a.members.includes(n)))return fail('事件成員與通告不符');
    if(!['取消','遲到','缺席'].includes(req.type))return fail('未知危機');
    const type=req.type,days=gig.day-d.day,slot=W().SLOTS.indexOf(st.世界.時段),target=W().SLOTS.indexOf(gig.slot);
    if(scheduled&&!assessment.automatic&&crisisDaysLeft(st,w,gig)<=0)return fail('危機處理期限已過');
    if(scheduled&&(members.length!==fact.members.length||members.some(n=>!fact.members.includes(n))))return fail('已結束通告的事件必須處理全部受影響成員');
    if(type==='缺席'&&!scheduled&&(days<0||days===0&&slot>target)&&members.length!==a.members.length)return fail('通告已過期，剩餘全部未結算成員須一併處理');
    if(type==='取消'&&days<=0)return fail('僅能在通告當天之前取消');
    if(type==='遲到'&&!scheduled&&(days!==0||slot!==target||assessment.arrival!=='lateWithinSlot'))return fail('遲到須在原通告時段內抵達');
    if(type==='缺席'&&!scheduled&&(days>0||days===0&&slot<target||assessment.arrival!=='missedSlot'))return fail('尚無整個時段缺席的確認事實');
    const id='contract:'+gig.id+':'+type+':'+JSON.stringify(members.slice().sort());
    if(Object.hasOwn(w.事件紀錄||{},id))return fail('事件已處理');
    const manager=st.經紀人,action=assessment.action||'none',choices={apology:['公關','口才'],schedule:['企劃','談判'],compensate:['談判','魅力'],evidence:['公關','口才'],negotiate:['談判','口才'],none:[]};
    if(!Object.hasOwn(choices,action))return fail('無效的危機處理方式');
    const ability=k=>Number(manager.經紀能力?.[k]??manager.個人條件?.[k]??0);
    const difficulty=type==='缺席'?35:type==='取消'?(days>=3?5:days>=1?15:25):20;
    const [main,aux]=choices[action],mod=bounded(assessment.modifier,-20,20,0);
    const chance=action==='none'?0:clamp(Math.round(.7*ability(main)+.3*ability(aux)+mod-difficulty),5,95);
    const roll=Math.random()*100,passed=roll<chance;
    const force=type==='取消'&&req.cause==='force'&&assessment.confirmedForce===true&&typeof assessment.evidence==='string'&&assessment.evidence.trim().length>0;
    if(type==='取消'&&req.cause==='force'&&!force)return fail('不可抗力未確認，不可免罰');
    const partner=type==='取消'&&req.cause==='partner'&&assessment.confirmedPartner===true&&typeof assessment.evidence==='string'&&assessment.evidence.trim().length>0;
    if(type==='取消'&&req.cause==='partner'&&!partner)return fail('合作方取消未確認');
    const partial=members.length<a.members.length;
    let core=c.required.some(n=>members.includes(n));
    const replacement=partial&&core&&assessment.replacement===true;
    const stop=type!=='遲到'&&(!partial||(core&&!replacement)||partner);
    if(partner&&partial)return fail('合作方取消須選全體出席成員');
    const applied=[],r=relation(w,gig.partnerId,true),beforeFavor=r.favor;
    let refund=0,penalty=0,rate=0,loss=0,newsChance=0,blackChance=0;
    if(type==='取消'||type==='缺席'){
      if(stop)refund=partner?0:p.deposit;
      else{
        const remain=a.members.filter(n=>!members.includes(n));
        const adjusted=Math.min(c.pay,replacement?Math.round(c.originalPay*.5*(c.discounted?.8:1)):Math.round(c.originalPay*remain.length/c.originalMembers.length*(c.discounted?.8:1)));
        const targetDeposit=Math.round(adjusted*.3);
        refund=Math.max(0,p.deposit-targetDeposit);c.pay=adjusted;c.cap=grades[Math.min(grades.indexOf(c.cap),type==='缺席'?2:3)];
        a.members=remain;gig.members=remain;gig.member=remain[0];for(const n of members)delete c.late[n];
        const sch=st.世界.通告行程?.[gig.id];if(sch){sch.members=remain;sch.member=remain[0];}
      }
      if(!partner&&!force){
        const percent=type==='缺席'?bounded(assessment.penaltyRate,20,30,25):days>=3?0:days>=1?10:bounded(assessment.penaltyRate,20,30,25);
        penalty=Math.round(c.originalPay*(stop?1:members.length/c.originalMembers.length)*percent/100);
        if(passed&&['negotiate','compensate','schedule'].includes(action))penalty=0;
      }
      if(!partner){loss=type==='缺席'?bounded(assessment.loss,3,5,4):c.announced&&!(force&&assessment.apology===true)?bounded(assessment.loss,1,3,2):0;favor(w,gig,force?-1:type==='缺席'?-15:-5);}
      if(refund||penalty)book(st,w,-refund-penalty,'通告退款及違約金',applied);
      p.deposit-=refund;p.refunded=(p.refunded||0)+refund;p.penalty=(p.penalty||0)+penalty;
      if(stop){
        a.status='cancelled';delete st.世界.通告行程?.[gig.id];
        mark(w,gig,{status:'cancelled',refundStatus:'settled',tailStatus:'closed',payment:{...p,closed:true,tail:0,total:p.deposit-p.penalty}});
      }else mark(w,gig,{contract:c,members:a.members,member:a.members[0],payment:p,invitedMembers:a.members});
    }else{
      if(!lateCompleted&&members.some(n=>Object.hasOwn(c.late,n)))return fail('同一成員的遲到已處理');
      rate=bounded(assessment.lateRate,10,20,15);if(passed&&action==='schedule')rate=0;
      for(const n of members)c.late[n]={rate,id};favor(w,gig,-5);
      if(lateCompleted){
        const due=Math.round((c.pay-p.deposit)*ratios[gig.completion.grade]),tail=due-Math.round(due*rate/100),delta=tail-p.tail;
        book(st,w,delta,'遲到危機尾款差額',applied);
        const payment={...p,tail,total:p.deposit+tail+(p.bonus||0)-(p.penalty||0)};
        const completion={...gig.completion,lateRate:rate};
        a.contractCompletion=completion;mark(w,gig,{contract:c,payment,completion});
      }else mark(w,gig,{contract:c});
    }
    if(loss)for(const n of members){const m=st.成員[n],before=m.人氣;m.人氣=Math.max(0,before-loss);applied.push({path:'成員.'+n+'.人氣',before,after:m.人氣,delta:m.人氣-before,reason:type});}
    if(type==='遲到'||type==='缺席'){
      newsChance=clamp((type==='遲到'?20:60)+(['S','A'].includes(gig.g)?20:0)-(c.private?15:0),0,100);
      if(passed&&['apology','evidence'].includes(action))newsChance=0;
      const f=beforeFavor>=80?-20:beforeFavor>=60?-10:beforeFavor>=40?0:beforeFavor>=20?10:20;
      blackChance=type==='遲到'?(c.strict?clamp(5+f,0,5):0):clamp((['S','A'].includes(gig.g)?60:40)+f,0,100);
    }
    const newsRoll=Math.random()*100,blackRoll=Math.random()*100,news=newsRoll<newsChance,black=blackRoll<blackChance;
    const duration=type==='缺席'&&['S','A'].includes(gig.g)?60:30;
    if(black)for(const n of members){
      if(passed&&['compensate','negotiate'].includes(action))r.discount[n]=true;
      else r.blacklist[n]={year:d.year,day:d.day+duration,exceptGig:gig.id};
    }
    const event={id,type,member:members[0],members,activityId:a.id,gigId:gig.id,name:gig.n,originalMembers:[...c.originalMembers],partnerId:gig.partnerId,day:d.day,year:d.year,status:'settled',automatic:assessment.automatic===true,refund,penalty,loss,rate,newsChance,newsRoll,news,blackChance,blackRoll,black,duration,action,chance,roll,passed,force,partner,remaining:stop||lateCompleted?[]:a.members,closed:stop||lateCompleted,favorBefore:beforeFavor,favorAfter:r.favor,cap:stop?null:type==='遲到'?'B':c.cap,blacklisted:members.filter(n=>blocked(st,w,n,gig.partnerId)),discounted:members.filter(n=>r.discount[n]),reason:String(assessment.evidence||'').slice(0,300),changes:U.clone(applied),fundsBefore:st0.公司.資金,fundsAfter:st.公司.資金,payment:U.clone(get(w,gig.id).payment)};
    if(scheduled)mark(w,gig,{attendance:{...fact,status:'settled',eventId:id}});
    (w.事件紀錄||={})[id]=event;
    w.本月事件.push('「'+gig.n+'」'+type+(assessment.automatic?'（逾期／期末自動結算，未處理）':'')+'：退款 $'+refund+'、違約金 $'+penalty+(news?'；負面新聞':'')+(black?'；合作方處分':''));
    if(stop&&gig.episodeId){const ep=w.綜藝檔案?.[gig.programId]?.episodes?.find(e=>e.id===gig.episodeId);if(ep)ep.status='cancelled';}
    return {ok:true,status:'ok',state:st,world:w,event,applied,rejected:[],warnings:[]};
  }
  function appeal(st0,w0,key,member,action){
    const st=U.clone(st0),w=U.clone(w0),d=W().dateOf(st),r=relation(w,key);
    if(st.世界.已結束||!blocked(st,w,member,key)||!['apology','compensate','negotiate'].includes(action))return fail('沒有可解除的封殺');
    const id='appeal:'+key+':'+member+':'+r.blacklist[member].day;
    if(Object.hasOwn(w.事件紀錄||{},id))return fail('本次封殺已提出解除申請');
    const m=st.經紀人,pr=m.經紀能力?.公關||0,ne=m.經紀能力?.談判||0,sp=m.個人條件?.口才||0;
    const chance=clamp(Math.round((action==='apology'?pr:ne)*.7+sp*.3-25),5,95),roll=Math.random()*100,passed=roll<chance;
    if(passed){delete r.blacklist[member];r.discount[member]=true;}
    (w.事件紀錄||={})[id]={id,type:'解除封殺',member,partnerId:key,year:d.year,day:d.day,chance,roll,passed,status:'settled'};
    return {ok:true,status:'ok',state:st,world:w,event:w.事件紀錄[id],applied:[],warnings:[],rejected:[]};
  }
  // 僅玩家已確認的我方取消可在模型沒有輸出時使用既有核心預設值。
  // 不推定不可抗力、合作方責任、替代成員獲准或自訂應對含義。
  function cancellationFallback(req,gig,activity){
    if(req?.type!=='取消'||req.cause!=='player'||!['apology','schedule','compensate','evidence','negotiate','none'].includes(req.action)||!Array.isArray(req.members)||!activity?.members?.length)return null;
    if(req.members.length<activity.members.length && (gig?.contract?.required||[]).some(n=>req.members.includes(n)))return null;
    return {confirmed:true,action:req.action,modifier:0,replacement:false,apology:false,evidence:''};
  }
  function confirmedAssessment(st,w,req){
    const gig=get(w,req.gigId),fact=attendance(st,w,gig);
    if(req.action==='custom'||!['apology','schedule','compensate','evidence','negotiate','none'].includes(req.action))return null;
    if(fact?.status==='pending'&&fact.type===req.type)return {confirmed:true,arrival:req.type==='遲到'?'lateWithinSlot':'missedSlot',action:req.action,modifier:0,apology:false,evidence:''};
    if(req.type==='取消'&&req.cause==='player')return cancellationFallback(req,gig,w.活動紀錄?.[gig?.activityId]);
    return null;
  }
  function publicResult(e){const {chance,roll,newsChance,newsRoll,blackChance,blackRoll,...visible}=e;return visible;}
  SM.Contracts={matchesFit,metadata,accepted,partnerKey,blocked,relation,score,pay,overdue,resolve,appeal,table,publicResult,cancellationFallback,attendance,markMissed,pendingCrises,controls,confirmedAssessment,crisisDeadline,crisisDaysLeft,settleExpired};
})();