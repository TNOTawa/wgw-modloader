@echo off
chcp 65001 >nul
echo ==========================================
echo   WGW ModLoader 测试工具
echo ==========================================
echo.
echo 请选择操作:
echo   1. 注入 ModLoader (安装)
echo   2. 恢复原版 (卸载)
echo   3. 检查注入状态
echo   4. 退出
echo.

set /p choice="请输入选项 (1-4): "

if "%choice%"=="1" goto inject
if "%choice%"=="2" goto restore
if "%choice%"=="3" goto check
if "%choice%"=="4" goto exit

echo 无效选项！
pause
exit /b 1

:inject
echo.
echo 正在注入 ModLoader...
node "%~dp0test-inject.js"
pause
goto exit

:restore
echo.
echo 正在恢复原版...
node "%~dp0test-restore.js"
pause
goto exit

:check
echo.
echo 检查功能需要手动运行主程序:
echo   node src/index.js
pause
goto exit

:exit
