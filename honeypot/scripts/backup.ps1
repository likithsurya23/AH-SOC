param(
    [string]$BackupRoot = ".\honeypot\storage\backups"
)

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$targetDir = Join-Path $BackupRoot $timestamp
New-Item -ItemType Directory -Force -Path $targetDir | Out-Null

if (Test-Path ".\honeypot\storage\data\ah_server.db") {
    Copy-Item ".\honeypot\storage\data\ah_server.db" (Join-Path $targetDir "ah_server.db") -Force
}
if (Test-Path ".\honeypot\storage\results") {
    Copy-Item ".\honeypot\storage\results" (Join-Path $targetDir "results") -Recurse -Force
}
Write-Output "Backup created at $targetDir"
