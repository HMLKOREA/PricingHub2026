// 하멜 영업 CRM을 Hub 로그인과 Supabase에 연결한다. 화면(crm-app.js)은 여기의 db·사진·명함 인식만 부른다.
{
const U='https://kppbychtpsrxdgzjkyjp.supabase.co',K='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtwcGJ5Y2h0cHNyeGRnempreWpwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI5NzE3ODIsImV4cCI6MjA5ODU0Nzc4Mn0.C1lZa-4sLCvn8gT-DeezQNZgPDonlsXVls0QAuufFyY';
const ses=()=>{try{const s=JSON.parse(localStorage.getItem('hml_auth_v2')||'null');return s&&s.exp>Date.now()?s:null}catch{return null}};
const user=ses();
const T={companies:'crm_companies',people:'crm_people',deals:'crm_deals',acts:'crm_acts',tasks:'crm_tasks'};
const COL={companies:'name,eng,kind,owner,item,lane,vol,terms,tel,addr,note,del,created',people:'co,name,eng,title,dept,mobile,tel,mail,addr,met,note,tags,photo,consent,consent_date,owner,del,created',deals:'co,per,title,channel,mode,lane,stage,amount,close,won,lost,owner,note,del,created',acts:'co,per,deal,type,date,text,by_user,at',tasks:'co,deal,what,due,done,owner'};
const AS={consent_date:'consentDate',by_user:'by'};
const fail=(code,message)=>Object.assign(new Error(message||code),{code});
async function api(path,o={}){
 let r;try{r=await fetch(U+path,{...o,headers:{apikey:K,Authorization:'Bearer '+K,'x-hub-token':ses()?.token||'','Content-Type':'application/json',...o.headers}})}catch(e){if(e.name==='AbortError')throw e;throw fail('unavailable')}
 const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}
 if(r.ok)return j;
 if(r.status===429||r.status>=500)throw fail(r.status===429&&path.includes('functions')?'rate_limited':'unavailable');
 if(!ses())throw fail('denied','로그인이 만료됐습니다. Hub에서 다시 로그인해 주세요');
 throw fail('denied',j?.code==='P0001'?j.message:j?.code==='42501'?'권한이 없는 데이터입니다. 담당자를 확인해 주세요':'저장할 수 없는 값이 있습니다. 입력 내용을 확인해 주세요');
}
async function page(table,q){const out=[];for(let i=0;;i+=1000){const r=await api(`/rest/v1/${table}?${q}&limit=1000&offset=${i}`);out.push(...r);if(r.length<1000)return out}}
const row=(c,id,d)=>{const o={id};for(const k of COL[c].split(',')){let v=d[AS[k]||k];if(k==='at')v=v?new Date(v).toISOString():undefined;if(k==='tags')v=v||[];if(k==='consent')v=!!v;if(k==='terms')v=v||'';o[k]=v===''||v===undefined?(k==='terms'?'':k==='created'?new Date(Date.now()+324e5).toISOString().slice(0,10):null):v}if(o.at===null)delete o.at;return o};
const back=(c,r)=>{const o={id:r.id};for(const k of COL[c].split(','))o[AS[k]||k]=r[k]??'';if(c==='people')o.at=Date.parse(r.created_at);if(c==='acts')o.at=Date.parse(r.at);if(r.upd){o.upd=Date.parse(r.upd);o.updBy=r.upd_by||''}return o};
const JR={Prefer:'return=representation'};
const none=()=>fail('denied','권한이 없는 데이터입니다. 담당자를 확인해 주세요');
async function set(c,id,d){
 if(c==='settings'){if(!(await api('/rest/v1/app_settings?key=eq.crm',{method:'PATCH',headers:JR,body:JSON.stringify({value:JSON.stringify({year:d.year,goal:d.goal,open:!!d.open}),updated_at:new Date().toISOString()})})).length)throw none();return}
 if(!T[c])throw none();
 const r=await api(`/rest/v1/${T[c]}${c==='acts'?'':'?on_conflict=id'}`,{method:'POST',headers:{Prefer:(c==='acts'?'':'resolution=merge-duplicates,')+'return=representation'},body:JSON.stringify(row(c,id,d))});
 if(!r?.length)throw none();
}
async function del(c,id){const q=`/rest/v1/${T[c]}?id=eq.${encodeURIComponent(id)}`;if(!(await api(q,{method:'DELETE',headers:JR})).length&&(await api(q+'&select=id')).length)throw none()}
const subs={};
async function read(c){
 if(c==='members')return(await api('/rest/v1/app_users?select=username,name,title,role,active&username=neq.admin&order=created_at,username')).map((m,i)=>({id:m.username.toLowerCase(),name:m.name,title:m.title||'',role:m.role==='admin'?'admin':'sales',active:m.active,no:i+1}));
 if(c==='settings'){const r=await api('/rest/v1/app_settings?key=eq.crm&select=value');let v={};try{v=JSON.parse(r[0].value)}catch{}return[{id:'main',...v}]}
 return(await page(T[c],'select=*&order=id')).map(r=>back(c,r));
}
let mark=0; // 저장이 있었으면 그 전에 읽기 시작한 결과는 버린다
async function refresh(){
 if(document.hidden)return;
 const m=mark;
 try{
  if(await api('/rest/v1/rpc/hub_user',{method:'POST',body:'{}'})!==user.u.toLowerCase())throw fail('expired');
  const C=Object.keys(subs),D=await Promise.all(C.map(read));if(m!==mark)return;
  C.forEach((c,i)=>{const k=JSON.stringify(D[i]);if(subs[c].k!==k){subs[c].k=k;subs[c].f({docs:D[i].map(d=>({id:d.id,data:()=>d})),metadata:{fromCache:false}})}});
 }catch(e){if(e.code==='expired')for(const c in subs)subs[c].x(e)}
}
const touch=f=>async(...a)=>{mark++;try{return await f(...a)}finally{mark++}};
const db={doc:p=>{const[c,id]=[p.slice(0,p.indexOf('/')),p.slice(p.indexOf('/')+1)];return{set:touch(d=>{if(subs[c])subs[c].k='';return set(c,id,d)}),delete:touch(()=>{if(subs[c])subs[c].k='';return del(c,id)})}},
 collection:c=>({onSnapshot:(f,x)=>{subs[c]={f,x,k:''};clearTimeout(db0.t);db0.t=setTimeout(refresh,0)}})},db0={};
const H=window.crmHub={user,quotes:[],bookings:[],why:'',
 async photos(el){for(const i of el.querySelectorAll('img[data-ph]')){const id=i.dataset.ph;i.removeAttribute('data-ph');try{const r=await api('/rest/v1/crm_photos?select=data&id=eq.'+encodeURIComponent(id));if(r[0])i.src=r[0].data}catch{}}}};
async function links(){try{[H.quotes,H.bookings]=await Promise.all([page('quote_requests','select=id,created_at,shipper,stage,origin_port,dest_port,job_no,sell_krw&order=id'),page('bookings','select=id,bkg_date,shipper,pol,pod,bkg_no,revenue&order=id')])}catch{}}
const url=b=>new Promise((r,x)=>{const f=new FileReader();f.onload=()=>r(f.result);f.onerror=x;f.readAsDataURL(b)});
let boot;
const ready=()=>boot??=(async()=>{
 if(!user){H.why='Hub에 로그인한 뒤 이용할 수 있습니다.';return false}
 try{if(await api('/rest/v1/rpc/hub_user',{method:'POST',body:'{}'})!==user.u.toLowerCase()){H.why='로그인이 만료됐습니다. Hub에서 다시 로그인해 주세요.';return false}
  if(user.role!=='admin'&&!(await read('settings'))[0].open){H.why='영업 CRM은 아직 준비 중입니다.';return false}
  await links();setInterval(refresh,45000);setInterval(links,300000);document.addEventListener('visibilitychange',refresh);return true}
 catch{H.why='서버에 연결하지 못했습니다. 잠시 뒤 다시 열어 주세요.';return false}})();
const N={db,
 assets:{upload:async b=>{const id='ph'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);await api('/rest/v1/crm_photos',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({id,data:await url(b)})});return{id}},delete:id=>api('/rest/v1/crm_photos?id=eq.'+encodeURIComponent(id),{method:'DELETE'})},
 downloads:{save:async({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)}},
 sample:{limits:async()=>({images:true}),json:async(_,{images,signal})=>{const r=await api('/functions/v1/crm-card',{method:'POST',signal,body:JSON.stringify({image:(await url(images[0])).split(',')[1]})});if(!r?.ok)throw fail('unavailable');return r.data}}};
window.claude={use:async n=>await ready()?N[n]??null:null};
}
