[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Root = (Resolve-Path "$PSScriptRoot\..\..").Path
$cs = Join-Path $Root "panel_data\client_secret.json"
if (-not (Test-Path $cs)) {
  Write-Host "OAuth dosyası bulunamadı: $cs" -ForegroundColor Red
  Write-Host "panel\README.md içindeki 'YouTube bağlantısı' adımlarını izle, indirdiğin JSON dosyasını bu ada kaydet."
  Start-Process "https://console.cloud.google.com/apis/library/youtube.googleapis.com"
  exit 1
}
& "$Root\panel\.venv\Scripts\python.exe" "$Root\panel\youtube_bagla.py"
