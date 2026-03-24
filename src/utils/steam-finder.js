/**
 * Steam 目录解析模块
 * 用于查找 Steam 安装路径、库文件夹和游戏目录
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { createLogger } = require('./logger');

const logger = createLogger('SteamFinder');

// WGW 游戏的 Steam AppID
const WGW_APPID = '2070740';

// WGW 游戏的标识文件
const WGW_IDENTIFIERS = {
    asar: 'resources/app.asar',
    exe: 'Word Game World.exe',
    steamAppId: 'resources/steam_appid.txt'
};

/**
 * 从注册表获取 Steam 安装路径
 * @returns {string|null} Steam 安装路径
 */
function getSteamPathFromRegistry() {
    try {
        // 使用 reg 命令查询注册表
        const result = execSync(
            'reg query "HKEY_CURRENT_USER\\Software\\Valve\\Steam" /v SteamPath',
            { encoding: 'utf8', windowsHide: true }
        );
        
        // 解析注册表输出
        const match = result.match(/SteamPath\s+REG_SZ\s+(.+)/);
        if (match) {
            let steamPath = match[1].trim();
            // 修复路径分隔符
            steamPath = steamPath.replace(/\\/g, path.sep);
            logger.info(`从注册表找到 Steam 路径: ${steamPath}`);
            return steamPath;
        }
    } catch (error) {
        logger.warn(`从注册表读取 Steam 路径失败: ${error.message}`);
    }
    return null;
}

/**
 * 解析 libraryfolders.vdf 文件
 * @param {string} steamPath Steam 安装路径
 * @returns {string[]} 库文件夹路径列表
 */
function parseLibraryFolders(steamPath) {
    const libraries = [];
    const vdfPath = path.join(steamPath, 'steamapps', 'libraryfolders.vdf');
    
    if (!fs.existsSync(vdfPath)) {
        logger.warn(`libraryfolders.vdf 不存在: ${vdfPath}`);
        return libraries;
    }
    
    try {
        const content = fs.readFileSync(vdfPath, 'utf8');
        
        // 使用正则表达式匹配路径
        // VDF 格式: "path" "\\t\\tE:\\SteamLibrary"
        const pathRegex = /"path"\s+"([^"]+)"/g;
        let match;
        
        while ((match = pathRegex.exec(content)) !== null) {
            let libPath = match[1];
            
            // 处理转义字符: \\ -> \, \t -> 实际制表符
            libPath = libPath.replace(/\\\\/g, '\\').replace(/\\t/g, '\t');
            // 再次处理，确保双反斜杠变成单反斜杠
            libPath = libPath.replace(/\\\\/g, '\\');
            // 统一路径分隔符
            libPath = libPath.replace(/\\/g, path.sep);
            
            // 验证路径是否存在
            if (fs.existsSync(libPath)) {
                libraries.push(libPath);
                logger.info(`找到库文件夹: ${libPath}`);
            } else {
                logger.warn(`库文件夹路径不存在: ${libPath}`);
            }
        }
        
        // 如果没有找到任何路径，默认添加 Steam 安装目录
        if (libraries.length === 0) {
            const defaultLib = path.join(steamPath, 'steamapps');
            if (fs.existsSync(defaultLib)) {
                libraries.push(steamPath);
                logger.info(`使用默认库文件夹: ${steamPath}`);
            }
        }
        
        logger.info(`共找到 ${libraries.length} 个库文件夹`);
    } catch (error) {
        logger.error(`解析 libraryfolders.vdf 失败: ${error.message}`);
    }
    
    return libraries;
}

/**
 * 通过 appmanifest 在指定库中查找游戏
 * @param {string} libraryPath 库文件夹路径
 * @param {string} appId 游戏 AppID
 * @returns {string|null} 游戏安装路径
 */
function findGameByManifest(libraryPath, appId) {
    const steamappsPath = path.join(libraryPath, 'steamapps');
    
    if (!fs.existsSync(steamappsPath)) {
        logger.debug(`steamapps 目录不存在: ${steamappsPath}`);
        return null;
    }
    
    // 查找 appmanifest 文件
    const manifestPath = path.join(steamappsPath, `appmanifest_${appId}.acf`);
    
    if (!fs.existsSync(manifestPath)) {
        logger.debug(`未找到 appmanifest_${appId}.acf: ${manifestPath}`);
        return null;
    }
    
    try {
        const content = fs.readFileSync(manifestPath, 'utf8');
        
        // 解析 installdir
        const installDirMatch = content.match(/"installdir"\s+"([^"]+)"/);
        if (installDirMatch) {
            const installDir = installDirMatch[1];
            const gamePath = path.join(steamappsPath, 'common', installDir);
            
            if (fs.existsSync(gamePath)) {
                logger.info(`通过 manifest 找到游戏目录: ${gamePath}`);
                return gamePath;
            }
        }
    } catch (error) {
        logger.error(`解析 appmanifest 文件失败: ${error.message}`);
    }
    
    return null;
}

/**
 * 通过扫描 common 目录查找 WGW 游戏
 * @param {string} libraryPath 库文件夹路径
 * @returns {string|null} 游戏安装路径
 */
function findGameByScan(libraryPath) {
    const commonPath = path.join(libraryPath, 'steamapps', 'common');
    
    if (!fs.existsSync(commonPath)) {
        logger.debug(`common 目录不存在: ${commonPath}`);
        return null;
    }
    
    try {
        // 读取 common 目录下所有子目录
        const entries = fs.readdirSync(commonPath, { withFileTypes: true });
        
        for (const entry of entries) {
            if (!entry.isDirectory()) continue;
            
            const gamePath = path.join(commonPath, entry.name);
            
            // 检查是否是 WGW 游戏
            // 方法1: 检查 steam_appid.txt
            const steamAppIdPath = path.join(gamePath, WGW_IDENTIFIERS.steamAppId);
            if (fs.existsSync(steamAppIdPath)) {
                try {
                    const appId = fs.readFileSync(steamAppIdPath, 'utf8').trim();
                    if (appId === WGW_APPID) {
                        logger.info(`通过 steam_appid.txt 找到游戏: ${gamePath}`);
                        return gamePath;
                    }
                } catch (e) {
                    // 忽略读取错误
                }
            }
            
            // 方法2: 检查 app.asar + Word Game World.exe
            const asarPath = path.join(gamePath, WGW_IDENTIFIERS.asar);
            const exePath = path.join(gamePath, WGW_IDENTIFIERS.exe);
            
            if (fs.existsSync(asarPath) && fs.existsSync(exePath)) {
                logger.info(`通过文件特征找到游戏: ${gamePath}`);
                return gamePath;
            }
            
            // 方法3: 目录名包含 Word Game World
            if (entry.name.toLowerCase().includes('word game world')) {
                const hasAsar = fs.existsSync(path.join(gamePath, WGW_IDENTIFIERS.asar));
                if (hasAsar) {
                    logger.info(`通过目录名找到游戏: ${gamePath}`);
                    return gamePath;
                }
            }
        }
    } catch (error) {
        logger.error(`扫描 common 目录失败: ${error.message}`);
    }
    
    return null;
}

/**
 * 在指定库中查找游戏（综合方法）
 * @param {string} libraryPath 库文件夹路径
 * @param {string} appId 游戏 AppID
 * @returns {string|null} 游戏安装路径
 */
function findGameInLibrary(libraryPath, appId) {
    // 方法1: 通过 appmanifest 查找
    const gamePath = findGameByManifest(libraryPath, appId);
    if (gamePath) return gamePath;
    
    // 方法2: 通过扫描 common 目录查找
    return findGameByScan(libraryPath);
}

/**
 * 查找游戏的 app.asar 文件
 * @param {string} gamePath 游戏安装路径
 * @returns {string|null} app.asar 文件路径
 */
function findAppAsar(gamePath) {
    // app.asar 通常在 resources 目录下
    const possiblePaths = [
        path.join(gamePath, 'resources', 'app.asar'),
        path.join(gamePath, 'resources', 'app'),
    ];
    
    for (const asarPath of possiblePaths) {
        if (fs.existsSync(asarPath)) {
            const stats = fs.statSync(asarPath);
            logger.info(`找到 app.asar: ${asarPath} (${stats.size} bytes)`);
            return asarPath;
        }
    }
    
    logger.warn(`未找到 app.asar: ${gamePath}`);
    return null;
}

/**
 * 查找 WGW 游戏目录和 app.asar
 * @returns {object|null} 包含 gamePath 和 appAsarPath 的对象
 */
function findWGWGame() {
    logger.info('开始查找 WGW 游戏...');
    
    // 1. 获取 Steam 安装路径
    const steamPath = getSteamPathFromRegistry();
    if (!steamPath) {
        logger.error('无法获取 Steam 安装路径');
        return null;
    }
    
    // 2. 获取所有库文件夹
    const libraries = parseLibraryFolders(steamPath);
    if (libraries.length === 0) {
        logger.error('未找到任何 Steam 库文件夹');
        return null;
    }
    
    // 3. 在每个库中查找游戏
    logger.info(`开始在 ${libraries.length} 个库中查找游戏...`);
    for (const library of libraries) {
        logger.info(`检查库: ${library}`);
        const gamePath = findGameInLibrary(library, WGW_APPID);
        if (gamePath) {
            // 4. 查找 app.asar
            const appAsarPath = findAppAsar(gamePath);
            if (appAsarPath) {
                return {
                    steamPath,
                    libraryPath: library,
                    gamePath,
                    appAsarPath,
                    appId: WGW_APPID
                };
            }
        }
    }
    
    logger.error(`未找到 AppID 为 ${WGW_APPID} 的游戏`);
    return null;
}

/**
 * 验证 app.asar 文件是否有效
 * @param {string} asarPath app.asar 路径
 * @returns {boolean} 是否有效
 */
function validateAppAsar(asarPath) {
    try {
        const stats = fs.statSync(asarPath);
        if (!stats.isFile()) {
            logger.error(`app.asar 不是文件: ${asarPath}`);
            return false;
        }
        
        // 文件大小检查（应该至少有几百KB）
        if (stats.size < 1024) {
            logger.error(`app.asar 文件过小: ${stats.size} bytes`);
            return false;
        }
        
        logger.info(`app.asar 验证通过: ${asarPath} (${stats.size} bytes)`);
        return true;
    } catch (error) {
        logger.error(`验证 app.asar 失败: ${error.message}`);
        return false;
    }
}

module.exports = {
    getSteamPathFromRegistry,
    parseLibraryFolders,
    findGameInLibrary,
    findGameByManifest,
    findGameByScan,
    findAppAsar,
    findWGWGame,
    validateAppAsar,
    WGW_APPID,
    WGW_IDENTIFIERS
};
