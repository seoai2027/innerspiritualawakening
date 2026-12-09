# preview.ps1 - build the site and open it in the browser.
# One click: right-click this file > Run with PowerShell.
# Or:        powershell -ExecutionPolicy Bypass -File "F:\Astro sites\raypereira.com.au\preview.ps1"
# Options:   -Mode astro   (Astro preview, no redirects or headers)
#            -NoBuild      (skip npm run build)
param(
  [ValidateSet('cloudflare', 'astro')][string]$Mode = 'cloudflare',
  [switch]$NoBuild
)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function Fail($msg) { Write-Host $msg -ForegroundColor Red; Read-Host 'Press Enter to close'; exit 1 }

Write-Host "== Site folder: $PSScriptRoot" -ForegroundColor Cyan

# 1. Node 22.23.4 or later (Astro 7)
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail 'Node is not installed. Run: winget install OpenJS.NodeJS.LTS' }
$v = [version]((node -v).TrimStart('v'))
if ($v -lt [version]'22.23.4') { Fail "Node $v is too old. Astro needs 22.23.4 or later. Run: winget upgrade OpenJS.NodeJS.LTS" }
Write-Host "== Node $v" -ForegroundColor Cyan

# 2. Packages: install only when package.json changed since the last install (content hash, not file time,
#    because copying files or npm itself can change the time of package-lock.json)
$hashFile = 'node_modules\.package-json.sha256'
$hash = (Get-FileHash 'package.json' -Algorithm SHA256).Hash
$last = if (Test-Path $hashFile) { (Get-Content $hashFile -Raw).Trim() } else { '' }
if (-not (Test-Path 'node_modules') -or $hash -ne $last) {
  Write-Host '== npm install' -ForegroundColor Cyan
  npm install
  if ($LASTEXITCODE -ne 0) { Fail 'npm install failed.' }
  Set-Content -Path $hashFile -Value $hash -NoNewline
} else {
  Write-Host '== Packages up to date (no npm install)' -ForegroundColor Cyan
}

# 3. Build
if (-not $NoBuild) {
  Write-Host '== npm run build' -ForegroundColor Cyan
  npm run build
  if ($LASTEXITCODE -ne 0) { Fail 'Build failed. Read the error above.' }
}
if (-not (Test-Path 'dist\index.html')) { Fail 'No build found in dist. Run without -NoBuild.' }

# 4. Open the browser when the server answers
$port = if ($Mode -eq 'cloudflare') { 8788 } else { 4321 }
$opener = {
  param($u)
  for ($i = 0; $i -lt 120; $i++) {
    try { Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 2 -MaximumRedirection 0 | Out-Null; break }
    catch { if ($_.Exception.Response) { break } }
    Start-Sleep -Milliseconds 500
  }
  Start-Process $u
}
Start-Job -ArgumentList "http://localhost:$port/" -ScriptBlock $opener | Out-Null

# 5. Local server (Ctrl+C stops it)
Write-Host "== Opening http://localhost:$port/  (Ctrl+C stops the server)" -ForegroundColor Green
if ($Mode -eq 'cloudflare') {
  # Cloudflare's local server applies public/_redirects and public/_headers, like Cloudflare Pages
  npx --yes wrangler@latest pages dev dist --port $port
  if ($LASTEXITCODE -ne 0) {
    Write-Host '== Wrangler did not start. Using Astro preview (no redirects or headers).' -ForegroundColor Yellow
    Start-Job -ArgumentList 'http://localhost:4321/' -ScriptBlock $opener | Out-Null
    npm run preview
  }
} else {
  npm run preview
}
