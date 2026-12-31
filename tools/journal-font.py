from pathlib import Path
import re, json, base64, string
from fontTools import subset
from fontTools.ttLib import TTFont
work=Path(__file__).parent
texts=string.ascii_letters+string.digits+string.punctuation+' '+ '★☆↻，、。：；！？（）「」“”‘’【】·—…℃°～×÷–①②③④⑤⑥⑦⑧⑨⑩'
for page in json.loads(Path('app.json').read_text('utf-8'))['pages'] + ['pages/journal','pages/recipes','pages/fridge/directions','pages/photo','pages/kitchen','pages/importer/recipe','pages/menu','pages/ingredients']:
    for ext in ['.wxml','.js']:
        if not Path(page+ext).exists(): continue
        src=Path(page+ext).read_text('utf-8')
        texts+=''.join(re.findall('[\u4e00-\u9fff]+',re.sub('//.*','',src)))
texts+='''尾巴开饭肥牛焯汁稠勺匙炝焖蒜末酱蚝油兑粘贴导入链接原视频例手动调味水淀粉清炒玉米封面\n握着这瓶明治巧克力奶，感觉浓郁的可可香已经在嘴里化开了，丝滑又治愈。糖分给的快乐很直接，喝起来特别满足。要是想清爽点，可以搭配几颗坚果或全麦饼干，让这一口甜更balanced呀～
日一二三四五六七八九十百千万零两几第半双数多每次共约适量大中小片份颗粒包盒盘块只根个棵条支斤克毫升公斤两杯匙茶勺碗袋滴段套把张撮分钟秒小时刻早午晚早餐餐饭前后加点心人份
手工家常菜快手主食小吃烘焙饮品甜品汤羹清蒸水煮红烧凉拌干煸油炸热炒香煎炖焖卤腌炝爆酥烫烤炙炖煨焯煲熬烹饪调味准备制作备齐加取装盛摆捞沥洗冲净去皮壳核叶丝块切碎切片薄厚条段丁末粒葱花斜刀划开拍扁切成大小均匀滚刀块剁泥蓉压碎铺放上层盖子底座底部中间边缘并另与入至金黄翻面变色断生熟透冷却盛出备用备用大火中小火慢煮转收汁撒淋少许适量生抽老抽耗油蚝味精盐糖花生油香醋白黑胡椒粉姜蒜瓣香葱蒜末添加混合均匀充分搅拌打散揉捏成团发酵预热浸泡软化室温冷藏冷冻取出切口加入水锅烧热倒入锅内沸腾后再倒盖上焖煮筷子翻动搅动冒泡即可最后趁热享用搅匀大约炸到火候不停迅速缓慢立刻搅打细腻充分完全溶解容易粘焦注意不要太久颜色口感鲜嫩美味爽脆可口营养丰富清淡酸辣咸甜微辣辛香浓郁浓稠保持原汁食材配料步骤做法方法建议小贴士材料好吃下饭厨房
番茄西红柿鸡蛋牛羊猪排骨虾仁皮鱼蟹贝壳肥瘦胸肉末腰腿翅根鸭鹅肝腊肠香肠火腿培根肉丸里脊五花肉牛腩鸡腿排带皮鸡爪鸡翅鲈鱼带鱼黄花鱼三文鱼鳕鱼海鲜鱿鱼花甲龙虾羊排牛排鸡丁豆腐豆芽干丝腐竹豆浆毛豆黄豆绿豆红豆豌豆青豆四季豆豆角扁豆米饭面条面粉饺子包子米线粉丝凉皮海带紫菜大米小米糯米玉米粉淀粉全麦面包馒头吐司燕麦粥煎饼蛋糕
菠菜小白菜生菜小青菜芹菜油麦菜蒜苗苔韭菜花菜西兰花卷心菜娃娃菜圆白菜包菜甘蓝芦笋胡萝卜香菇金针菇木耳蘑菇莲藕芋头山药土豆马铃薯红薯紫薯南瓜冬瓜黄瓜丝瓜苦瓜西葫芦洋葱青椒红椒彩椒茄子花椒八角辣椒小米辣葱姜蒜西芹香菜薄荷葱段香叶桂皮孜然料酒米酒料汁酱油番茄酱芝麻香油橄榄油黄油老干妈郫县豆瓣酱咖喱白砂糖冰糖蜂蜜红糖柠檬苹果梨草莓桃橙汁葡萄蓝莓芒果香蕉牛奶牛油果酸奶椰奶芝士奶酪奶油花生杏仁巧克力坚果核桃腰果奶茶咖啡
膳食纤维维生素高低能量热量脂肪蛋白质碳水化合物含量钠钾钙铁卡路里千卡难度简单普通容易适中较难困难复杂预计时长新手入门减脂一人餐现有缺少还需好友获取更多今天明天星期年月个十样搭配可以冰箱烹调小提示'''
font=TTFont(work/'xiaolai.ttf')
options=subset.Options()
options.layout_features=[]
sub=subset.Subsetter(options=options)
sub.populate(text=texts)
sub.subset(font)
for rec in font['name'].names:
    if rec.nameID in (1,3,4,6,16):
        rec.string='ShijiNote'.encode(rec.getEncoding())
font.flavor='woff2'
font.save(work/'note.woff2')
missing=sorted(set(texts)-{chr(c) for c in font.getBestCmap()})
print('chars',len(set(texts)),'missing',ascii(missing))
b64=base64.b64encode((work/'note.woff2').read_bytes()).decode()
ofl=(work/'xiaolai-OFL.txt').read_text('utf-8')
Path('images/note.wxss').write_text('/* Xiaolai Regular v3.126, subset for recipe text. https://github.com/lxgw/kose-font\n'+ofl+'\n*/\n@font-face { font-family: ShijiNote; src: url("data:font/woff2;base64,'+b64+'") format("woff2"); }\n',encoding='utf-8')
print(len(b64),'bytes')

