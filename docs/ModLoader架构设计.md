# WGW ModLoader 架构设计

## 设计目标

1. **持久性**：UI 组件在页面切换后不消失
2. **可扩展性**：为未来功能预留接口
3. **安全性**：隔离用户 Mod，防止相互干扰
4. **可靠性**：错误隔离，单个 Mod 崩溃不影响整体
5. **易用性**：简单的 Mod 开发接口

## 三层架构

```
┌─────────────────────────────────────────────────┐
│  modloader-entry.js (注入入口层)                │
│  - 一次性注入到 main.js                          │
│  - 初始化主进程环境                              │
│  - 加载核心模块                                  │
└─────────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────────┐
│  modloader-core.js (核心管理层 - 主进程)        │
│  - 管理 Mod 生命周期                             │
│  - 提供 IPC 通信接口                             │
│  - 监控渲染进程创建                              │
│  - 持久化配置管理                                │
└─────────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────────┐
│  modloader-renderer.js (渲染层 - 渲染进程)      │
│  - 持久化 UI 组件（MutationObserver）           │
│  - 提供 DOM 操作接口                             │
│  - 加载用户 Mod 脚本                             │
│  - 提供 Mod API                                  │
└─────────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────────┐
│  User Mods (用户 Mod 层)                         │
│  - 位于 %APPDATA%/WGWModLoader/mods/            │
│  - 每个 Mod 独立文件夹                           │
│  - 提供标准化 API                                │
└─────────────────────────────────────────────────┘
```

## 文件结构

```
游戏目录/resources/app.asar (注入后)
├── dist-electron/
│   ├── main.js (修改：import './modloader-entry.js')
│   ├── modloader-entry.js (新增：注入入口)
│   ├── modloader-core.js (新增：核心管理)
│   └── modloader-renderer.js (新增：渲染层)

%APPDATA%/WGWModLoader/
├── config.json (配置文件)
├── mods/ (用户 Mod 目录)
│   ├── example-mod/
│   │   ├── manifest.json (Mod 元数据)
│   │   ├── main.js (主进程脚本，可选)
│   │   └── renderer.js (渲染进程脚本)
│   └── another-mod/
│       └── ...
└── logs/ (日志目录)
```

## 核心功能设计

### 1. modloader-entry.js (注入入口)

**职责**：
- 初始化 ModLoader 环境
- 加载核心模块
- 设置全局错误处理

**代码量**：约 50 行

### 2. modloader-core.js (核心管理层)

**职责**：
- Mod 生命周期管理（加载、启用、禁用、卸载）
- 配置文件读写
- IPC 通信桥接
- 渲染进程监控和注入

**核心 API**：
```javascript
class ModLoaderCore {
    // Mod 管理
    loadMod(modPath)
    enableMod(modId)
    disableMod(modId)
    reloadMod(modId)
    
    // 配置管理
    getConfig()
    setConfig(config)
    
    // 事件系统
    on(event, handler)
    emit(event, data)
}
```

**代码量**：约 200 行

### 3. modloader-renderer.js (渲染层)

**职责**：
- 持久化 UI 组件（使用 MutationObserver）
- 提供 DOM 操作 API
- 加载和执行用户 Mod 的渲染脚本
- 提供沙箱环境

**核心 API**：
```javascript
class ModLoaderRenderer {
    // UI 管理
    createPersistentButton(config)
    createPanel(config)
    
    // DOM 工具
    waitForElement(selector, timeout)
    observeElement(selector, callback)
    
    // Mod 加载
    loadModRenderer(modId, script)
    
    // 事件系统
    on(event, handler)
    emit(event, data)
}
```

**持久化策略**：
```javascript
// 使用 MutationObserver 监控 DOM 变化
const observer = new MutationObserver(() => {
    // 检查按钮是否还在
    if (!document.getElementById('wgw-modloader-btn')) {
        // 重新创建按钮
        createModButton();
    }
});

// 监控整个 body
observer.observe(document.body, {
    childList: true,
    subtree: true
});
```

**代码量**：约 300 行

### 4. Mod API 设计

用户 Mod 可以访问的 API：

```javascript
// 渲染进程 API
window.WGWModLoader = {
    // 版本信息
    version: '1.0.0',
    
    // UI 工具
    ui: {
        createButton(config),
        createPanel(config),
        showNotification(message),
        showDialog(config)
    },
    
    // DOM 工具
    dom: {
        waitForElement(selector),
        querySelector(selector),
        observeElement(selector, callback)
    },
    
    // 游戏 API（未来扩展）
    game: {
        getPlayerData(),
        getWorldData(),
        // ...
    },
    
    // 事件系统
    on(event, handler),
    emit(event, data),
    
    // 存储 API
    storage: {
        get(key),
        set(key, value),
        remove(key)
    }
};
```

## Mod 开发示例

### manifest.json
```json
{
    "id": "example-mod",
    "name": "示例 Mod",
    "version": "1.0.0",
    "author": "作者名",
    "description": "这是一个示例 Mod",
    "main": "main.js",
    "renderer": "renderer.js",
    "permissions": ["ui", "storage"]
}
```

### renderer.js
```javascript
// 用户 Mod 代码
(function() {
    const { ui, dom, on } = window.WGWModLoader;
    
    // 等待页面加载
    on('ready', () => {
        // 创建自定义按钮
        ui.createButton({
            text: '我的功能',
            position: 'top-right',
            onClick: () => {
                ui.showNotification('Hello from Mod!');
            }
        });
    });
    
    // 监听游戏事件
    on('game:worldLoaded', (world) => {
        console.log('世界已加载:', world);
    });
})();
```

## 实现优先级

### Phase 1: 修复按钮持久化（立即）
- 修改 modloader-entry.js
- 添加 MutationObserver 监控
- 确保按钮在页面切换后重新创建

### Phase 2: 分层架构（短期）
- 拆分为三个文件
- 实现核心管理层
- 实现渲染层基础功能

### Phase 3: Mod 加载系统（中期）
- 实现 Mod 扫描和加载
- 实现 manifest.json 解析
- 提供基础 API

### Phase 4: 高级功能（长期）
- 沙箱隔离
- 热重载
- Mod 商店
- 游戏数据 API

## 技术选型

- **语言**：JavaScript (ES Module)
- **IPC**：Electron IPC
- **存储**：JSON 文件 + localStorage
- **UI 持久化**：MutationObserver
- **错误处理**：try-catch + 全局错误监听

## 安全考虑

1. **沙箱隔离**：每个 Mod 在独立作用域运行
2. **权限系统**：Mod 需要声明所需权限
3. **API 限制**：只暴露安全的 API
4. **错误隔离**：单个 Mod 崩溃不影响其他 Mod
