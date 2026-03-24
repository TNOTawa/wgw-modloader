# WGW ModLoader

《文字游戏世界》（Word Game World）Steam 版的 Mod 加载器。

该项目基于 Node.js 开发，可自动定位游戏安装目录、备份并注入 `app.asar`，并在游戏运行时加载自定义 Mod 运行时与界面能力。

## 项目特性

- 自动从 Windows 注册表读取 Steam 安装路径，并解析 Steam 库目录
- 自动查找《文字游戏世界》游戏目录与目标 `app.asar`
- 注入前自动创建原版备份，支持恢复卸载
- 基于模板注入三层 ModLoader 运行时代码：入口层、核心层、渲染层
- 提供交互式命令行菜单，可执行安装、卸载、状态检查
- 支持使用 `pkg` 打包为 Windows 单文件 EXE
- 提供统一日志系统，输出到控制台与本地日志文件

## 目录结构

```text
wgw-modloader/
├── docs/                       # 设计文档与流程记录
├── scripts/                    # 构建脚本
├── src/
│   ├── index.js                # CLI 主入口
│   ├── templates/              # 注入模板
│   └── utils/                  # Steam 定位、ASAR 注入、日志工具
├── tests/                      # 测试目录
├── package.json                # 项目配置
└── pnpm-lock.yaml              # 依赖锁文件
```

## 环境要求

- Windows 10/11
- Node.js 18+
- pnpm
- 已通过 Steam 安装《文字游戏世界》

## 安装依赖

```bash
pnpm install
```

## 开发运行

```bash
pnpm start
```

等价命令：

```bash
node src/index.js
```

## 打包

项目已在 [`package.json`](package.json) 中配置 [`pkg`](package.json:12) 打包参数。

### 通用构建

```bash
pnpm run build
```

### Windows x64 构建

```bash
pnpm run build:win
```

### 使用批处理脚本一键构建

```bat
scripts\build-win.bat
```

对应脚本位于 [`scripts/build-win.bat`](scripts/build-win.bat)，会自动检查 [`pnpm`](scripts/build-win.bat:6)、安装依赖并执行 Windows EXE 构建。

## 使用说明

1. 关闭游戏进程
2. 运行 ModLoader
3. 等待程序自动定位 Steam 与游戏目录
4. 根据菜单选择安装、卸载或检查状态
5. 安装成功后启动游戏

程序会在控制台显示状态摘要，并通过日志记录详细过程。

## 运行时数据

### 日志

统一日志封装位于 [`createLogger()`](src/utils/logger.js:75)。默认会在当前工作目录下创建 `logs/` 目录，并按日期写入日志文件。

### 配置与模组目录

注入后的核心层默认使用以下目录：

- 配置目录：`%APPDATA%\WGWModLoader\`
- 模组目录：`%APPDATA%\WGWModLoader\mods\`
- 配置文件：`%APPDATA%\WGWModLoader\config.json`

## 已知限制

- 当前主要面向 Windows 平台
- 依赖 Steam 安装信息与游戏目录结构的稳定性
- 如果游戏正在运行或文件被锁定，注入会失败
- 游戏更新覆盖 `app.asar` 后，通常需要重新注入

## 安全与风险提示

本项目会直接修改游戏安装目录中的 `app.asar`。使用前请确认：

- 游戏进程已完全退出
- 了解修改游戏文件的风险
- 必要时使用备份恢复原版
- 自行承担 Mod 与注入行为可能带来的兼容性问题

## 许可证

本项目采用 MIT 许可证，详见 [`LICENSE`](LICENSE)。
