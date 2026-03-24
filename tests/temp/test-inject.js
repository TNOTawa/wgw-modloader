/**
 * ASAR 注入测试脚本
 * 用于测试注入功能而不需要打包
 */

const path = require('path');
const fs = require('fs');
const { injectAsar, isAsarInjected, hasBackup, restoreFromBackup } = require('../../src/utils/asar-injector');
const { createLogger } = require('../../src/utils/logger');

const logger = createLogger('TestInject');

// 测试用的 app.asar 路径（使用项目目录下的副本）
const TEST_ASAR_PATH = process.env.WGW_ASAR_PATH || path.join(__dirname, '..', '..', 'wgw_副本代码', 'wgw-steam', 'resources', 'app.asar');

async function main() {
    logger.info('=================================');
    logger.info('ASAR 注入测试');
    logger.info('=================================');
    
    const asarPath = TEST_ASAR_PATH;
    
    // 检查路径
    if (!fs.existsSync(asarPath)) {
        logger.error(`app.asar 不存在: ${asarPath}`);
        logger.info('');
        logger.info('请设置正确的路径，可以通过以下方式之一：');
        logger.info('1. 修改脚本中的 TEST_ASAR_PATH 变量');
        logger.info('2. 设置环境变量 WGW_ASAR_PATH');
        logger.info('');
        logger.info('示例:');
        logger.info('  set WGW_ASAR_PATH=C:\\Steam\\steamapps\\common\\Word Game World\\resources\\app.asar');
        logger.info('  node tests/temp/test-inject.js');
        process.exit(1);
    }
    
    logger.info(`目标文件: ${asarPath}`);
    
    // 检查当前状态
    logger.info('');
    logger.info('检查当前注入状态...');
    const isInjected = await isAsarInjected(asarPath);
    const backupExists = hasBackup(asarPath);
    
    logger.info(`  已注入: ${isInjected ? '是' : '否'}`);
    logger.info(`  有备份: ${backupExists ? '是' : '否'}`);
    
    // 如果已经注入，询问是否恢复
    if (isInjected) {
        logger.info('');
        logger.info('ASAR 已经注入过 ModLoader');
        logger.info('如需重新测试，请先恢复原版（运行 restore 命令）');
        process.exit(0);
    }
    
    // 执行注入
    logger.info('');
    logger.info('开始注入测试...');
    
    const tempDir = path.join(require('os').tmpdir(), 'wgw-test-' + Date.now());
    fs.mkdirSync(tempDir, { recursive: true });
    
    logger.info(`临时目录: ${tempDir}`);
    
    const result = await injectAsar(asarPath, tempDir);
    
    if (result.success) {
        logger.info('');
        logger.info('========================================');
        logger.info('✅ 注入成功！');
        logger.info('========================================');
        logger.info('');
        logger.info('现在可以启动游戏测试：');
        logger.info('1. 运行游戏');
        logger.info('2. 观察是否有弹窗显示 "ModLoader 注入成功"');
        logger.info('3. 检查游戏右下角是否有绿色 "⚙️ Mod" 按钮');
        logger.info('');
        logger.info('如需恢复原版，运行:');
        logger.info('  node tests/temp/test-restore.js');
        logger.info('========================================');
    } else {
        logger.error('');
        logger.error('========================================');
        logger.error('❌ 注入失败！');
        logger.error(`原因: ${result.message}`);
        logger.error('========================================');
        process.exit(1);
    }
}

main().catch(err => {
    logger.error('测试出错', err);
    process.exit(1);
});
