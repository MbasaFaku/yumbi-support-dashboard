'use strict';
const FEED='https://joybyaruhanga.github.io/yumbi-support-dashboard/data.json';
const $=id=>document.getElementById(id);
const base=['date','agent_id','agent'], keys=['zoho_first_replies','zoho_resolved','zoho_sla_breaches','euphoria_answered','livechat_handled'];
const fmt=new Intl.NumberFormat('en-ZA',{maximumFractionDigits:1});
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const shift=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&shift(s,0)===s;
const num=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
const ratio=(a,b)=>a!=null&&b>0?100*a/b:null;
const show=(x,s='')=>x==null?'—':fmt.format(x)+s;
let feed=null, rows=[], fetching=false, imported=false, feedStatus='Loading team figures…';
function setRange(){
 const t=today(),p=$('period').value;
 for(const id of ['from','to']) $(id).readOnly=p!=='custom';
 if(p==='custom')return;
 $('from').value={today:t,yesterday:shift(t,-1),last7:shift(t,-6),last30:shift(t,-29),month:t.slice(0,7)+'-01'}[p];$('to').value=p==='yesterday'?shift(t,-1):t;
}
function range(){const from=$('from').value,to=$('to').value;return validDate(from)&&validDate(to)&&from<=to&&to<=today()?{from,to}:null}
function span(s){return Object.entries(s||{}).filter(([d])=>{const r=range();return r&&d>=r.from&&d<=r.to}).map(([,v])=>v)}
function total(rows,k){const ns=rows.map(x=>num(x?.[k])).filter(x=>x!=null);return ns.length?ns.reduce((a,b)=>a+b,0):null}
function el(tag,s){const n=document.createElement(tag);if(s!=null)n.textContent=s;return n}
function card(title,caption,stats){const box=el('article');box.className='card';box.append(el('h3',title),el('small',caption));const list=el('dl');for(const [label,v] of stats){const entry=el('div');entry.append(el('dt',label),el('dd',v));list.append(entry)}box.append(list);return box}
function team(){
 const r=range(); $('range').textContent=r?r.from+(r.from===r.to?'':' to '+r.to)+' · SAST':'Enter a valid date range ending no later than today.';
 const asOf=Date.parse(feed?.generated_at);
 const incomplete=r&&Number.isFinite(asOf)&&asOf<Date.parse(shift(r.to,1)+'T00:00:00+02:00');
 $('status').textContent=feedStatus+(incomplete?' · Partial period: feed refreshed before the selected day closed.':'');
 if(!r){$('cards').replaceChildren();$('actions').replaceChildren();return;}
 const d=span(feed?.euphoria?.daily),c=span(feed?.daily).map(x=>x?.chat);
 const received=total(d,'received'),answered=total(d,'answered'),abandoned=total(d,'abandoned'), ar=ratio(answered,received),ab=ratio(abandoned,received);
 const good=total(c,'all_good'),bad=total(c,'all_bad'),ratings=good!=null&&bad!=null?good+bad:null,csat=ratio(good,ratings);
 const by=(p)=>{const g=total(c,p+'_good'),b=total(c,p+'_bad');return g!=null&&b!=null?ratio(g,g+b):null};
 const m=$('period').value==='custom'?null:feed?.zoho?.metrics?.[$('period').value];
 const backlog=(feed?.zoho?.statuses||[]).filter(x=>typeof x.label==='string').map(x=>[x.label,show(num(x.count))]);
 const days=Math.round((Date.parse(r.to)-Date.parse(r.from))/86400000)+1;
 $('cards').replaceChildren(
  card('Euphoria','Voice · '+d.filter(x=>num(x?.received)!=null).length+' of '+days+' dates have call volume',[['Calls received',show(received)],['Answered',show(answered)],['Abandoned',show(abandoned)],['Answer rate',show(ar,'%')],['Abandon rate',show(ab,'%')]]),
  card('LiveChat','Messaging · '+c.filter(x=>num(x?.total)!=null).length+' of '+days+' dates have chat volume',[['Chats',show(total(c,'total'))],['Overall CSAT',show(csat,'%')],['Ratings',show(ratings)],['Agent-handled',show(total(c,'agent'))],['Bot-handled',show(total(c,'bot'))],['Agent CSAT',show(by('agent'),'%')],['Bot CSAT',show(by('bot'),'%')]]),
  card('Zoho Desk','Response and resolution by preset · backlog now',[['Avg first response',show(num(m?.first_response),' h')],['Avg resolution',show(num(m?.resolution),' h')],...backlog]));
 const actions=[];
 if(ar!=null&&ar<90)actions.push('Answer rate below 90%. Review queue coverage during peaks.');
 if(ab!=null&&ab>5)actions.push('Abandonment above 5%. Check wait times and staffing by interval.');
 if(csat!=null&&csat<85)actions.push('LiveChat CSAT below 85% ('+ratings+' ratings). Review low-rated chats and bot-to-agent handoffs.');
 if(!actions.length)actions.push(ar!=null&&ab!=null&&csat!=null?'No threshold breaches in the available figures.':'Not enough data to assess all tracked thresholds.');
 $('actions').replaceChildren(...actions.map(x=>el('li',x)));
}
function parse(text){
 const all=[];let row=[],field='',quoted=false,closed=false;
 function fieldDone(){row.push(field);field='';closed=false}
 function rowDone(){fieldDone();if(row.some(x=>x.trim()))all.push(row);row=[]}
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++}else if(c==='"'){quoted=false;closed=true}else field+=c;continue}if(c===','){fieldDone();continue}if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;rowDone();continue}if(closed||c==='"'&&field)throw Error('Invalid quoted CSV field.');if(c==='"')quoted=true;else field+=c}
 if(quoted)throw Error('A quoted field was not closed.');rowDone();return all;
}
function readRows(content){
 const [header,...body]=parse(content.replace(/^\uFEFF/,''));
 const expected=[...base,...keys];if(!header||header.length!==expected.length||expected.some((k,i)=>header[i].trim()!==k))throw Error('Use the exact headers in the CSV template.');
 const seen=new Set(),names=new Map();
 return body.map((a,i)=>{const line=i+2,[date,id,agent]=a.map(x=>x.trim());if(a.length!==expected.length||!validDate(date)||!id||!agent)throw Error('Row '+line+' needs a valid date, agent ID and name.');
 const k=JSON.stringify([date,id]);if(seen.has(k))throw Error('Duplicate date and agent ID at row '+line+'.');seen.add(k);
 if(names.has(id)&&names.get(id)!==agent)throw Error('Conflicting names for an agent ID at row '+line+'.');names.set(id,agent);
 const values=a.slice(3).map(x=>{const y=x.trim();if(!y)return null;if(!/^\d+$/.test(y)||!Number.isSafeInteger(Number(y)))throw Error('Invalid count at row '+line+'.');return Number(y)});return {date,id,agent,values}});
}
function agents(){
 const r=range(),map=new Map();
 if(r)for(const x of rows)if(x.date>=r.from&&x.date<=r.to){if(!map.has(x.id))map.set(x.id,{agent:x.agent,counts:keys.map(()=>null)});const s=map.get(x.id).counts;x.values.forEach((v,i)=>{if(v!=null)s[i]=(s[i]??0)+v})}
 const q=$('agent-search').value.trim().toLowerCase(),k={resolved:1,calls:3,chats:4}[$('sort').value];
 const list=[...map.values()].filter(x=>x.agent.toLowerCase().includes(q)).sort((a,b)=>(k==null?0:(b.counts[k]??-1)-(a.counts[k]??-1))||a.agent.localeCompare(b.agent));
 $('agents').replaceChildren(...list.map(x=>{const tr=el('tr'),name=el('th',x.agent);name.scope='row';tr.append(name,...x.counts.map(y=>el('td',show(y))));return tr}));
 if(!list.length){const tr=el('tr'),td=el('td',!imported?'Import the daily agent export to see individual contributions.':map.size?'No matching agents.':'No imported rows for the selected dates.');td.colSpan=6;tr.append(td);$('agents').append(tr)}
}
async function refresh(){
 if(fetching)return;fetching=true;$('refresh').disabled=true;$('status').textContent='Checking the existing aggregate feed…';
 try{const res=await fetch(FEED,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error();const next=await res.json();if(!next.daily||!next.zoho||!next.euphoria)throw Error();feed=next;
 const stamp=Date.parse(next.generated_at),s=Number.isFinite(stamp)?new Intl.DateTimeFormat('en-ZA',{timeZone:'Africa/Johannesburg',dateStyle:'medium',timeStyle:'short'}).format(stamp)+' SAST':'timestamp unavailable';
 const notes=[];if(next.errors?.euphoria?.length)notes.push('Euphoria');if(next.errors?.chat?.length)notes.push('LiveChat');if(next.errors?.zoho?.length)notes.push('Zoho Desk');
 feedStatus='Existing YUMBI aggregate feed · updated '+s+(notes.length?' · provider warnings: '+notes.join(', '):'')+(Date.now()-stamp>86400000?' · feed is more than 24 hours old':'');
 }catch{feedStatus=feed?'Refresh failed; team figures below are from the last successful load.':'Team feed unavailable. Agent imports still work in this tab.'}
 finally{fetching=false;$('refresh').disabled=false;team()}
}
$('period').onchange=()=>{setRange();team();agents()};for(const id of ['from','to'])$(id).onchange=()=>{team();agents()};$('refresh').onclick=refresh;
let importRevision=0;
$('import').onchange=async event=>{const f=event.target.files[0],version=++importRevision;if(!f)return;try{if(f.size>2e6)throw Error('File exceeds the 2 MB import limit.');const next=readRows(await f.text());if(version!==importRevision)return;rows=next;imported=true;$('clear').disabled=false;$('importStatus').textContent=fmt.format(rows.length)+' agent-day rows loaded for this tab.';agents()}catch(e){if(version===importRevision)$('importStatus').textContent='Import failed: '+e.message+(imported?' Previous import retained.':'')}finally{if(version===importRevision)event.target.value=''}};
$('clear').onclick=()=>{++importRevision;rows=[];imported=false;$('import').value='';$('agent-search').value='';$('clear').disabled=true;$('importStatus').textContent='Agent data cleared.';agents()};$('agent-search').oninput=agents;$('sort').onchange=agents;
setRange();team();agents();refresh();
