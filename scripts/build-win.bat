@echo off
setlocal

echo [WGW ModLoader] 开始一键构建...

where pnpm >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 pnpm，请先安装 pnpm。
    exit /b 1
)

if not exist node_modules (
    echo [WGW ModLoader] 未检测到 node_modules，正在安装依赖...
    call pnpm install
    if errorlevel 1 (
        echo [错误] 依赖安装失败。
        exit /b 1
    )
)

echo [WGW ModLoader] 执行 Windows EXE 构建...
call pnpm run build:win
if errorlevel 1 (
    echo [错误] 构建失败。
    exit /b 1
)

echo.
echo [WGW ModLoader] 构建完成，输出目录：dist
echo.
pause
