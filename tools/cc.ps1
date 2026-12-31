param([string]$CompilerDir = 'D:\Program Files\微信web开发者工具\code\package.nw\node_modules\wcc-exec')
$ErrorActionPreference = 'Stop'
$dev = $CompilerDir
$pages = (Get-Content -LiteralPath app.json -Encoding UTF8 -Raw | ConvertFrom-Json).pages
$views = @($pages | ForEach-Object { './'+$_+'.wxml' }) + @('./pages/journal.wxml','./pages/photo.wxml')
$styles = @('./app.wxss') + @($pages | ForEach-Object { './'+$_+'.wxss' }) + @('./images/note.wxss')
& "$dev\wcc.exe" -o "$PSScriptRoot\render.js" @views
if ($LASTEXITCODE) {throw 'WXML'}
& "$dev\wcsc.exe" -o "$PSScriptRoot\style.js" @styles
if ($LASTEXITCODE) {throw 'WXSS'}
foreach ($f in (Get-ChildItem -LiteralPath pages -Filter *.js -Recurse)) {
  node --check $f.FullName
  if ($LASTEXITCODE) {throw "JS error: $f"}
}
Write-Output 'PASS wcc wcsc js'

