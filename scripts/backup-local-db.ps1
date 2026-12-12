<#
  Saves all data of the LOCAL Supabase database (Docker) to backups\<date-time>\:
  app.dump (places, partners, rooms, tours, bookings, posts, comments,
  notifications, settings) and accounts.dump (logins). The folder is not
  committed: it holds account e-mails and password hashes.
  Restore with scripts/restore-local-db.ps1. Needs Docker and `npx supabase start`.

    powershell -ExecutionPolicy Bypass -File scripts/backup-local-db.ps1
#>
$ErrorActionPreference = 'Stop'
$container = 'supabase_db_Tripfood'
if (-not (Test-Path 'scripts/local-db-backup.sh')) { throw 'Chạy script từ thư mục gốc của dự án (D:\Tripfood).' }
if ((docker inspect -f '{{.State.Running}}' $container 2>$null) -ne 'true') { throw "CSDL local chưa chạy. Bật Docker Desktop rồi chạy: npx supabase start" }

docker cp scripts/local-db-backup.sh "${container}:/tmp/local-db-backup.sh" | Out-Null
$summary = docker exec $container sh /tmp/local-db-backup.sh backup
if ($LASTEXITCODE -ne 0) { throw 'Sao lưu thất bại — xem thông báo ở trên.' }

$target = Join-Path 'backups' (Get-Date -Format 'yyyyMMdd-HHmm')
New-Item -ItemType Directory -Force $target | Out-Null
docker cp "${container}:/tmp/tripfood-backup/app.dump" "$target/app.dump" | Out-Null
docker cp "${container}:/tmp/tripfood-backup/accounts.dump" "$target/accounts.dump" | Out-Null
docker exec $container rm -rf /tmp/tripfood-backup /tmp/local-db-backup.sh | Out-Null
Write-Host "Đã sao lưu vào $target" -ForegroundColor Green
Write-Host $summary
