/**
 * ASAR 备份与注入模块
 * 负责备份原版 ASAR、解压、注入代码、重新打包
 */

const fs = require('fs');
const path = require('path');
const asar = require('asar');
const { createLogger } = require('./logger');

const logger = createLogger('AsarInjector');

// 备份文件后缀
const BACKUP_SUFFIX = '.backup';
const BACKUP_SUFFIX_ORIGINAL = '.original';

// 注入文件名
const LOADER_FILENAME = 'modloader-entry.js';
const CORE_FILENAME = 'modloader-core.js';
const RENDERER_FILENAME = 'modloader-renderer.js';

/**
 * 检查文件是否存在
 * @param {string} filePath 文件路径
 * @returns {boolean} 是否存在
 */
function fileExists(filePath) {
    try {
        return fs.existsSync(filePath);
    } catch (error) {
        return false;
    }
}

/**
 * 确保目录存在
 * @param {string} dirPath 目录路径
 */
function ensureDir(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
        logger.info(`创建目录: ${dirPath}`);
    }
}

/**
 * 删除目录及其内容
 * @param {string} dirPath 目录路径
 */
function removeDir(dirPath) {
    if (fs.existsSync(dirPath)) {
        fs.rmSync(dirPath, { recursive: true, force: true });
        logger.debug(`删除目录: ${dirPath}`);
    }
}

/**
 * 备份原版 app.asar
 * @param {string} asarPath app.asar 路径
 * @returns {string|null} 备份文件路径，失败返回 null
 */
function backupOriginalAsar(asarPath) {
    try {
        // 优先使用 .original 后缀作为原始备份
        const originalBackup = asarPath + BACKUP_SUFFIX_ORIGINAL;
        
        // 如果已经存在原始备份，直接返回
        if (fileExists(originalBackup)) {
            logger.info(`原始备份已存在: ${originalBackup}`);
            return originalBackup;
        }
        
        // 创建原始备份
        fs.copyFileSync(asarPath, originalBackup);
        logger.info(`已创建原始备份: ${originalBackup}`);
        
        return originalBackup;
    } catch (error) {
        logger.error('备份 app.asar 失败', error);
        return null;
    }
}

/**
 * 获取备份路径
 * @param {string} asarPath app.asar 路径
 * @returns {string} 备份文件路径
 */
function getBackupPath(asarPath) {
    return asarPath + BACKUP_SUFFIX_ORIGINAL;
}

/**
 * 检查是否有备份
 * @param {string} asarPath app.asar 路径
 * @returns {boolean} 是否有备份
 */
function hasBackup(asarPath) {
    return fileExists(getBackupPath(asarPath));
}

/**
 * 从备份恢复 app.asar
 * @param {string} asarPath app.asar 路径
 * @returns {boolean} 是否成功
 */
function restoreFromBackup(asarPath) {
    try {
        const backupPath = getBackupPath(asarPath);
        
        if (!fileExists(backupPath)) {
            logger.error(`备份文件不存在: ${backupPath}`);
            return false;
        }
        
        // 如果当前 app.asar 存在，先删除
        if (fileExists(asarPath)) {
            fs.unlinkSync(asarPath);
            logger.info(`删除当前 app.asar: ${asarPath}`);
        }
        
        // 从备份恢复
        fs.copyFileSync(backupPath, asarPath);
        logger.info(`已从备份恢复: ${asarPath}`);
        
        return true;
    } catch (error) {
        logger.error('从备份恢复失败', error);
        return false;
    }
}

/**
 * 解压 ASAR 文件
 * @param {string} asarPath ASAR 文件路径
 * @param {string} outputDir 输出目录
 * @returns {boolean} 是否成功
 */
async function extractAsar(asarPath, outputDir) {
    try {
        logger.info(`开始解压 ASAR: ${asarPath}`);
        logger.info(`解压到: ${outputDir}`);
        
        // 清理旧目录
        removeDir(outputDir);
        ensureDir(outputDir);
        
        // 使用 asar 解压
        await asar.extractAll(asarPath, outputDir);
        
        // 释放 ASAR 文件句柄
        asar.uncacheAll();
        
        // 等待文件句柄完全释放
        await sleep(500);
        
        logger.info('ASAR 解压完成');
        return true;
    } catch (error) {
        logger.error('解压 ASAR 失败', error);
        return false;
    }
}

/**
 * 清理文本前后的 BOM、空字符与杂质内容
 * @param {Buffer} rawBuffer 原始文件内容
 * @param {string} label 日志标签
 * @returns {{content: string, encoding: string}|null} 清理后的文本与编码信息
 */
function normalizeJsonText(rawBuffer, label) {
    const candidates = [
        { encoding: 'utf8', text: rawBuffer.toString('utf8') },
        { encoding: 'utf16le', text: rawBuffer.toString('utf16le') }
    ];

    for (const candidate of candidates) {
        let content = candidate.text || '';

        if (content.charCodeAt(0) === 0xFEFF) {
            content = content.slice(1);
        }

        content = content.replace(/^\u0000+/, '');
        content = content.replace(/\u0000+$/g, '');
        content = content.trim();

        if (!content) {
            continue;
        }

        let parsedContent = content;
        if (!parsedContent.startsWith('{') && !parsedContent.startsWith('[')) {
            const firstObjectIndex = parsedContent.indexOf('{');
            const lastObjectIndex = parsedContent.lastIndexOf('}');
            const firstArrayIndex = parsedContent.indexOf('[');
            const lastArrayIndex = parsedContent.lastIndexOf(']');

            if (firstObjectIndex !== -1 && lastObjectIndex > firstObjectIndex) {
                parsedContent = parsedContent.slice(firstObjectIndex, lastObjectIndex + 1).trim();
                logger.warn(`${label} 存在前后杂质内容，已自动裁剪为对象 JSON（${candidate.encoding}）`);
            } else if (firstArrayIndex !== -1 && lastArrayIndex > firstArrayIndex) {
                parsedContent = parsedContent.slice(firstArrayIndex, lastArrayIndex + 1).trim();
                logger.warn(`${label} 存在前后杂质内容，已自动裁剪为数组 JSON（${candidate.encoding}）`);
            }
        }

        if (parsedContent.startsWith('{') || parsedContent.startsWith('[')) {
            logger.debug(`${label} 使用 ${candidate.encoding} 解码成功，长度: ${parsedContent.length}`);
            return {
                content: parsedContent,
                encoding: candidate.encoding
            };
        }
    }

    return null;
}

/**
 * 读取 JSON 文件
 * @param {string} jsonPath JSON 文件路径
 * @param {string} label 日志标签
 * @returns {object|null} 解析结果
 */
function readJsonFile(jsonPath, label) {
    try {
        if (!fileExists(jsonPath)) {
            logger.error(`未找到 ${label}: ${jsonPath}`);
            return null;
        }

        const rawBuffer = fs.readFileSync(jsonPath);
        const stats = fs.statSync(jsonPath);
        logger.info(`开始读取 ${label}: ${jsonPath}`);
        logger.info(`  文件大小: ${stats.size} bytes`);

        if (!rawBuffer || rawBuffer.length === 0) {
            logger.error(`${label} 文件为空`);
            return null;
        }

        const normalized = normalizeJsonText(rawBuffer, label);
        if (!normalized || !normalized.content) {
            const hexPreview = rawBuffer.subarray(0, Math.min(rawBuffer.length, 32)).toString('hex');
            logger.error(`${label} 内容格式异常，不是有效的 JSON 格式`);
            logger.error(`${label} 原始字节预览(hex): ${hexPreview}`);
            return null;
        }

        const parsedJson = JSON.parse(normalized.content);
        logger.info(`读取 ${label} 成功`);
        logger.info(`  解析编码: ${normalized.encoding}`);
        return parsedJson;
    } catch (error) {
        logger.error(`读取 ${label} 失败`, error);
        return null;
    }
}

/**
 * 读取 package.json 获取入口文件
 * @param {string} extractDir 解压目录
 * @returns {object|null} package.json 内容，失败返回 null
 */
function readPackageJson(extractDir) {
    const packagePath = path.join(extractDir, 'package.json');
    const packageJson = readJsonFile(packagePath, 'package.json');
    if (!packageJson) {
        return null;
    }

    logger.info(`  应用名称: ${packageJson.name || 'unknown'}`);
    logger.info(`  版本: ${packageJson.version || 'unknown'}`);
    logger.info(`  主入口: ${packageJson.main || 'index.js'}`);

    return packageJson;
}

/**
 * 从解压目录推断可用主入口文件
 * @param {string} extractDir 解压目录
 * @param {object|null} packageJson package.json 内容
 * @returns {{entry: string|null, reason: string}} 推断结果
 */
function resolveMainEntry(extractDir, packageJson) {
    const candidates = [];
    const visited = new Set();

    function pushCandidate(entry, source) {
        if (!entry || typeof entry !== 'string') {
            return;
        }
        const normalized = entry.replace(/^\.\//, '').replace(/^\//, '').replace(/\\/g, '/');
        if (!normalized || visited.has(normalized)) {
            return;
        }
        visited.add(normalized);
        candidates.push({ entry: normalized, source });
    }

    if (packageJson && typeof packageJson.main === 'string') {
        pushCandidate(packageJson.main, 'package.json#main');
    }

    pushCandidate('index.js', '默认入口');
    pushCandidate('main.js', '常见 Electron 入口');
    pushCandidate('dist-electron/main.js', '常见 Vite Electron 入口');
    pushCandidate('dist/main.js', '常见构建入口');
    pushCandidate('app/main.js', '常见应用入口');

    for (const candidate of candidates) {
        const entryPath = path.join(extractDir, candidate.entry);
        if (fileExists(entryPath)) {
            logger.info(`已解析入口文件: ${candidate.entry}（来源: ${candidate.source}）`);
            return {
                entry: candidate.entry,
                reason: candidate.source
            };
        }
    }

    const packageJsonPath = path.join(extractDir, 'package.json');
    if (!fileExists(packageJsonPath)) {
        return {
            entry: null,
            reason: '缺少 package.json，且未匹配到任何候选入口'
        };
    }

    return {
        entry: null,
        reason: '已读取 package.json，但未找到可用入口文件'
    };
}

/**
 * 根据入口文件内容判断应使用 import 还是 require 注入
 * @param {string} originalContent 入口文件原始内容
 * @param {string} loaderFilename 注入文件名
 * @returns {string|null} 注入代码
 */
function buildEntryInjectCode(originalContent, loaderFilename) {
    const normalizedContent = String(originalContent || '');
    const trimmedContent = normalizedContent.trimStart();

    if (/^(import\s|export\s)/m.test(normalizedContent) || /^\s*['"]use strict['"];?\s*import\s/m.test(normalizedContent)) {
        return `import './${loaderFilename}';\n\n`;
    }

    if (/\brequire\s*\(/.test(normalizedContent) || /\bmodule\.exports\b/.test(normalizedContent) || /\bexports\./.test(normalizedContent)) {
        return `require('./${loaderFilename}');\n\n`;
    }

    if (trimmedContent.startsWith('{') || trimmedContent.startsWith('(') || trimmedContent.startsWith('class ') || trimmedContent.startsWith('function ')) {
        return `require('./${loaderFilename}');\n\n`;
    }

    return `import './${loaderFilename}';\n\n`;
}

/**
 * 解析模板文件路径（兼容 pkg 打包环境）
 * @param {string} filename 模板文件名
 * @returns {string} 解析后的路径
 */
function resolveTemplatePath(filename) {
    if (process.pkg) {
        const externalPath = path.join(path.dirname(process.execPath), 'src/templates', filename);
        if (fileExists(externalPath)) return externalPath;
    }
    return path.join(__dirname, '../templates', filename);
}

/**
 * 读取单个模板文件
 * @param {string} filename 模板文件名
 * @returns {string|null} 文件内容，失败返回 null
 */
function readTemplate(filename) {
    const templatePath = resolveTemplatePath(filename);
    try {
        if (fileExists(templatePath)) {
            return fs.readFileSync(templatePath, 'utf8');
        }
        logger.warn(`模板文件不存在: ${templatePath}`);
        return null;
    } catch (error) {
        logger.error(`读取模板文件失败: ${filename}`, error);
        return null;
    }
}

/**
 * 生成所有需要注入的模板文件
 * @returns {Array<{filename: string, content: string}>|null} 文件列表，失败返回 null
 */
function generateTemplateFiles() {
    const templates = [
        { filename: LOADER_FILENAME, templateName: 'modloader-entry.template.js' },
        { filename: CORE_FILENAME, templateName: 'modloader-core.template.js' },
        { filename: RENDERER_FILENAME, templateName: 'modloader-renderer.template.js' },
    ];
    
    const result = [];
    for (const t of templates) {
        const content = readTemplate(t.templateName);
        if (content) {
            result.push({ filename: t.filename, content });
            logger.info(`已加载模板: ${t.templateName} -> ${t.filename}`);
        } else {
            logger.error(`模板文件缺失: ${t.templateName}`);
            return null;
        }
    }
    return result;
}

/**
 * 注入 loader 到入口文件
 * @param {string} extractDir 解压目录
 * @param {string} mainEntry 主入口文件路径（相对）
 * @returns {boolean} 是否成功
 */
function injectLoader(extractDir, mainEntry) {
    try {
        // 生成所有模板文件
        const templateFiles = generateTemplateFiles();
        if (!templateFiles) {
            logger.error('模板文件生成失败');
            return false;
        }
        
        // 确定入口文件所在目录（模板文件需要写入同一目录）
        const entryPath = path.join(extractDir, mainEntry);
        const entryDir = path.dirname(entryPath);
        
        if (!fileExists(entryPath)) {
            logger.error(`入口文件不存在: ${entryPath}`);
            return false;
        }
        
        // 写入所有模板文件到入口文件同目录
        for (const file of templateFiles) {
            const filePath = path.join(entryDir, file.filename);
            fs.writeFileSync(filePath, file.content, 'utf8');
            logger.info(`已创建文件: ${file.filename}`);
        }
        
        // 读取原入口文件内容
        const originalContent = fs.readFileSync(entryPath, 'utf8');
        
        // 检查是否已经注入过
        if (originalContent.includes('modloader-entry.js')) {
            logger.warn('入口文件已包含 ModLoader 代码，跳过注入');
            return true;
        }
        
        // 根据入口模块类型选择注入语句
        const injectCode = buildEntryInjectCode(originalContent, LOADER_FILENAME);
        if (!injectCode) {
            logger.error(`无法识别入口文件模块类型，无法安全注入: ${mainEntry}`);
            return false;
        }
        const newContent = injectCode + originalContent;
        
        fs.writeFileSync(entryPath, newContent, 'utf8');
        logger.info(`已注入 loader 到入口文件: ${mainEntry}`);
        
        return true;
    } catch (error) {
        logger.error('注入 loader 失败', error);
        return false;
    }
}

/**
 * 等待指定时间
 * @param {number} ms 毫秒
 * @returns {Promise<void>}
 */
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * 尝试删除文件（带重试）
 * @param {string} filePath 文件路径
 * @param {number} maxRetries 最大重试次数
 * @returns {boolean} 是否成功
 */
async function tryUnlink(filePath, maxRetries = 5) {
    for (let i = 0; i < maxRetries; i++) {
        try {
            if (fileExists(filePath)) {
                fs.unlinkSync(filePath);
            }
            return true;
        } catch (err) {
            if (i < maxRetries - 1) {
                logger.warn(`删除文件失败，${i + 1}/${maxRetries} 次重试: ${err.message}`);
                await sleep(500); // 等待500ms后重试
            } else {
                logger.error(`删除文件最终失败: ${err.message}`);
                return false;
            }
        }
    }
    return false;
}

/**
 * 打包 ASAR 文件
 * @param {string} sourceDir 源目录
 * @param {string} outputPath 输出 ASAR 路径
 * @returns {boolean} 是否成功
 */
async function packAsar(sourceDir, outputPath) {
    try {
        logger.info(`开始打包 ASAR: ${sourceDir} -> ${outputPath}`);
        
        // 临时文件名（使用输出路径所在盘符，避免跨设备问题）
        const outputDir = path.dirname(outputPath);
        const outputDrive = path.parse(outputDir).root;
        const tempDir = path.join(outputDrive, 'wgw-modloader-temp', 'pack-' + Date.now());
        fs.mkdirSync(tempDir, { recursive: true });
        const tempOutput = path.join(tempDir, 'app.asar');
        
        // 使用 asar 创建到临时位置
        await asar.createPackage(sourceDir, tempOutput);
        
        // 验证临时输出文件
        if (!fileExists(tempOutput)) {
            logger.error('ASAR 打包失败：临时输出文件不存在');
            return false;
        }
        
        logger.info(`临时 ASAR 创建成功: ${tempOutput}`);
        
        // 等待文件句柄释放
        await sleep(500);
        
        // 尝试删除原文件
        const unlinkSuccess = await tryUnlink(outputPath);
        if (!unlinkSuccess) {
            logger.error('无法删除原 ASAR 文件，可能文件被锁定');
            // 清理临时文件
            tryUnlink(tempOutput);
            return false;
        }
        
        // 等待后复制文件（使用复制而不是重命名，更可靠）
        await sleep(200);
        fs.copyFileSync(tempOutput, outputPath);
        
        // 清理临时文件和目录
        fs.unlinkSync(tempOutput);
        fs.rmdirSync(tempDir);
        
        const stats = fs.statSync(outputPath);
        logger.info(`ASAR 打包完成: ${outputPath} (${stats.size} bytes)`);
        
        return true;
    } catch (error) {
        logger.error('打包 ASAR 失败', error);
        return false;
    }
}

/**
 * 检查文件是否被占用
 * @param {string} filePath 文件路径
 * @returns {boolean} 是否被占用
 */
function isFileLocked(filePath) {
    try {
        // 尝试以独占模式打开文件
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

/**
 * 完整的注入流程
 * @param {string} asarPath app.asar 路径
 * @param {string} tempDir 临时目录（用于解压和修改）
 * @returns {object} 结果对象 { success: boolean, message: string }
 */
async function injectAsar(asarPath, tempDir) {
    logger.info('========================================');
    logger.info('开始 ASAR 注入流程');
    logger.info('========================================');
    
    try {
        // 1. 验证文件
        if (!fileExists(asarPath)) {
            return { success: false, message: `app.asar 不存在: ${asarPath}` };
        }
        
        // 如果没有指定临时目录，使用游戏所在盘符的临时目录
        if (!tempDir) {
            const asarDir = path.dirname(asarPath);
            const gameDrive = path.parse(asarDir).root; // 获取盘符，如 "F:\"
            tempDir = path.join(gameDrive, 'wgw-modloader-temp', `temp-${Date.now()}`);
        }
        
        // 2. 检查文件是否被占用
        logger.info('');
        logger.info('步骤 0: 检查文件锁定状态');
        if (isFileLocked(asarPath)) {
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
            logger.error('  2. 检查任务管理器，结束相关进程');
            logger.error('  3. 重启电脑后重试');
            logger.error('========================================');
            return {
                success: false,
                message: 'app.asar 文件被占用，请关闭游戏后重试'
            };
        }
        logger.info('  文件未被占用，可以继续');
        
        // 3. 备份原版
        logger.info('');
        logger.info('步骤 1: 备份原版 app.asar');
        const backupPath = backupOriginalAsar(asarPath);
        if (!backupPath) {
            return { success: false, message: '备份失败' };
        }
        
        // 4. 解压 ASAR
        logger.info('');
        logger.info('步骤 2: 解压 ASAR');
        const extractDir = path.join(tempDir, 'extracted');
        const extracted = await extractAsar(asarPath, extractDir);
        if (!extracted) {
            return { success: false, message: '解压 ASAR 失败' };
        }
        
        // 5. 读取 package.json
        logger.info('');
        logger.info('步骤 3: 读取 package.json');
        const packageJson = readPackageJson(extractDir);
        if (!packageJson) {
            logger.warn('package.json 解析失败，尝试使用入口兜底策略继续');
        }
        
        // 6. 注入 loader
        logger.info('');
        logger.info('步骤 4: 注入 ModLoader');
        const resolvedEntry = resolveMainEntry(extractDir, packageJson);
        if (!resolvedEntry.entry) {
            return { success: false, message: `无法定位游戏入口文件：${resolvedEntry.reason}` };
        }
        const injected = injectLoader(extractDir, resolvedEntry.entry);
        if (!injected) {
            return { success: false, message: '注入 loader 失败' };
        }
        
        // 7. 重新打包到临时文件，然后替换
        logger.info('');
        logger.info('步骤 5: 重新打包 ASAR');
        const tempAsar = path.join(tempDir, 'app-injected.asar');
        const packed = await packAsar(extractDir, tempAsar);
        if (!packed) {
            return { success: false, message: '重新打包 ASAR 失败' };
        }
        
        // 8. 再次检查锁定并替换文件
        logger.info('');
        logger.info('步骤 6: 替换原文件');
        if (isFileLocked(asarPath)) {
            logger.error('');
            logger.error('========================================');
            logger.error('错误: 替换时 app.asar 被锁定！');
            logger.error('========================================');
            logger.error('请关闭游戏后重试');
            return { success: false, message: '文件被锁定，请关闭游戏后重试' };
        }
        
        try {
            fs.unlinkSync(asarPath);
            fs.copyFileSync(tempAsar, asarPath);
            fs.unlinkSync(tempAsar);
            logger.info('  文件替换成功');
        } catch (err) {
            logger.error('文件替换失败', err);
            return { success: false, message: `文件替换失败: ${err.message}` };
        }
        
        // 9. 清理临时目录
        logger.info('');
        logger.info('步骤 7: 清理临时文件');
        removeDir(tempDir);
        
        logger.info('');
        logger.info('========================================');
        logger.info('ASAR 注入成功！');
        logger.info('========================================');
        
        return {
            success: true,
            message: '注入成功',
            backupPath: backupPath,
            asarPath: asarPath
        };
        
    } catch (error) {
        logger.error('注入流程出错', error);
        return { success: false, message: `注入失败: ${error.message}` };
    }
}

/**
 * 卸载 ModLoader（从备份恢复）
 * @param {string} asarPath app.asar 路径
 * @returns {object} 结果对象 { success: boolean, message: string }
 */
function uninstallModLoader(asarPath) {
    logger.info('========================================');
    logger.info('开始卸载 ModLoader');
    logger.info('========================================');
    
    try {
        if (!hasBackup(asarPath)) {
            return { success: false, message: '未找到备份文件，无法卸载' };
        }
        
        const restored = restoreFromBackup(asarPath);
        if (!restored) {
            return { success: false, message: '恢复备份失败' };
        }
        
        logger.info('');
        logger.info('========================================');
        logger.info('ModLoader 卸载成功！');
        logger.info('游戏已恢复到原版状态');
        logger.info('========================================');
        
        return { success: true, message: '卸载成功' };
        
    } catch (error) {
        logger.error('卸载流程出错', error);
        return { success: false, message: `卸载失败: ${error.message}` };
    }
}

/**
 * 检查 ASAR 是否已注入
 * @param {string} asarPath app.asar 路径
 * @returns {Promise<boolean>} 是否已注入
 */
async function isAsarInjected(asarPath) {
    try {
        // 创建临时目录（使用游戏所在盘符）
        const asarDir = path.dirname(asarPath);
        const gameDrive = path.parse(asarDir).root;
        const tempDir = path.join(gameDrive, 'wgw-modloader-temp', 'check-' + Date.now());
        ensureDir(tempDir);
        
        // 解压 ASAR
        const extractDir = path.join(tempDir, 'extracted');
        await asar.extractAll(asarPath, extractDir);
        
        // 读取 package.json
        const packageJson = readPackageJson(extractDir);
        if (!packageJson) {
            logger.warn('检查注入状态时 package.json 解析失败，尝试使用入口兜底策略');
        }
        
        // 检查主入口文件
        const resolvedEntry = resolveMainEntry(extractDir, packageJson);
        if (!resolvedEntry.entry) {
            removeDir(tempDir);
            return false;
        }
        const entryPath = path.join(extractDir, resolvedEntry.entry);
        
        if (!fileExists(entryPath)) {
            removeDir(tempDir);
            return false;
        }
        
        const content = fs.readFileSync(entryPath, 'utf8');
        const injected = content.includes('ModLoader 注入入口') || 
                        content.includes('modloader-entry.js');
        
        // 清理临时目录
        removeDir(tempDir);
        
        return injected;
    } catch (error) {
        logger.error('检查注入状态失败', error);
        return false;
    }
}

module.exports = {
    backupOriginalAsar,
    restoreFromBackup,
    hasBackup,
    getBackupPath,
    extractAsar,
    packAsar,
    injectAsar,
    uninstallModLoader,
    isAsarInjected,
    readJsonFile,
    readPackageJson,
    resolveMainEntry,
    fileExists
};
