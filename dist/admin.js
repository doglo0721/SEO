const $=id=>document.getElementById(id);
const notice=message=>{$('notice').textContent=message;};
const states={draft:'草稿',published:'已發布',disabled:'已停用'};
const sides={player:'閒家',banker:'莊家',tie:'和局'};
const node=(tag,text,attributes={})=>{
  const el=document.createElement(tag);
  if(text!=null) el.textContent=text;
  Object.entries(attributes).forEach(([key,value])=>el.setAttribute(key,value));
  return el;
};
const button=(text,fn)=>{const el=node('button',text,{type:'button'});el.onclick=fn;return el;};
async function api(path,payload) {
  const form=payload instanceof FormData;
  const response=await fetch('/api/admin/'+path,payload?{method:'POST',body:form?payload:JSON.stringify(payload),headers:form?{}:{'Content-Type':'application/json'}}:{});
  const body=await response.json();
  if (!response.ok) throw Error(body.error||'操作失敗。');
  return body;
}
function activate(form,run) {
  form.onsubmit=async event=>{
    event.preventDefault();
    const submit=form.querySelector('[type=submit]');
    submit.disabled=true;
    notice('');
    try {await run(new FormData(form));} catch(error) {notice(error.message);}
    finally {submit.disabled=false;}
  };
}
function field(title,name,value='',type='text',choices=null,required=true) {
  const label=node('label',title);
  const input=node(choices?'select':type==='textarea'?'textarea':'input',null,{name});
  if(choices) for(const [key,text] of Object.entries(choices)) input.add(new Option(text,key));
  else if(type!=='textarea') input.type=type;
  if(type!=='file') input.value=value??'';
  input.required=required;
  label.append(input);
  return label;
}
function formFor(title,fields,onSave,editing) {
  const form=node('form',null,{class:'editor'});
  const grid=node('div',null,{class:'grid'});
  grid.append(...fields);
  form.append(node('h3',title),grid,node('button','儲存',{type:'submit'}));
  if(editing) form.append(button('取消編輯',()=>render()));
  activate(form,onSave);
  return form;
}
if ($('login')) {
  activate($('login'),async values=>{await api('login',Object.fromEntries(values));location.replace('/admin');});
}

const workspace=$('workspace');
let data, session, tab='dashboard';
const titles={dashboard:'儀表板',roads:'路單管理',questions:'題庫管理',periods:'期數管理',attempts:'答題紀錄',security:'帳號與安全設定'};
function preview(title,description,url,details) {
  const content=$('preview-content');
  content.replaceChildren(node('h2',title),node('p',description));
  if(url) content.append(node('img',null,{src:url,alt:'完整路單'}));
  if(details) content.append(node('p',details));
  $('preview').showModal();
}
function card(title,description,actions=[],image) {
  const item=node('article',null,{class:'card'});
  if(image) item.append(node('img',null,{src:image,alt:title,loading:'lazy'}));
  item.append(node('h3',title),node('p',description));
  const tools=node('div',null,{class:'actions'});tools.append(...actions);
  item.append(tools);
  return item;
}
async function refresh(message) {
  data=await api('data');
  render();
  notice(message);
}
function remove(kind,item) {
  return button('刪除',async()=>{
    if(!confirm('確定要刪除「'+item.title+'」？')) return;
    try {await api('remove',{kind,id:item.id});await refresh('已刪除。');} catch(error) {notice(error.message);}
  });
}
function cards(items,show) {
  const grid=node('div',null,{class:'cards'});
  const search=field('搜尋','search','','search',null,false);
  const filter=field('狀態','status','','text',{'':'全部',...states},false);
  const update=()=>{
    const term=search.lastChild.value.trim().toLocaleLowerCase();
    const state=filter.lastChild.value;
    const matches=items.filter(item=>String(item.title??item.question_title).toLocaleLowerCase().includes(term)&&(!state||item.status===state));
    grid.replaceChildren(...matches.map(show));
    if(!matches.length) grid.append(node('p','目前沒有符合的資料。'));
  };
  search.oninput=filter.onchange=update;
  const tools=node('div',null,{class:'grid'});
  tools.append(search);
  if (tab!=='attempts') tools.append(filter);
  workspace.append(tools,grid);
  update();
}
const fromDate=value=>value?new Date(new Date(value).getTime()-new Date(value).getTimezoneOffset()*60000).toISOString().slice(0,16):'';
function roadEditor(item) {
  const file=field(item?'更換圖片（選填）':'路單原圖','image','','file',null,!item);
  file.lastChild.accept='.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
  const form=formFor(item?'編輯路單':'新增路單',[
    field('路單名稱','title',item?.title),field('排序','position',item?.position??0,'number'),
    field('狀態','status',item?.status??'draft','text',states),file
  ],async values=>{
    if(item) values.set('id',item.id);
    await api('roads',values); await refresh('路單已儲存。');
  },item);
  const photo=node('img',null,{alt:'路單預覽',hidden:''});
  if(item) {photo.src=item.url;photo.hidden=false;}
  file.onchange=()=>{
    const image=file.lastChild.files[0];
    if(!image) return;
    const source=URL.createObjectURL(image);
    photo.onload=photo.onerror=()=>URL.revokeObjectURL(source);
    photo.src=source;photo.hidden=false;
  };
  form.insertBefore(photo,form.querySelector('button'));
  return form;
}
function periodEditor(item) {
  const id=field('期數編號','id',item?.id??Math.max(0,...data.periods.map(p=>p.id))+1,'number');
  id.lastChild.readOnly=Boolean(item);
  return formFor(item?'編輯期數':'新增期數',[
    id,field('期數名稱','title',item?.title),field('開始時間（裝置時區）','starts',fromDate(item?.starts),'datetime-local',null,false),
    field('結束時間（裝置時區）','ends',fromDate(item?.ends),'datetime-local',null,false),
    field('狀態','status',item?.status??'draft','text',states),field('本期結算文字','summary',item?.summary,'textarea',null,false)
  ],async values=>{
    const payload=Object.fromEntries(values);
    payload.id=Number(payload.id);
    for(const key of ['starts','ends']) if(payload[key]) payload[key]=new Date(payload[key]).toISOString();
    payload.edit=Boolean(item);
    await api('periods',payload);await refresh('期數已儲存。');
  },item);
}
function questionEditor(item) {
  const roadChoices={'':'請選擇路單',...Object.fromEntries(data.roads.map(r=>[r.id,r.title]))};
  const periodChoices={'':'請選擇期數',...Object.fromEntries(data.periods.map(p=>[p.id,p.title]))};
  const mode=field('題型','mode',item?.mode??'fixed','text',{fixed:'固定牌局',simulation:'模擬發牌'});
  const answer=field('正確答案','answer',item?.answer||'banker','text',sides);
  const deck=field('牌序（閒莊交替，最後輸入補牌）','deck',item?JSON.parse(item.deck).map(card=>card.join('')).join(' '):'');
  deck.lastChild.placeholder='J♦ J♥ 7♠ 10♣ 9♣';
  const options=node('fieldset',null,{class:'options'});
  options.append(node('legend','下注區'));
  for(const [side,title] of Object.entries(sides)) {
    const label=node('label',title);
    const input=node('input',null,{type:'checkbox',name:'options',value:side});
    input.checked=(item?JSON.parse(item.options):Object.keys(sides)).includes(side);
    label.prepend(input);
    options.append(label);
  }
  const form=formFor(item?'編輯題目':'新增題目',[
    field('題目名稱','title',item?.title??'這顆你會怎麼打？'),field('所屬期數','period_id',item?.period_id,'text',periodChoices),
    field('路單圖片','road_id',item?.road_id,'text',roadChoices,false),field('排序','position',item?.position??1,'number'),
    field('狀態','status',item?.status??'draft','text',states),mode,answer,deck,options,
    field('題目說明','context',item?.context,'textarea',null,false),field('答案解析','explanation',item?.explanation,'textarea',null,false)
  ],async values=>{
    const payload=Object.fromEntries(values);
    payload.id=item?.id;payload.position=Number(payload.position);payload.period_id=Number(payload.period_id);
    payload.options=values.getAll('options');
    await api('questions',payload);await refresh('題目已儲存。');
  },item);
  const sync=()=>{
    for(const element of [deck,answer]) {
      element.hidden=mode.lastChild.value==='simulation';
      element.lastChild.disabled=element.hidden;
    }
  };
  mode.onchange=sync;sync();
  form.append(button('預覽題目',()=>{
    const values=new FormData(form);
    const image=data.roads.find(road=>road.id===values.get('road_id'));
    preview(values.get('title'),values.get('context'),image?.url,values.get('explanation'));
  }));
  return form;
}
function security() {
  if(session.mustChange) workspace.append(node('p','首次登入請先設定新密碼，儲存後須重新登入。'));
  workspace.append(formFor('更新登入資料',[
    field('新帳號','username',session.username),field('目前密碼','current','','password'),
    field('新密碼（至少 12 字）','password','','password'),field('確認新密碼','confirmation','','password')
  ],async values=>{
    await api('security',Object.fromEntries(values)); location.replace('/admin/login');
  }));
}
function render(item) {
  workspace.replaceChildren(node('h2',titles[tab]));
  for(const nav of $('tabs').querySelectorAll('button')) nav.setAttribute('aria-current',String(nav.dataset.tab===tab));
  if(tab==='security') {security();return;}
  if(tab==='dashboard') {
    const grid=node('div',null,{class:'cards'});
    for(const key of ['roads','questions','periods','attempts']) grid.append(card(titles[key],key==='attempts'?'最近 '+data[key].length+' 筆':data[key].length+' 筆',[button('開啟',()=>{tab=key;render();})]));
    workspace.append(grid);
  }
  if(tab==='roads') {
    workspace.append(roadEditor(item));
    cards(data.roads,x=>card(x.title,states[x.status]+' · 排序 '+x.position,[button('編輯',()=>edit(x)),button('看原圖',()=>preview(x.title,'',x.url)),remove('roads',x)],x.url));
  }
  if(tab==='periods') {
    workspace.append(periodEditor(item));
    cards(data.periods,x=>card('第 '+x.id+' 期｜'+x.title,states[x.status]+' · '+data.questions.filter(q=>q.period_id===x.id).length+' 題',[button('編輯',()=>edit(x)),remove('periods',x)]));
  }
  if(tab==='questions') {
    workspace.append(questionEditor(item));
    cards(data.questions,x=>card(x.title,'第 '+x.period_id+' 期 · 排序 '+x.position+' · '+states[x.status],[button('編輯',()=>edit(x)),remove('questions',x)]));
  }
  if(tab==='attempts') cards(data.attempts,x=>{
    const result=JSON.parse(x.result), stake=JSON.parse(x.stakes);
    const amounts=Object.entries(stake).filter(([,amount])=>amount).map(([side,amount])=>sides[side]+' '+amount).join('、');
    return card(x.question_title,'第 '+x.period_id+' 期 · '+sides[result.answer]+'勝 · '+amounts+' · '+x.created+' UTC');
  });
}
function edit(item){render(item);workspace.scrollIntoView({block:'start'});workspace.querySelector('input')?.focus({preventScroll:true});}
if(workspace) {
  $('logout').onclick=async()=>{try {await api('logout',{});location.replace('/admin/login');} catch(error) {notice(error.message);}};
  $('tabs').onclick=event=>{if(event.target.dataset.tab){tab=event.target.dataset.tab;notice('');render();}};
  try {
    session=await api('session');
    if(session.mustChange) {tab='security';render();}
    else {$('tabs').hidden=false;await refresh('');}
  } catch(error) {notice(error.message);}
}
