const assert=require('node:assert/strict'),path=require('node:path')
const make=name=>{
  let page
  global.Page=obj=>page=obj
  const file=path.resolve('pages/'+name+'/'+name+'.js')
  delete require.cache[file]
  require(file)
  page.setData=values=>Object.assign(page.data,values)
  return page
}
let payload,nav,write,settings=0,exported,stored=null,lines=[]
const calls=[],ctx=new Proxy({measureText:s=>({width:[...s].length*31}),fillText:text=>lines.push(text)},{
 get:(obj,key)=>obj[key]||(()=>{})
})
const canvas={
 getContext:()=>ctx,
 createImage:()=>({
   width:600,height:400,
   set src(path){calls.push(path);if(path.includes('gone'))this.onerror();else this.onload()}
 })
}
global.wx={
 getStorageSync:()=>[],getMenuButtonBoundingClientRect:()=>null,
 navigateTo:o=>{nav=o.url;o.success({eventChannel:{emit:(k,data)=>{assert.equal(k,'card');payload=data}}})},
 createSelectorQuery:()=>({select(){return this},node(){return this},exec(cb){cb([{node:canvas}])}}),
 canvasToTempFilePath:o=>{exported=o},
 saveImageToPhotosAlbum:o=>{stored=o;write=o.filePath},
 openSetting:()=>{settings++}
}
const tick=()=>new Promise(resolve=>setImmediate(resolve))
;(async()=>{
 const detail=make('result')
 detail.onLoad({result:encodeURIComponent(JSON.stringify({
   dishName:'番茄炒蛋',recipeId:'fridge_番茄炒蛋',note:'不公开的笔记',likes:33,comments:['不公开的留言'],missing:['番茄'],matchRate:80
 }))})
 detail.changeServings({currentTarget:{dataset:{index:1}}})
 detail.openShareCard()
 assert.equal(nav,'/pages/share/share')
 assert.equal(payload.servings,3)
 assert.match(payload.ingredients,/番茄 3 个、鸡蛋 6 个、食用油 30 毫升/)
 assert(!/不公开|note|likes|comments|missing|matchRate/.test(JSON.stringify(payload)))
 const share=make('share')
 let receive
 share.getOpenerEventChannel=()=>({on:(_,cb)=>receive=cb})
 share.onLoad({})
 share.onReady()
 assert(!exported)
 receive(payload)
 await tick()
 assert.equal(exported.destWidth,1080)
 assert.equal(exported.destHeight,1440)
 assert(!lines.includes('做法'))
 share.saveCard()
 assert.equal(write,undefined)
 exported.success({tempFilePath:'sticker.png'})
 assert.equal(share.data.withRecipe,false)
 share.toggleRecipe()
 assert(exported.destHeight>1440)
 assert(lines.includes('做法')&&lines.join('').includes('番茄 3 个'))
 assert(!lines.some(line=>/^[、，。]/.test(line)))
 exported.fail()
 assert.equal(share.data.file,'sticker.png')
 assert(!share.data.withRecipe&&!share.data.busy)
 share.toggleRecipe()
 exported.success({tempFilePath:'recipe.png'})
 share.saveCard()
 assert.equal(write,'recipe.png')
 const saving=stored
 share.saveCard()
 assert.equal(stored,saving)
 stored.fail({errMsg:'saveImageToPhotosAlbum:fail auth deny'})
 stored.complete()
 assert(!share.data.busy&&share.data.panel)
 share.closePanel()
 assert.equal(settings,0)
 share.saveCard()
 stored.fail({errMsg:'saveImageToPhotosAlbum:fail auth denied'})
 stored.complete()
 share.confirmPanel()
 assert.equal(settings,1)
 share.saveCard()
 stored.fail({errMsg:'saveImageToPhotosAlbum:fail cancel'})
 stored.complete()
 assert.match(share.data.notice,/取消/)
 share.saveCard()
 stored.success()
 stored.complete()
 assert.match(share.data.notice,/已保存/)
 assert(!share.data.busy)
 share.onUnload()
 for(const src of ['/session/gone.png','https://example.invalid/photo.png']){
  const page=make('share')
  page.getOpenerEventChannel=()=>({on:(_,cb)=>cb({...payload,shot:{src,style:'film'}})})
  page.onLoad({});page.onReady()
  await tick()
  assert(!page.card.shot)
  assert.match(page.data.notice,/插画/)
  assert(!calls.some(s=>s.startsWith('https:')))
  exported.success({tempFilePath:'simple.png'})
  page.card.steps=['步骤'.repeat(1100)]
  page.toggleRecipe()
  assert.match(page.data.notice,/太长/)
  assert(!page.data.withRecipe&&!page.data.busy)
  page.onUnload()
 }
 const gone=make('share')
 gone.getOpenerEventChannel=()=>({on:(_,cb)=>cb(payload)})
 gone.onLoad({});gone.onReady();gone.onUnload()
 await tick()
 assert(!gone.data.file)
 console.log('PASS recipe privacy, portions, both load orders, photo fallback, album permission/retry, cancellation, long recipes and early return')
})()
