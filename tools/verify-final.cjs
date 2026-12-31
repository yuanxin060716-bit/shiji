const fs=require('fs'), vm=require('vm'), path=require('path')
const w=__dirname, read=f=>fs.readFileSync(f,'utf8')
const context={window:{},console}
vm.runInNewContext(read(w+'/render.js'),context)
const wx={},store={},helpers=require(path.resolve('pages/recipes.js'))
global.wx=wx
const clone=x=>JSON.parse(JSON.stringify(x))
let url
Object.assign(wx,{
 getStorageSync:k=>store[k]&&clone(store[k]),
 getStorage:({key,success})=>success({data:clone(store[key]||[])}),
 setStorageSync:(k,v)=>store[k]=clone(v),
 setStorage:({key,data})=>store[key]=clone(data),
 showToast(){}, setNavigationBarTitle(){},navigateTo:o=>url=o.url,
 getMenuButtonBoundingClientRect:()=>({top:40,height:32})
})
function page(name,options={}){
 let p
 vm.runInNewContext(read('pages/'+name+'/'+name+'.js'),{wx,Page:obj=>p=obj,clearTimeout,setTimeout,require:require("module").createRequire(path.resolve("pages/"+name+"/"+name+".js")),console})
 p.setData=function(values){
  for (const [k,v] of Object.entries(values)) {
    const keys=k.replace(/\[(\d+)\]/g,'.$1').split('.')
    const last=keys.pop()
    keys.reduce((obj,field)=>obj[field],this.data)[last]=v
  }
 }
 p.onLoad?.(options);p.onShow?.()
 return p
}
const assert=require('assert').strict
const e=i=>({currentTarget:{dataset:{index:i}}})
const current=()=>page('result',Object.fromEntries(url.split('?')[1].split('&').map(s=>s.split('='))))
const app=JSON.parse(read('app.json'))
for (const route of app.pages){
 const name=route.split('/')[1]
 const p=page(name)
 const bindings=[...(read(route+'.wxml')+(name==='index'?'':read('pages/journal.wxml'))).matchAll(/\b(?:bind|catch)\w+="(\w+)"/g)]
 for (const m of bindings) assert.equal(typeof p[m[1]],'function',m[1])
 const vdom=context.$gwx('./'+route+'.wxml')(p.data)
 assert(vdom.children.length);if(name!=='index'){assert.equal(vdom.children[0].attr.class,'journal-nav');assert(p.data.navTitle)}
 JSON.parse(read(route+'.json'))
 for(const [,file] of read(route+'.wxml').matchAll(/src="\/(images\/[^"]+)"/g))assert(fs.existsSync(file),file)
 console.log('PASS',route,bindings.length,'events')
}
const home=page('index')
for(const [act,dest] of Object.entries({goToMyBook:'mybook',goToCamera:'camera',goToHall:'hall',goToFridge:'fridge'})){
 home[act]();assert.equal(url,'/pages/'+dest+'/'+dest)
}
const hall=page('hall')
hall.viewRecipe(e(0))
const dish=current()
assert.equal(dish.data.name,'秘制大盘鸡')
assert.equal(dish.data.steps.length,6)
assert.equal(dish.data.steps[0],'鸡肉切块焯水备用')
dish.saveToMybook()
hall.onShow()
assert(hall.data.friendsRecipes[0].saved)
hall.stealRecipe(e(0));assert.equal(store.myRecipes.length,1)
hall.stealRecipe(e(1));assert.equal(store.myRecipes.length,2)
const book=page('mybook')
assert.equal(book.data.recipes[0].dishName,'地三鲜')
book.viewRecipe(e(0));assert(current().data.saved)

book.deleteRecipe(e(0));assert.equal(store.myRecipes.length,2)
book.closePanel();assert.equal(store.myRecipes.length,2)
book.deleteRecipe(e(0));assert(book.data.panel.danger);book.confirmPanel();assert.equal(store.myRecipes.length,1)
console.log('PASS home navigation, hall details, save, duplicate, delete/cancel')
store.myRecipeList=[{id:'old-a',name:'番茄炒蛋'}]
store['old-a']={id:'old-a',name:'番茄炒蛋',ingredients:['番茄','鸡蛋'],steps:['① 打蛋','② 炒熟']}
book.onShow()
assert.equal(book.data.recipes.length,2)
book.viewRecipe(e(1))
assert.equal(current().data.steps[1],'炒熟')
assert(current().data.saved)
book.deleteRecipe(e(1));book.confirmPanel();assert.equal(store.myRecipes.length,1);assert.equal(store.myRecipeList.length,0)
console.log('PASS legacy fridge collection compatibility, independent removal')
store.fridgeIngredients=['番茄','鸡蛋','土豆']
const fridge=page('fridge')
assert(!fridge.data.hasSelected)
fridge.toggleSelect(e(0));assert(fridge.data.hasSelected)
fridge.qtyPlus(e(0));assert.equal(fridge.data.ingredients[0].quantity,2)
fridge.qtyMinus(e(0));fridge.toggleSelect(e(0));assert(!fridge.data.hasSelected)
fridge.toggleSelect(e(0));fridge.toggleSelect(e(1))
fridge.cookWithSelected()
const matches=current()
const pair=matches.data.matchedRecipes.find(item=>item.name==='番茄炒蛋')
assert(!pair.ready && pair.hint.includes('番茄 1个') && pair.hint.includes('鸡蛋 3个'))
assert(matches.data.matchedRecipes.length>=5)
assert.equal(matches.data.chosen,'番茄、鸡蛋')
matches.viewRecipeDetail(e(matches.data.matchedRecipes.indexOf(pair)))
const egg=current()
assert.equal(egg.data.name,'番茄炒蛋')
assert.equal(egg.data.ingredients,'番茄、鸡蛋')
egg.saveToMybook()
book.onShow();assert.equal(book.data.recipes[0].dishName,'番茄炒蛋')
book.viewRecipe(e(0));assert(current().data.saved)
fridge.qtyMinus(e(1));fridge.closePanel();assert.equal(fridge.data.ingredients.length,3);fridge.qtyMinus(e(1));fridge.confirmPanel();fridge.qtyMinus(e(0));fridge.confirmPanel();assert(!fridge.data.hasSelected)
const field=(field,value)=>fridge.editField({currentTarget:{dataset:{field}},detail:{value}})
fridge.addIngredientNew()
fridge.confirmPanel();assert(fridge.data.panel.error)
field('name','土豆');assert.equal(fridge.data.panel.batchLabels.length,2);assert.equal(fridge.data.panel.batch,0)
field('name','鸡肉');field('qty','0');fridge.confirmPanel();assert.match(fridge.data.panel.error,/正整数/)
field('qty','2');fridge.confirmPanel()
assert(!fridge.data.panel)
assert.equal(fridge.data.ingredients[1].quantity,2)
fridge.editIngredient(e(1));field('name','芦笋');field('qty','3');fridge.confirmPanel()
assert.equal(store.fridgeIngredients[1].name,'芦笋')
assert.equal(store.fridgeIngredients[1].quantity,3)
fridge.smartMatch(['芦笋'])
assert(fridge.data.panel.single);fridge.confirmPanel();assert(!fridge.data.panel)
fridge.startScan();assert(fridge.data.panel.busy)
fridge.handleAiResult('{"ingredients":["番茄","鸡蛋"]}')
assert.equal(fridge.data.panel.scanItems.map(i=>i.name).join('、'),'番茄、鸡蛋')
fridge.closePanel();assert.equal(fridge.data.ingredients.length,2)
fridge.handleAiResult('{"ingredients":["番茄","鸡蛋"]}');fridge.confirmPanel()
assert.equal(fridge.data.ingredients.length,2);assert(fridge.data.panel.error)
for(let i=0;i<2;i++){field('scanItems['+i+'].qty','1');field('scanItems['+i+'].unit','个')}
fridge.confirmPanel()
assert.equal(fridge.data.ingredients.length,4)
fridge.startScan();fridge.handleAiResult('not-json');assert.equal(fridge.data.panel.action,'重新识别')
assert.equal(matches.data.navTitle,'冰箱配菜')
let nav=''
global.getCurrentPages=()=>[1,2]
wx.navigateBack=()=>nav='back';wx.reLaunch=({url})=>nav=url
book.goBack();assert.equal(nav,'back')
global.getCurrentPages=()=>[1]
book.goBack();assert.equal(nav,'/pages/index/index')
console.log('PASS navigation, legacy fridge conversion, stepper, add/edit, validation, toggle, deletion, confirmation, failed scan, no matches, save')

const cam=page('camera')
cam.toggleFlash();assert.equal(cam.data.flash,'on')
cam.onCameraError();assert(cam.data.cameraError);cam.retryCamera();assert(!cam.data.cameraError)
wx.createCameraContext=()=>({takePhoto:opt=>{opt.success({tempImagePath:'wxfile://demo.jpg'});opt.complete()}})
let task
wx.compressImage=opt=>opt.success({tempFilePath:'compressed.jpg'});wx.getFileSystemManager=()=>({readFile:o=>o.success({data:'abc'})});wx.request=opt=>{task=opt;return {abort(){}}}
cam.takePhoto();assert(cam.data.shot);cam.recognize();assert(cam.data.busy)
const photo={dishName:'家常豆腐',ingredients:[{name:'豆腐',quantity:100,unit:'克'}],steps:['1. 准备','2. 烹饪'],calories:100}
let checked
cam.openEditor=recipe=>{checked=recipe}
task.success({data:{output:{choices:[{message:{content:[{text:JSON.stringify(photo)}]}}]}}})
assert(!cam.data.busy&&checked.dishName===photo.dishName)
cam.recognize();task.success({data:'bad response'});assert(!cam.data.busy&&cam.data.shot&&cam.data.error)
console.log('PASS mocked camera success and retry')
const db=require(path.resolve('pages/menu')).builtins.map(r=>r.name)
assert.equal(db.length,15)
for(const name of db){
 const f=helpers.illustration(name)
 assert(!f.includes('.svg')&&fs.existsSync('.'+f),name)
}
console.log('PASS 15 recipe images')

const scan=page('fridge')
let aborted=false
wx.request=options=>({abort(){aborted=true;options.fail({errMsg:'abort'})}})
scan.startScan();scan.callAiApi('demo')
scan.onUnload()
assert(aborted)
assert(!scan.scan)
console.log('PASS: leaving a pending fridge scan stops it without a new retry')

