const {chromium}=require('playwright'),{pathToFileURL}=require('url')
const w=__dirname
;(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true})
 try{
 const page=await browser.newPage({viewport:{width:1314,height:930},deviceScaleFactor:1.25})
 await page.goto(pathToFileURL(w+'/interactive.html').href+'#cook')
 await page.evaluate(async()=>{
   document.querySelector('main').style.display='none'
   document.body.style.cssText="display:grid;grid-template-columns:repeat(3,394px);justify-content:center;gap:30px;align-content:center;height:100vh;background:#e8e1d7"
   for(const stage of ['detail','card','recipe']){
     const panel=document.createElement('iframe')
     panel.style.cssText="display:block;width:394px;height:848px;border-radius:40px;box-shadow:0 12px 32px #5f4d3720;border:2px solid #fff9"
     document.body.append(panel)
     if(stage!=='detail'){
       current.contentDocument.querySelector(stage==='card'?'[data-act=openShareCard]':'[data-act=toggleRecipe]').click()
       while(!current.contentDocument.querySelector('.card-image'))await new Promise(resolve=>setTimeout(resolve,25))
     }
     const doc=panel.contentDocument
     doc.open()
     doc.write('<!DOCTYPE html>'+current.contentDocument.documentElement.outerHTML)
     doc.close()
     await doc.fonts.ready
     await Promise.all([...doc.images].map(i=>i.decode()))
     if(stage==='recipe')doc.documentElement.scrollTop=doc.documentElement.scrollHeight
   }
 })
 await page.screenshot({path:w+'/share-overview.png'})
 }finally{await browser.close()}
})()
