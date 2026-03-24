/**
 * 测试生成的 loader 代码语法
 */

const fs = require('fs');
const path = require('path');

// 从 asar-injector 导入生成函数
const asarInjectorPath = path.join(__dirname, '../../src/utils/asar-injector.js');
const asarInjectorCode = fs.readFileSync(asarInjectorPath, 'utf8');

// 提取 generateLoaderCode 函数
const generateLoaderCodeMatch = asarInjectorCode.match(/function generateLoaderCode\(\) \{[\s\S]*?^}/m);

if (!generateLoaderCodeMatch) {
    console.error('❌ 无法找到 generateLoaderCode 函数');
    process.exit(1);
}

// 执行函数获取生成的代码
eval(generateLoaderCodeMatch[0]);
const generatedCode = generateLoaderCode();

console.log('========================================');
console.log('测试生成的 ModLoader 代码语法');
console.log('========================================');
console.log('');

// 保存到临时文件
const tempFile = path.join(__dirname, 'generated-loader.mjs');
fs.writeFileSync(tempFile, generatedCode, 'utf8');
console.log(`✅ 已生成代码到: ${tempFile}`);
console.log(`   代码长度: ${generatedCode.length} 字符`);
console.log('');

// 尝试用 Node.js 检查语法
const { execSync } = require('child_process');

try {
    // 使用 node --check 检查语法
    execSync(`node --check "${tempFile}"`, { encoding: 'utf8' });
    console.log('✅ 语法检查通过！');
    console.log('');
    console.log('========================================');
    console.log('✅ 修复成功！');
    console.log('========================================');
    console.log('');
    console.log('生成的代码没有语法错误。');
    console.log('现在可以关闭游戏后重新注入测试。');
    
    // 清理临时文件
    fs.unlinkSync(tempFile);
    
} catch (error) {
    console.error('❌ 语法检查失败！');
    console.error('');
    console.error('错误信息:');
    console.error(error.message);
    console.error('');
    console.error(`请检查文件: ${tempFile}`);
    process.exit(1);
}
