/**
 * 简化版 ASAR 注入脚本
 * 用于测试注入功能 - 处理真实 Steam 游戏目录
 */

const fs = require('fs');
const path = require('path');
const asar = require('asar');
const os = require('os');
const { findWGWGame, validateAppAsar } = require('../../src/utils/steam-finder');
const { createLogger } = require('../../src/utils/logger');

const logger = createLogger('InjectSimple');

/**
 * 检查文件是否被占用
 * @param {string} filePath 文件路径
 * @returns {boolean} 是否被占用
 */
function isFileLocked(filePath) {
    try {
        const fd = fs.openSync(filePath, 'r+');
        fs.closeSync(fd);
        return false;
    } catch (err) {
        if (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES') {
            return true;
        }
        return false;
    }
}

async function main() {
    logger.info('========================================');
    logger.info('WGW ModLoader 注入工具');
    logger.info('========================================');
    logger.info('');

    // 查找游戏
    logger.info('正在查找 Steam 游戏...');
    const gameInfo = findWGWGame();
    
    if (!gameInfo) {
        logger.error('');
        logger.error('========================================');
        logger.error('未能找到《文字游戏世界》游戏！');
        logger.error('请确保：');
        logger.error('  1. 已安装 Steam 客户端');
        logger.error('  2. 已通过 Steam 安装《文字游戏世界》');
        logger.error('========================================');
        process.exit(1);
    }
    
    logger.info('');
    logger.info('找到游戏：');
    logger.info(`  游戏目录: ${gameInfo.gamePath}`);
    logger.info(`  ASAR 路径: ${gameInfo.appAsarPath}`);
    logger.info('');

    const ASAR_PATH = gameInfo.appAsarPath;
    const BACKUP_PATH = ASAR_PATH + '.original';

    // 验证文件
    if (!validateAppAsar(ASAR_PATH)) {
        logger.error('app.asar 验证失败');
        process.exit(1);
    }

    // 检查文件是否被占用
    logger.info('[步骤 0] 检查文件锁定状态...');
    if (isFileLocked(ASAR_PATH)) {
        logger.error('');
        logger.error('========================================');
        logger.error('错误: app.asar 文件被占用！');
        logger.error('========================================');
        logger.error('');
        logger.error('可能的原因：');
        logger.error('  1. 游戏正在运行');
        logger.error('  2. 其他程序正在访问该文件');
        logger.error('');
        logger.error('解决方案：');
        logger.error('  1. 关闭《文字游戏世界》游戏');
        logger.error('  2. 检查任务管理器，结束 "Word Game World.exe" 进程');
        logger.error('  3. 重启电脑后重试');
        logger.error('========================================');
        process.exit(1);
    }
    logger.info('  ✓ 文件未被占用');

    // 步骤1: 备份
    logger.info('');
    logger.info('[步骤 1] 备份原版 app.asar...');
    if (!fs.existsSync(BACKUP_PATH)) {
        fs.copyFileSync(ASAR_PATH, BACKUP_PATH);
        logger.info('  ✓ 备份已创建');
    } else {
        logger.info('  ✓ 备份已存在');
    }

    // 步骤2: 创建工作目录
    logger.info('');
    logger.info('[步骤 2] 创建工作目录...');
    const WORK_DIR = path.join(os.tmpdir(), 'wgw-inject-' + Date.now());
    fs.mkdirSync(WORK_DIR, { recursive: true });
    logger.info(`  ✓ 工作目录: ${WORK_DIR}`);

    // 步骤3: 解压
    logger.info('');
    logger.info('[步骤 3] 解压 ASAR...');
    const EXTRACT_DIR = path.join(WORK_DIR, 'extracted');
    fs.mkdirSync(EXTRACT_DIR, { recursive: true });
    asar.extractAll(ASAR_PATH, EXTRACT_DIR);
    logger.info('  ✓ 解压完成');

    // 读取 package.json
    const packageJson = JSON.parse(fs.readFileSync(path.join(EXTRACT_DIR, 'package.json'), 'utf8'));
    const mainEntry = packageJson.main || 'index.js';
    logger.info(`  ✓ 主入口: ${mainEntry}`);

    // 步骤4: 创建 loader 并注入
    logger.info('');
    logger.info('[步骤 4] 注入 ModLoader...');

    // 创建 loader.js - 包含弹窗提示
    const loaderCode = `
// ========== ModLoader 注入入口 ==========
(function() {
    const path = require('path');
    const fs = require('fs');
    
    const MODLOADER_DIR = path.join(process.env.APPDATA || process.env.HOME, 'WGWModLoader');
    
    function ensureDir(dir) {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    }
    
    function initModLoader() {
        ensureDir(MODLOADER_DIR);
        const configPath = path.join(MODLOADER_DIR, 'config.json');
        if (!fs.existsSync(configPath)) {
            fs.writeFileSync(configPath, JSON.stringify({
                version: '1.0.0', enabled: true, mods: [],
                settings: { showMenuButton: true }
            }, null, 2));
        }
        console.log('[WGW ModLoader] 初始化完成');
    }
    
    function showSuccessDialog() {
        try {
            const { dialog } = require('electron');
            setTimeout(() => {
                dialog.showMessageBox({
                    type: 'info',
                    title: 'WGW ModLoader',
                    message: 'ModLoader 注入成功！',
                    detail: '游戏已成功加载 ModLoader。\\n\\n右下角会出现 Mod 菜单按钮。',
                    buttons: ['确定']
                }).catch(() => {});
            }, 2000);
        } catch (e) {}
    }
    
    function injectRenderer(app) {
        app.on('web-contents-created', (event, contents) => {
            const script = \`
                (function() {
                    if (window.__wgw_modloader_injected) return;
                    window.__wgw_modloader_injected = true;
                    
                    function createBtn() {
                        const btn = document.createElement('button');
                        btn.innerHTML = 'Mod';
                        btn.style.cssText = 'position:fixed;bottom:20px;right:20px;width:60px;height:30px;border-radius:15px;border:2px solid #4CAF50;background:rgba(0,0,0,0.8);color:#4CAF50;font-size:12px;font-weight:bold;cursor:pointer;z-index:999999;';
                        btn.onclick = () => alert('WGW ModLoader 菜单\\n\\n注入成功！');
                        document.body.appendChild(btn);
                    }
                    
                    if (document.readyState === 'loading') {
                        document.addEventListener('DOMContentLoaded', createBtn);
                    } else { createBtn(); }
                })();
            \`;
            contents.on('dom-ready', () => {
                contents.executeJavaScript(script).catch(() => {});
            });
        });
    }
    
    initModLoader();
    const { app } = require('electron');
    
    if (app.isReady()) {
        injectRenderer(app);
        showSuccessDialog();
    } else {
        app.whenReady().then(() => {
            injectRenderer(app);
            showSuccessDialog();
        });
    }
})();
// ========== ModLoader 注入结束 ==========
`;

    fs.writeFileSync(path.join(EXTRACT_DIR, 'modloader-entry.js'), loaderCode);

    // 修改入口文件
    const entryPath = path.join(EXTRACT_DIR, mainEntry);
    const loaderPath = path.join(EXTRACT_DIR, 'modloader-entry.js');
    const relativePath = path.relative(path.dirname(entryPath), loaderPath).replace(/\\/g, '/');
    const originalContent = fs.readFileSync(entryPath, 'utf8');

    if (originalContent.includes('ModLoader 注入入口')) {
        logger.info('  ⚠ 已经注入过，跳过');
    } else {
        const newContent = `require('./${relativePath}');\n\n` + originalContent;
        fs.writeFileSync(entryPath, newContent);
        logger.info('  ✓ 注入完成');
    }

    // 步骤5: 打包
    logger.info('');
    logger.info('[步骤 5] 重新打包 ASAR...');
    const OUTPUT_ASAR = path.join(WORK_DIR, 'app-injected.asar');
    asar.createPackage(EXTRACT_DIR, OUTPUT_ASAR);
    logger.info('  ✓ 打包完成');

    // 步骤6: 再次检查锁定并替换文件
    logger.info('');
    logger.info('[步骤 6] 替换原文件...');
    
    if (isFileLocked(ASAR_PATH)) {
        logger.error('');
        logger.error('========================================');
        logger.error('错误: 替换时 app.asar 被锁定！');
        logger.error('========================================');
        logger.error('游戏可能在注入过程中启动了');
        logger.error('请关闭游戏后重试');
        process.exit(1);
    }
    
    try {
        fs.unlinkSync(ASAR_PATH);
        fs.renameSync(OUTPUT_ASAR, ASAR_PATH);
        logger.info('  ✓ 文件替换成功');
    } catch (err) {
        logger.error('  ✗ 文件替换失败:', err.message);
        logger.info('');
        logger.info('请手动替换文件:');
        logger.info(`  源文件: ${OUTPUT_ASAR}`);
        logger.info(`  目标: ${ASAR_PATH}`);
        process.exit(1);
    }

    // 清理
    fs.rmSync(WORK_DIR, { recursive: true, force: true });

    logger.info('');
    logger.info('========================================');
    logger.info('注入成功！');
    logger.info('========================================');
    logger.info('');
    logger.info('现在可以启动游戏测试：');
    logger.info('  1. 通过 Steam 启动《文字游戏世界》');
    logger.info('  2. 等待弹窗显示 "ModLoader 注入成功"');
    logger.info('  3. 检查游戏右下角是否有绿色 "Mod" 按钮');
    logger.info('');
}

main().catch(err => {
    logger.error('程序出错', err);
    process.exit(1);
});
