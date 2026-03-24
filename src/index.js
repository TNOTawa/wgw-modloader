#!/usr/bin/env node

/**
 * WGW ModLoader 主入口
 * 用于《文字游戏世界》的 Mod 加载器
 */

const { createLogger } = require('./utils/logger');
const { findWGWGame, validateAppAsar, WGW_APPID } = require('./utils/steam-finder');
const { injectAsar, uninstallModLoader, isAsarInjected, hasBackup } = require('./utils/asar-injector');
const path = require('path');
const fs = require('fs');
const os = require('os');

// 创建主模块日志记录器
const logger = createLogger('Main');

const ANSI = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    dim: '\x1b[2m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m',
    gray: '\x1b[90m'
};

function colorize(text, color) {
    return (ANSI[color] || '') + text + ANSI.reset;
}

async function getInstallState(asarPath) {
    const injected = await isAsarInjected(asarPath);
    const backupExists = hasBackup(asarPath);

    return {
        injected,
        backupExists,
        canInstall: !injected,
        canUninstall: injected || backupExists
    };
}

function formatStatusLine(label, value, positive) {
    const color = positive ? 'green' : 'red';
    return `  ${label}: ${colorize(value, color)}`;
}

function printStatusSummary(status) {
    console.log('');
    console.log(colorize('当前状态', 'cyan'));
    console.log('----------------------------------------');
    console.log(formatStatusLine('ModLoader 注入状态', status.injected ? '已注入 ✓' : '未注入 ✗', status.injected));
    console.log(formatStatusLine('原版备份状态', status.backupExists ? '存在 ✓' : '不存在 ✗', status.backupExists));
    console.log('----------------------------------------');
}

/**
 * 显示菜单并获取用户选择
 * @param {object} status 当前安装状态
 * @returns {Promise<string>} 用户选择
 */
async function showMenu(status) {
    const readline = require('readline');

    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });

    const installText = status.canInstall
        ? colorize('  1. 安装 ModLoader（注入 ASAR）', 'green')
        : colorize('  1. 安装 ModLoader（注入 ASAR）[当前不可用]', 'gray');
    const uninstallText = status.canUninstall
        ? colorize('  2. 卸载 ModLoader（恢复原版）', 'yellow')
        : colorize('  2. 卸载 ModLoader（恢复原版）[当前不可用]', 'gray');

    printStatusSummary(status);
    console.log('');
    console.log(colorize('请选择操作：', 'bright'));
    console.log(installText);
    console.log(uninstallText);
    console.log(colorize('  3. 检查注入状态', 'blue'));
    console.log(colorize('  4. 退出', 'gray'));
    console.log('');

    return new Promise((resolve) => {
        rl.question(colorize('请输入选项 (1-4): ', 'cyan'), (answer) => {
            rl.close();
            resolve(answer.trim());
        });
    });
}

/**
 * 执行安装流程
 * @param {string} asarPath app.asar 路径
 */
async function doInstall(asarPath) {
    logger.info('');
    logger.info('开始安装 ModLoader...');
    
    // 检查是否已注入
    const injected = await isAsarInjected(asarPath);
    if (injected) {
        logger.warn('');
        logger.warn('========================================');
        logger.warn('ModLoader 已经安装！');
        logger.warn('如需重新安装，请先卸载后再安装');
        logger.warn('========================================');
        return;
    }
    
    // 执行注入（临时目录由 injectAsar 自动创建在游戏所在盘符）
    const result = await injectAsar(asarPath);
    
    if (result.success) {
        logger.info('');
        logger.info('========================================');
        logger.info('安装成功！');
        logger.info('');
        logger.info('现在可以启动游戏使用 ModLoader 了');
        logger.info('Mod 配置目录: %APPDATA%\\WGWModLoader');
        logger.info('========================================');
    } else {
        logger.error('');
        logger.error('========================================');
        logger.error('安装失败！');
        logger.error(`原因: ${result.message}`);
        logger.error('========================================');
    }
}

/**
 * 执行卸载流程
 * @param {string} asarPath app.asar 路径
 */
async function doUninstall(asarPath) {
    logger.info('');
    logger.info('开始卸载 ModLoader...');
    
    const result = uninstallModLoader(asarPath);
    
    if (result.success) {
        logger.info('');
        logger.info('========================================');
        logger.info('卸载成功！');
        logger.info('游戏已恢复到原版状态');
        logger.info('========================================');
    } else {
        logger.error('');
        logger.error('========================================');
        logger.error('卸载失败！');
        logger.error(`原因: ${result.message}`);
        logger.error('========================================');
    }
}

/**
 * 检查注入状态
 * @param {string} asarPath app.asar 路径
 */
async function doCheckStatus(asarPath) {
    logger.info('');
    logger.info('正在检查 ModLoader 状态...');

    const status = await getInstallState(asarPath);

    printStatusSummary(status);
}

/**
 * 主函数
 */
async function main() {
    logger.info('=================================');
    logger.info('WGW ModLoader 启动');
    logger.info(`版本: ${process.env.npm_package_version || '1.0.0'}`);
    logger.info(`运行路径: ${process.execPath}`);
    logger.info(`当前目录: ${process.cwd()}`);
    logger.info('=================================');

    try {
        // 显示基本信息
        logger.info('应用程序初始化成功');
        logger.info(`Node.js 版本: ${process.version}`);
        logger.info(`平台: ${process.platform}`);
        logger.info(`架构: ${process.arch}`);

        // 检查是否在 pkg 打包环境中运行
        if (process.pkg) {
            logger.info('运行在 pkg 打包环境中');
        } else {
            logger.info('运行在标准 Node.js 环境中');
        }

        // 查找 WGW 游戏
        logger.info('');
        logger.info('正在查找 Steam 游戏...');
        logger.info(`目标 AppID: ${WGW_APPID}`);
        
        const gameInfo = findWGWGame();
        
        if (!gameInfo) {
            logger.error('');
            logger.error('========================================');
            logger.error('未能找到《文字游戏世界》游戏！');
            logger.error('请确保：');
            logger.error('  1. 已安装 Steam 客户端');
            logger.error('  2. 已通过 Steam 安装《文字游戏世界》');
            logger.error('  3. 游戏文件未损坏');
            logger.error('========================================');
            process.exit(1);
        }
        
        logger.info('');
        logger.info('========================================');
        logger.info('找到游戏信息：');
        logger.info(`  Steam 路径: ${gameInfo.steamPath}`);
        logger.info(`  库文件夹: ${gameInfo.libraryPath}`);
        logger.info(`  游戏目录: ${gameInfo.gamePath}`);
        logger.info(`  AppID: ${gameInfo.appId}`);
        logger.info('========================================');
        
        // 验证 app.asar
        logger.info('');
        logger.info('正在验证 app.asar...');
        const isValid = validateAppAsar(gameInfo.appAsarPath);
        
        if (!isValid) {
            logger.error('app.asar 验证失败，请检查游戏文件完整性');
            process.exit(1);
        }
        
        logger.info('');
        logger.info('========================================');
        logger.info('app.asar 信息：');
        logger.info(`  路径: ${gameInfo.appAsarPath}`);
        logger.info('========================================');
        
        // 显示交互式菜单
        let running = true;
        while (running) {
            const status = await getInstallState(gameInfo.appAsarPath);
            const choice = await showMenu(status);

            switch (choice) {
                case '1':
                    if (!status.canInstall) {
                        logger.warn('当前已经是已注入状态，安装选项不可用');
                        break;
                    }
                    await doInstall(gameInfo.appAsarPath);
                    break;
                case '2':
                    if (!status.canUninstall) {
                        logger.warn('当前没有可恢复内容，卸载选项不可用');
                        break;
                    }
                    await doUninstall(gameInfo.appAsarPath);
                    break;
                case '3':
                    await doCheckStatus(gameInfo.appAsarPath);
                    break;
                case '4':
                    running = false;
                    logger.info('程序退出');
                    break;
                default:
                    logger.warn('无效的选项，请重新选择');
            }
        }
        
        logger.info('程序正常结束');
    } catch (error) {
        logger.error('程序运行出错', error);
        process.exit(1);
    }
}

// 运行主函数
main();
