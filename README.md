# 食记 · Shiji

**从冰箱里快到期的食材，决定今天吃什么。** 食记是一款手帐风格的微信小程序。你可以把看到的做菜教程收进自己的谱本，按家里的食材挑菜，吃完再记下这一餐。

[下载离线体验版](https://github.com/yuanxin060716-bit/shiji/releases/download/v0.1.0/shiji.html) · [下载源码](https://github.com/yuanxin060716-bit/shiji/archive/refs/heads/main.zip) · [本地导入服务](local-import/README.md)

<p align="center">
  <img src="tools/screenshots/home.png" width="31%" alt="今天吃什么，按剩余时间和食材保质期选菜">
  <img src="tools/screenshots/import.png" width="31%" alt="核对导入的菜谱，修改用量和做法后保存">
  <img src="tools/screenshots/calendar.png" width="31%" alt="在美食日历里回顾做过的菜和笔记">
</p>

## 先试一顿饭

用桌面浏览器打开下载好的 `shiji.html`。如果下载的是源码，解压后双击 [tools/interactive.html](tools/interactive.html) 即可，无需安装开发工具或填写密钥。

1. 在首页点「看看能做什么」，找一道能用掉临期豆腐或番茄的菜。也可以在「我的冰箱」里自己选食材，看看还差哪一种。
2. 打开菜谱，调整人数，按步骤做菜。点「记一餐」保存后，核对实际用量再扣库存，也可以跳过。
3. 回到「美食日历」，看看刚才记下的菜。下次再做时，可以翻出上次的照片和笔记。

想试试收藏教程，可以从预览菜单进入「链接导入」，用预填的番茄肥牛饭示例生成草稿。核对食材和做法后再保存，菜谱详情里会保留作者和原链接。

## 使用反馈

启动[本机反馈服务](local-import/README.md#使用反馈)后，在[本机预览](http://127.0.0.1:18746/)或微信开发者工具中点页面顶部的「反馈」。写下问题或建议，点「公开提交反馈」。服务会在[食记 Issues](https://github.com/yuanxin060716-bit/shiji/issues) 创建一条公开记录，返回编号和可复制的链接。提交人无需登录 GitHub。

只发送页面名称和填写的文字，请勿填写个人信息。离线 HTML 需要转到已启动的本机服务才能提交。手机端和外部用户需要另行部署 HTTPS 接口。

## 体验版与小程序

- **离线体验版**使用示例数据，刷新后重置。拍照识别和链接导入使用模拟结果，好友厨房展示示例互动。
- **微信小程序开发版**把菜谱、照片、日记和冰箱库存保存在本机。这些数据不会跟随 Git 同步。手写菜谱、管理冰箱和记餐可以直接使用。
- **可选服务**包括通义千问识图和本地教程导入。识图会把选中的照片发送给模型服务。导入支持小红书、抖音和哔哩哔哩的公开教程，效果取决于平台能否访问以及画面字幕是否清晰。导入结果需要手动核对。

## 本地开发

```powershell
git clone https://github.com/yuanxin060716-bit/shiji.git
cd shiji
```

在新克隆的仓库根目录中运行以下 PowerShell 命令。已存在的本机配置会保留。

```powershell
if (!(Test-Path .\project.config.json)) { Copy-Item .\project.config.example.json .\project.config.json }
if (!(Test-Path .\config.local.js)) { Copy-Item .\config.example.js .\config.local.js }
```

1. 在微信开发者工具中导入仓库根目录。有自己的 AppID 时，在本机的 `project.config.json` 中替换 `touristappid`。
2. 相机识菜和冰箱拍照识别共用本机配置 `config.local.js`。模板留空，未配置时请使用手写菜谱、手动录入或离线演示。此配置会进入本机小程序构建，勿携带真实密钥发布。上线前应将模型请求和凭证移至服务端。
3. 如需解析小红书、抖音或 B 站的公开教程，请先启动[本机导入服务](local-import/README.md)。在「我的谱本」点「粘贴链接导入」，粘贴整段分享文案或单条链接，生成草稿并核对保存。若提示视频可能与做饭无关，可以点「继续识别」。在详情页点「复制原链接」，再打开对应平台查看原教程。

## 编译与验证

使用 Node.js 22 或更高版本和 Windows 微信开发者工具。从仓库根目录执行以下命令。如编译器安装在其他位置，给脚本传入 `-CompilerDir`，指向包含 `wcc.exe` 和 `wcsc.exe` 的目录。

```powershell
& .\tools\cc.ps1
node tools/journal-preview.cjs
node tools/verify-final.cjs
node tools/five-tests.cjs
node tools/inventory-tests.cjs
node tools/diary-tests.cjs
node tools/import-tests.cjs
node tools/feedback-tests.cjs
```

浏览器交互测试另外使用本机 Edge、Playwright 和 sharp，可运行 `node tools/five-ui.cjs` 和 `node tools/feedback-ui.cjs`。反馈测试会拦截提交请求，不会创建真实 Issue。已编译的手写字体随小程序保存，授权说明见 [字体许可](tools/xiaolai-OFL.txt)。只有重新裁剪字体时才需要将小赖字体 3.126 原文件放到 `tools/xiaolai.ttf` 并安装 Python 的 fonttools 和 brotli。

## 许可和素材

项目代码采用 [MIT 许可证](LICENSE)。小赖字体子集遵循 [SIL Open Font License 1.1](tools/xiaolai-OFL.txt)。食物贴纸的生成说明见 [素材记录](tools/source.txt)。

离线导入示例参考小红书作者「尾巴开饭了」的[番茄肥牛饭教程](https://xhslink.com/o/7TqqMohxk0I)，封面使用食记自带的示意图。外部教程和用户导入的内容由原作者保留权利，分享时请尊重原作者的授权。
