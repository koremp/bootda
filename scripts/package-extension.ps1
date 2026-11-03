param([string]$ExpectedTag)
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$extensionPath = Join-Path $repoRoot 'extension'
$manifest = Get-Content (Join-Path $extensionPath 'manifest.json') -Raw | ConvertFrom-Json
$version = $manifest.version
if ($ExpectedTag -and $ExpectedTag -cne "extension-v$version") {
    throw "Tag must match manifest version: extension-v$version"
}
$outputPath = Join-Path $repoRoot 'dist'
New-Item -ItemType Directory -Force $outputPath | Out-Null
$archivePath = Join-Path $outputPath "boot-da-good-job-extension-$version.zip"
Compress-Archive -Path (Join-Path $extensionPath '*') -DestinationPath $archivePath -Force
Write-Output $archivePath
