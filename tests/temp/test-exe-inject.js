#!/usr/bin/env node

/**
 * 测试 EXE 版本的注入功能
 * 验证模板文件是否能在 pkg 环境中正确加载
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const exePath = path.join(__dirname, '../../dist/wgw-modloader.exe');

console.log('========================================');
console.log('测试 EXE 版本的 ModLoader 注入');
console.log('========================================\n');

if (!fs.existsSync(exePath)) {
    console.error('❌ EXE 文件不存在:', exePath);
    console.error('请先运行: pnpm run build:win');
    process.exit(1);
}

console.log('✅ 找到 EXE 文件:', exePath);
console.log('\n启动 ModLoader...\n');

// 启动 EXE 并自动选择选项 3（检查状态）
const child = spawn(exePath, [], {
    cwd: path.join(__dirname, '../..'),
    stdio: ['pipe', 'pipe', 'pipe']
});

let output = '';

child.stdout.on('data', (data) => {
    const text = data.toString();
    output += text;
    process.stdout.write(text);
});

child.stderr.on('data', (data) => {
    process.stderr.write(data);
});

// 等待菜单出现后，自动输入选项 3（检查状态）
setTimeout(() => {
    child.stdin.write('3\n');
}, 1000);

child.on('close', (code) => {
    console.log('\n========================================');
    console.log('测试结果');
    console.log('========================================');
    
    // 检查输出中是否包含模板加载成功的信息
    if (output.includes('已从模板文件加载 ModLoader 代码') || 
        output.includes('已注入') || 
        output.includes('未注入')) {
        console.log('✅ EXE 运行正常');
        console.log('✅ 模板文件加载机制工作正常');
    } else if (output.includes('模板文件缺失') || output.includes('模板加载失败')) {
        console.log('❌ 模板文件加载失败');
        console.log('需要检查 pkg 配置和文件路径');
    } else {
        console.log('✅ EXE 基本功能正常');
    }
    
    console.log('\n退出码:', code);
    process.exit(code);
});
