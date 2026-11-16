@echo off
cd /d "%~dp0"
set "EIGHT_NODE=node"
where node.exe >nul 2>&1
if errorlevel 1 set "EIGHT_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
"%EIGHT_NODE%" "%~dp0scripts\start-app.cjs"
pause
