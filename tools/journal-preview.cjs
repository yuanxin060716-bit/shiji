const fs=require('fs'),w=__dirname,read=f=>fs.readFileSync(f,'utf-8').replace(/\r\n/g,'\n')
const base=read(w+'/journal-html.cjs')
const menu={index:['首页','index'],camera:['拍照识菜','camera'],sticker:['照片贴纸','camera'],review:['核对菜谱','editor'],waiting:['识别中','camera'],dish2:['菜谱详情','result'],share:['美食分享卡','share'],mybook:['我的谱本','mybook'],importer:['链接导入','importer'],calendar:['美食日历','calendar'],meal:['这一餐','meal'],editor:['手写菜谱','editor'],note:['做菜笔记','result'],fridge:['我的冰箱','fridge'],match:['冰箱配菜','result'],hall:['好友厨房','hall'],friend:['好友主页','hall'],comments:['厨房留言','comments'],'empty-fridge':['冰箱空页','fridge'],'empty-book':['谱本空页','mybook'],add:['添加食材','fridge'],scan:['确认录入','fridge'],permission:['相机提示','camera'],unavailable:['菜谱异常','result']}
menu.feedback=['使用反馈','feedback']
const all={},styles={},files={}
for(const [id,[label,name]] of Object.entries(menu)){
 const f='pages/'+name+'/'+name
 all[id]={name,label,title:JSON.parse(read(f+'.json')).navigationBarTitleText||''}
 styles[name]=read(f+'.wxss')
}
const css=read('images/note.wxss')+'\n'+read('app.wxss').replace(/@import .*;/g,'')
for(const f of fs.readdirSync('images'))if(/\.(png|svg)$/.test(f))files['/images/'+f]='data:image/'+(f.endsWith('svg')?'svg+xml':'png')+';base64,'+(f.endsWith('svg')?Buffer.from(read('images/'+f)):fs.readFileSync('images/'+f)).toString('base64')
files['example-cover']=read(w+'/example-cover.txt').trim()
const code=[]
for(const name of Object.keys(styles)){
 let src=read('pages/'+name+'/'+name+'.js')
 if(name==='feedback'){
   src=src.replace("require('../../config.local.js').feedbackUrl || ", '').replace('wx.request(', 'feedbackPreview(')
 }
 if(name==='importer'){
   const recipe=read('pages/importer/recipe.js').replace('module.exports = { shareLink, recipeDraft }','')
     .replace("require('../ingredients')",'ingredientTools')
   src=src.replace("const { shareLink, recipeDraft } = require('./recipe')",()=>recipe)
     .replace("require('../../config.local.js').importUrl || ", '')
     .replace('wx.request(', 'importPreview(').replace('offline: false', "offline: location.protocol==='file:'")
 }
 if(name==='share'){
   const poster=read('pages/share/poster.js').replace('module.exports =','const drawPoster =')
   src=src.replace("const drawPoster = require('./poster')",()=>poster)
     .replace('已保存到相册','已开始下载')
 }
if(name==='fridge')src=src.slice(0,src.indexOf('  takePhoto:'))+'  takePhoto(){ demoScan(this) },\n'+src.slice(src.indexOf('  handleAiResult:'))
 if(name==='fridge')src=src.replace('拍摄后，照片会发给通义千问识别食材。','预览使用示例食材，不会上传照片。小程序拍摄后会发给通义千问识别。')
 if(name==='camera'){
    src=src.slice(0,src.indexOf('  requestRecipe:'))+'  requestRecipe(scan,done,fail){ simulateResult(this,scan,done,fail) }\n}))'
    src=src.replace('自己写只在本机保存。点 AI 识菜会把照片发送给通义千问。','预览仅模拟示例菜识别。相册照片可手写保存，不会上传。')
 }
 src=src.replace("require('../menu')",'menuTools').replace("require('../kitchen')",'kitchenTools').replace("require('../photo')",'photoTools').replace("require('../fridge/directions')",'cookbook').replace("require('../recipes')",'helpers').replace("const journal = require('../journal')",'').replace(/^\s*\/\/.*$/gm,'')

 code.push(name+':(Page)=>{'+src+'}')
}
const data=JSON.stringify({all,styles,files,css}).replace(/</g,'\\u003c')
const shell=read(w+'/journal-frame.html')
const feature=shell.slice(0,shell.indexOf('let historyStack')).replace('/*DATA*/',()=>data).replace('SOURCEINFO',()=>[read(w+'/source.txt'),read('LICENSE'),read(w+'/xiaolai-OFL.txt')].join('\n\n'))
const renderHTML=base.replace('if(a.disabled)',"if(a.bindopensetting)args+=' data-act=\"retryCamera\"';if(a.disabled)")
const templates=read(w+'/render.js').replaceAll('自己写只在本机保存。点 AI 识菜会把照片发送给通义千问。','相册照片只在本地预览，可点「自己写」记录。AI 识菜使用示例菜。')
const shellJS=read('pages/journal.js').replace('module.exports = ','')
const cookbook=read('pages/fridge/directions.js').replace('module.exports =','const cookbook =')
const photoLib=read('pages/photo.js').replace('module.exports =','return ')
const logic=read('pages/recipes.js').replace("require('./fridge/directions')",'cookbook').replace('module.exports =','return ')
const socialCode=read('pages/kitchen.js').replace("require('./fridge/directions')",'cookbook').replace("require('./recipes')",'helpers').replace('module.exports =','return ')
const ingredientCode=read('pages/ingredients.js').replace('module.exports =','return ')
const menuCode=read('pages/menu.js').replace("require('./fridge/directions')",'cookbook').replace("require('./recipes')",'helpers').replace("require('./kitchen')",'kitchenTools').replace("require('./ingredients')",'ingredientTools').replace('module.exports =','return ')
const inFrame=shell.slice(shell.indexOf('  const body=current.'),shell.indexOf('  body.onclick='))
const source=feature+renderHTML+'\n'+shellJS+'\nconst photoTools=(()=>{'+photoLib+'})()\n'+cookbook+'\nconst helpers=(()=>{'+logic+'})()\nconst kitchenTools=(()=>{'+socialCode+'})()\nconst ingredientTools=(()=>{'+ingredientCode+'})()\nconst menuTools=(()=>{'+menuCode+'})()\nconst pages={'+code.join(',\n')+'}\n'+templates+'\n'+read(w+'/journal-demo.js').replace('// IFRAME',()=>inFrame)+'</script></html>'
if(/Bearer |sk-[a-f0-9]{10}|uploadFile|wx.request|aliyuncs|wxfile:|wx[a-f0-9]{16}/i.test(source))throw Error('Unexpected network data')
fs.writeFileSync(w+'/interactive.html',source)
console.log('Safe offline HTML',source.length)


