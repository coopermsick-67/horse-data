import {spawnSync} from 'node:child_process'
import {mkdirSync,copyFileSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join,dirname} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
if(process.platform!=='win32')throw Error('Use this installer on Windows 11.')
const root=dirname(dirname(fileURLToPath(import.meta.url)))
const app=join(process.env.LOCALAPPDATA,'MACEquine','app')
const mode=process.argv[2]
if(!['install','remove','check'].includes(mode))throw Error('Expected install, remove or check')
const files=['server.mjs','journal.mjs','feed.mjs','paper.mjs','Open-Journal.cmd','Remove-Windows.cmd','windows/manage.mjs',...['web','engine'].flatMap(dir=>readdirSync(join(root,dir)).filter(x=>/\.(mjs|css|html|js)$/.test(x)).map(x=>join(dir,x)))]
const ps=String.raw`
$ErrorActionPreference='Stop'
$dir=$env:MAC_APP
$node=$env:MAC_NODE
$user=[Security.Principal.WindowsIdentity]::GetCurrent().Name
$name='MAC Equine Journal - '+[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$entry=Join-Path $dir 'server.mjs'
$script='Set-Location -LiteralPath '''+$dir.Replace("'","''")+'''; & '''+$node.Replace("'","''")+''' '''+$entry.Replace("'","''")+'''; exit $LASTEXITCODE'
$arg='-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -Command "'+$script+'"'
$exe=Join-Path $PSHOME 'powershell.exe'
$action=New-ScheduledTaskAction -Execute $exe -Argument $arg -WorkingDirectory $dir
$trigger=New-ScheduledTaskTrigger -AtLogOn -User $user
$principal=New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 2) -MultipleInstances IgnoreNew
if ($env:MAC_MODE -eq 'check') {New-ScheduledTask -Action $action -Trigger $trigger -Settings $settings -Principal $principal | Out-Null; exit 0}
$existing=Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
if ($existing -and ($existing.Actions.WorkingDirectory -ne $dir)) {throw 'Unrelated task has this name. No changes made.'}
if ($existing) { Stop-ScheduledTask -TaskName $name }
if ($env:MAC_MODE -eq 'remove') {
 if($existing){ Unregister-ScheduledTask -TaskName $name -Confirm:$false }
 Write-Output 'Autostart removed. Application files and history retained.'
 exit 0
}
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Start-ScheduledTask -TaskName $name
`
if(mode==='install'){
 if(root===app)throw Error('Install from the extracted source folder.')
 for(const f of files){
  mkdirSync(dirname(join(app,f)),{recursive:true})
  copyFileSync(join(root,f),join(app,f))
 }
}
const result=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',ps],{
 env:{...process.env,MAC_NODE:process.execPath,MAC_APP:app,MAC_MODE:mode},stdio:'inherit',windowsHide:true})
if(result.status!==0)throw Error('Task setup failed. See README for foreground mode.')
if(mode==='install'){
 for(let i=0;i<20;i++){
  await wait(1000)
  try{if((await (await fetch('http://127.0.0.1:47831/health',{signal:AbortSignal.timeout(1500)})).json()).service==='MACEquine')process.exit(0)}catch{}
 }
 throw Error('Runner did not respond. Open Task Scheduler or see README.')
}
