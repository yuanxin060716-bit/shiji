const {chromium}=require('playwright'),fs=require('fs')
const w=__dirname
;(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true})
 try{
  const p=await b.newPage({viewport:{width:1314,height:930},deviceScaleFactor:1.25})
  for(const [file,ids] of Object.entries({'choices':['home','match','stock'],'homework':['rate','feedback','sent']})){
   await p.setContent('<style>*{box-sizing:border-box}body{margin:0;background:#e8e1d7;display:flex;gap:30px;justify-content:center;align-items:center;height:100vh}img{width:394px;border-radius:40px;box-shadow:0 12px 32px #5f4d3720;border:2px solid #fff9}</style>'+ids.map(id=>'<img src="data:image/png;base64,'+fs.readFileSync(w+'/five-'+id+'.png').toString('base64')+'">').join(''))
   await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
   await p.screenshot({path:w+'/overview-'+file+'.png'})
  }
 }finally{await b.close()}
})()
