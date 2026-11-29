@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo   600 天 · 像素纪念岛 · 本地预览
echo   ----------------------------------------
echo   正在启动本地服务，请保持这个窗口开着。
echo   浏览器会自动打开 http://localhost:3001
echo   关闭这个窗口 = 停止服务。
echo.
start "" cmd /c "timeout /t 2 >nul && start http://localhost:3001"
node server/server.js --static
pause
