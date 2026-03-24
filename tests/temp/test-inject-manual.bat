@echo off
chcp 65001 >nul
title WGW ModLoader 注入测试工具

set "ASAR_PATH=%~dp0..\..\wgw_副本代码\wgw-steam\resources\app.asar"
set "BACKUP_PATH=%ASAR_PATH%.original"
set "WORK_DIR=%TEMP%\wgw-inject-%RANDOM%"

cls
echo ==========================================
echo   WGW ModLoader 注入测试工具
echo ==========================================
echo.
echo 目标文件: %ASAR_PATH%
echo 工作目录: %WORK_DIR%
echo.

if not exist "%ASAR_PATH%" (
    echo 错误: app.asar 不存在！
    pause
    exit /b 1
)

:: 创建工作目录
mkdir "%WORK_DIR%"
mkdir "%WORK_DIR%\extracted"

:: 步骤1: 备份原版
echo [步骤1] 备份原版 app.asar...
if not exist "%BACKUP_PATH%" (
    copy /Y "%ASAR_PATH%" "%BACKUP_PATH%" >nul
    echo   已创建备份: %BACKUP_PATH%
) else (
    echo   备份已存在，跳过
)

:: 步骤2: 复制到工作目录
echo [步骤2] 复制 ASAR 到工作目录...
copy /Y "%ASAR_PATH%" "%WORK_DIR%\app.asar" >nul
echo   已复制到: %WORK_DIR%\app.asar

:: 步骤3: 使用 Node.js 解压和修改
echo [步骤3] 解压 ASAR...
call node -e "require('asar').extractAll('%WORK_DIR:\=\\\\%\\\\app.asar', '%WORK_DIR:\=\\\\%\\\\extracted')"
echo   解压完成

:: 步骤4: 读取入口文件
echo [步骤4] 检查入口文件...
for /f "tokens=*" %%a in ('node -e "console.log(JSON.parse(require('fs').readFileSync('%WORK_DIR:\=\\\\%\\\\extracted\\\\package.json')).main || 'index.js')"') do set "MAIN_ENTRY=%%a"
echo   主入口: %MAIN_ENTRY%

:: 步骤5: 创建 loader.js
echo [步骤5] 创建 ModLoader loader...
node -e "
const fs = require('fs');
const loaderCode = \`
// ========== ModLoader 注入入口 ==========
(function() {
    const path = require('path');
    const fs = require('fs');
    
    const MODLOADER_DIR = path.join(process.env.APPDATA || process.env.HOME, 'WGWModLoader');
    const CONFIG_FILE = path.join(MODLOADER_DIR, 'config.json');
    
    function ensureDir(dir) {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    }
    
    function initModLoader() {
        ensureDir(MODLOADER_DIR);
        if (!fs.existsSync(CONFIG_FILE)) {
            fs.writeFileSync(CONFIG_FILE, JSON.stringify({
                version: '1.0.0', enabled: true, mods: [],
                settings: { showMenuButton: true, menuPosition: 'bottom-right' }
            }, null, 2));
        }
        console.log('[WGW ModLoader] 初始化完成');
    }
    
    function showInjectionSuccessDialog() {
        try {
            const { dialog } = require('electron');
            setTimeout(() => {
                dialog.showMessageBox({
                    type: 'info',
                    title: 'WGW ModLoader - 注入成功',
                    message: '🎉 ModLoader 注入成功！',
                    detail: '游戏已成功加载 ModLoader。\\n版本: 1.0.0\\n\\n现在你可以在右下角看到 Mod 菜单按钮。',
                    buttons: ['确定']
                }).catch(() => {});
            }, 2000);
        } catch (err) {}
    }
    
    function injectRenderer(app) {
        app.on('web-contents-created', (event, contents) => {
            const menuScript = \\\`
                (function() {
                    if (window.__wgw_modloader_injected) return;
                    window.__wgw_modloader_injected = true;
                    console.log('[WGW ModLoader] 渲染进程注入成功');
                    
                    function createMenuButton() {
                        const btn = document.createElement('button');
                        btn.id = 'wgw-modloader-menu-btn';
                        btn.innerHTML = '⚙️ Mod';
                        btn.style.cssText = \\\`
                            position: fixed; bottom: 20px; right: 20px;
                            width: 80px; height: 40px; border-radius: 20px;
                            border: 2px solid #4CAF50; background: rgba(0,0,0,0.8);
                            color: #4CAF50; font-size: 14px; font-weight: bold;
                            cursor: pointer; z-index: 999999;
                            display: flex; align-items: center; justify-content: center;
                            box-shadow: 0 2px 10px rgba(0,0,0,0.3);
                        \\\`;
                        btn.onclick = () => alert('🎮 WGW ModLoader 菜单\\n\\n✅ 注入成功！\\n\\n功能开发中...');
                        btn.onmouseenter = () => btn.style.background = 'rgba(76,175,80,0.2)';
                        btn.onmouseleave = () => btn.style.background = 'rgba(0,0,0,0.8)';
                        document.body.appendChild(btn);
                        console.log('[WGW ModLoader] Mod 菜单按钮已创建');
                    }
                    
                    if (document.readyState === 'loading') {
                        document.addEventListener('DOMContentLoaded', createMenuButton);
                    } else { createMenuButton(); }
                })();
            \\\`;
            
            contents.on('dom-ready', () => {
                contents.executeJavaScript(menuScript).catch(() => {});
            });
        });
    }
    
    initModLoader();
    const { app } = require('electron');
    
    if (app.isReady()) {
        injectRenderer(app);
        showInjectionSuccessDialog();
    } else {
        app.whenReady().then(() => {
            injectRenderer(app);
            showInjectionSuccessDialog();
        });
    }
})();
// ========== ModLoader 注入结束 ==========
\`;

fs.writeFileSync('%WORK_DIR:\=\\\\%\\\\extracted\\\\modloader-entry.js', loaderCode);
console.log('Loader created');
"
echo   Loader 已创建

:: 步骤6: 修改入口文件
echo [步骤6] 修改入口文件，注入 loader...
node -e "
const fs = require('fs');
const path = require('path');
const entryPath = path.join('%WORK_DIR%', 'extracted', '%MAIN_ENTRY%');
const loaderPath = path.join('%WORK_DIR%', 'extracted', 'modloader-entry.js');
const relativePath = path.relative(path.dirname(entryPath), loaderPath).replace(/\\\\/g, '/');
const originalContent = fs.readFileSync(entryPath, 'utf8');
const newContent = \"require('./\" + relativePath + \"');\\n\\n\" + originalContent;
fs.writeFileSync(entryPath, newContent);
console.log('Entry modified');
"
echo   入口文件已修改

:: 步骤7: 重新打包
echo [步骤7] 重新打包 ASAR...
node -e "require('asar').createPackage('%WORK_DIR:\=\\\\%\\\\extracted', '%WORK_DIR:\=\\\\%\\\\app-injected.asar')"
echo   打包完成: %WORK_DIR%\app-injected.asar

:: 步骤8: 替换原文件
echo [步骤8] 替换原 ASAR 文件...
echo   正在关闭可能占用文件的进程...
taskkill /F /IM "Word Game World.exe" 2>nul
timeout /t 2 >nul

:: 使用 PowerShell 强制替换
echo   执行文件替换...
powershell -Command "try { Remove-Item -Path '%ASAR_PATH%' -Force -ErrorAction Stop; Move-Item -Path '%WORK_DIR%\app-injected.asar' -Destination '%ASAR_PATH%' -Force; Write-Host '替换成功' } catch { Write-Host ('错误: ' + $_.Exception.Message) }"

:: 清理
echo [步骤9] 清理临时文件...
rmdir /s /q "%WORK_DIR%"

echo.
echo ==========================================
echo   ✅ 注入完成！
echo ==========================================
echo.
echo 现在可以启动游戏测试：
echo   1. 运行 "Word Game World.exe"
echo   2. 等待弹窗显示 "ModLoader 注入成功"
echo   3. 检查游戏右下角是否有绿色 "⚙️ Mod" 按钮
echo.
echo 如需恢复原版，运行 test-restore-manual.bat
echo.
pause
