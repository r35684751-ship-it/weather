$ErrorActionPreference = "Continue"
$root = $PSScriptRoot
$report = Join-Path $root "WEATHERGUARD-FULL-REPORT.txt"

"WEATHERGUARD FULL REPORT - $(Get-Date)" | Out-File $report -Encoding utf8

"===== PROJECT FILES =====" | Out-File $report -Append
Get-ChildItem $root -Recurse -File |
Where-Object { $_.FullName -notmatch '\\(node_modules|\.git|dist|build)\\' } |
ForEach-Object { $_.FullName.Replace($root, "") } |
Out-File $report -Append

"===== IMPORTANT SOURCE CODE =====" | Out-File $report -Append
$files = Get-ChildItem $root -Recurse -File -Include *.html,*.js,*.css,*.json,*.sql |
Where-Object { $_.FullName -notmatch '\\(node_modules|\.git|dist|build)\\' }

foreach ($f in $files) {
    "`n===== $($f.FullName.Replace($root,'')) =====" | Out-File $report -Append
    if ($f.Length -lt 150000) {
        Get-Content $f.FullName -Raw | Out-File $report -Append
    } else {
        "FILE TOO LARGE - CONTENT SKIPPED" | Out-File $report -Append
    }
}

"===== ENV VARIABLE NAMES ONLY =====" | Out-File $report -Append
foreach ($envFile in @(".env",".env.local")) {
    $path = Join-Path $root $envFile
    if (Test-Path $path) {
        Get-Content $path | ForEach-Object {
            if ($_ -match '^\s*([^#=]+)=') {
                "$($Matches[1].Trim()) = PRESENT (VALUE HIDDEN)" | Out-File $report -Append
            }
        }
    }
}

Write-Host "DIAGNOSTIC COMPLETED!" -ForegroundColor Green
Write-Host $report -ForegroundColor Yellow