/**
 * 完整测试：卸载 -> 重新注入
 */

const { findWGWGame } = require('../../src/utils/steam-finder');
const { injectAsar, uninstallModLoader, isAsarInjected, hasBackup } = require('../../src/utils/asar-injector');
const { createLogger } = require('../../src/utils/logger');

const logger = createLogger('TestComplete');

async function test() {
    try {
        logger.info('========================================');
        logger.info('完整测试流程');
        logger.info('========================================');
        
        // 1. 查找游戏
        logger.info('');
        logger.info('步骤 1: 查找游戏');
        const gameInfo = findWGWGame();
        if (!gameInfo) {
            logger.error('未找到游戏');
            process.exit(1);
        }
        logger.info(`✅ 找到游戏: ${gameInfo.gamePath}`);
        
        // 2. 检查当前状态
        logger.info('');
        logger.info('步骤 2: 检查当前状态');
        const currentlyInjected = await isAsarInjected(gameInfo.appAsarPath);
        const backupExists = hasBackup(gameInfo.appAsarPath);
        logger.info(`  当前注入状态: ${currentlyInjected ? '已注入' : '未注入'}`);
        logger.info(`  备份存在: ${backupExists ? '是' : '否'}`);
        
        // 3. 如果已注入，先卸载
        if (currentlyInjected) {
            logger.info('');
            logger.info('步骤 3: 卸载旧版本');
            
            if (!backupExists) {
                logger.error('❌ 没有备份文件，无法卸载！');
                logger.error('请手动验证游戏文件完整性后重试');
                process.exit(1);
            }
            
            const uninstallResult = uninstallModLoader(gameInfo.appAsarPath);
            if (!uninstallResult.success) {
                logger.error(`❌ 卸载失败: ${uninstallResult.message}`);
                process.exit(1);
            }
            logger.info('✅ 卸载成功');
            
            // 等待文件系统稳定
            await new Promise(resolve => setTimeout(resolve, 1000));
        } else {
            logger.info('');
            logger.info('步骤 3: 跳过（未注入）');
        }
        
        // 4. 重新注入
        logger.info('');
        logger.info('步骤 4: 重新注入');
        const injectResult = await injectAsar(gameInfo.appAsarPath);
        
        if (!injectResult.success) {
            logger.error(`❌ 注入失败: ${injectResult.message}`);
            process.exit(1);
        }
        
        logger.info('');
        logger.info('========================================');
        logger.info('✅ 测试完成！');
        logger.info('========================================');
        logger.info('');
        logger.info('现在可以启动游戏测试：');
        logger.info('  1. 启动《文字游戏世界》');
        logger.info('  2. 检查是否有语法错误');
        logger.info('  3. 查看是否显示 ModLoader 弹窗');
        logger.info('  4. 查看右下角是否有 Mod 按钮');
        
    } catch (error) {
        logger.error('测试失败', error);
        process.exit(1);
    }
}

test();
