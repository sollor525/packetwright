@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0..\.."

echo ============================================
echo   Zero Day Lab  -  本机生产模式启动
echo ============================================
echo.

if not exist "node_modules\" (
  echo [1/4] 首次运行，安装依赖（约 1-2 分钟）...
  call npm ci
) else (
  echo [1/4] 依赖已存在，跳过安装
)

if not exist ".env" (
  echo [2/4] 未找到 .env，从 .env.example 复制...
  copy /y ".env.example" ".env" >nul
) else (
  echo [2/4] 环境变量：.env
)

if not exist "prisma\dev.db" (
  echo [3/4] 初始化数据库并灌入初始内容...
  call npm run db:push
  call npm run db:seed
) else (
  echo [3/4] 数据库已存在：prisma\dev.db
)

if not "%1"=="--rebuild" goto checkbuild

netstat -ano | findstr ":3000" | findstr "LISTENING" >nul 2>&1
if not errorlevel 1 (
  echo.
  echo 3000 端口正在运行，重新构建会写坏正在使用的 .next 目录。
  echo 请先运行 stop.bat 停止服务，再执行 start.bat --rebuild。
  pause
  exit /b 1
)
goto rebuild

:checkbuild
if not exist ".next\BUILD_ID" goto rebuild
echo [4/4] 构建产物已存在，跳过构建（改了代码：先 stop.bat，再 start.bat --rebuild）
goto run

:rebuild
echo [4/4] 构建生产版本...
call npm run build
if errorlevel 1 (
  echo.
  echo 构建失败，请检查上面的报错。
  pause
  exit /b 1
)

:run
echo.
echo   本机访问： http://localhost:3000
echo   后台管理： http://localhost:3000/admin
echo   局域网：   http://你的内网IP:3000  ^(手机连同一 Wi-Fi 可访问^)
echo   停止服务： 关闭本窗口，或双击 stop.bat
echo.
call npm start
endlocal
