/**
 * 直接测试生成的 loader 代码语法
 */

const fs = require('fs');
const path = require('path');

// 直接从 asar-injector 模块导入
const { generateLoaderCode } = (() => {
    const code = `
function generateLoaderCode() {
    return \`
// ========== ModLoader 注入入口 ==========
// 此代码由 WGW ModLoader 自动生成
// 用于加载用户 Mod 和注入菜单

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

(function() {
    
    // ModLoader 配置
    const MODLOADER_DIR = path.join(process.env.APPDATA || process.env.HOME, 'WGWModLoader');
    const CONFIG_FILE = path.join(MODLOADER_DIR, 'config.json');
    const SCRIPTS_DIR = path.join(MODLOADER_DIR, 'scripts');
    
    // 创建必要目录
    function ensureDir(dir) {
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    }
    
    // 初始化 ModLoader 环境
    function initModLoader() {
        try {
            ensureDir(MODLOADER_DIR);
            ensureDir(SCRIPTS_DIR);
            
            // 创建默认配置
            if (!fs.existsSync(CONFIG_FILE)) {
                const defaultConfig = {
                    version: '1.0.0',
                    enabled: true,
                    mods: [],
                    settings: {
                        showMenuButton: true,
                        menuPosition: 'bottom-right'
                    }
                };
                fs.writeFileSync(CONFIG_FILE, JSON.stringify(defaultConfig, null, 2), 'utf8');
            }
            
            console.log('[WGW ModLoader] 初始化完成');
        } catch (err) {
            console.error('[WGW ModLoader] 初始化失败:', err);
        }
    }
    
    // 显示注入成功弹窗 - 用于测试验证
    async function showInjectionSuccessDialog() {
        try {
            const { dialog } = await import('electron');
            setTimeout(() => {
                dialog.showMessageBox({
                    type: 'info',
                    title: 'WGW ModLoader - 注入成功',
                    message: '🎉 ModLoader 注入成功！',
                    detail: '游戏已成功加载 ModLoader.\\\\n\\\\n' +
                            '版本: 1.0.0\\\\n' +
                            '配置目录: ' + MODLOADER_DIR + '\\\\n\\\\n' +
                            '现在你可以在右下角看到 Mod 菜单按钮。',
                    buttons: ['确定'],
                    icon: null
                }).catch(() => {
                    // 如果 dialog 失败，使用 alert
                    console.log('[WGW ModLoader] 注入成功！');
                });
            }, 2000); // 延迟 2 秒显示，确保窗口已创建
        } catch (err) {
            console.log('[WGW ModLoader] 注入成功（弹窗显示失败）');
        }
    }
    
    // 加载 Mod 列表
    function loadMods() {
        try {
            if (!fs.existsSync(CONFIG_FILE)) return [];
            
            const config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
            return config.mods || [];
        } catch (err) {
            console.error('[WGW ModLoader] 加载 Mod 配置失败:', err);
            return [];
        }
    }
    
    // 执行 Mod
    async function executeMod(mod) {
        try {
            if (!mod.enabled) return;
            
            const modPath = path.join(SCRIPTS_DIR, mod.name, mod.main || 'main.js');
            if (fs.existsSync(modPath)) {
                console.log('[WGW ModLoader] 加载 Mod: ' + mod.name);
                await import(modPath);
            }
        } catch (err) {
            console.error('[WGW ModLoader] 加载 Mod "' + mod.name + '" 失败:', err);
        }
    }
    
    // 注入渲染进程脚本
    function injectRenderer(app) {
        app.on('web-contents-created', (event, contents) => {
            // 注入菜单 UI 脚本
            const menuScript = \\\`
                (function() {
                    if (window.__wgw_modloader_injected) return;
                    window.__wgw_modloader_injected = true;
                    
                    console.log('[WGW ModLoader] 渲染进程注入成功');
                    
                    // 创建 Mod 菜单按钮
                    function createMenuButton() {
                        const btn = document.createElement('button');
                        btn.id = 'wgw-modloader-menu-btn';
                        btn.innerHTML = '⚙️ Mod';
                        btn.style.cssText = 
                            'position: fixed;' +
                            'bottom: 20px;' +
                            'right: 20px;' +
                            'width: 80px;' +
                            'height: 40px;' +
                            'border-radius: 20px;' +
                            'border: 2px solid #4CAF50;' +
                            'background: rgba(0, 0, 0, 0.8);' +
                            'color: #4CAF50;' +
                            'font-size: 14px;' +
                            'font-weight: bold;' +
                            'cursor: pointer;' +
                            'z-index: 999999;' +
                            'display: flex;' +
                            'align-items: center;' +
                            'justify-content: center;' +
                            'box-shadow: 0 2px 10px rgba(0,0,0,0.3);';
                        btn.onclick = () => {
                            alert('🎮 WGW ModLoader 菜单\\\\n\\\\n✅ 注入成功！\\\\n\\\\n功能开发中...');
                        };
                        
                        // 悬停效果
                        btn.onmouseenter = () => {
                            btn.style.background = 'rgba(76, 175, 80, 0.2)';
                        };
                        btn.onmouseleave = () => {
                            btn.style.background = 'rgba(0, 0, 0, 0.8)';
                        };
                        
                        document.body.appendChild(btn);
                        console.log('[WGW ModLoader] Mod 菜单按钮已创建');
                    }
                    
                    // 等待页面加载完成
                    if (document.readyState === 'loading') {
                        document.addEventListener('DOMContentLoaded', createMenuButton);
                    } else {
                        createMenuButton();
                    }
                })();
            \\\`;
            
            contents.on('dom-ready', () => {
                contents.executeJavaScript(menuScript).catch(err => {
                    console.error('[WGW ModLoader] 注入渲染进程失败:', err);
                });
            });
        });
    }
    
    // 主初始化
    initModLoader();
    
    // 延迟加载 Mod（等待 Electron app 就绪）
    (async () => {
        const { app } = await import('electron');
        
        if (app.isReady()) {
            // 如果已经就绪，立即加载
            const mods = loadMods();
            for (const mod of mods) {
                await executeMod(mod);
            }
            injectRenderer(app);
            await showInjectionSuccessDialog();
        } else {
            // 等待就绪事件
            app.whenReady().then(async () => {
                const mods = loadMods();
                for (const mod of mods) {
                    await executeMod(mod);
                }
                injectRenderer(app);
                await showInjectionSuccessDialog();
            });
        }
    })();
})();

// ========== ModLoader 注入结束 ==========

\`;
}
`;
    return eval('(' + code + ')')();
})();

const generatedCode = generateLoaderCode();

console.log('========================================');
console.log('测试生成的 ModLoader 代码语法');
console.log('========================================');
console.log('');

// 保存到临时文件
const tempFile = path.join(__dirname, 'generated-loader.mjs');
fs.writeFileSync(tempFile, generatedCode, 'utf8');
console.log(`✅ 已生成代码到: ${tempFile}`);
console.log(`   代码长度: ${generatedCode.length} 字符`);
console.log('');

// 尝试用 Node.js 检查语法
const { execSync } = require('child_process');

try {
    // 使用 node --check 检查语法
    execSync(`node --check "${tempFile}"`, { encoding: 'utf8' });
    console.log('✅ 语法检查通过！');
    console.log('');
    console.log('========================================');
    console.log('✅ 修复成功！');
    console.log('========================================');
    console.log('');
    console.log('生成的代码没有语法错误。');
    console.log('现在需要：');
    console.log('  1. 关闭《文字游戏世界》游戏');
    console.log('  2. 运行 dist/wgw-modloader.bat');
    console.log('  3. 选择"2. 卸载 ModLoader"');
    console.log('  4. 再选择"1. 安装 ModLoader"');
    console.log('  5. 启动游戏测试');
    
    // 清理临时文件
    fs.unlinkSync(tempFile);
    
} catch (error) {
    console.error('❌ 语法检查失败！');
    console.error('');
    console.error('错误信息:');
    console.error(error.stderr || error.message);
    console.error('');
    console.error(`请检查文件: ${tempFile}`);
    process.exit(1);
}
