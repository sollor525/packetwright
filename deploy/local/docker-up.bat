@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0..\.."

echo ============================================
echo   Packetwright  -  Docker 方式启动
echo ============================================
echo.

docker info >nul 2>&1
if errorlevel 1 (
  echo [错误] Docker 引擎没有运行。
  echo        请先打开 Docker Desktop，等左下角状态变成 Engine running 再重试。
  echo.
  pause
  exit /b 1
)

if not exist ".env" (
  echo 未找到 .env，从 .env.example 复制...
  copy /y ".env.example" ".env" >nul
)

netstat -ano | findstr ":3000" | findstr "LISTENING" >nul 2>&1
if not errorlevel 1 (
  echo [提示] 3000 端口已被占用，可能是本机的 Node 版服务。
  echo        请先运行 deploy\local\stop.bat 停掉它，再执行本脚本。
  echo.
  pause
  exit /b 1
)

echo 构建镜像并启动容器（首次约 3-5 分钟）...
docker compose up -d --build
if errorlevel 1 (
  echo.
  echo 启动失败，请检查上面的输出。
  pause
  exit /b 1
)

echo.
docker compose ps
echo.
echo   访问： http://localhost:3000
echo   后台： http://localhost:3000/admin
echo   日志： docker compose logs -f
echo   停止： docker compose down
echo   数据： 本目录 data\site.db
echo.
pause
endlocal
