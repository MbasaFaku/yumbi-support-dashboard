'use strict';
const $=id=>document.getElementById(id);
const number=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
const asText=new Intl.NumberFormat('en-ZA',{maximumFractionDigits:1});
const tz='Africa/Johannesburg';
const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:tz});
const stamp=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',timeZone:tz});
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(Date.now());
const day=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const localDay=t=>new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(t);
const nice=d=>dateFormat.format(new Date(d+'T00:00:00Z'));
const ratio=(x,y)=>x!==null&&y>0?100*x/y:null;
const days=(source,range)=>Object.entries(source??{}).filter(([date])=>date>=range.from&&date<=range.to).map(([,value])=>value);
const total=(rows,key)=>{const vals=rows.map(row=>number(row?.[key])).filter(x=>x!==null);return vals.length?vals.reduce((a,b)=>a+b,0):null};
const names={today:'today',yesterday:'yesterday',last7:'last 7 days',last30:'last 30 days',month:'this month',custom:'custom range'};
const defaults={answerGood:90,answerWatch:80,abandonGood:5,abandonWatch:10,csatGood:85,csatWatch:75};
const prefsKey='yumbi-support-thresholds-v2';
const validThresholds=v=>Object.keys(defaults).every(k=>number(v?.[k])!==null&&v[k]<=100)&&v.answerGood>=v.answerWatch&&v.abandonGood<=v.abandonWatch&&v.csatGood>=v.csatWatch;
let th=defaults, snapshot, mirror=false, failure=false, busy=false, range;
try{const saved=JSON.parse(localStorage.getItem(prefsKey));if(validThresholds(saved))th=saved}catch{}
function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
function preset(key,t){const from={today:t,yesterday:day(t,-1),last7:day(t,-6),last30:day(t,-29),month:t.slice(0,8)+'01'}[key];return {key,from,to:key==='yesterday'?from:t}}
function setPreset(key){range=preset(key,today())}
function status(metric,value){if(value===null)return '';const lower=metric==='abandon';return (lower?value<=th[metric+'Good']:value>=th[metric+'Good'])?'good':(lower?value<=th[metric+'Watch']:value>=th[metric+'Watch'])?'watch':'poor'}
function tile(label,value,unit='',color='',now=false){
 const box=node('div','tile');if(now)box.append(node('span','badge','now'));
 const d=node('div','value '+(value===null?'missing':color),value===null?'—':asText.format(value));
 if(value!==null&&unit)d.append(node('small','',unit));box.append(node('div','label',label),d);return box;
}
function rate(label,p,metric){
 const box=node('div',status(metric,p)),row=node('div','rate-label'),bar=node('meter');
 bar.min=0;bar.max=100;bar.value=Math.min(100,p);bar.setAttribute('aria-label',label);
 row.append(node('span','',label),node('strong','',p.toFixed(1)+'%'));box.append(row,bar);return box;
}
function panel(title,tag,cls,tiles,required,rates=[]){
 const n=node('section','panel '+cls),head=node('div','panel-head'),body=node('div','panel-body'),grid=node('div','tiles');
 const count=required.filter(x=>x!==null).length,tone=!count?'poor':count<required.length?'watch':'good';
 const connection=node('span','connection');connection.append(node('i','dot '+tone),document.createTextNode(!count?'Unavailable':count<required.length?'Partial':'Connected'));
 head.append(node('h2','',title),node('span','tag',tag),connection);grid.append(...tiles);body.append(grid);
 if(rates.length){const r=node('div','rates');r.append(...rates);body.append(r)}n.append(head,body);return n;
}
function render(){
 const {key,from,to}=range;
 $('period-label').textContent=names[key];$('dates').textContent=nice(from)+(from===to?'':' – '+nice(to));
 const eu=days(snapshot?.euphoria?.daily,range), chats=days(snapshot?.daily,range).map(x=>x?.chat);
 const [calls,answered,abandoned]=['received','answered','abandoned'].map(k=>total(eu,k));
 const [chat,bot,agent]=['total','bot','agent'].map(k=>total(chats,k));
 const csat=k=>{const g=total(chats,k+'_good'),b=total(chats,k+'_bad');return g===null||b===null?null:ratio(g,g+b)};
 const percent=(k,v)=>tile(k,v===null?null:Math.round(v),'%',status('csat',v));
 const share=n=>ratio(n,chat)===null?'':' ('+Math.round(ratio(n,chat))+'%)';
 const rateList=[['Answer rate',ratio(answered,calls),'answer'],['Abandon rate',ratio(abandoned,calls),'abandon']].filter(x=>x[1]!==null).map(x=>rate(...x));
 const z=snapshot?.zoho;
 const asOf=Date.parse(snapshot?.generated_at);
 // Feed presets are relative to the date of the source run, not the viewer's date.
 const sourceDay=Number.isFinite(asOf)?localDay(asOf):null;
 const sourcePreset=sourceDay&&[key,'today','yesterday','last7','last30','month'].filter(k=>k!=='custom').find(k=>{
  const r=preset(k,sourceDay);return r.from===from&&r.to===to;
 });
 const m=sourcePreset?z?.metrics?.[sourcePreset]:undefined;
 const backlog=(Array.isArray(z?.statuses)?z.statuses:[]).filter(s=>typeof s?.label==='string').map(s=>tile(s.label,number(s.count),'','',true));
 const [bcs,acs,all]=['bot','agent','all'].map(csat);
 $('channels').replaceChildren(panel('Euphoria','Voice','voice',[tile('Calls received',calls),tile('Calls answered',answered),tile('Calls abandoned',abandoned)],[calls,answered,abandoned],rateList),
 panel('Live Chat','Messaging','chat',[tile('Total chats',chat),percent('Overall CSAT',all),tile('Handled by bot',bot,share(bot)),tile('Handled by agent',agent,share(agent)),percent('Bot CSAT',bcs),percent('Agent CSAT',acs)],[chat,bot,agent,bcs,acs]),
 panel('Zoho','Tickets','tickets',[...backlog,tile('Avg first response',number(m?.first_response),' h'),tile('Avg resolution',number(m?.resolution),' h')],[backlog.length?0:null,number(m?.first_response),number(m?.resolution)]));
 $('feed').textContent=failure?'Refresh failed':!snapshot?'Checking feed':mirror?'Original team feed':'Direct team snapshot';
 $('feed-dot').className='dot '+(failure?'watch':snapshot?'good':'');
 $('updated').textContent=Number.isFinite(asOf)?stamp.format(asOf)+' SAST':'—';
 const notices=[];
 if(failure)notices.push(snapshot?'Refresh failed. Showing the last successful snapshot.':'Team figures could not be loaded.');
 if(snapshot&&asOf<Date.parse(day(to,1)+'T00:00:00+02:00'))notices.push('The team snapshot was generated before the selected end date closed. Figures for that date may be incomplete.');
 if(snapshot&&key!=='custom'&&!sourcePreset)notices.push('Zoho response and resolution averages are hidden because the snapshot’s date presets do not match the selected period.');
 if(snapshot&&key==='custom'&&!sourcePreset)notices.push('The selected feed does not report Zoho response or resolution averages for custom ranges.');
 if(snapshot?.history?.from>from)notices.push('Chat history starts on '+nice(snapshot.history.from)+'. Earlier dates are not included.');
 for(const [k,label] of [['euphoria','Euphoria'],['chat','Live Chat'],['zoho','Zoho']])if(snapshot?.errors?.[k]?.length)notices.push(label+' reported partial data in this snapshot.');
 const n=$('notice');n.hidden=!notices.length;n.replaceChildren();if(notices.length){const u=node('ul');u.append(...notices.map(s=>node('li','',s)));n.append(u)}
 $('threshold-note').textContent='Good / watch thresholds: answers ≥ '+th.answerGood+'% / '+th.answerWatch+'%, abandons ≤ '+th.abandonGood+'% / '+th.abandonWatch+'%, CSAT ≥ '+th.csatGood+'% / '+th.csatWatch+'%.';
 $('agents-status').textContent='Named figures for '+$('dates').textContent+' are not connected. This public page does not publish individual performance records.';
}
async function read(url){
 const response=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(6000)});
 if(!response.ok)throw Error('Feed unavailable');
 const data=await response.json();if(!data?.daily||!data?.euphoria||!data?.zoho||!Number.isFinite(Date.parse(data.generated_at)))throw Error('Invalid feed');
 return data;
}
async function refresh(){
 if(busy)return;busy=true;$('refresh').disabled=true;$('refresh').textContent='Refreshing…';
 try{
  try{snapshot=await read('data.json');mirror=false}
  catch{snapshot=await read('https://joybyaruhanga.github.io/yumbi-support-dashboard/data.json');mirror=true}
  failure=false;
 }catch{failure=true}
 finally{busy=false;$('refresh').disabled=false;$('refresh').textContent='Refresh';if(range.key!=='custom')setPreset(range.key);render()}
}
$('period').onchange=()=>{const key=$('period').value;$('custom').hidden=key!=='custom';$('date-error').textContent='';if(key!=='custom'){setPreset(key);render();return}
 for(const id of ['from','to']){$(id).max=today();$(id).min=day(today(),-89);$(id).value=range[id]}};
$('custom').onsubmit=e=>{e.preventDefault();const from=$('from').value,to=$('to').value;if(from>to){$('date-error').textContent='Start date must be before or on the end date.';return}$('date-error').textContent='';range={key:'custom',from,to};render()};
$('settings').onclick=()=>{for(const [id,v] of Object.entries(th))$(id).value=v;$('settings-error').textContent='';$('dialog').showModal()};
$('close').onclick=$('cancel').onclick=()=>$('dialog').close();
$('settings-form').onsubmit=e=>{e.preventDefault();const next=Object.fromEntries(Object.keys(th).map(k=>[k,$(k).valueAsNumber]));if(!validThresholds(next)){$('settings-error').textContent='Good thresholds must be stricter than watch thresholds.';return}th=next;try{localStorage.setItem(prefsKey,JSON.stringify(th))}catch{}$('dialog').close();render()};
$('refresh').onclick=refresh;setPreset('today');render();refresh();setInterval(refresh,300000);
