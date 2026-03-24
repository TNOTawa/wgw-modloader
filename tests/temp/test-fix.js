/**
 * 测试修复后的注入代码
 */

const { findWGWGame } = require('../../src/utils/steam-finder');
const { injectAsar, uninstallModLoader, isAsarInjected } = require('../../src/utils/asar-injector');
const { createLogger } = require('../../src/utils/logger');

const logger = createLogger('TestFix');

async function test() {
    try {
        logger.info('========================================');
        logger.info('测试修复后的注入代码');
        logger.info('========================================');
        
        // 1. 查找游戏
        logger.info('');
        logger.info('步骤 1: 查找游戏');
        const gameInfo = findWGWGame();
        if (!gameInfo) {
            logger.error('未找到游戏');
            process.exit(1);
        }
        logger.info(`游戏路径: ${gameInfo.gamePath}`);
        logger.info(`ASAR 路径: ${gameInfo.appAsarPath}`);
        
        // 2. 检查当前状态
        logger.info('');
        logger.info('步骤 2: 检查当前注入状态');
        const currentlyInjected = await isAsarInjected(gameInfo.appAsarPath);
        logger.info(`当前状态: ${currentlyInjected ? '已注入' : '未注入'}`);
        
        // 3. 如果已注入，先卸载
        if (currentlyInjected) {
            logger.info('');
            logger.info('步骤 3: 卸载旧版本');
            const uninstallResult = uninstallModLoader(gameInfo.appAsarPath);
            if (!uninstallResult.success) {
                logger.error(`卸载失败: ${uninstallResult.message}`);
                process.exit(1);
            }
            logger.info('卸载成功');
        }
        
        // 4. 重新注入
        logger.info('');
        logger.info('步骤 4: 注入新版本');
        const injectResult = await injectAsar(gameInfo.appAsarPath);
        
        if (!injectResult.success) {
            logger.error(`注入失败: ${injectResult.message}`);
            process.exit(1);
        }
        
        logger.info('');
        logger.info('========================================');
        logger.info('✅ 注入成功！');
        logger.info('========================================');
        logger.info('');
        logger.info('现在可以启动游戏测试了');
        logger.info('如果游戏启动时没有报错，说明语法问题已修复');
        
    } catch (error) {
        logger.error('测试失败', error);
        process.exit(1);
    }
}

test();
