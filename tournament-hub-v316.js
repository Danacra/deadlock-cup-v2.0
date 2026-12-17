/* Tournament Hub: shared public schedule + authenticated organizer editing. */
const ZONE='Europe/Warsaw';
const TABLE='tournament_hub_v316', PRIVATE='tournament_hub_private_v316';
const COLUMNS='id,title,start_date,start_at,stage,matches,revision,updated_at';
const PUBLIC_KEY='deadlock_hub_demo_v316', PRIVATE_KEY='deadlock_hub_private_demo_v316';
export const STAGES=[['registration','Регистрация'],['teams','Формирование команд'],['matches','Основные матчи'],['final','Финал'],['finished','Завершён']];
const MATCH_STATES=[['scheduled','Запланирован'],['live','Идёт матч'],['finished','Завершён'],['postponed','Перенесён']];
const DEFAULT={id:1,title:'Deadlock Cup',start_date:'2027-01-09',start_at:null,stage:'registration',matches:[],revision:1};
const $=id=>document.getElementById(id);
const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const humanDate=new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'});
const timeFmt=new Intl.DateTimeFormat('ru-RU',{timeZone:ZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const vals=a=>a.map(x=>x[0]);
const label=(a,v)=>a.find(x=>x[0]===v)?.[1]||a[0][1];
function parts(d) { return Object.fromEntries(fmt.formatToParts(d).filter(p=>p.type!=='literal').map(p=>[p.type,p.value])); }
export function warsawLocal(iso) { const d=new Date(iso); if(!Number.isFinite(d.getTime()))return ''; const p=parts(d); return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute; }
function validDate(v) {
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
  const d=new Date(v+'T00:00:00Z'); return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
}
export function localToIso(date,time) {
  if(!validDate(date))throw new Error('Проверь дату.');
  if(!time)return null;
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new Error('Проверь время.');
  const wanted=date+'T'+time, base=Date.parse(wanted+':00Z');
  // Evaluate the available offsets around the chosen local time. No host timezone dependency.
  const offsets=new Set();
  for(const delta of [-86400000,-21600000,0,21600000,86400000]){
    const sample=base+delta, local=warsawLocal(sample);
    if(local) offsets.add(Date.parse(local+':00Z')-sample);
  }
  const candidates=[...offsets].map(o=>base-o).filter(ms=>warsawLocal(ms)===wanted);
  if(candidates.length!==1)throw new Error('Это время неоднозначно или отсутствует из-за перевода часов. Выбери другое время.');
  return new Date(candidates[0]).toISOString();
}
function clean(v,max){return String(v??'').trim().slice(0,max);}
function normMatch(m) {
  if(!m||!validDate(m.date))return null;
  let at=null; if(typeof m.at==='string'&&Number.isFinite(Date.parse(m.at))&&warsawLocal(m.at).slice(0,10)===m.date)at=new Date(m.at).toISOString();
  return {date:m.date,at,round:clean(m.round,80),left:clean(m.left,80),right:clean(m.right,80),status:vals(MATCH_STATES).includes(m.status)?m.status:'scheduled'};
}
function normalize(raw) {
  const x=raw||{},start_date=validDate(x.start_date)?x.start_date:DEFAULT.start_date;
  let start_at=null;
  if(typeof x.start_at==='string'&&Number.isFinite(Date.parse(x.start_at))&&warsawLocal(x.start_at).slice(0,10)===start_date)start_at=new Date(x.start_at).toISOString();
  return {id:1,title:clean(x.title,100)||DEFAULT.title,start_date,start_at,stage:vals(STAGES).includes(x.stage)?x.stage:DEFAULT.stage,matches:Array.isArray(x.matches)?x.matches.slice(0,100).map(normMatch).filter(Boolean):[],revision:Number.isInteger(x.revision)?x.revision:1};
}
export function countdown(data, now=Date.now()) {
  data=normalize(data);
  if(data.stage==='finished')return {message:'Турнир завершён',mode:'message'};
  if(data.start_at){
    let seconds=Math.ceil((Date.parse(data.start_at)-now)/1000);
    if(seconds<=0)return {message:data.stage==='matches'||data.stage==='final'?'Турнир идёт':'Назначенное время наступило',mode:'message'};
    return {mode:'clock',values:[Math.floor(seconds/86400),Math.floor(seconds%86400/3600),Math.floor(seconds%3600/60),seconds%60]};
  }
  const today=warsawLocal(now).slice(0,10);
  const days=Math.round((Date.parse(data.start_date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
  if(days<0)return {mode:'message',message:'Дата турнира наступила'};
  if(days===0)return {mode:'message',message:'Турнир сегодня'};
  return {mode:'date',values:[days]};
}
export function safeStudioUrl(value){
  const v=String(value??'').trim();if(!v)return null;
  if(v.length>600)throw new Error('Ссылка слишком длинная.');
  let u;try{u=new URL(v);}catch{throw new Error('Введи полный HTTPS-адрес.');}
  if(u.protocol!=='https:'||u.username||u.password||!u.hostname)throw new Error('Разрешена только HTTPS-ссылка без логина и пароля.');
  if(u.href.length>600)throw new Error('Ссылка слишком длинная.');
  return u.href;
}
function storageRead(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback;}catch{return fallback;}}
function storageWrite(key,value){localStorage.setItem(key,JSON.stringify(value));}
function elem(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function feedback(id,text='',state=''){const e=$(id);if(!e)return;e.textContent=text;e.dataset.state=state;}
function errorMessage(e){if(['PGRST205','42P01','PGRST204'].includes(e?.code))return 'Выполни SQL-файл tournament-hub-v316.sql в Supabase, затем обнови данные.';return e?.message||'Не удалось выполнить операцию.';}
function dateText(date){return humanDate.format(new Date(date+'T00:00:00Z'));}
function timeText(at){return at?timeFmt.format(new Date(at)):'Время уточняется';}
function clockMarkup(el,clock){
  el.classList.toggle('is-date-only',clock.mode==='date');
  el.classList.toggle('is-message',clock.mode==='message');
  if(clock.mode==='message'){if(el.textContent!==clock.message)el.textContent=clock.message;return;}
  const labels=clock.mode==='date'?['дней']:['дней','часов','минут','секунд'];
  const signature=clock.mode+':'+clock.values.join(',');
  if(el.dataset.signature===signature&&el.children.length===clock.values.length&&el.querySelector('.hub-countdown-cell'))return;
  el.dataset.signature=signature;
  el.replaceChildren(...clock.values.map((n,i)=>{
    const cell=elem('div','hub-countdown-cell');cell.append(elem('strong','',String(n).padStart(2,'0')),elem('small','',labels[i]));return cell;
  }));
}
function rowField(title,name,type,value='',opts={}){
  const labelEl=elem('label','field');labelEl.append(elem('span','',title));
  let input;
  if(type==='select'){
    input=elem('select');for(const [v,t] of opts.options){const o=elem('option','',t);o.value=v;input.append(o);}
  }else{input=elem('input');input.type=type;if(opts.maxLength)input.maxLength=opts.maxLength;if(opts.required)input.required=true;if(opts.placeholder)input.placeholder=opts.placeholder;}
  input.dataset.hubField=name;input.value=value;labelEl.append(input);return labelEl;
}
function matchEditor(match,remove){
  const row=elem('div','hub-admin-row');const top=elem('div','hub-admin-row-top');top.append(elem('strong','','Матч'));
  const btn=elem('button','btn btn-outline','Удалить');btn.type='button';btn.addEventListener('click',()=>{row.remove();remove();});top.append(btn);
  const grid=elem('div','hub-admin-row-grid');grid.append(
    rowField('Дата матча','date','date',match.date,{required:true}),
    rowField('Время (необязательно)','time','time',match.at?warsawLocal(match.at).slice(11):''),
    rowField('Раунд / этап','round','text',match.round,{maxLength:80,placeholder:'Например, полуфинал'}),
    rowField('Статус','status','select',match.status,{options:MATCH_STATES}),
    rowField('Команда 1','left','text',match.left,{maxLength:80,placeholder:'Будет определена'}),
    rowField('Команда 2','right','text',match.right,{maxLength:80,placeholder:'Будет определена'}));row.append(top,grid);return row;
}
export function createHubController({configured,getDb,isAdmin}){
  let current=normalize(DEFAULT), adminRevision=null, privateRevision=null, adminLoaded=false, privateLoaded=false, adminLoading=false, dirty=false, privateDirty=false, epoch=0, publicRequest=0, publicBusy=false, saving=false, savingPrivate=false;
  function renderClock(){
    const clock=countdown(current);
    const heading=current.start_at?'ДО НАЧАЛА ТУРНИРА':'ДО ДАТЫ ТУРНИРА';
    $('hubCountLabel').textContent=heading;$('hubTeaserLabel').textContent=heading;
    clockMarkup($('hubFullCountdown'),clock);clockMarkup($('hubTeaserCountdown'),clock);
  }
  function render(){
    $('hubTitle').textContent=current.title;$('hubTeaserTitle').textContent=current.title;
    $('hubFullDate').textContent=dateText(current.start_date);$('hubTeaserDate').textContent=dateText(current.start_date);
    $('hubFullTime').textContent=timeText(current.start_at)+' · Варшава';
    $('hubTeaserTime').textContent=timeText(current.start_at)+' · Варшава';
    $('hubStageBadge').textContent=label(STAGES,current.stage);
    const active=STAGES.findIndex(([v])=>v===current.stage);
    $('hubStages').replaceChildren(...STAGES.map(([key,title],i)=>{
      const li=elem('li','',title),state=i<active?'done':i===active?'active':'next';li.dataset.state=state;
      if(state==='active')li.setAttribute('aria-current','step');
      li.append(elem('span','',state==='done'?'Завершён':state==='active'?'Текущий этап':'Впереди'));return li;
    }));
    const list=$('hubSchedule');list.replaceChildren();
    const matches=[...current.matches].sort((a,b)=>a.date.localeCompare(b.date)||(a.at||'9999').localeCompare(b.at||'9999'));
    if(!matches.length)list.append(elem('p','hub-empty','Расписание пока не опубликовано. Матчи появятся после назначения организатором.'));
    let day='';
    for(const m of matches){
      if(day!==m.date){day=m.date;list.append(elem('h4','hub-schedule-day',dateText(day)));}
      const row=elem('article','hub-match'),time=elem('div','hub-match-time',m.at?timeText(m.at):'Уточняется');
      if(m.round)time.append(elem('div','hub-meta',m.round));
      const pair=elem('div','hub-match-pair');pair.append(elem('b','',m.left||'Будет определена'),elem('span','','—'),elem('b','',m.right||'Будет определена'));
      const status=elem('span','hub-match-status',label(MATCH_STATES,m.status));status.dataset.state=m.status;row.append(time,pair,status);list.append(row);
    }
    renderClock();
  }
  async function loadPublic(){
    if(publicBusy)return;
    const db=getDb();if(configured&&!db)return;
    const request=++publicRequest;publicBusy=true;
    try{
      let row;
      if(configured){const r=await db.from(TABLE).select(COLUMNS).eq('id',1).maybeSingle();if(r.error)throw r.error;if(!r.data)throw new Error('schedule unavailable');row=r.data;}
      else row=storageRead(PUBLIC_KEY,DEFAULT);
      if(request!==publicRequest)return;
      current=normalize(row);render();feedback('hubPublicMessage');
    }catch(e){if(request===publicRequest)feedback('hubPublicMessage','Обновить расписание пока не удалось. Показаны последние доступные данные.','error');}
    finally{publicBusy=false;}
  }
  function addMatch(match){if($('hubAdminMatches').children.length>=100){feedback('hubAdminMessage','Максимум 100 матчей в расписании.','error');return;} $('hubAdminMatches').append(matchEditor(match,()=>{dirty=true;}));}
  function fillAdmin(row){
    const d=normalize(row);adminRevision=d.revision;
    $('hubAdminTitle').value=d.title;$('hubAdminDate').value=d.start_date;$('hubAdminTime').value=d.start_at?warsawLocal(d.start_at).slice(11):'';$('hubAdminStage').value=d.stage;
    $('hubAdminMatches').replaceChildren();d.matches.forEach(addMatch);dirty=false;adminLoaded=true;$('hubAdminFields').disabled=false;
  }
  function fillStudio(row){
    privateRevision=Number.isInteger(row?.revision)?row.revision:1;
    let url=null;try{url=safeStudioUrl(row?.studio_url);}catch{}
    $('hubStudioUrl').value=url||'';const a=$('hubStudioLink');a.hidden=!url;
    if(url)a.href=url;else a.removeAttribute('href');
    privateDirty=false;privateLoaded=true;$('hubStudioFields').disabled=false;
    feedback('hubStudioMessage',url?'':'Внешний адрес пока не указан. Доступна встроенная панель OBS.');
  }
  async function loadAdmin(force=false){
    if(!isAdmin()||adminLoading||saving||savingPrivate)return;
    if(!force&&adminLoaded&&privateLoaded)return;
    const db=getDb();if(configured&&!db)return;
    if(force&&(dirty||privateDirty)&&!window.confirm('Загрузить сохранённые данные? Несохранённые изменения будут потеряны.'))return;
    const at=epoch;adminLoading=true;
    if(!adminLoaded||force){feedback('hubAdminMessage','Загрузка расписания…');$('hubAdminFields').disabled=true;}
    if(!privateLoaded||force){feedback('hubStudioMessage','Загрузка ссылки…');$('hubStudioFields').disabled=true;}
    try{
      if(!adminLoaded||force){
        try{
          let row;if(configured){const r=await db.from(TABLE).select(COLUMNS).eq('id',1).maybeSingle();if(r.error)throw r.error;if(!r.data)throw new Error('Нет настроек турнира. Выполни SQL-файл.');row=r.data;}else row=storageRead(PUBLIC_KEY,DEFAULT);
          if(at!==epoch||!isAdmin())return;fillAdmin(row);feedback('hubAdminMessage');
        }catch(e){if(at===epoch&&isAdmin()){adminLoaded=false;feedback('hubAdminMessage',errorMessage(e),'error');}}
      }
      if(!privateLoaded||force){
        try{
          let row;if(configured){const r=await db.from(PRIVATE).select('studio_url,revision').eq('id',1).maybeSingle();if(r.error)throw r.error;if(!r.data)throw new Error('Настройки студии не найдены. Выполни SQL-файл.');row=r.data;}else row=storageRead(PRIVATE_KEY,{studio_url:null,revision:1});
          if(at!==epoch||!isAdmin())return;fillStudio(row);
        }catch(e){if(at===epoch&&isAdmin()){privateLoaded=false;feedback('hubStudioMessage',errorMessage(e),'error');}}
      }
    }finally{if(at===epoch)adminLoading=false;}
  }
  function clearAdmin(){
    epoch++;adminLoading=false;adminRevision=null;privateRevision=null;adminLoaded=false;privateLoaded=false;saving=false;savingPrivate=false;dirty=false;privateDirty=false;
    $('hubAdminFields').disabled=true;$('hubStudioFields').disabled=true;$('hubStudioUrl').value='';
    $('hubStudioLink').removeAttribute('href');$('hubStudioLink').hidden=true;$('hubAdminMatches').replaceChildren();
  }
  function readRows(){
    return [...$('hubAdminMatches').children].map((row,i)=>{
      const value=k=>row.querySelector('[data-hub-field="'+k+'"]').value.trim();
      try{
        const date=value('date'),at=localToIso(date,value('time'));
        return {date,at,round:clean(value('round'),80),left:clean(value('left'),80),right:clean(value('right'),80),status:value('status')};
      }catch(e){throw new Error('Матч '+(i+1)+': '+e.message);}
    });
  }
  async function saveAdmin(event){
    event.preventDefault();if(!isAdmin()||!adminLoaded||saving)return;
    let payload;
    try{
      const title=clean($('hubAdminTitle').value,100);if(!title)throw new Error('Укажи название турнира.');
      const start_date=$('hubAdminDate').value,start_at=localToIso(start_date,$('hubAdminTime').value);
      payload={title,start_date,start_at,stage:$('hubAdminStage').value,matches:readRows()};
    }catch(e){feedback('hubAdminMessage',e.message,'error');return;}
    const at=epoch;const revision=adminRevision;saving=true;$('hubAdminFields').disabled=true;feedback('hubAdminMessage','Сохраняем…');
    try{
      let data;
      if(configured){
        const r=await getDb().from(TABLE).update(payload).eq('id',1).eq('revision',revision).select(COLUMNS).maybeSingle();
        if(r.error)throw r.error;if(!r.data)throw new Error('Настройки уже изменены другим организатором. Загрузи актуальные данные и повтори.');data=r.data;
      }else{
        const saved=storageRead(PUBLIC_KEY,DEFAULT);if(saved.revision!==revision)throw new Error('Настройки были изменены. Перезагрузи данные.');
        data={id:1,...payload,revision:revision+1};storageWrite(PUBLIC_KEY,data);
      }
      ++publicRequest;current=normalize(data);render();
      if(at===epoch&&isAdmin()){fillAdmin(data);feedback('hubAdminMessage',configured?'Расписание опубликовано.':'Сохранено в деморежиме (только этот браузер).','ok');}
    }catch(e){if(at===epoch&&isAdmin())feedback('hubAdminMessage',errorMessage(e),'error');}
    finally{if(at===epoch){saving=false;$('hubAdminFields').disabled=!adminLoaded||!isAdmin();}}
  }
  async function saveStudio(event){
    event.preventDefault();if(!isAdmin()||!privateLoaded||savingPrivate)return;
    let studio_url;try{studio_url=safeStudioUrl($('hubStudioUrl').value);}catch(e){feedback('hubStudioMessage',e.message,'error');return;}
    const at=epoch,revision=privateRevision;savingPrivate=true;$('hubStudioFields').disabled=true;feedback('hubStudioMessage','Сохраняем…');
    try{
      let data;
      if(configured){
        const r=await getDb().from(PRIVATE).update({studio_url}).eq('id',1).eq('revision',revision).select('studio_url,revision').maybeSingle();
        if(r.error)throw r.error;if(!r.data)throw new Error('Ссылка уже изменена. Загрузи актуальные данные.');data=r.data;
      }else{const saved=storageRead(PRIVATE_KEY,{studio_url:null,revision:1});if(saved.revision!==revision)throw new Error('Ссылка уже изменена.');data={studio_url,revision:revision+1};storageWrite(PRIVATE_KEY,data);}
      if(at===epoch&&isAdmin()){fillStudio(data);feedback('hubStudioMessage',configured?'Ссылка сохранена.':'Ссылка сохранена в деморежиме.','ok');}
    }catch(e){if(at===epoch&&isAdmin())feedback('hubStudioMessage',errorMessage(e),'error');}
    finally{if(at===epoch){savingPrivate=false;$('hubStudioFields').disabled=!privateLoaded||!isAdmin();}}
  }
  function init(){
    render();setInterval(renderClock,1000);
    $('hubRefresh').addEventListener('click',()=>void loadPublic());
    $('hubAdminReload').addEventListener('click',()=>void loadAdmin(true));
    $('hubAdminForm').addEventListener('submit',saveAdmin);
    $('hubStudioForm').addEventListener('submit',saveStudio);
    $('hubAdminForm').addEventListener('input',()=>{dirty=true;});
    $('hubStudioForm').addEventListener('input',()=>{privateDirty=true;});
    $('hubAddMatch').addEventListener('click',()=>{addMatch({date:$('hubAdminDate').value||current.start_date,at:null,round:'',left:'',right:'',status:'scheduled'});dirty=true;});
    $('hubInternalBroadcast').addEventListener('click',()=>$('hubBroadcastTarget').scrollIntoView({behavior:'smooth'}));
  }
  return {init,loadPublic,loadAdmin,clearAdmin};
}
