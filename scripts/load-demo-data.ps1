<#
  Loads the FoodTrip demo community into a Supabase project used ONLY for the
  graduation demo: applies the migrations it is missing (supabase db push),
  turns on simulated SePay payments, then loads e2e/demo-seed.sql and
  e2e/demo-community-seed.sql.

  It asks for the project's Postgres connection string and for the password
  every demo account will use; neither is written to disk or shown.
  It borrows psql from the local Supabase container (supabase_db_Tripfood),
  so Docker must be running `supabase start`. See docs/DEMO-DATA.md.

  Run from the repository root:
    powershell -ExecutionPolicy Bypass -File scripts/load-demo-data.ps1
#>
param(
  # For testing against the local database; normally left out and asked for.
  [System.Security.SecureString]$DbUrl,
  [System.Security.SecureString]$DemoPassword,
  [switch]$Yes,
  # Skip `supabase db push` (the target already has every migration).
  [switch]$SkipMigrations
)
$ErrorActionPreference = 'Stop'
$container = 'supabase_db_Tripfood'

function ConvertTo-Plain([System.Security.SecureString]$secure) {
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

if (-not (Test-Path 'e2e/demo-community-seed.sql')) { throw 'Chạy script từ thư mục gốc của dự án (D:\Tripfood).' }
$running = docker inspect -f '{{.State.Running}}' $container 2>$null
if ($running -ne 'true') { throw "Container $container chưa chạy. Bật Docker rồi chạy: npx supabase start" }

Write-Host ''
Write-Host 'Nạp dữ liệu mẫu FoodTrip vào project DEMO.' -ForegroundColor Cyan
Write-Host 'Chỉ dùng cho project không có người dùng / đối tác thật.' -ForegroundColor Yellow
Write-Host 'Chuỗi kết nối: Supabase Dashboard -> Connect -> Session pooler (cổng 5432) hoặc Direct connection.'
Write-Host ''

if (-not $DbUrl) { $DbUrl = Read-Host 'Dán chuỗi kết nối postgresql://... (không hiện ra màn hình)' -AsSecureString }
$url = ConvertTo-Plain $DbUrl
if ($url -notmatch '^postgres(ql)?://') { throw 'Chuỗi kết nối phải bắt đầu bằng postgresql://' }
# The transaction pooler may run each statement on a different connection and
# lose the demo password setting; the seed would then stop, but say it first.
if ($url -match ':6543/') { throw 'Đây là Transaction pooler (cổng 6543). Hãy dùng Session pooler (cổng 5432) hoặc Direct connection.' }

if (-not $DemoPassword) {
  $DemoPassword = Read-Host 'Chọn mật khẩu cho mọi tài khoản demo (ít nhất 10 ký tự)' -AsSecureString
  $again = Read-Host 'Nhập lại mật khẩu' -AsSecureString
  if ((ConvertTo-Plain $DemoPassword) -cne (ConvertTo-Plain $again)) { throw 'Hai lần nhập mật khẩu không khớp.' }
}
$password = ConvertTo-Plain $DemoPassword
if ($password.Length -lt 10) { throw 'Mật khẩu demo cần ít nhất 10 ký tự.' }

# Which project is this? Show its host (no credentials) and what it already holds.
$hostName = ([Uri]($url -replace '^postgresql?://', 'http://')).Host
Write-Host ''
Write-Host "Project đích: $hostName"
if (-not $Yes) {
  $answer = Read-Host 'Đúng project DEMO? Gõ DEMO để tiếp tục'
  if ($answer -cne 'DEMO') { Write-Host 'Đã dừng, chưa ghi gì.'; exit 1 }
}

# 1. Migrations: the seeds need every table and function in supabase/migrations.
# db push lists what the project lacks, applies it in order and records it.
if (-not $SkipMigrations) {
  Write-Host '-> Kiểm tra migration còn thiếu trên project…'
  npx supabase db push --db-url $url --dry-run
  if ($LASTEXITCODE -ne 0) { throw 'Không đọc được lịch sử migration của project. Nếu báo "Remote migration versions not found", xem docs/DEMO-DATA.md mục "Lịch sử migration lệch".' }
  if (-not $Yes) {
    $answer = Read-Host 'Áp các migration ở trên (nếu có)? Gõ CO để tiếp tục'
    if ($answer -cne 'CO') { Write-Host 'Đã dừng, chưa ghi gì.'; exit 1 }
  }
  Write-Host '-> Áp migration…'
  npx supabase db push --db-url $url --yes
  if ($LASTEXITCODE -ne 0) { throw 'Áp migration lỗi — xem thông báo ở trên. Chưa nạp dữ liệu.' }
}

# Files are copied into the container so Vietnamese text is never re-encoded
# by a PowerShell pipe; the URL and password travel as environment variables.
foreach ($file in 'scripts/load-demo-data.sh', 'scripts/enable-sepay-mock.sql', 'e2e/demo-seed.sql', 'e2e/demo-community-seed.sql') {
  docker cp $file "${container}:/tmp/$(Split-Path $file -Leaf)" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Không chép được $file vào container." }
}
$steps = @(
  @{ name = 'Bật thanh toán mô phỏng (SePay mock)'; file = 'enable-sepay-mock.sql'; password = $false },
  @{ name = 'Nạp bộ Đà Nẵng đầu tiên'; file = 'demo-seed.sql'; password = $true },
  @{ name = 'Nạp cộng đồng 22 thành phố'; file = 'demo-community-seed.sql'; password = $true }
)
try {
  foreach ($step in $steps) {
    Write-Host "-> $($step.name)…"
    $mode = if ($step.password) { 'pw' } else { 'plain' }
    docker exec -e "DEMO_DB_URL=$url" -e "DEMO_PASSWORD=$password" $container sh /tmp/load-demo-data.sh $step.file $mode
    if ($LASTEXITCODE -ne 0) { throw "Bước '$($step.name)' lỗi — xem thông báo ở trên. Mỗi file chạy trong một transaction nên bước lỗi không ghi gì." }
  }
  docker exec -e "DEMO_DB_URL=$url" $container sh /tmp/load-demo-data.sh --summary
  Write-Host 'Xong. Đăng nhập các tài khoản demo bằng mật khẩu bạn vừa chọn.' -ForegroundColor Green
} finally {
  docker exec $container rm -f /tmp/load-demo-data.sh /tmp/enable-sepay-mock.sql /tmp/demo-seed.sql /tmp/demo-community-seed.sql | Out-Null
  $url = $null; $password = $null
}
