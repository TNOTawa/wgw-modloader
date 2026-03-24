/**
 * 测试 package.json 解析问题
 */

const { findWGWGame } = require('../../src/utils/steam-finder');
const { extractAsar, readPackageJson } = require('../../src/utils/asar-injector');
const { createLogger } = require('../../src/utils/logger');
const path = require('path');
const fs = require('fs');

const logger = createLogger('TestPackageJson');

async function test() {
    try {
        logger.info('========================================');
        logger.info('测试 package.json 解析');
        logger.info('========================================');
        
        // 1. 查找游戏
        const gameInfo = findWGWGame();
        if (!gameInfo) {
            logger.error('未找到游戏');
            process.exit(1);
        }
        
        logger.info(`ASAR 路径: ${gameInfo.appAsarPath}`);
        
        // 2. 创建临时目录
        const asarDir = path.dirname(gameInfo.appAsarPath);
        const gameDrive = path.parse(asarDir).root;
        const tempDir = path.join(gameDrive, 'wgw-modloader-temp', 'test-' + Date.now());
        const extractDir = path.join(tempDir, 'extracted');
        
        logger.info(`临时目录: ${tempDir}`);
        
        // 3. 解压 ASAR
        logger.info('');
        logger.info('解压 ASAR...');
        const extracted = await extractAsar(gameInfo.appAsarPath, extractDir);
        
        if (!extracted) {
            logger.error('解压失败');
            process.exit(1);
        }
        
        // 4. 手动读取 package.json
        logger.info('');
        logger.info('手动读取 package.json...');
        const packagePath = path.join(extractDir, 'package.json');
        
        if (!fs.existsSync(packagePath)) {
            logger.error(`package.json 不存在: ${packagePath}`);
            process.exit(1);
        }
        
        const rawContent = fs.readFileSync(packagePath);
        logger.info(`文件大小: ${rawContent.length} 字节`);
        logger.info(`前 10 字节 (hex): ${rawContent.slice(0, 10).toString('hex')}`);
        logger.info(`前 10 字节 (codes): ${Array.from(rawContent.slice(0, 10)).map(b => b.toString()).join(',')}`);
        
        const content = rawContent.toString('utf8');
        logger.info(`字符串长度: ${content.length}`);
        logger.info(`前 100 字符: ${content.substring(0, 100)}`);
        logger.info(`第一个字符 code: ${content.charCodeAt(0)}`);
        
        // 5. 尝试解析
        logger.info('');
        logger.info('尝试解析 JSON...');
        try {
            let cleanContent = content;
            
            // 移除 BOM
            if (cleanContent.charCodeAt(0) === 0xFEFF) {
                logger.info('检测到 BOM，已移除');
                cleanContent = cleanContent.slice(1);
            }
            
            cleanContent = cleanContent.trim();
            
            const packageJson = JSON.parse(cleanContent);
            logger.info('✅ 解析成功！');
            logger.info(`  name: ${packageJson.name}`);
            logger.info(`  version: ${packageJson.version}`);
            logger.info(`  main: ${packageJson.main}`);
        } catch (err) {
            logger.error('❌ 解析失败:', err.message);
            logger.error(`错误位置: ${err.message.match(/position (\d+)/)?.[1] || 'unknown'}`);
        }
        
        // 6. 清理
        logger.info('');
        logger.info('清理临时文件...');
        fs.rmSync(tempDir, { recursive: true, force: true });
        
        logger.info('');
        logger.info('测试完成');
        
    } catch (error) {
        logger.error('测试失败', error);
        process.exit(1);
    }
}

test();
