# George Video Paneli — Windows kurulumu (Panel-Kur.bat bunu çalıştırır)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Root = (Resolve-Path "$PSScriptRoot\..\..").Path
Set-Location $Root
$Data = Join-Path $Root "panel_data"
New-Item -ItemType Directory -Force $Data | Out-Null

function Baslik($t) { Write-Host ""; Write-Host "==== $t ====" -ForegroundColor Cyan }
function Yenile-Path {
  $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" +
              [Environment]::GetEnvironmentVariable("Path","User") + ";" +
              "$env:USERPROFILE\.local\bin;$env:ProgramFiles\Tailscale"
}
function Var($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Winget-Kur($id, $ad) {
  Write-Host "$ad kuruluyor..." -ForegroundColor Yellow
  winget install --id $id -e --accept-source-agreements --accept-package-agreements --silent | Out-Host
  Yenile-Path
}

Baslik "1/7 Gerekli programlar"
if (-not (Var winget)) { throw "winget bulunamadı. Microsoft Store'dan 'Uygulama Yükleyicisi' (App Installer) kur ve tekrar dene." }
Yenile-Path
$py = Get-Command py -ErrorAction SilentlyContinue
if (-not $py -and -not (Var python)) { Winget-Kur "Python.Python.3.12" "Python" }
if (-not (Var node))   { Winget-Kur "OpenJS.NodeJS.LTS" "Node.js" }
if (-not (Var git))    { Winget-Kur "Git.Git" "Git" }
if (-not (Var ffmpeg)) { Winget-Kur "Gyan.FFmpeg" "FFmpeg" }
if (-not (Var tailscale)) { Winget-Kur "Tailscale.Tailscale" "Tailscale" }
Yenile-Path
Write-Host "Tamam." -ForegroundColor Green

Baslik "2/7 Claude Code"
if (-not (Var claude)) {
  Write-Host "Claude Code kuruluyor..." -ForegroundColor Yellow
  Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression
  Yenile-Path
}
Write-Host "Claude Code'a bir kez giriş yapman gerekiyor (Claude aboneliği ya da API anahtarı)."
Write-Host "Yeni pencerede giriş yap. Giriş bitince o pencerede /exit yazıp kapat." -ForegroundColor Yellow
$cevap = Read-Host "Giriş yapılsın mı? Daha önce yaptıysan H yaz (E/H)"
if ($cevap -notmatch '^[Hh]') { Start-Process -Wait -FilePath "cmd.exe" -ArgumentList "/c cd /d `"$Root`" && claude" }

Baslik "3/7 Python ortamı"
$venvPy = Join-Path $Root "panel\.venv\Scripts\python.exe"
if (-not (Test-Path $venvPy)) {
  if (Var py) { py -3 -m venv "$Root\panel\.venv" } else { python -m venv "$Root\panel\.venv" }
}
& $venvPy -m pip install -q --upgrade pip
& $venvPy -m pip install -q -r "$Root\panel\requirements.txt"
Write-Host "Tamam." -ForegroundColor Green

Baslik "4/7 Panel şifresi"
& $venvPy "$Root\panel\server.py" --sifre-var-mi
if ($LASTEXITCODE -ne 0 -or (Read-Host "Şifre zaten var. Değiştirmek ister misin? (E/H)") -match '^[Ee]') {
  & $venvPy "$Root\panel\server.py" --sifre
}

Baslik "5/7 OpenMontage anahtarları (.env)"
$envFile = Join-Path $Root ".env"
if (-not (Test-Path $envFile)) { Copy-Item "$Root\.env.example" $envFile }
if (-not (Select-String -Path $envFile -Pattern '^GEMINI_API_KEY=\S' -Quiet)) {
  Write-Host "Gemini anahtarı görüntü, müzik ve ses üretimini açar. Ücretsiz anahtar: https://aistudio.google.com/apikey"
  $k = Read-Host "Gemini API anahtarını yapıştır (atlamak için boş bırak)"
  if ($k) { Add-Content $envFile "`nGEMINI_API_KEY=$k" }
}
Write-Host "Diğer anahtarları istediğin zaman .env dosyasına ekleyebilirsin." -ForegroundColor DarkGray

Baslik "6/7 Otomatik başlatma"
$vbs = Join-Path $Root "panel\windows\baslat.vbs"
$act = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$vbs`"" -WorkingDirectory $Root
$trg = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
        -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName "GeorgeVideoPaneli" -Action $act -Trigger $trg -Settings $set -Force | Out-Null
# Prizdeyken uyku kapalı: panel gece de çalışsın
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
Start-ScheduledTask -TaskName "GeorgeVideoPaneli"
Start-Sleep 4
try { Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8765/ -TimeoutSec 5 | Out-Null; Write-Host "Panel çalışıyor: http://localhost:8765" -ForegroundColor Green }
catch { Write-Host "Panel henüz yanıt vermedi. Hata için panel_data\panel.log dosyasına bak." -ForegroundColor Red }

Baslik "7/7 İnternetten erişim (Tailscale Funnel)"
Write-Host "Ücretsiz bir Tailscale hesabıyla panel sabit bir https adresi alır."
Write-Host "Tarayıcı açılırsa giriş yap. Funnel'ı etkinleştirmeni isteyen bir link çıkarsa onu da aç ve onayla." -ForegroundColor Yellow
tailscale up | Out-Host
tailscale funnel --bg 8765 | Out-Host
$dns = (tailscale status --json | ConvertFrom-Json).Self.DNSName.TrimEnd('.')
if ($dns) {
  $link = "https://$dns"
  Set-Content (Join-Path $Data "link.txt") $link
  Write-Host ""
  Write-Host "PANEL LİNKİN:  $link" -ForegroundColor Green
  Write-Host "(Bu link sabittir. Bilgisayar açık ve oturum açık olduğu sürece her yerden çalışır.)"
} else {
  Write-Host "Tailscale adresi alınamadı. Tailscale'e giriş yapıp Panel-Kur.bat'ı tekrar çalıştır." -ForegroundColor Red
}

Write-Host ""
Write-Host "YouTube'a yükleme için bir kez Panel-YouTube-Bagla.bat'ı çalıştır (rehber: panel\README.md)." -ForegroundColor Cyan
