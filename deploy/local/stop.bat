@echo off
chcp 65001 >nul
setlocal

set FOUND=0
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3000" ^| findstr "LISTENING"') do (
  taskkill /f /pid %%a >nul 2>&1
  if not errorlevel 1 (
    echo 已停止进程 PID %%a
    set FOUND=1
  )
)

if "%FOUND%"=="0" echo 3000 端口没有在运行的服务。
endlocal
