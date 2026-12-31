const safe=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;')
function html(obj){
 if(obj == null) return ''
 if(typeof obj!=='object') return safe(obj)
 const inner=(obj.children||[]).map(html).join('')
 let name=obj.tag.replace('wx-','')
 if (['page','virtual','block'].includes(name))return inner
 const a=obj.attr||{}
 let args=''
 if(a.class)args+=' class="'+safe(a.class)+'"'
 if(a.style)args+=' style="'+safe(a.style)+'"'
 if(a.ariaLabel)args+=' aria-label="'+safe(a.ariaLabel)+'"'
 if(a.bindtap||a.catchtap)args+=' data-act="'+(a.bindtap||a.catchtap)+'" data-idx="'+(a['data-index']||0)+'"'
 if(a.disabled)args+=' disabled'
if(name==='label')args+=' for="'+safe(a.for)+'"'
 if(name==='picker'){
   const field=' aria-label="'+safe(a.ariaLabel)+'" data-field="'+safe(a['data-field'])+'"'
   const input=a.mode==='date'
     ? '<input type="date"'+field+' min="'+safe(a.start)+'" max="'+safe(a.end)+'" value="'+safe(a.value||'')+'">'
     : '<select'+field+'>'+a.range.map((v,i)=>'<option value="'+i+'"'+(i==a.value?' selected':'')+'>'+safe(v)+'</option>').join('')+'</select>'
   return '<div'+args+'>'+inner+input+'</div>'
 }
 if(a.maxlength>0)args+=' maxlength="'+Number(a.maxlength)+'"'
 if(name==='textarea')return '<textarea'+args+' id="'+safe(a.id)+'" data-field="'+safe(a['data-field'])+'" placeholder="'+safe(a.placeholder||'')+'">'+safe(a.value||'')+'</textarea>'
 if(name==='input')return '<input'+args+' id="'+safe(a.id)+'" data-field="'+safe(a['data-field'])+'" inputmode="'+(a.type==='number'?'numeric':'text')+'" placeholder="'+safe(a.placeholder||'')+'" value="'+safe(a.value)+'">'

 if(name==='image')return '<img'+args+' data-src="'+safe(a.src)+'" data-mode="'+a.mode+'">'
 if(name==='text') name='span'
 if(name==='camera')return '<div'+args+'><img class="example" data-src="/images/tofu.png">'+inner+'</div>'
 if(name==='view'||name==='cover-view')name='div'
 return '<'+name+args+'>'+inner+'</'+name+'>'
}
