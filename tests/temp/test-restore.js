/**
 * ASAR 恢复测试脚本
 * 用于从备份恢复原版
 */

const fs = require('fs');
const { restoreFromBackup, hasBackup } = require('../../src/utils/asar-injector');
const { createLogger } = require('../../src/utils/logger');

const logger = createLogger('TestRestore');

// 测试用的 app.asar 路径（使用项目目录下的副本）
const TEST_ASAR_PATH = process.env.WGW_ASAR_PATH || path.join(__dirname, '..', '..', 'wgw_副本代码', 'wgw-steam', 'resources', 'app.asar');

function main() {
    logger.info('=================================');
    logger.info('ASAR 恢复测试');
    logger.info('=================================');
    
    const asarPath = TEST_ASAR_PATH;
    
    // 检查路径
    if (!fs.existsSync(asarPath)) {
        logger.error(`app.asar 不存在: ${asarPath}`);
        logger.info('');
        logger.info('请设置正确的路径，可以通过以下方式之一：');
        logger.info('1. 修改脚本中的 TEST_ASAR_PATH 变量');
        logger.info('2. 设置环境变量 WGW_ASAR_PATH');
        process.exit(1);
    }
    
    logger.info(`目标文件: ${asarPath}`);
    
    // 检查备份
    if (!hasBackup(asarPath)) {
        logger.error('');
        logger.error('未找到备份文件！');
        logger.error('无法恢复，可能没有进行过注入操作');
        process.exit(1);
    }
    
    logger.info('');
    logger.info('开始恢复原版...');
    
    const result = restoreFromBackup(asarPath);
    
    if (result) {
        logger.info('');
        logger.info('========================================');
        logger.info('✅ 恢复成功！');
        logger.info('游戏已恢复到原版状态');
        logger.info('========================================');
    } else {
        logger.error('');
        logger.error('========================================');
        logger.error('❌ 恢复失败！');
        logger.error('========================================');
        process.exit(1);
    }
}

main();
