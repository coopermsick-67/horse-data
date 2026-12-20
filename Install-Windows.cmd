@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 goto neednode
node -e "if(Number(process.versions.node.split('.')[0])<24) process.exit(1)"
if errorlevel 1 goto neednode
node windows\manage.mjs install
if errorlevel 1 goto failed
start "" http://127.0.0.1:47831/
echo Installed. Windows runs the journal when you sign in.
pause
exit /b 0
:neednode
echo Install Node.js 24 LTS or newer, then run this installer again.
echo In PowerShell run: winget install -e --id OpenJS.NodeJS.LTS
:failed
pause
exit /b 1
