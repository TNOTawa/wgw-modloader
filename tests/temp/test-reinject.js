/**
 * 重新注入修改后的 ModLoader
 */

const { findWGWGame } = require('../../src/utils/steam-finder');
const { injectAsar, uninstallModLoader, isAsarInjected } = require('../../src/utils/asar-injector');
const { createLogger } = require('../../src/utils/logger');

const logger = createLogger('ReInject');

async function test() {
    try {
        logger.info('========================================');
        logger.info('重新注入 ModLoader');
        logger.info('========================================');
        
        // 1. 查找游戏
        const gameInfo = findWGWGame();
        if (!gameInfo) {
            logger.error('未找到游戏');
            process.exit(1);
        }
        
        // 2. 检查当前状态
        logger.info('');
        logger.info('检查当前状态...');
        const currentlyInjected = await isAsarInjected(gameInfo.appAsarPath);
        logger.info(`当前状态: ${currentlyInjected ? '已注入' : '未注入'}`);
        
        // 3. 如果已注入，先卸载
        if (currentlyInjected) {
            logger.info('');
            logger.info('卸载旧版本...');
            const uninstallResult = uninstallModLoader(gameInfo.appAsarPath);
            if (!uninstallResult.success) {
                logger.error(`卸载失败: ${uninstallResult.message}`);
                process.exit(1);
            }
            logger.info('✅ 卸载成功');
            
            // 等待文件系统稳定
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
        // 4. 重新注入
        logger.info('');
        logger.info('注入新版本...');
        const injectResult = await injectAsar(gameInfo.appAsarPath);
        
        if (!injectResult.success) {
            logger.error(`❌ 注入失败: ${injectResult.message}`);
            process.exit(1);
        }
        
        logger.info('');
        logger.info('========================================');
        logger.info('✅ 重新注入完成！');
        logger.info('========================================');
        logger.info('');
        logger.info('更新内容：');
        logger.info('  1. 已删除调试弹窗');
        logger.info('  2. 模组按钮改为原版样式');
        logger.info('  3. 按钮位置在右上角按钮组');
        logger.info('');
        logger.info('现在可以启动游戏测试');
        
    } catch (error) {
        logger.error('测试失败', error);
        process.exit(1);
    }
}

test();
