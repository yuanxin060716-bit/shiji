const deep=x=>x&&JSON.parse(JSON.stringify(x))
const getPage=name=>{let p;pages[name](v=>p=v);return p}
const today=new Date()
function demoDate(offset) {
  const d=new Date(today.getFullYear(),today.getMonth(),today.getDate()+offset)
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
}
const dates=[demoDate(1),demoDate(8),'','','',demoDate(-1),demoDate(0),'']
const ingredients=['番茄','鸡蛋','土豆','青椒','牛肉','酸奶','豆腐','鸡胸肉'].map((name,i)=>({
  name,quantity:[3,4,2,1,1,2,1,2][i],unit:['个','个','个','个','份','盒','块','块'][i],selected:i<2,expiryDate:dates[i]
}))
let store={fridgeIngredients:deep(ingredients),myRecipes:[]}, stack=[],active,stamp=0
function demoRecipe(){
    const {dishName,time,difficulty,calories,ingredients,steps}=dishes[2]
    return {dishName,time,difficulty,calories,ingredients,steps}
}
const exampleShare='这碗番茄肥牛饭，香到失去理智！ 10分钟有手就会速成... https://xhslink.com/o/7TqqMohxk0I 【小红书】'
const getCurrentPages=()=>[...stack,active]
async function feedbackPreview(o){
  const owner=active
  try{
    const response=await fetch('/feedback',{method:'POST',headers:o.header,body:JSON.stringify(o.data),signal:AbortSignal.timeout(o.timeout)})
    const data=await response.json()
    if(owner===active)o.success({statusCode:response.status,data})
  }catch{
    if(owner===active)o.fail()
  }
  if(owner===active)draw()
}
function importPreview(o){
  const owner=active
  const control=new AbortController()
  const deliver=(statusCode,data)=>{
    if(owner!==active||control.signal.aborted)return
    o.success({statusCode,data})
    if(owner===active)draw()
  }
  if(location.origin==='http://127.0.0.1:18746'){
    const timer=setTimeout(()=>control.abort(),o.timeout)
    fetch('/import',{method:'POST',headers:o.header,body:JSON.stringify(o.data),signal:control.signal})
      .then(async r=>deliver(r.status,await r.json()))
      .catch(()=>{if(active===owner){o.fail();draw()}}).finally(()=>clearTimeout(timer))
  }else{
    setTimeout(()=>{
      const path=new URL(o.data.url).pathname.replace(/\/$/,'')
      if(!['/o/7TqqMohxk0I','/discovery/item/6a19301e0000000006030f51','/explore/6a19301e0000000006030f51'].includes(path)){
        return deliver(422,{error:'离线模式无法访问新链接，请启动本地导入服务或补充做法。'})
      }
      deliver(200,{
        id:'6a19301e0000000006030f51',author:'尾巴开饭了',title:'番茄肥牛饭',cover:files['example-cover'],origin:'已核对的离线示例',
        description:'用时 10分钟\n食材：番茄、肥牛 200克、食用油、蒜末、盐 1/3茶匙、生抽 两勺、老抽 一勺、番茄酱 一勺、蚝油、玉米淀粉 一勺、清水 半碗、米饭 一碗\n做法：番茄去皮后切丁，肥牛快速焯水捞出。油热后用蒜末炝锅。放入番茄丁，加盐炒出汁。把焯好的肥牛倒回锅里。用两勺生抽、一勺老抽、一勺番茄酱和少许蚝油调味。一勺玉米淀粉加半碗水调匀，倒入锅里。沸腾后盖上锅盖，小火焖 3 分钟。调大火收至汤汁浓稠。把番茄肥牛和汤汁一起浇在米饭上。'
      })
    },400)
  }
  return {abort:()=>control.abort()}
}
const wx={
  getClipboardData:o=>{
    const owner=active
    if(!navigator.clipboard)return o.fail()
    navigator.clipboard.readText().then(data=>{if(owner===active){o.success({data});draw()}})
      .catch(()=>{if(owner===active){o.fail();draw()}})
  },
  setClipboardData:o=>{
    const owner=active
    if(!navigator.clipboard)return o.fail()
    navigator.clipboard.writeText(o.data).then(()=>{if(owner===active){o.success();draw()}})
      .catch(()=>{if(owner===active){o.fail();draw()}})
  },
  env:{USER_DATA_PATH:'/session'},
  createSelectorQuery:()=>({
    select(){return this},node(){return this},
    async exec(cb){
      await document.fonts.load('31px ShijiNote')
      cb([{node:wx.createOffscreenCanvas({width:720,height:960})}])
    }
  }),
  canvasToTempFilePath:o=>{
    files['/share.png']=o.canvas.toDataURL('image/png')
    o.success({tempFilePath:'/share.png'})
  },
  saveImageToPhotosAlbum:o=>{
    const a=document.createElement('a')
    a.href=files[o.filePath]
    a.download='食记-'+active.p.data.name+'.png'
    a.click()
    o.success()
    o.complete()
  },
  createCameraContext:()=>({takePhoto:o=>{o.success({tempImagePath:'/images/tofu.png'});o.complete()}}),
  createOffscreenCanvas:o=>{
    const canvas=document.createElement('canvas')
    canvas.width=o.width;canvas.height=o.height
    canvas.createImage=()=>{
      const img=new Image(),original=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src')
      Object.defineProperty(img,'src',{set(key){original.set.call(this,files[key])}})
      img.addEventListener('load',()=>{const last=active;setTimeout(()=>{if(last===active&&last.name==='camera'&&last.p.data.shot)draw(current.contentDocument.documentElement.scrollTop)},10)})
      return img
    }
    return canvas
  },
  getFileSystemManager:()=>({
    writeFile:o=>{files[o.filePath]='data:image/jpeg;base64,'+o.data;o.success()},
    copyFile:o=>{files[o.destPath]=files[o.srcPath];o.success()},
    unlink:o=>{delete files[o.filePath]}
  }),
  chooseMedia:o=>{
    const input=document.createElement('input')
    const owner=active
    input.type='file';input.accept='image/png,image/jpeg,image/webp'
    input.oncancel=()=>o.complete()
    input.onchange=()=>{
      const file=input.files[0]
      if(!file||owner!==active)return o.complete()
      const uri=URL.createObjectURL(file),img=new Image()
      img.onload=()=>{
        if(active===owner){
          const key='/local/'+(++stamp)+'.jpg'
          files[key]=uri
          o.success({tempFiles:[{tempFilePath:key}]})
          draw()
        }
        o.complete()
      }
      img.onerror=()=>{o.fail({errMsg:'bad file'});o.complete();draw()}
      img.src=uri
    }
    input.click()
  },
  redirectTo:o=>{
    active.p.onUnload?.()
    const old=stack.pop()
    active=old
    wx.navigateTo(o)
  },
  pageScrollTo:({scrollTop})=>current.contentDocument.documentElement.scrollTop=scrollTop,
  getStorageSync:key=>deep(store[key]),
  getStorage:o=>o.success({data:deep(store[o.key]||[])}),
  setStorageSync:(key,value)=>store[key]=deep(value),
  setStorage:o=>store[o.key]=deep(o.data),
  getMenuButtonBoundingClientRect:()=>({top:40,height:32}),
  navigateTo:o=>{
    const [url,args]=o.url.split('?'),name=url.split('/').pop()
    const params=Object.fromEntries(args?args.split('&').map(arg=>arg.split('=')):[])
    const id=name==='result'?(params.ingredients||params.soon?'match':'dish2'):name
    const handlers={...o.events}
    const channel={on:(k,cb)=>handlers[k]=cb,emit:(k,data)=>handlers[k]?.(data)}
    openPage(params.capture?'review':params.friend?'friend':id,params,true,channel)
    if(o.success){o.success({eventChannel:channel});draw()}
  },
  navigateBack:({delta=1}={})=>{
    while(delta-->1&&stack.length){active.p.onUnload?.();active=stack.pop()}
    if(!stack.length)return start('index')
    active.p.onUnload?.();active=stack.pop();active.p.onShow?.();draw(active.y||0)
  }
}
const baseHall=getPage('hall')
baseHall.setData=v=>Object.assign(baseHall.data,v)
baseHall.onShow()
const dishes=deep(kitchenTools.recipes)
store.myRecipes=[{...dishes[1],note:'土豆切薄一点，煎到边缘焦黄。'}, {favorite:true,recipeId:'fridge_番茄蛋汤',servings:2,dishName:'番茄蛋汤',time:'10分钟',difficulty:'简单',ingredients:['番茄','鸡蛋']}]
store.shijiMeals=[0,1,3,5,6,9,11,14,16,18,21].map((back,i)=>{
  const date=demoDate(-back)
  const name=['地三鲜','番茄蛋汤','麻婆豆腐','番茄炒蛋','小炒肉','糖醋排骨','青椒炒蛋','地三鲜','蛋炒饭','紫菜蛋花汤','番茄牛腩'][i]
  return {id:'demo'+i,date,name,art:helpers.illustration(name),note:!i?'土豆煎得焦香，下次还这样做。':'',recipeId:name==='地三鲜'?'hall_002':name==='番茄蛋汤'?'fridge_番茄蛋汤':''}
})
for (const [id,page] of Object.entries(all)){
  const button=document.createElement('button');button.textContent=page.label;button.dataset.id=id;button.onclick=()=>start(id);nav.append(button);select.add(new Option(page.label,id))
}
select.onchange=()=>start(select.value)
function start(id){
  active?.p.onUnload?.();stack=[]
  if(id==='meal'){
    openPage('calendar',{},false)
    if(store.shijiMeals.length)return openPage('meal',{id:store.shijiMeals[0].id})
    return
  }
  if(id==='importer'){
    openPage('mybook',{},false)
    active.p.importLink()
    if(active.p.data.offline)active.p.setData({share:exampleShare})
    return draw()
  }
  if(id==='share'){
    start('cook')
    return active.p.openShareCard()
  }
  if(id==='comments'||id==='friend'){
    openPage('hall',{},false)
    return openPage(id,id==='comments'?{id:'hall_001'}:{friend:'hall_001'})
  }
  if(['sticker','waiting','review'].includes(id)){
    openPage(id==='review'?'sticker':id,{},false)
    active.p.preview('/images/tofu.png')
    if(id==='review')return active.p.openEditor(demoRecipe())
    if(id==='waiting')active.p.setData({busy:true})
    return draw()
  }
  if(id==='editor'||id==='note'){
    openPage('mybook',{},false)
    if(id==='editor')return openPage('editor')
    const first=store.myRecipes.find(x=>x.note)||store.myRecipes[0]
    if(first)return openPage('note',{bookId:encodeURIComponent(first.recipeId)})
    return
  }
  if(id==='dish2')return openPage(id,{result:encodeURIComponent(JSON.stringify(dishes[2]))},false)
  if(id==='cook'){
    return openPage('dish2',{result:encodeURIComponent(JSON.stringify(menuTools.builtins[0]))},false)
  }
  if(id==='match'){
    const p=getPage('fridge');p.data.ingredients=ingredients
    active=null;p.cookWithSelected();return
  }
  openPage(id,{},false)
}
function openPage(key,options={},push=true,channel){
  if(push&&active){active.y=current.contentDocument.documentElement.scrollTop;stack.push(active)}
  const a=active={...all[key],key}
  if(push&&stack.length)a.scratch=stack[stack.length-1].scratch
  if(key.startsWith('empty-'))a.scratch={myRecipes:[],fridgeIngredients:[]}
  const p=a.p=getPage(a.name)
  p.setData=values=>{for(const [k,v] of Object.entries(values)){
    const keys=k.replace(/\[(\d+)\]/g,'.$1').split('.'),last=keys.pop()
    keys.reduce((obj,field)=>obj[field],p.data)[last]=v
    if(active===a&&k==="notice"&&!v)current.contentDocument.querySelector(".journal-notice")?.remove()
  }
  if(active===a&&a.name==='share'&&(values.file||values.error||values.notice))draw()
  }
  p.getOpenerEventChannel=()=>channel
  p.onLoad?.(options)
  if(a.name==='feedback'&&location.origin!=='http://127.0.0.1:18746'){
    p.setData({offline:true})
    p.submitFeedback=()=>window.open('http://127.0.0.1:18746/#feedback?from='+encodeURIComponent(p.data.source),'_blank','noopener,noreferrer')
  }
  const realStore=store
  if(a.scratch)store=a.scratch
  p.onShow?.()
  store=realStore
  if(key==='permission')p.onCameraError()
  if(key==='add')p.addIngredientNew()
  if(key==='scan')p.handleAiResult(JSON.stringify({ingredients:['鸡蛋','番茄','甜椒','牛肉','土豆']}))

  draw()
  p.onReady?.()
}
function simulateResult(p,scan,done,fail) {
  if (p.data.shot.src!=='/images/tofu.png') {
    p.cancelScan()
    p.setData({error:'相册照片只在本地预览。点「自己写」记下这道菜。'})
    return
  }
  setTimeout(()=>{if(active.p===p&&scan===p.scan)done(demoRecipe())},850)
}
function demoScan(p){
  p.startScan()
  const scan=p.scan
  setTimeout(()=>{
    if(active?.p!==p||scan!==p.scan)return
    p.handleAiResult(JSON.stringify({ingredients:['番茄','鸡蛋','青椒']}))
    draw(current.contentDocument.documentElement.scrollTop)
  },900)
}

function draw(y=0) {
  const a=active
  a.body=html($gwx('./pages/'+a.name+'/'+a.name+'.wxml')(deep(a.p.data)))
  nav.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.id===a.key))
  select.value=a.key
  // IFRAME
  if(a.name==='fridge')body.head.insertAdjacentHTML('beforeend',`<style>
    .fridge-picker{position:relative}
    .fridge-picker:focus-within{outline:2px solid #996133;border-radius:8px}
    .fridge-picker input,.fridge-picker select{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
    .fridge-picker input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer}
  </style>`)
  const fit=el=>{el.style.height='auto';el.style.height=(el.scrollHeight+2)+'px'}
  body.querySelectorAll('textarea:not(#feedback-text)').forEach(fit)
  body.fonts.ready.then(()=>body.querySelectorAll('textarea:not(#feedback-text)').forEach(fit))
  body.documentElement.scrollTop=y
  if(a.name==='comments'&&a.p.data.focus)body.querySelector('#message')?.focus({preventScroll:true})
  body.onclick=event=>{
    const el=event.target.closest('[data-act]'); if(!el||el.disabled)return
    const act=el.dataset.act,index=Number(el.dataset.idx||0)
    if(act==='goBack'&&!['editor','calendar'].includes(a.name))return wx.navigateBack()
    if(act==='toggleSelect'&&event.detail>1)return
    const lastY=body.documentElement.scrollTop,realStore=store
    if(a.scratch)store=a.scratch
    if(typeof a.p[act]==='function')a.p[act]({currentTarget:{dataset:{index}}})
    store=realStore
    if(active===a)draw(['startMeal','closeDraft','saveMeal','goBack'].includes(act)||act==='postComment'&&!a.p.data.text?0:lastY)
  }
  body.onchange=event=>{
    if(event.target.closest('.fridge-picker'))draw(body.documentElement.scrollTop)
  }
body.oninput=event=>{
    const input=event.target
    if(a.name==='feedback'){
      a.p.typeFeedback({detail:{value:input.value}})
      body.querySelector('.count').textContent=input.value.length+' / 500'
      body.querySelector('.field-error')?.remove()
      return
    }
    if(a.name==='comments'){a.p.typeComment({detail:{value:input.value}});return}
    if(a.name==='meal'){
      if(input.tagName==='TEXTAREA')fit(input)
      a.p[input.dataset.field==='message'?'typeMessage':'typeAmount']({currentTarget:input,detail:{value:input.value}})
      return
    }
    if(['importer','calendar'].includes(a.name)&&input.dataset.field){
      if(input.tagName==='TEXTAREA')fit(input)
      a.p[a.name==='importer'?'typeImport':'typeMeal']({currentTarget:input,detail:{value:input.value}})
      if(a.name==='importer')body.querySelector('.error')?.remove()
      return
    }
    if(a.name==='editor'&&input.dataset.field){
      if(input.tagName==='TEXTAREA')fit(input)
      a.p.updateDraft({currentTarget:input,detail:{value:input.value}})
      return
    }
    if(input.dataset.field){
      const hadBatches=a.p.data.panel.batchLabels?.length>1
      a.p.editField({currentTarget:input,detail:{value:input.value}})
      body.querySelector('.field-error')?.remove()
      if(['name','unit'].includes(input.dataset.field)&&(hadBatches||a.p.data.panel.batchLabels?.length>1)){
        const {id,selectionStart}=input
        draw(body.documentElement.scrollTop)
        const field=current.contentDocument.getElementById(id)
        field.focus({preventScroll:true})
        field.setSelectionRange(selectionStart,selectionStart)
      }
    }
  }
  body.onkeydown=event=>{
    if(event.isComposing)return
    if(event.key==='Enter'&&event.target.id==='meal-name'){body.querySelector('[data-act=saveMeal]')?.click();return}
    if(event.key==='Enter'&&event.target.id==='message'){body.querySelector('[data-act=postComment]')?.click();return}
    if(event.key==='Enter'&&event.target.dataset.field)body.querySelector('[data-act=confirmPanel]')?.click()
    if(event.key==='Escape'&&a.p.data.panel)body.querySelector('[data-act=closePanel],.cancel-scan')?.click()
  }
  let hold
  function change(row){
    clearTimeout(hold)
    if(!row||a!==active||a.p.data.panel)return
    a.p.editIngredient({currentTarget:{dataset:{index:row.dataset.idx}}})
    draw(body.documentElement.scrollTop)
  }
  body.onpointerdown=event=>{
    const row=event.target.closest('[data-act=toggleSelect]')
    if(row)hold=setTimeout(()=>change(row),520)
  }
  body.onpointerup=body.onpointercancel=body.onscroll=()=>clearTimeout(hold)
  body.oncontextmenu=event=>{
    const row=event.target.closest('[data-act=toggleSelect]')
    if(row){event.preventDefault();change(row)}
  }

}
if(location.hash.startsWith('#feedback?'))openPage('feedback',{from:new URLSearchParams(location.hash.slice(10)).get('from')},false)
else start(location.hash==='#fridge'?'fridge':location.hash==='#meal'?'meal':location.hash==='#importer'?'importer':location.hash==='#calendar'?'calendar':location.hash==='#share'?'share':location.hash==='#hall'?'hall':location.hash==='#photo'?'camera':location.hash==='#book'?'mybook':location.hash==='#cook'?'cook':location.hash==='#match'?'match':'index')
