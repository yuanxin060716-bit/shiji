const {chromium}=require('playwright'),{pathToFileURL}=require('url'),sharp=require('sharp')
const w=__dirname
;(async()=>{
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true})
try{
const p=await browser.newPage({viewport:{width:1280,height:940},deviceScaleFactor:1})
p.on('pageerror',e=>console.log('error',e.message));p.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,240))})
await p.goto(pathToFileURL(w+'/interactive.html').href)
await p.waitForTimeout(250)
await p.screenshot({path:w+'/overall.png'})
const keys=await p.evaluate(()=>Object.keys(all))
let positions=[]
for(const [width,height] of [[390,844],[320,568],[430,932]]){
 await p.setViewportSize({width,height})
 const arr=[]
 for(const id of keys) {
  await p.evaluate(id=>start(id),id)
  const frame=p.frames()[1]
  if(id==='share')await frame.locator('.card-image').waitFor()
  if (['scan','add'].includes(id)) await p.waitForTimeout(240)
  const m=await frame.evaluate(async()=>{
   await document.fonts.ready
   await Promise.all([...document.images].map(img=>img.decode().catch(()=>{})))
   const rect=selector=>document.querySelector(selector)?.getBoundingClientRect()
   return {w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,missing:[...document.images].filter(x=>!x.naturalWidth).length,buttons:rect('.shortcuts')?.bottom,matched:rect('.matches')?.height}
  })
  if(m.w>width||m.missing||id==='index') console.log(id,width,m)
  if(width===390||id==='index'||id==='fridge'||id==='camera'||id==='add'||id==='scan'){
    await p.evaluate(()=>document.querySelector('select').style.display='none')
    const input=await p.screenshot({path:w+'/'+id+width+'.png'})
    if(width===390)arr.push({input,left:(arr.length%4)*width,top:Math.floor(arr.length/4)*height})
  }
 }
 if(width===390)await sharp({create:{width:width*4,height:height*Math.ceil(arr.length/4),channels:3,background:'white'}}).composite(arr).png().toFile(w+'/all.png')
}
}finally{await browser.close()}
})()


