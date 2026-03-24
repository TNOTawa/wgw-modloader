// ========== WGW ModLoader 注入入口 ==========
// 此文件由 WGW ModLoader 自动注入
// 职责：加载核心模块，不包含业务逻辑

import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

try {
    // 加载核心模块（同目录下的 modloader-core.js）
    await import('./modloader-core.js');
} catch (err) {
    console.error('[WGW ModLoader] 核心模块加载失败:', err);
}

// ========== ModLoader 入口结束 ==========
