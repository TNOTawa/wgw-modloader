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
   console.log(\`[WGW ModLoader] 加载 Mod: \${mod.name}\`);
   
   // 修复后
   console.log('[WGW ModLoader] 加载 Mod: ' + mod.name);
   ```

2. 将第 319-336 行的 CSS 模板字符串改为字符串拼接：
   ```javascript
   // 修复前
   btn.style.cssText = \`position: fixed; ...\`;
   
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

3. 增强 [`readPackageJson()`](src/utils/asar-injector.js:168) 函数
   - 添加空文件检测
   - 添加 JSON 格式验证
   - 改进错误提示信息

**项目结构更新**：
```
wgw-modloader/
├── src/
│   ├── templates/              # 新增：模板文件目录
│   │   └── modloader-entry.template.js  # ModLoader 注入代码模板
│   └── utils/
│       └── asar-injector.js    # 重构：从模板文件读取代码
```

**优势**：
- 模板代码独立，便于编辑和测试
- 减少 asar-injector.js 文件大小
- 提高代码可读性和可维护性
- 便于版本控制和代码审查

**测试验证**：
```bash
# 使用测试脚本验证重构
node tests/temp/test-reinject.js
```

**相关文件**：
- [`src/templates/modloader-entry.template.js`](src/templates/modloader-entry.template.js:1) - ModLoader 注入代码模板
- [`src/utils/asar-injector.js`](src/utils/asar-injector.js:212) - 重构后的代码生成函数

## 工具库

### 官方 SVG 图标逆向工具

**创建时间**：2026-03-24

**位置**：[`zpix-svg-tool/index.html`](zpix-svg-tool/index.html)

**功能**：基于官方 HTML 与解包后的前端产物，提取并复用官方已经固化的文字 SVG 图标。

**逆向结论**：
- 官方主页与发现页的文字图标不是运行时从字体动态生成
- 官方在 [`wgw_获取的html/原版的app.asar解包/dist-web/assets/LocalizedSvg-CiurlFkb.js`](wgw_获取的html/原版的app.asar解包/dist-web/assets/LocalizedSvg-CiurlFkb.js) 中直接内联静态 SVG 组件
- 这些组件通过语言映射表按 `zh-CN` / `zh-TW` 直接选择渲染
- 要实现“与官方完全一致”，应复用官方静态结构，而不是继续猜测字体提取参数

**当前能力**：
- 输出与官方一致的已知预设 SVG
- 从官方 HTML 中按文字提取对应 SVG
- 解析 `<pattern>` / `<symbol>` / `<use>` / `<path>` 结构
- 导出结构化 JSON，便于后续整理为资源库

**文件说明**：
- [`zpix-svg-tool/zpix-extractor.js`](zpix-svg-tool/zpix-extractor.js:1) - 官方 SVG 预设、序列化与 HTML 提取逻辑
- [`zpix-svg-tool/index.html`](zpix-svg-tool/index.html:1) - 交互式逆向与导出页面
- [`zpix-svg-tool/README.md`](zpix-svg-tool/README.md:1) - 工具说明文档

**当前内置预设**：
- `navSettingIcon` / 游戏设置
- `myWorldIcon` / 我的世界
- `quitGameIcon` / 结束游戏
- `discoverStoryIcon` / 故事世界

**使用方式**：
1. 打开 [`zpix-svg-tool/index.html`](zpix-svg-tool/index.html)
2. 在“官方预设输出”中选择预设并生成 SVG
3. 在“从官方 HTML 提取”中粘贴 [`wgw_获取的html/主页.html`](wgw_获取的html/主页.html) 等页面源码，按文字提取真实 SVG
4. 复制 SVG 代码或查看 JSON 结构继续整理

**相关 API**：
- [`listOfficialPresets()`](zpix-svg-tool/zpix-extractor.js:249)
- [`getOfficialPreset()`](zpix-svg-tool/zpix-extractor.js:259)
- [`generateOfficialSvg()`](zpix-svg-tool/zpix-extractor.js:267)
- [`extractSvgByTextFromHtml()`](zpix-svg-tool/zpix-extractor.js:296)
- [`extractOfficialPresetFromHtml()`](zpix-svg-tool/zpix-extractor.js:346)
- [`presetToJson()`](zpix-svg-tool/zpix-extractor.js:372)

**注意事项**：
- 本工具不再提供"任意文本 -> 官方一致 SVG"的伪生成能力
- 若官方未提供对应静态图标，就不存在完全一致的自动结果
- 后续新增图标应继续从官方 HTML 或解包 JS 中抽取并录入

### 2026-03-24：Phase 2 - 三层分离架构

**需求**：
- 修复按钮页面切换后消失的问题
- 将 ModLoader 拆分为三层架构，便于维护和扩展
- 为 Mod 加载系统预留接口和生命周期管理

**架构设计**：

```
注入到 asar 中的文件：
dist-electron/
├── main.js                  (修改：import './modloader-entry.js')
├── modloader-entry.js       (入口层：仅加载 core)
├── modloader-core.js        (核心层：配置、Mod 扫描、渲染注入)
└── modloader-renderer.js    (渲染层：被 core 读取后注入到渲染进程)

用户 Mod 目录：
%APPDATA%/WGWModLoader/
├── config.json              (全局配置)
├── modloader.log            (运行日志)
└── mods/                    (用户 Mod 目录)
    └── example-mod/
        ├── manifest.json    (Mod 元数据)
        ├── renderer.js      (渲染进程脚本)
        └── main.js          (主进程脚本，可选)
```

**三层职责**：

1. **入口层** [`src/templates/modloader-entry.template.js`](src/templates/modloader-entry.template.js:1)
   - 约 20 行，仅负责 `import './modloader-core.js'`
   - 错误隔离，core 加载失败不影响游戏

2. **核心层** [`src/templates/modloader-core.template.js`](src/templates/modloader-core.template.js:1)
   - 初始化 ModLoader 环境（目录、配置）
   - 扫描 `%APPDATA%/WGWModLoader/mods/` 目录
   - 解析每个 Mod 的 `manifest.json`
   - 加载主进程 Mod 脚本
   - 读取渲染层脚本并组装注入内容
   - 通过 `web-contents-created` + `dom-ready` 注入渲染进程

3. **渲染层** [`src/templates/modloader-renderer.template.js`](src/templates/modloader-renderer.template.js:1)
   - 提供 `window.WGWModLoader` API
   - 持久化 UI（MutationObserver + 定时检查）
   - 模组面板（显示已安装 Mod 列表）
   - 事件系统（on/off/emit）
   - DOM 工具（waitForElement）
   - 存储 API（按 Mod 隔离的 localStorage）
   - 通知 API

**2026-03-24 增量：模组菜单内置设置页与设置接口**：

- 内置将 [`WGW ModLoader`](src/templates/modloader-core.template.js:140) 作为一个可见模组注册到模组列表中，ID 为 `wgw.modloader`
- 在 [`scanMods()`](src/templates/modloader-core.template.js:158) 返回结果前自动插入内置 ModLoader 项，因此模组菜单中始终会出现加载器本体
- 配置结构新增 [`paths.modsDir`](src/templates/modloader-core.template.js:66) ，默认指向 `%APPDATA%/WGWModLoader/mods`
- 渲染层模组面板为每个模组增加“设置”入口，并为内置 ModLoader 提供“模组目录”编辑项，保存后通过主进程桥接回写 [`config.json`](src/templates/modloader-core.template.js:16)
- 新增渲染层 API：[`WGWModLoader.getMods()`](src/templates/modloader-renderer.template.js:135)、[`WGWModLoader.getConfig()`](src/templates/modloader-renderer.template.js:139)、[`WGWModLoader.getSettingDefinitions()`](src/templates/modloader-renderer.template.js:144)、[`WGWModLoader.saveConfigPatch()`](src/templates/modloader-renderer.template.js:148)、[`WGWModLoader.registerSettings()`](src/templates/modloader-renderer.template.js:176)
- 主进程新增控制台桥接处理 [`setupRendererBridge()`](src/templates/modloader-core.template.js:293)，用于接收渲染层的配置补丁与设置项注册请求
- 后续 Mod 可调用 [`WGWModLoader.registerSettings()`](src/templates/modloader-renderer.template.js:176) 注册自己的设置分区；当前已预留统一设置定义格式：`{ modId, sectionId, sectionName, items: [...] }`
- 新增 Windows 一键构建脚本 [`scripts/build-win.bat`](scripts/build-win.bat)，自动检查 `pnpm`、按需安装依赖并执行 [`build:win`](package.json:9) 构建
- 修复 [`readPackageJson()`](src/utils/asar-injector.js:170) 对异常前后缀、BOM 与空字节的容错处理，降低卸载后重装时误判 `package.json` 非 JSON 的概率
- CLI 菜单已在 [`showMenu()`](src/index.js:57) 中接入启动即状态检测、彩色输出、不可用操作灰显，并在 [`main()`](src/index.js:233) 中按状态阻止无效操作

**Mod API 设计**（`window.WGWModLoader`）：
```javascript
// 事件系统
WGWModLoader.on('ready', () => { ... });
WGWModLoader.emit('custom-event', data);

// DOM 工具
WGWModLoader.waitForElement('.selector', 5000);

// 存储（按 Mod 隔离）
var storage = WGWModLoader.createStorage('my-mod');
storage.set('key', value);
storage.get('key');

// 通知
WGWModLoader.showNotification('消息', 3000);
```

**Mod manifest.json 格式**：
```json
{
    "id": "example-mod",
    "name": "示例模组",
    "version": "1.0.0",
    "author": "作者",
    "description": "描述",
    "renderer": "renderer.js",
    "main": "main.js",
    "enabled": true
}
```

**注入器改动** [`src/utils/asar-injector.js`](src/utils/asar-injector.js:17)：
- 新增常量 `CORE_FILENAME`、`RENDERER_FILENAME`
- `generateLoaderCode()` 替换为 `generateTemplateFiles()` 返回三个文件
- `injectLoader()` 改为写入三个文件到入口文件同目录
- 新增 `resolveTemplatePath()` 和 `readTemplate()` 工具函数

**项目结构更新**：
```
src/templates/
├── modloader-entry.template.js     (入口层模板)
├── modloader-core.template.js      (核心层模板)
└── modloader-renderer.template.js  (渲染层模板)
```

### 2026-03-24：补充项目说明文档与许可证

**需求**：
- 通读现有代码与设计文档，补充面向仓库使用者的说明文档
- 在仓库根目录添加开源许可证文件

**完成内容**：
1. 新增根目录 [`README.md`](README.md)
   - 结合 [`src/index.js`](src/index.js:177)、[`src/utils/steam-finder.js`](src/utils/steam-finder.js:256)、[`src/utils/asar-injector.js`](src/utils/asar-injector.js:468) 与模板层代码，整理项目目标、核心流程、目录结构、运行方式、打包方式、运行时数据目录与风险提示
   - 补充 Windows 平台使用说明、构建命令、主要源码说明与已知限制
   - 明确标注本项目对游戏 [`app.asar`](src/utils/steam-finder.js:18) 的修改行为及备份/恢复逻辑

2. 新增根目录 [`LICENSE`](LICENSE)
   - 添加标准 MIT License 文本
   - 与 [`package.json`](package.json:29) 中的许可证声明保持一致

**产出文件**：
- [`README.md`](README.md)
- [`LICENSE`](LICENSE)
```