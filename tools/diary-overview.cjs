const {chromium}=require('playwright'),{pathToFileURL}=require('url')
const w=__dirname
;(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true})
 try{
 for(const mode of ['calendar','importer']){
   const page=await browser.newPage({viewport:{width:1314,height:930},deviceScaleFactor:1.25})
   await page.goto(pathToFileURL(w+'/interactive.html').href+'#'+mode)
   await page.evaluate(async mode=>{
     document.querySelector('main').style.display='none'
     document.body.style.cssText="display:grid;grid-template-columns:repeat(3,394px);justify-content:center;gap:30px;align-content:center;height:100vh;background:#e8e1d7"
     const click=act=>current.contentDocument.querySelector('[data-act='+act+']').click()
     const pause=n=>new Promise(resolve=>setTimeout(resolve,n))
     if(mode==='calendar'){
       store.shijiMeals[0].shot={src:'/images/vegetables.png',style:'round'}
       store.shijiMeals.find((item,i)=>i>0&&item.recipeId==='hall_002').note='茄子切得太小，炒完有点软。'
       active.p.selectDate(active.p.today)
       draw()
     }
     for(let stage=0;stage<3;stage++){
       if(mode==='importer'&&stage===1){click('generate');await pause(700)}
       if(mode==='importer'&&stage===2){click('saveDraft');click('viewRecipe')}
       if(mode==='calendar'&&stage===1){
         click('startMeal')
         active.p.setData({photo:'/images/egg.png',draft:{name:'番茄炒蛋',note:'下次想把番茄炒得再软一点。'}})
         draw()
       }
       if(mode==='calendar'&&stage===2){start('note');click('toggleHistory')}
       const panel=document.createElement('iframe')
       panel.style.cssText="display:block;width:394px;height:848px;border-radius:40px;box-shadow:0 12px 32px #5f4d3720;border:2px solid #fff9"
       document.body.append(panel)
       const doc=panel.contentDocument
       doc.open()
       doc.write('<!DOCTYPE html>'+current.contentDocument.documentElement.outerHTML)
       doc.close()
       await doc.fonts.ready
       await Promise.all([...doc.images].map(i=>i.decode()))
       if(mode==='importer'&&stage===2)doc.documentElement.scrollTop=doc.querySelector('.recipe-paper').offsetTop-96
       if(mode==='importer'&&stage===1){
         for(const input of doc.querySelectorAll('textarea'))input.style.height=(input.scrollHeight+5)+'px'
       }
     }
   },mode)
   await page.screenshot({path:w+'/new-'+mode+'.png'})
   await page.close()
 }
 }finally{await browser.close()}
})()
