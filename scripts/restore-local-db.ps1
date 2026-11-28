<#
  Puts a backup made by scripts/backup-local-db.ps1 back into the LOCAL
  Supabase database, replacing the data there (accounts, places, partners,
  tours, bookings, posts…). Everything happens in one transaction: if any step
  fails, nothing changes. The database must have the same migrations applied
  (npx supabase migration up --local).

    powershell -ExecutionPolicy Bypass -File scripts/restore-local-db.ps1                 # newest backup
    powershell -ExecutionPolicy Bypass -File scripts/restore-local-db.ps1 -Backup backups\20261125-1600
#>
param([string]$Backup, [switch]$Yes)
$ErrorActionPreference = 'Stop'
$container = 'supabase_db_Tripfood'
if (-not (Test-Path 'scripts/local-db-backup.sh')) { throw 'Chạy script từ thư mục gốc của dự án (D:\Tripfood).' }
if ((docker inspect -f '{{.State.Running}}' $container 2>$null) -ne 'true') { throw "CSDL local chưa chạy. Bật Docker Desktop rồi chạy: npx supabase start" }

if (-not $Backup) {
  $Backup = Get-ChildItem backups -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path (Join-Path $_.FullName 'app.dump') } |
    Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
  if (-not $Backup) { throw 'Chưa có bản sao lưu nào trong thư mục backups.' }
}
foreach ($f in 'app.dump', 'accounts.dump') { if (-not (Test-Path (Join-Path $Backup $f))) { throw "Thiếu $f trong $Backup" } }

docker cp scripts/local-db-backup.sh "${container}:/tmp/local-db-backup.sh" | Out-Null
Write-Host "Khôi phục từ: $Backup"
Write-Host "Dữ liệu hiện tại: $(docker exec $container sh /tmp/local-db-backup.sh counts)"
if (-not $Yes) {
  $answer = Read-Host 'Dữ liệu hiện tại sẽ được thay bằng bản sao lưu. Gõ KHOIPHUC để tiếp tục'
  if ($answer -cne 'KHOIPHUC') { Write-Host 'Đã dừng, chưa thay đổi gì.'; exit 1 }
}
docker exec $container mkdir -p /tmp/tripfood-backup | Out-Null
docker cp (Join-Path $Backup 'app.dump') "${container}:/tmp/tripfood-backup/app.dump" | Out-Null
docker cp (Join-Path $Backup 'accounts.dump') "${container}:/tmp/tripfood-backup/accounts.dump" | Out-Null
try {
  $summary = docker exec $container sh /tmp/local-db-backup.sh restore
  if ($LASTEXITCODE -ne 0) { throw 'Khôi phục thất bại — dữ liệu hiện tại được giữ nguyên.' }
  Write-Host "Đã khôi phục: $summary" -ForegroundColor Green
} finally {
  docker exec $container rm -rf /tmp/tripfood-backup /tmp/local-db-backup.sh | Out-Null
}
