$ErrorActionPreference='Stop'
$env:MAC_JOURNAL_HOME=Join-Path $env:RUNNER_TEMP 'journal-smoke'
$env:MAC_OFFLINE='1'
$p=Start-Process node.exe -ArgumentList 'server.mjs' -PassThru
try {
 Start-Sleep 2
 if ((Invoke-RestMethod 'http://127.0.0.1:47831/health').service -ne 'MACEquine') { throw 'Missing server' }
 $edge=Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'
 $profile=Join-Path $env:RUNNER_TEMP 'journal-edge'
 $dom=& $edge --headless=new --disable-gpu --no-first-run "--user-data-dir=$profile" --virtual-time-budget=3000 --dump-dom 'http://127.0.0.1:47831/' | Out-String
 if ($dom -notmatch 'Winner on list' -or $dom -notmatch 'No races in this view') { throw 'Dashboard failed to render' }
 Write-Output 'Dashboard rendered in Edge'
} finally { Stop-Process -Id $p.Id -ErrorAction SilentlyContinue }
