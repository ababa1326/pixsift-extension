param(
  [string]$ChromePath = "",
  [string]$OutputDirectory = (Join-Path $PSScriptRoot "..\icons")
)

$ErrorActionPreference = "Stop"

if (-not $ChromePath) {
  $candidates = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
  )
  $ChromePath = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}

if (-not $ChromePath -or -not (Test-Path $ChromePath)) {
  throw "Chrome or Edge was not found. Pass -ChromePath with a Chromium executable."
}

$output = [System.IO.Path]::GetFullPath($OutputDirectory)
$svg = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\icons\icon.svg"))
$temp = Join-Path ([System.IO.Path]::GetTempPath()) ("pixsift-icons-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $temp | Out-Null
New-Item -ItemType Directory -Force -Path $output | Out-Null

try {
  foreach ($size in 16, 32, 48, 128) {
    $htmlPath = Join-Path $temp "icon-$size.html"
    $pngPath = Join-Path $output "icon$size.png"
    $svgUri = ([uri]$svg).AbsoluteUri
    $html = "<!doctype html><style>*{box-sizing:border-box}html,body{margin:0;width:${size}px;height:${size}px;overflow:hidden;background:transparent}img{display:block;width:${size}px;height:${size}px}</style><img src=`"$svgUri`">"
    Set-Content -LiteralPath $htmlPath -Value $html -Encoding UTF8
    $htmlUri = ([uri]$htmlPath).AbsoluteUri
    & $ChromePath --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 "--window-size=$size,$size" "--screenshot=$pngPath" $htmlUri | Out-Null
    if (-not (Test-Path $pngPath)) {
      throw "Failed to create $pngPath"
    }
  }
}
finally {
  Remove-Item -LiteralPath $temp -Recurse -Force
}

Write-Host "Rasterized PixSift icons to $output"
