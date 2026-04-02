# 流程文档 - AI用

## 项目概述

WGW ModLoader 是一个用于 WGW (Word Game World) Steam 游戏的 Mod 加载器，使用 Node.js 开发并打包为单个可执行文件。

## 开发环境

- **运行环境**: Node.js 18+
- **包管理器**: pnpm (推荐) / npm
- **打包工具**: pkg
- **目标平台**: Windows x64

## 项目结构

```
wgw-modloader/
├── package.json          # 项目配置和依赖
├── README.md             # 项目设计方案
├── src/                  # 源代码目录
│   ├── index.js          # 主入口文件
│   └── utils/            # 工具模块
│       ├── logger.js     # 统一日志系统
│       └── steam-finder.js  # Steam 目录解析模块
├── scripts/              # 用户脚本目录（运行时创建）
├── docs/                 # 项目文档
│   └── 流程文档_AI用.md  # 本文件
├── tests/                # 测试代码
│   └── temp/             # 临时测试脚本
├── logs/                 # 日志文件（运行时创建）
└── dist/                 # 打包输出目录
```

## 已完成功能

### 第一步：基础配置

1. **package.json 配置**
   - 配置 pkg 打包选项
   - 设置入口文件为 `src/index.js`
   - 配置打包资源包含 `src/` 和 `scripts/` 目录
   - 目标平台为 `node18-win-x64`

2. **目录结构**
   - 创建 `src/` 源代码目录
   - 创建 `scripts/` 用户脚本目录
   - 创建 `docs/` 文档目录
   - 创建 `tests/` 测试目录
   - 创建 `tests/temp/` 临时测试脚本目录

3. **日志系统** (`src/utils/logger.js`)
   - 统一日志格式：时间戳 + 模块名 + 日志级别 + 消息
   - 支持 DEBUG/INFO/WARN/ERROR 四级日志
   - 同时输出到控制台和日志文件
   - 日志文件按日期存储在 `logs/` 目录

4. **主入口文件** (`src/index.js`)
   - 最简单的 pkg 应用模板
   - 加载日志系统
   - 显示基本运行信息
   - 检测是否在 pkg 环境中运行
   - 集成 Steam 目录解析

### 第二步：Steam 目录解析模块

1. **steam-finder.js 模块** (`src/utils/steam-finder.js`)
   - 从 Windows 注册表读取 Steam 安装路径
   - 解析 `libraryfolders.vdf` 文件获取所有库文件夹
   - 通过 `appmanifest_[appid].acf` 文件查找游戏安装目录
   - 验证 `resources/app.asar` 文件存在性
   - 目标游戏 AppID: `2070740` (《文字游戏世界》)

2. **核心功能**
   - `getSteamPathFromRegistry()`: 从注册表获取 Steam 路径
   - `parseLibraryFolders(steamPath)`: 解析所有库文件夹
   - `findGameInLibrary(library, appId)`: 在指定库中查找游戏
   - `findAppAsar(gamePath)`: 查找 app.asar 文件
   - `findWGWGame()`: 查找 WGW 游戏完整信息
   - `validateAppAsar(asarPath)`: 验证 app.asar 有效性

3. **游戏目录结构**
   ```
   Steam/
   └── steamapps/
       ├── libraryfolders.vdf     # 库文件夹配置
       ├── appmanifest_2070740.acf # WGW 游戏清单
       └── common/
           └── Word Game World/     # 游戏安装目录
               ├── Word Game World.exe
               └── resources/
                   └── app.asar     # 目标文件
   ```

## 常用命令

```bash
# 安装依赖
pnpm install

# 开发运行
pnpm start
# 或
node src/index.js

# 打包为 EXE（所有目标平台）
pnpm run build

# 打包为 Windows x64 EXE
pnpm run build:win
```

## 下一步计划

1. ~~Steam 游戏路径检测模块~~ ✅ 已完成
2. ~~ASAR 备份与注入模块~~ ✅ 已完成
3. Mod 管理模块
4. 注入的 loader.js（运行时）

## ASAR 备份与注入模块说明

模块文件: `src/utils/asar-injector.js`

### 核心功能

1. **备份功能** ([`backupOriginalAsar()`](src/utils/asar-injector.js:47))
   - 自动创建原版 `app.asar` 的备份，后缀为 `.original`
   - 如果备份已存在则跳过

2. **恢复功能** ([`restoreFromBackup()`](src/utils/asar-injector.js:77))
   - 从备份文件恢复原版 ASAR
   - 用于卸载 ModLoader

3. **解压功能** ([`extractAsar()`](src/utils/asar-injector.js:115))
   - 使用 `asar.extractAll()` 解压 ASAR 到临时目录
   - 自动清理旧目录

4. **注入功能** ([`injectLoader()`](src/utils/asar-injector.js:226))
   - 生成 [`modloader-entry.js`](src/utils/asar-injector.js:148) loader 文件
   - 修改主入口文件，在开头添加 `require('./modloader-entry.js')`
   - 包含 Mod 加载、菜单注入、IPC 接口等功能

5. **打包功能** ([`packAsar()`](src/utils/asar-injector.js:272))
   - 使用 `asar.createPackage()` 重新打包修改后的目录
   - 覆盖原 ASAR 文件

6. **状态检查** ([`isAsarInjected()`](src/utils/asar-injector.js:341))
   - 解压 ASAR 检查主入口文件是否包含 ModLoader 代码
   - 用于判断是否需要安装/卸载

### 完整注入流程 ([`injectAsar()`](src/utils/asar-injector.js:292))

```
1. 验证 app.asar 存在
2. 备份原版 app.asar → app.asar.original
3. 解压 ASAR 到临时目录
4. 读取 package.json 获取入口文件
5. 生成并注入 modloader-entry.js
6. 修改主入口文件添加 require
7. 重新打包 ASAR
8. 清理临时目录
```

### 主程序集成

[`src/index.js`](src/index.js) 新增功能：
- 交互式菜单（安装/卸载/检查状态/退出）
- 安装前检查是否已注入
- 卸载时恢复原版
- 状态检查显示注入情况和备份状态

### 使用方式

```bash
# 运行程序
pnpm start
# 或
node src/index.js

# 交互式菜单选择:
# 1. 安装 ModLoader（注入 ASAR）
# 2. 卸载 ModLoader（恢复原版）
# 3. 检查注入状态
# 4. 退出
```

## 注意事项

- 所有源代码注释、文档使用简体中文
- 禁止在代码中使用 `print` 进行调试输出，统一使用日志系统
- 测试代码存放在 `tests/` 目录，临时脚本放在 `tests/temp/`

## 已修复问题

### 2026-03-23: 修复注入代码语法错误

**问题描述**：
注入后游戏启动报错：
```
SyntaxError: Invalid or unexpected token
at compileSourceTextModule (node:internal/modules/esm/utils:345:16)
```

**根本原因**：
在 [`generateLoaderCode()`](src/utils/asar-injector.js:196) 函数中，生成的注入代码使用了嵌套的模板字符串，导致语法错误：
1. 第 295、299 行：在模板字符串内使用了 `\`...\${}\`` 语法
2. 第 307-360 行：在模板字符串内嵌套了另一个模板字符串用于 CSS

**修复方案**：
1. 将第 295、299 行的模板字符串改为字符串拼接：
   ```javascript
   // 修复前
   console.log(`[`WGW ModLoader`] 加载 Mod: ${mod.name}`);
   
   // 修复后
   console.log('[WGW ModLoader] 加载 Mod: ' + mod.name);
   ```

2. 将第 319-336 行的 CSS 模板字符串改为字符串拼接：
   ```javascript
   // 修复前
   btn.style.cssText = `position: fixed; ...`;
   
   // 修复后
   btn.style.cssText =
       'position: fixed;' +
       'bottom: 20px;' +
       // ... 其他样式
   ```

**验证方法**：
```bash
# 1. 关闭游戏
# 2. 运行 ModLoader
node src/index.js
# 或
dist/wgw-modloader.bat

# 3. 选择"2. 卸载 ModLoader"（如果已安装）
# 4. 选择"1. 安装 ModLoader"
# 5. 启动游戏，应该不再报语法错误
```

**相关文件**：
- [`src/utils/asar-injector.js`](src/utils/asar-injector.js:196) - 修复了 generateLoaderCode() 函数
- `.venv` 目录已加入版本控制忽略列表

### 2026-03-24：UI 持久化 - 修复按钮消失问题

**问题**：模组按钮在页面切换后消失

**根本原因**：
- 按钮通过 DOM 注入创建
- 页面切换时 DOM 被重新渲染，按钮被清除
- 原代码只在初始化时创建一次按钮

**解决方案**：
1. **定时检查机制**：每秒检查按钮是否存在，丢失则重新创建
2. **MutationObserver 监控**：监控 DOM 变化，按钮被移除时立即重新创建
3. **双重保障**：定时检查 + DOM 监控，确保按钮持久存在

**实现细节**：
```javascript
// 定时检查（每秒）
setInterval(() => {
    if (!document.getElementById('wgw-modloader-btn')) {
        createModButton();
    }
}, 1000);

// DOM 监控（实时）
const observer = new MutationObserver(() => {
    if (!document.getElementById('wgw-modloader-btn')) {
        createModButton();
    }
});
observer.observe(document.body, { childList: true, subtree: true });
```

**测试验证**：
- 启动游戏，确认按钮显示
- 切换不同页面（主页、平行世界、编辑器等）
- 确认按钮在所有页面都持续显示

**相关文件**：
- [`src/templates/modloader-entry.template.js`](src/templates/modloader-entry.template.js:81) - 添加持久化监控机制

### 2026-03-24：代码重构 - 提取 ModLoader 模板

**需求**：将注入的 Loader.js 代码独立出来便于维护

**实现内容**：
1. 创建独立模板文件 [`src/templates/modloader-entry.template.js`](src/templates/modloader-entry.template.js:1)
   - 包含完整的 ModLoader 注入代码
   - 包括 Mod 加载系统、渲染进程注入、UI 按钮创建等
   - 便于单独编辑和维护

2. 重构 [`generateLoaderCode()`](src/utils/asar-injector.js:212) 函数
   - 从内联的大段代码改为读取外部模板文件
   - 添加错误处理和备用方案
   - 提高代码可维护性

### 2026-04-02：修复游戏更新后 ASAR 解析与注入兼容性

**现象**：
- 安装过程中偶发出现 `package.json 文件为空`
- 但再次检测或单独解压后，[`package.json`](tests/temp/) 实际可正常读取
- 游戏更新后主入口变为 [`./dist-electron/main.js`](src/utils/asar-injector.js:275)，注入逻辑需要兼容更多入口形态与模块格式

**根因分析**：
- 旧逻辑将“无法稳定解析 [`package.json`](tests/temp/)”直接视为致命错误，缺少入口定位兜底
- 入口注入固定写死为 ESM `import`，对未来可能出现的 CommonJS 或混合打包入口不够稳健
- 注入状态检查 [`isAsarInjected()`](src/utils/asar-injector.js:738) 也强依赖 [`package.json`](src/utils/asar-injector.js:266)，导致一处解析波动会连带影响状态判断

**修复内容**：
1. 新增通用 JSON 读取能力 [`readJsonFile()`](src/utils/asar-injector.js:224)
   - 抽离 JSON 文件读取与日志逻辑
   - 支持 `utf8` / `utf16le` 双编码尝试
   - 保留 BOM、空字符、前后杂质裁剪处理

2. 新增入口兜底解析 [`resolveMainEntry()`](src/utils/asar-injector.js:286)
   - 优先读取 [`package.json#main`](src/utils/asar-injector.js:302)
   - 若读取失败或入口不可用，继续尝试 [`index.js`](src/utils/asar-injector.js:306)、[`main.js`](src/utils/asar-injector.js:307)、[`dist-electron/main.js`](src/utils/asar-injector.js:308) 等常见入口
   - 将“读取元信息”和“定位可注入入口”解耦，提高更新后的兼容性

3. 优化入口注入策略 [`buildEntryInjectCode()`](src/utils/asar-injector.js:342)
   - 自动识别入口文件更偏向 ESM 还是 CommonJS
   - 对 ESM 使用 `import './modloader-entry.js';`
   - 对 CommonJS 使用 `require('./modloader-entry.js');`
   - 避免未来游戏构建方式调整后注入语句不匹配

4. 调整注入与检查流程
   - [`injectAsar()`](src/utils/asar-injector.js:628) 在 [`package.json`](src/utils/asar-injector.js:266) 解析失败时不再立刻中止，而是继续走入口兜底解析
   - [`isAsarInjected()`](src/utils/asar-injector.js:738) 同步使用入口兜底策略，避免状态误判

**验证结果**：
- 已对旧版 [`wgw_副本代码/wgw-steam/resources/app.asar`](wgw_副本代码/wgw-steam/resources/app.asar) 与当前游戏 [`app.asar`](src/utils/asar-injector.js:628) 进行解压验证
- 两者均可正确解析到入口 [`dist-electron/main.js`](src/utils/asar-injector.js:308)
- 已实测调用 [`injectAsar()`](src/utils/asar-injector.js:628) 完成当前游戏版本注入，返回成功

### 2026-04-02：新增 Hello,world 示例模组

**目标**：
- 在工作区根目录下的 [`mods/hello-world/`](mods/hello-world/) 创建一个可被当前 ModLoader 规范识别的示例模组
- 接入当前渲染层已开放的全部配置入口
- 在游戏启动并完成渲染层注入后尝试弹出 `Hello,world`

**现状分析**：
- 当前仓库内的 [`mods/`](mods/) 目录原本为空，运行时扫描逻辑实际默认读取 `%APPDATA%\WGWModLoader\mods\`
- [`scanMods()`](src/templates/modloader-core.template.js:158) 通过每个模组目录下的 [`manifest.json`](mods/hello-world/manifest.json) 识别模组元信息
- 渲染层通过 [`window.WGWModLoader.registerSettings()`](src/templates/modloader-renderer.template.js:217) 注册设置区块，并通过 [`window.WGWModLoader.saveConfigPatch()`](src/templates/modloader-renderer.template.js:148) 回写配置

**新增文件**：
1. [`mods/hello-world/manifest.json`](mods/hello-world/manifest.json)
   - 声明模组 `id`、名称、版本、描述与渲染入口
   - 提供默认设置项：`enabled`、`message`、`duration`、`useNativeDialog`、`useNotificationFallback`、`showOnlyOncePerSession`、`autoOpenSettingsTip`

2. [`mods/hello-world/renderer.js`](mods/hello-world/renderer.js)
   - 在 `ready` 事件触发后延迟执行提示逻辑
   - 优先尝试使用原生 [`window.alert()`](mods/hello-world/renderer.js:151) 弹窗显示 `Hello,world`
   - 若原生弹窗不可用或失败，则回退到 [`window.WGWModLoader.showNotification()`](mods/hello-world/renderer.js:123) 右上角提示
   - 使用 [`window.WGWModLoader.createStorage()`](mods/hello-world/renderer.js:115) 保存首次提示标记与会话状态
   - 通过 [`registerSettings()`](mods/hello-world/renderer.js:66) 一次性接入当前已开放的全部配置入口类型（文本配置项）

**行为说明**：
- 模组加载后会先注册“Hello,world 设置”配置区块
- 首次加载时会显示一次“可在模组面板中修改全部配置项”的提示
- 在渲染层 `ready` 后约 1.2 秒尝试弹出 `Hello,world`
- 如果启用 `showOnlyOncePerSession=true`，则同一轮游戏启动期间只会显示一次

**使用提醒**：
- 由于当前核心层默认扫描的是 `%APPDATA%\WGWModLoader\mods\`，如需在实际游戏中加载此示例模组，需要将 [`mods/hello-world/`](mods/hello-world/) 复制到运行时模组目录，或在 ModLoader 设置中把模组目录改到当前工作区 [`mods/`](mods/)
- 当前设置面板仅内置文本输入组件，因此布尔值开关也采用 `true/false` 文本形式录入
- “启动游戏后弹出弹窗”属于“尝试”行为，是否展示原生对话框取决于游戏渲染环境是否允许 [`window.alert()`](mods/hello-world/renderer.js:151) 执行；若不允许，则会回退为页面内通知

### 2026-04-02：优化注入后模组菜单前端

**目标**：
- 将注入后的模组菜单改为固定宽高，避免不同模组数量下弹窗尺寸抖动
- 将标题改为左对齐的“模得加载器 - WGW ModLoader (v1.1.0)”视觉结构，并突出“模得”与“Mod”字样
- 在菜单列表中提供刷新入口，支持重新扫描模组目录与重新注入当前渲染界面

**实现内容**：
1. 更新 [`createPanelShell()`](src/templates/modloader-renderer.template.js:311)
   - 将模组菜单主容器改为固定 `720x680`
   - 使用 `flex` 纵向布局，正文区域滚动，整体高度稳定
   - 标题改为左对齐组合排版，其中“模得”与“Mod”使用黄色高亮

2. 更新 [`showModPanel()`](src/templates/modloader-renderer.template.js:494)
   - 在面板顶部增加工具栏，展示当前模组目录
   - 新增 `[ 重新注入 ]` 与 `[ 刷新列表 ]` 两个操作按钮
   - 列表区域改为固定可滚动内容区，模组多寡不会影响弹窗尺寸

3. 扩展 [`window.WGWModLoader`](src/templates/modloader-renderer.template.js:250) 运行时接口
   - 新增 [`updateRuntimeData()`](src/templates/modloader-renderer.template.js:176) 用于热更新模组与配置数据
   - 新增 [`refreshMods()`](src/templates/modloader-renderer.template.js:203) 用于请求主进程重新扫描模组目录
   - 新增 [`reinjectRenderer()`](src/templates/modloader-renderer.template.js:210) 用于请求当前页面重新执行渲染层注入逻辑

4. 扩展渲染桥接 [`setupRendererBridge()`](src/templates/modloader-core.template.js:310)
   - 支持处理 `refresh-mods` 与 `reinject-renderer` 两类桥接消息

### 2026-04-02：精简模组菜单底部提示文案

**目标**：
- 删除前端模组菜单底部关于 [`window.WGWModLoader.registerSettings()`](src/templates/modloader-renderer.template.js:217) 的开放接口提示
- 保持菜单其余布局与交互不变

**实现内容**：
1. 更新 [`showModPanel()`](src/templates/modloader-renderer.template.js:494)
   - 删除底部提示文案“设置项接口已开放，可通过 `window.WGWModLoader.registerSettings(...)` 接入”
   - 保留关闭按钮与列表区域结构，不调整其他控件逻辑
   - 在保存设置后立即重新扫描模组并回推最新运行时数据到前端
   - 通过 [`pushRuntimeData()`](src/templates/modloader-core.template.js:293) 将最新模组列表、配置和设置定义同步给已注入页面

**行为说明**：
- 模组菜单每次打开时尺寸固定，不再随模组数量变化
- 修改模组目录后保存设置，会立即基于新目录重新扫描并刷新前端列表
- 点击 `[ 刷新列表 ]` 会重新扫描当前模组目录
- 点击 `[ 重新注入 ]` 会请求当前页面重新执行一次渲染层注入流程，便于刷新当前界面的按钮与脚本状态
