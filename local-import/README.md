# 食记的本地链接导入

这个目录只在开发电脑使用，已从小程序打包范围排除。

## 使用反馈

反馈和教程导入共用本机服务，反馈只需要 Node.js。服务端通过 [GitHub 创建 Issue 接口](https://docs.github.com/en/rest/issues/issues#create-an-issue)向 `yuanxin060716-bit/shiji` 提交，作者显示为令牌所属账号。开发者可使用只授权此仓库、具有 Issues 读写权限的细粒度令牌。不要把令牌放入 `config.local.js`、小程序或预览 HTML。

在仓库根目录打开 PowerShell 7，按以下方式启动一次服务。启动时粘贴令牌，关闭服务后清除该环境变量。如果已有导入服务在运行，先停止旧进程。

```powershell
$env:SHIJI_PREVIEW = (Resolve-Path .\tools\interactive.html).Path
$env:SHIJI_GITHUB_TOKEN = Read-Host 'GitHub token' -MaskInput
try { node local-import/server.cjs } finally { Remove-Item Env:SHIJI_GITHUB_TOKEN }
```

打开[本机预览](http://127.0.0.1:18746/)或在微信开发者工具中允许访问本机 HTTP 服务。只有点「公开提交反馈」才会发送。反馈上限为 500 字，同一进程 60 秒内最多新建 5 条，来自同一页面的相同内容在此期间返回已有编号。未配置令牌时，反馈无法提交，教程导入仍可用。

手机和外部用户无法访问这台电脑的回环地址。供外部使用时，应单独部署带防滥用措施的 HTTPS 反馈接口，配置微信请求合法域名，在 `config.local.js` 中填写完整的 `feedbackUrl`。接口接收 `POST` JSON `{ "source": "首页", "text": "反馈内容" }`，成功时返回 HTTP 201 和 `{ "number": 123 }`。不要将本机调试服务直接暴露在公网。

## 链接导入

使用 Node.js 22 及以上版本和 Python 3.12。在仓库根目录打开 PowerShell，首次使用先安装字幕识别依赖。已有依赖也可以通过 `PYTHONPATH` 指定目录，用 `SHIJI_PYTHON` 指定 Python 可执行文件。

```powershell
python -m pip install -r local-import/requirements.txt
$env:SHIJI_PREVIEW = (Resolve-Path .\tools\interactive.html).Path
node local-import/server.cjs
```

在微信开发者工具模拟器中允许访问本机 HTTP 服务，从「我的谱本」点链接导入。也可打开[本机预览](http://127.0.0.1:18746/#importer)，直接打开 HTML 文件只使用离线示例。安装 Playwright 和 Edge 后可用 `node tools/diary-ui.cjs --live` 测试三个平台的真实导入，结果取决于平台是否仍允许公开访问。

- 每次粘贴一条小红书笔记、抖音视频或 B 站视频，支持分享短链、作品链接和带链接的分享文案。点击生成后，服务只访问对应平台的公开页面、接口和视频，不带登录信息。
- B 站支持 `b23.tv`、BV 和 AV 视频链接。单个视频优先读取简介，做法不足时再识别画面字幕。合集用链接中的 `p` 选取分 P，省略时取第一 P。不同分 P 单独保存，不混用合集简介。
- 当标题或简介包含明显的其他主题且缺少烹饪线索，服务会在读取视频画面前暂停。点「继续识别」只对本次作品生效，点「取消」保留输入。仅凭空简介或模糊标题不会拦截。此处采用关键词提示，不调用大模型。
- 从正文和画面字幕整理菜谱，视频上限为 5 分钟、64 MiB 的 MP4。抽帧可能漏字或误读，不转写语音。读不到步骤时，可在「补充做法」中粘贴菜名、食材和做法。填写后直接按这些文字生成，不请求原视频。
- 核对保存后，在详情页点「复制原链接」，再打开对应平台查看。链接中的分享参数保存在本机，分享卡只标注平台和作者。旧版菜谱已丢弃的参数无法恢复。视频处理后删除，封面随菜谱保留。浏览器预览刷新后重置。
- 服务只监听 `127.0.0.1:18746`。手机中的回环地址指向手机本身。真机需要单独部署有访问控制的 HTTPS 接口，配置微信请求合法域名，并在 `config.local.js` 的 `importUrl` 中填写包含 `/import` 的完整地址。请勿把本地调试服务直接暴露到公网。
