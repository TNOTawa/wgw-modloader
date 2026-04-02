// ========== WGW ModLoader 核心管理层 ==========
// 职责：初始化环境、管理配置、扫描 Mod、注入渲染进程脚本

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ============ 常量定义 ============

const MODLOADER_VERSION = '1.1.0';
const MODLOADER_DIR = path.join(process.env.APPDATA || process.env.HOME, 'WGWModLoader');
const CONFIG_FILE = path.join(MODLOADER_DIR, 'config.json');
const DEFAULT_MODS_DIR = path.join(MODLOADER_DIR, 'mods');
const LOG_FILE = path.join(MODLOADER_DIR, 'modloader.log');
const IPC_CONSOLE_PREFIX = '__WGW_MODLOADER_IPC__:';

// ============ 日志工具 ============

function log(level, ...args) {
    const timestamp = new Date().toISOString();
    const msg = '[WGW ModLoader] [' + level + '] ' + args.join(' ');
    console.log(msg);
    try {
        fs.appendFileSync(LOG_FILE, timestamp + ' ' + msg + '\n');
    } catch (_) {}
}

// ============ 文件工具 ============

function ensureDir(dir) {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
}

function readJsonSafe(filePath) {
    try {
        if (!fs.existsSync(filePath)) return null;
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
        log('ERROR', '读取 JSON 失败:', filePath, err.message);
        return null;
    }
}

function writeJsonSafe(filePath, data) {
    try {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (err) {
        log('ERROR', '写入 JSON 失败:', filePath, err.message);
        return false;
    }
}

// ============ 配置管理 ============

function getDefaultConfig() {
    return {
        version: MODLOADER_VERSION,
        enabled: true,
        paths: {
            modsDir: DEFAULT_MODS_DIR
        },
        settings: {
            showModButton: true,
            modList: {
                'wgw.modloader': true
            }
        },
        settingDefinitions: []
    };
}

function normalizeConfig(config) {
    const normalized = config && typeof config === 'object' ? config : {};
    const defaults = getDefaultConfig();

    if (!normalized.version) normalized.version = defaults.version;
    if (typeof normalized.enabled !== 'boolean') normalized.enabled = defaults.enabled;

    normalized.paths = normalized.paths && typeof normalized.paths === 'object'
        ? normalized.paths
        : {};
    if (!normalized.paths.modsDir || typeof normalized.paths.modsDir !== 'string') {
        normalized.paths.modsDir = defaults.paths.modsDir;
    }

    normalized.settings = normalized.settings && typeof normalized.settings === 'object'
        ? normalized.settings
        : {};
    if (typeof normalized.settings.showModButton !== 'boolean') {
        normalized.settings.showModButton = defaults.settings.showModButton;
    }
    normalized.settings.modList = normalized.settings.modList && typeof normalized.settings.modList === 'object'
        ? normalized.settings.modList
        : {};
    if (typeof normalized.settings.modList['wgw.modloader'] !== 'boolean') {
        normalized.settings.modList['wgw.modloader'] = true;
    }

    normalized.settingDefinitions = Array.isArray(normalized.settingDefinitions)
        ? normalized.settingDefinitions
        : [];

    return normalized;
}

function loadConfig() {
    const config = readJsonSafe(CONFIG_FILE);
    if (!config) {
        const defaultConfig = getDefaultConfig();
        writeJsonSafe(CONFIG_FILE, defaultConfig);
        return defaultConfig;
    }
    const normalized = normalizeConfig(config);
    writeJsonSafe(CONFIG_FILE, normalized);
    return normalized;
}

function saveConfig(config) {
    return writeJsonSafe(CONFIG_FILE, config);
}

// ============ Mod 扫描与管理 ============

/**
 * 扫描 mods 目录，读取每个 mod 的 manifest.json
 * 目录结构：
 *   %APPDATA%/WGWModLoader/mods/
 *     my-mod/
 *       manifest.json   { id, name, version, author, description, renderer?, main? }
 *       renderer.js     渲染进程脚本（可选）
 *       main.js         主进程脚本（可选）
 */
function buildBuiltinModLoaderMod(config) {
    return {
        id: 'wgw.modloader',
        name: 'WGW ModLoader',
        version: MODLOADER_VERSION,
        author: 'WGW ModLoader',
        description: 'ModLoader 本体与设置入口',
        dir: MODLOADER_DIR,
        rendererScript: null,
        mainScript: null,
        enabled: true,
        builtin: true,
        settings: {
            modsDir: config.paths && config.paths.modsDir ? config.paths.modsDir : DEFAULT_MODS_DIR
        }
    };
}

function scanMods(config) {
    const mods = [];
    const modsDir = config && config.paths && config.paths.modsDir
        ? config.paths.modsDir
        : DEFAULT_MODS_DIR;
    
    if (!fs.existsSync(modsDir)) {
        return mods;
    }
    
    let entries;
    try {
        entries = fs.readdirSync(modsDir, { withFileTypes: true });
    } catch (err) {
        log('ERROR', '扫描 mods 目录失败:', err.message);
        return mods;
    }
    
    for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        
        const modDir = path.join(modsDir, entry.name);
        const manifestPath = path.join(modDir, 'manifest.json');
        const manifest = readJsonSafe(manifestPath);
        
        if (!manifest) {
            log('WARN', '跳过无效 Mod 目录（缺少 manifest.json）:', entry.name);
            continue;
        }
        
        // 验证必要字段
        if (!manifest.id || !manifest.name) {
            log('WARN', '跳过无效 Mod（缺少 id 或 name）:', entry.name);
            continue;
        }
        
        mods.push({
            id: manifest.id,
            name: manifest.name,
            version: manifest.version || '0.0.0',
            author: manifest.author || '未知',
            description: manifest.description || '',
            dir: modDir,
            builtin: false,
            // 渲染进程脚本路径
            rendererScript: manifest.renderer
                ? path.join(modDir, manifest.renderer)
                : (fs.existsSync(path.join(modDir, 'renderer.js')) ? path.join(modDir, 'renderer.js') : null),
            // 主进程脚本路径
            mainScript: manifest.main
                ? path.join(modDir, manifest.main)
                : (fs.existsSync(path.join(modDir, 'main.js')) ? path.join(modDir, 'main.js') : null),
            enabled: manifest.enabled !== false,
            settings: manifest.settings && typeof manifest.settings === 'object' ? manifest.settings : null
        });
    }
    
    mods.unshift(buildBuiltinModLoaderMod(config || getDefaultConfig()));
    log('INFO', '扫描到 ' + mods.length + ' 个 Mod（含内置 ModLoader）');
    return mods;
}

// ============ 主进程 Mod 加载 ============

async function loadMainProcessMods(mods) {
    for (const mod of mods) {
        if (!mod.enabled || !mod.mainScript) continue;
        
        try {
            if (!fs.existsSync(mod.mainScript)) {
                log('WARN', 'Mod 主进程脚本不存在:', mod.id, mod.mainScript);
                continue;
            }
            log('INFO', '加载主进程 Mod:', mod.id);
            await import('file:///' + mod.mainScript.replace(/\\/g, '/'));
            log('INFO', '主进程 Mod 加载成功:', mod.id);
        } catch (err) {
            log('ERROR', '主进程 Mod 加载失败:', mod.id, err.message);
        }
    }
}

// ============ 渲染进程注入 ============

function getSettingDefinitions(config) {
    const builtinDefinitions = [
        {
            modId: 'wgw.modloader',
            sectionId: 'loader.paths',
            sectionName: '加载器设置',
            items: [
                {
                    key: 'modsDir',
                    type: 'text',
                    label: '模组目录',
                    description: 'ModLoader 扫描模组的目录路径',
                    value: config.paths && config.paths.modsDir ? config.paths.modsDir : DEFAULT_MODS_DIR,
                    placeholder: DEFAULT_MODS_DIR
                }
            ]
        }
    ];

    const customDefinitions = Array.isArray(config.settingDefinitions)
        ? config.settingDefinitions
        : [];

    return builtinDefinitions.concat(customDefinitions);
}

function applyConfigPatch(config, patch) {
    if (!patch || typeof patch !== 'object') return config;

    if (patch.paths && typeof patch.paths === 'object') {
        config.paths = config.paths && typeof config.paths === 'object' ? config.paths : {};
        if (typeof patch.paths.modsDir === 'string' && patch.paths.modsDir.trim()) {
            config.paths.modsDir = patch.paths.modsDir.trim();
        }
    }

    if (patch.settings && typeof patch.settings === 'object') {
        config.settings = config.settings && typeof config.settings === 'object' ? config.settings : {};
        for (const key of Object.keys(patch.settings)) {
            config.settings[key] = patch.settings[key];
        }
    }

    if (Array.isArray(patch.settingDefinitions)) {
        config.settingDefinitions = patch.settingDefinitions;
    }

    config.version = MODLOADER_VERSION;
    return normalizeConfig(config);
}

function pushRuntimeData(contents, state) {
    const rendererData = {
        mods: state.mods,
        config: state.config,
        settingDefinitions: getSettingDefinitions(state.config)
    };
    const payload = JSON.stringify(rendererData).replace(/</g, '\\u003c');

    return contents.executeJavaScript(
        'window.WGWModLoader && window.WGWModLoader.updateRuntimeData('
        + payload
        + ');'
    ).catch(err => {
        log('ERROR', '同步运行时数据到渲染层失败:', err.message);
    });
}

function setupRendererBridge(contents, getState, setState) {
    contents.on('console-message', (event, level, message) => {
        if (typeof message !== 'string' || message.indexOf(IPC_CONSOLE_PREFIX) !== 0) {
            return;
        }

        try {
            const payload = JSON.parse(message.slice(IPC_CONSOLE_PREFIX.length));
            if (!payload || typeof payload !== 'object') {
                return;
            }

            if (payload.type === 'save-config-patch') {
                const state = getState();
                const nextConfig = applyConfigPatch(state.config, payload.patch || {});
                ensureDir(nextConfig.paths.modsDir || DEFAULT_MODS_DIR);
                saveConfig(nextConfig);
                const nextMods = scanMods(nextConfig);
                const nextState = { config: nextConfig, mods: nextMods };
                setState(nextState);
                pushRuntimeData(contents, nextState);
                log('INFO', '已应用来自渲染层的配置更新');
            }

            if (payload.type === 'register-settings') {
                const state = getState();
                const definitions = Array.isArray(state.config.settingDefinitions)
                    ? state.config.settingDefinitions.slice()
                    : [];
                definitions.push(payload.definition);
                const nextConfig = applyConfigPatch(state.config, {
                    settingDefinitions: definitions
                });
                saveConfig(nextConfig);
                const nextState = { config: nextConfig, mods: state.mods };
                setState(nextState);
                pushRuntimeData(contents, nextState);
                log('INFO', '已注册扩展设置区块:', payload.definition && payload.definition.sectionId ? payload.definition.sectionId : 'unknown');
            }

            if (payload.type === 'refresh-mods') {
                const state = getState();
                ensureDir((state.config.paths && state.config.paths.modsDir) || DEFAULT_MODS_DIR);
                const nextMods = scanMods(state.config);
                const nextState = { config: state.config, mods: nextMods };
                setState(nextState);
                pushRuntimeData(contents, nextState);
                log('INFO', '已根据渲染层请求刷新模组列表');
            }

            if (payload.type === 'reinject-renderer') {
                const snapshot = getState();
                const rendererScript = buildRendererScript(snapshot.mods, snapshot.config);
                contents.executeJavaScript(rendererScript).catch(err => {
                    log('ERROR', '响应渲染层请求重新注入失败:', err.message);
                });
                log('INFO', '已响应渲染层重新注入请求');
            }
        } catch (err) {
            log('ERROR', '处理渲染层桥接消息失败:', err.message);
        }
    });
}

function buildRendererScript(mods, config) {
    // 读取渲染层基础脚本
    const rendererTemplatePath = path.join(__dirname, 'modloader-renderer.js');
    let rendererBase = '';
    
    try {
        if (fs.existsSync(rendererTemplatePath)) {
            rendererBase = fs.readFileSync(rendererTemplatePath, 'utf8');
        } else {
            log('WARN', '渲染层脚本不存在:', rendererTemplatePath);
        }
    } catch (err) {
        log('ERROR', '读取渲染层脚本失败:', err.message);
    }
    
    // 收集所有启用的渲染进程 Mod 脚本
    const modScripts = [];
    for (const mod of mods) {
        if (!mod.enabled || !mod.rendererScript) continue;
        
        try {
            if (!fs.existsSync(mod.rendererScript)) continue;
            const script = fs.readFileSync(mod.rendererScript, 'utf8');
            modScripts.push({
                id: mod.id,
                name: mod.name,
                version: mod.version,
                script: script
            });
        } catch (err) {
            log('ERROR', '读取 Mod 渲染脚本失败:', mod.id, err.message);
        }
    }
    
    // 构建最终注入脚本
    // 将 mod 信息和配置序列化后嵌入脚本
    const modsJson = JSON.stringify(mods.map(function(m) {
        return {
            id: m.id,
            name: m.name,
            version: m.version,
            author: m.author || '',
            description: m.description || '',
            builtin: !!m.builtin,
            enabled: m.enabled !== false,
            settings: m.settings || null
        };
    }));
    const configJson = JSON.stringify(config || {});
    const settingDefinitionsJson = JSON.stringify(getSettingDefinitions(config));
    
    // 组装完整的渲染进程脚本
    let fullScript = '(function() {\n';
    fullScript += 'if (window.__wgw_modloader_injected) return;\n';
    fullScript += 'window.__wgw_modloader_injected = true;\n\n';
    
    // 注入 ModLoader 信息到 window
    fullScript += 'window.__wgw_modloader = {\n';
    fullScript += '  version: ' + JSON.stringify(MODLOADER_VERSION) + ',\n';
    fullScript += '  mods: ' + modsJson + ',\n';
    fullScript += '  config: ' + configJson + ',\n';
    fullScript += '  settings: ' + JSON.stringify((config && config.settings) || {}) + ',\n';
    fullScript += '  settingDefinitions: ' + settingDefinitionsJson + ',\n';
    fullScript += '  ipcPrefix: ' + JSON.stringify(IPC_CONSOLE_PREFIX) + '\n';
    fullScript += '};\n\n';
    
    // 注入渲染层基础脚本
    if (rendererBase) {
        fullScript += '// ---- 渲染层基础脚本 ----\n';
        fullScript += rendererBase + '\n\n';
    }
    
    // 注入各 Mod 的渲染脚本（每个 Mod 在独立作用域中运行）
    for (const modScript of modScripts) {
        fullScript += '// ---- Mod: ' + modScript.id + ' ----\n';
        fullScript += '(function() {\n';
        fullScript += 'try {\n';
        fullScript += modScript.script + '\n';
        fullScript += '} catch(__modErr) {\n';
        fullScript += '  console.error("[WGW ModLoader] Mod ' + modScript.id + ' 执行失败:", __modErr);\n';
        fullScript += '}\n';
        fullScript += '})();\n\n';
    }
    
    fullScript += '})();';
    
    return fullScript;
}

function injectRenderer(app, initialMods, initialConfig) {
    let state = {
        mods: initialMods,
        config: initialConfig
    };
    const trackedContents = new Set();

    function getState() {
        return state;
    }

    function setState(nextState) {
        state = nextState;
    }

    app.on('web-contents-created', (event, contents) => {
        trackedContents.add(contents);
        contents.once('destroyed', () => {
            trackedContents.delete(contents);
        });

        setupRendererBridge(contents, getState, setState);

        contents.on('dom-ready', () => {
            const snapshot = getState();
            const rendererScript = buildRendererScript(snapshot.mods, snapshot.config);
            contents.executeJavaScript(rendererScript).catch(err => {
                console.error('[WGW ModLoader] 渲染进程注入失败:', err);
            });
        });
    });

    log('INFO', '渲染进程注入已注册');

    return {
        getState: getState,
        setState: setState,
        refreshAllRenderers: function() {
            const snapshot = getState();
            for (const contents of trackedContents) {
                if (!contents || contents.isDestroyed()) {
                    continue;
                }
                pushRuntimeData(contents, snapshot);
            }
        }
    };
}

// ============ 主初始化流程 ============

(async function init() {
    log('INFO', '========================================');
    log('INFO', 'WGW ModLoader v' + MODLOADER_VERSION + ' 启动');
    log('INFO', '========================================');
    
    // 1. 初始化目录
    ensureDir(MODLOADER_DIR);
    ensureDir(DEFAULT_MODS_DIR);
    
    // 2. 加载配置
    const config = loadConfig();
    
    if (!config.enabled) {
        log('INFO', 'ModLoader 已禁用，跳过加载');
        return;
    }
    
    // 3. 扫描 Mod
    const mods = scanMods(config);
    
    // 4. 等待 Electron app 就绪
    const { app } = await import('electron');
    
    const onReady = async () => {
        // 5. 加载主进程 Mod
        await loadMainProcessMods(mods);
        
        // 6. 注册渲染进程注入
        injectRenderer(app, mods, config);
        
        log('INFO', 'ModLoader 初始化完成');
    };
    
    if (app.isReady()) {
        await onReady();
    } else {
        app.whenReady().then(onReady);
    }
})();

// ========== ModLoader 核心层结束 ==========
