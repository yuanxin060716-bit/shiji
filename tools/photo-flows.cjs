const assert=require('assert').strict,path=require('path'),fs=require('fs'),vm=require('vm')
const read=name=>fs.readFileSync(name,'utf8')
const harness=read(__dirname+'/verify-final.cjs')
const head=harness.slice(0,harness.indexOf("const app=JSON")).replace(" p.onLoad?.(options);"," p.getOpenerEventChannel=()=>channel; p.onLoad?.(options);")
const tests=String.raw`
const files=new Set(),unlinks=[],events={}
const channel={on:(name,cb)=>events[name]=cb,emit:(name,arg)=>events[name](arg)}
const camera=page('camera')
let requests=0,request,copy,raw,editor,redirect
wx.env={USER_DATA_PATH:'local://data'}
wx.getFileSystemManager=()=>({
  readFile:o=>o.success({data:'iVBOR_test'}),
  copyFile:o=>{copy=o},
  unlink:o=>{files.delete(o.filePath);unlinks.push(o.filePath)}
})
wx.chooseMedia=o=>{assert.equal(o.sourceType[0],'album');o.success({tempFiles:[{tempFilePath:'album.jpg'}]});o.complete()}
wx.compressImage=o=>{raw=o}
wx.request=o=>{requests++;request=o;return {abort(){o.fail({errMsg:'abort'})}}}
wx.navigateTo=o=>{
  if(!o.url.includes('?capture')){ url=o.url;return }
  Object.assign(events,o.events)
  editor=page('editor',{capture:1})
  o.success({eventChannel:channel})
}
wx.navigateBack=()=>{editor.onUnload();camera.onShow()}
wx.redirectTo=o=>{redirect=o.url}
camera.onCameraError()
camera.chooseAlbum()
assert.equal(camera.data.shot.src,'album.jpg')
assert.equal(requests,0)
camera.recognize()
const compress=raw
camera.cancelScan()
compress.success({tempFilePath:'aborted'})
assert.equal(requests,0)
camera.recognize()
raw.success({tempFilePath:'demo'})
const stale=request
camera.cancelScan()
camera.preview('new.jpg')
stale.success({data:{output:{text:'{"dishName":"stale"}'}}})
assert(!editor&&camera.data.shot.src==='new.jpg'&&!camera.data.busy&&!camera.data.error)
camera.recognize()
raw.success({tempFilePath:'demo'})
request.fail({})
assert(camera.data.error&&camera.data.shot.src==='new.jpg')
camera.pickStyle(e(1));camera.writePhoto()
assert.equal(editor.data.shot.style,'film')
assert(!editor.data.reviewing)
editor.updateDraft({currentTarget:{dataset:{field:'dishName'}},detail:{value:'我的晚饭'}})
editor.saveDraft()
copy.fail({})
assert(!editor.saving&&editor.data.shot.src==='new.jpg'&&!store.myRecipes)
const originalSet=wx.setStorageSync
wx.setStorageSync=()=>{throw Error('quota')}
editor.saveDraft()
files.add(copy.destPath)
copy.success()
assert.equal(files.size,0)
assert(unlinks.length===1&&!unlinks.includes('new.jpg'))
assert(!editor.saving)
wx.setStorageSync=originalSet
editor.saveDraft()
const first=copy
editor.saveDraft()
assert.equal(first,copy)
files.add(copy.destPath)
copy.success()
assert(redirect.includes('bookId=photo_'))
assert.equal(store.myRecipes.length,1)
const book=page('mybook')
assert.equal(book.data.recipes[0].shot.src,copy.destPath)
book.viewRecipe(e(0))
assert.equal(current().data.shot.style,'film')
book.deleteRecipe(e(0));book.closePanel();assert.equal(files.size,1)
book.deleteRecipe(e(0));book.confirmPanel()
assert.equal(files.size,0);assert.equal(store.myRecipes.length,0)
assert(unlinks.every(f=>f.startsWith('local://data/shiji-photo_')))
camera.preview('sample.jpg')
camera.recognize()
raw.success({tempFilePath:'compressed'})
assert.equal(request.data.model,'qwen-vl-plus')
assert(request.data.input.messages[0].content[0].image.startsWith('data:image/png;base64,'))
request.success({data:{output:{text:'{"dishName":"芝士面","calories":268,"steps":["煮面","拌匀"],"ingredients":[{"name":"面","amount":100,"unit":"克"}]}'}}})
assert(editor.data.reviewing&&editor.data.draft.ingredients==='面 100 克'&&editor.data.draft.steps.includes('\n')&&editor.data.draft.calories==='268 千卡')
editor.updateDraft({currentTarget:{dataset:{field:'dishName'}},detail:{value:'快手芝士面'}})
editor.saveDraft()
files.add(copy.destPath);copy.success()
assert.equal(store.myRecipes[0].dishName,'快手芝士面')
assert.equal(store.myRecipes[0].steps.length,2)
assert.equal(store.myRecipes[0].shot.src,copy.destPath)
console.log('PASS: album/no upload, canceled compression and late reply, retry, review, photo copy, rollback, reopening and removal')
`
vm.runInNewContext(head+tests,{__dirname,__filename,require,global,console,setTimeout,clearTimeout,process})
