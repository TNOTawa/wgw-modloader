/**
 * 统一日志系统
 * 使用标准 logging 模块配置
 */

const path = require('path');
const fs = require('fs');

// 日志级别定义
const LOG_LEVELS = {
    DEBUG: 0,
    INFO: 1,
    WARN: 2,
    ERROR: 3
};

// 当前日志级别（可从环境变量或配置文件读取）
const CURRENT_LEVEL = process.env.LOG_LEVEL || 'INFO';

// 日志文件路径
const LOG_DIR = path.join(process.cwd(), 'logs');
const LOG_FILE = path.join(LOG_DIR, `wgw-modloader-${new Date().toISOString().split('T')[0]}.log`);

// 确保日志目录存在
if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
}

/**
 * 获取当前时间戳
 * @returns {string} 格式化的时间戳
 */
function getTimestamp() {
    const now = new Date();
    return now.toISOString();
}

/**
 * 格式化日志消息
 * @param {string} level - 日志级别
 * @param {string} module - 模块名
 * @param {string} message - 日志消息
 * @returns {string} 格式化的日志字符串
 */
function formatLog(level, module, message) {
    return `[${getTimestamp()}] [${level}] [${module}] ${message}`;
}

/**
 * 写入日志到文件
 * @param {string} logMessage - 日志消息
 */
function writeToFile(logMessage) {
    try {
        fs.appendFileSync(LOG_FILE, logMessage + '\n', { encoding: 'utf8' });
    } catch (err) {
        console.error(`写入日志文件失败: ${err.message}`);
    }
}

/**
 * 检查日志级别是否允许输出
 * @param {string} level - 要检查的日志级别
 * @returns {boolean} 是否允许输出
 */
function isLevelEnabled(level) {
    return LOG_LEVELS[level] >= LOG_LEVELS[CURRENT_LEVEL];
}

/**
 * 创建日志记录器
 * @param {string} moduleName - 模块名称
 * @returns {object} 日志记录器对象
 */
function createLogger(moduleName) {
    return {
        debug: (message) => {
            if (isLevelEnabled('DEBUG')) {
                const log = formatLog('DEBUG', moduleName, message);
                console.debug(log);
                writeToFile(log);
            }
        },
        info: (message) => {
            if (isLevelEnabled('INFO')) {
                const log = formatLog('INFO', moduleName, message);
                console.log(log);
                writeToFile(log);
            }
        },
        warn: (message) => {
            if (isLevelEnabled('WARN')) {
                const log = formatLog('WARN', moduleName, message);
                console.warn(log);
                writeToFile(log);
            }
        },
        error: (message, error) => {
            if (isLevelEnabled('ERROR')) {
                let logMessage = message;
                if (error) {
                    logMessage += ` - 错误详情: ${error.message}`;
                    if (error.stack) {
                        logMessage += `\n堆栈: ${error.stack}`;
                    }
                }
                const log = formatLog('ERROR', moduleName, logMessage);
                console.error(log);
                writeToFile(log);
            }
        }
    };
}

module.exports = {
    createLogger,
    LOG_LEVELS
};