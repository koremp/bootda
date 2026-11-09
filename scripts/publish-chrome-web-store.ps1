param(
    [Parameter(Mandatory)][string]$ArchivePath,
    [Parameter(Mandatory)][string]$Version
)

$ErrorActionPreference = 'Stop'
$publisherId = $env:CHROME_WEB_STORE_PUBLISHER_ID
if (-not $publisherId -or -not $env:CHROME_WEB_STORE_ACCESS_TOKEN) {
    throw 'Chrome Web Store publisher ID and access token are required.'
}

$archive = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $ArchivePath).Path)
try {
    $entry = $archive.GetEntry('manifest.json')
    if (-not $entry) { throw 'The release ZIP has no root manifest.json.' }
    $reader = [System.IO.StreamReader]::new($entry.Open())
    try { $manifest = $reader.ReadToEnd() | ConvertFrom-Json }
    finally { $reader.Dispose() }
    if ($manifest.version -cne $Version) { throw "The release ZIP must contain version $Version." }
} finally { $archive.Dispose() }

$itemId = 'dohejenhfphmhngnlcjbjigbgfpodglj'
$resource = "publishers/$([uri]::EscapeDataString($publisherId))/items/$itemId"
$api = 'https://chromewebstore.googleapis.com'
$request = @{
    Headers = @{ Authorization = "Bearer $($env:CHROME_WEB_STORE_ACCESS_TOKEN)" }
    ConnectionTimeoutSeconds = 20
    OperationTimeoutSeconds = 30
}
$statusUrl = "$api/v2/${resource}:fetchStatus"
$status = Invoke-RestMethod @request -Uri $statusUrl

if ($Version -in $status.publishedItemRevisionStatus.distributionChannels.crxVersion) {
    Write-Output "Chrome Web Store version $Version is already published."
    return
}

$submission = $status.submittedItemRevisionStatus
if ($submission.state -eq 'PENDING_REVIEW' -and $Version -in $submission.distributionChannels.crxVersion) {
    Write-Output "Chrome Web Store version $Version is already pending review."
    return
}
if ($submission.state -in @('PENDING_REVIEW', 'STAGED') -or $status.lastAsyncUploadState -eq 'IN_PROGRESS') {
    throw 'An upload or submission is already active. Check the Chrome Web Store Developer Dashboard before retrying.'
}

$upload = Invoke-RestMethod @request -Method Post -Uri "$api/upload/v2/${resource}:upload" `
    -InFile $ArchivePath -ContentType 'application/zip'
if ($upload.itemId -ne $itemId -or ($upload.crxVersion -and $upload.crxVersion -cne $Version)) {
    throw 'Chrome Web Store returned an unexpected extension or version.'
}

$uploadState = $upload.uploadState
for ($attempt = 0; $uploadState -eq 'IN_PROGRESS' -and $attempt -lt 12; $attempt++) {
    Start-Sleep -Seconds 5
    $status = Invoke-RestMethod @request -Uri $statusUrl
    $uploadState = $status.lastAsyncUploadState
}
if ($uploadState -ne 'SUCCEEDED') {
    throw "Chrome Web Store upload did not succeed (state: $uploadState)."
}

$result = Invoke-RestMethod @request -Method Post -Uri "$api/v2/${resource}:publish" `
    -ContentType 'application/json' -Body '{"publishType":"DEFAULT_PUBLISH","skipReview":false}'
if ($result.itemId -ne $itemId -or $result.state -notin @('PENDING_REVIEW', 'PUBLISHED')) {
    throw "Unexpected Chrome Web Store submission state: $($result.state). Check the Developer Dashboard."
}
foreach ($warning in $result.warningInfo.warnings) {
    Write-Warning "$($warning.reason): $($warning.description)"
}
Write-Output "Chrome Web Store version $Version submission state: $($result.state)."
