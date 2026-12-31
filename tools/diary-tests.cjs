const assert=require('node:assert/strict')
const path=require('node:path')
const {shareLink,recipeDraft}=require(path.resolve('pages/importer/recipe.js'))
const {validate}=require(path.resolve('local-import/server.cjs'))
const {cookingSteps}=require(path.resolve('pages/recipes.js'))
const link=shareLink('这碗番茄肥牛饭，香到失去理智！ 10分钟有手就会速成... https\\://xhslink.com/o/7TqqMohxk0I 【小红书】')
assert.equal(link.path,'https://xhslink.com/o/7TqqMohxk0I')
assert.equal(shareLink('http://xhslink.com/a/abc123?foo=1').path,'https://xhslink.com/a/abc123')
assert.equal(shareLink('https://www.xiaohongshu.com/explore/6a19301e0000000006030f51?xsec_token=demo').id,'6a19301e0000000006030f51')
assert.equal(shareLink(link.path+' '+link.path),null)
assert.equal(shareLink('https://xhslink.com.bad.example/o/xyz'),null)
for(const bad of ['http://localhost','https://xhslink.com:1234/o/xyz','https://xhslink.com@elsewhere.invalid/','https://www.xiaohongshu.com/login','https://xhslink.com.example.org/o/abc']){
 assert.throws(()=>validate(bad,false))
 assert.throws(()=>validate(bad,true))
}
assert.equal(recipeDraft({title:'好吃的菜',description:'点个赞吧！',captions:[]},link).steps.length,0)
const dish=recipeDraft({title:'鸡蛋羹',description:'食材：鸡蛋2个、水\n步骤：1.打散鸡蛋。\n2. 加水蒸熟。'},link)
assert.equal(dish.dishName,'鸡蛋羹')
assert.deepEqual(cookingSteps(dish.steps),['打散鸡蛋','加水蒸熟'])
assert.deepEqual(cookingSteps('1.5勺酱油\n2. 拌匀'),['1.5勺酱油','拌匀'])
let store={},request,redirected=false,removed=[]
global.wx={
 getMenuButtonBoundingClientRect:()=>null,getStorageSync:k=>store[k],
 setStorageSync:(k,v)=>store[k]=v,navigateTo:()=>{redirected=true},
 request:o=>{request=o;return {abort:()=>o.fail()}},
 env:{USER_DATA_PATH:'/session'},
 getFileSystemManager:()=>({
   copyFile:o=>o.success(),unlink:o=>removed.push(o.filePath),
   writeFile:o=>{assert.equal(o.encoding,'base64');o.success()}
 })
}
function page(name){
 let p
 global.Page=source=>p=source
 require(path.resolve('pages/'+name+'/'+name+'.js'))
 p.setData=patch=>Object.assign(p.data,patch)
 p.onLoad({})
 return p
}
const importer=page('importer')
importer.data.share=link.url
importer.generate()
assert(importer.data.busy)
importer.cancelImport()
request.success({statusCode:200,data:{id:'abc',title:'菜名',description:'做法：加入水。倒入锅里。'}})
assert(!redirected&&!importer.data.busy)
importer.generate()
request.fail()
assert(importer.data.error&&importer.data.share===link.url)
importer.generate()
request.success({statusCode:422,data:{error:'需登录'}})
assert.equal(importer.data.error,'需登录')
assert(!redirected)
const warning={statusCode:200,data:{id:'6a19301e0000000006030f51',needsConfirmation:true}}
importer.generate()
request.success(warning)
assert.equal(importer.data.panel.action,'继续识别')
const firstRequest=request
importer.closePanel()
assert.equal(request,firstRequest)
assert.equal(importer.data.share,link.url)
importer.generate()
request.success(warning)
importer.confirmPanel()
assert.deepEqual(request.data,{url:link.url,confirmedId:warning.data.id})
request.success({statusCode:200,data:{id:warning.data.id,title:'剪辑教程',captions:['鸡蛋打散','倒入锅中炒熟','撒上葱花']}})
assert(redirected&&!importer.data.panel)
redirected=false
importer.generate()
assert(!request.data.confirmedId)
importer.onUnload()
request.success({statusCode:200,data:{id:'abc',title:'菜名',description:'做法：炒熟。出锅。'}})
assert(!redirected)
const diary=page('calendar')
diary.today='2024-03-02';diary.selectDate('2024-02-29')
assert.equal(diary.data.days.filter(d=>d.number).length,29)
assert.equal(diary.data.days.findIndex(d=>d.number===1),3)
diary.turnMonth({currentTarget:{dataset:{index:1}}})
assert.equal(diary.data.date,'2024-03-02')
diary.chooseDay({currentTarget:{dataset:{index:diary.data.days.findIndex(d=>d.number===3)}}})
assert.equal(diary.data.date,'2024-03-02')
diary.selectDate('2023-12-31')
diary.turnMonth({currentTarget:{dataset:{index:1}}})
assert.equal(diary.data.date,'2024-01-01')
diary.startMeal()
diary.data.photo='/tmp/test.png'
diary.data.draft.name='小炒肉'
const save=wx.setStorageSync
wx.setStorageSync=()=>{throw Error('full')}
diary.saveMeal()
assert(!diary.data.saving&&diary.data.draft.name==='小炒肉')
assert.equal(removed.length,1)
wx.setStorageSync=save
store.myRecipes=[{recipeId:'a',dishName:'小炒肉'},{recipeId:'b',dishName:'小炒肉'}]
diary.saveMeal()
assert.equal(store.shijiMeals[0].recipeId,'')
assert(!diary.data.draft)
diary.deleteMeal({currentTarget:{dataset:{index:0}}})
diary.confirmPanel()
assert.equal(store.myRecipes.length,2)
assert.equal(store.shijiMeals.length,0)
assert.equal(removed.length,2)
diary.onUnload()
console.log('PASS URL validation, article parsing, no late import, failure recovery, leap day, year rollover, photo rollback and independent deletion')
