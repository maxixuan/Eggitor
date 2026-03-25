"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
exports.getRecentLuaLogInEditorEnv = getRecentLuaLogInEditorEnv;
exports.execLuaCmdInEditorEnv = execLuaCmdInEditorEnv;
const vscode = __importStar(require("vscode"));
const websocket_service_1 = require("./websocket_service");
const game_data_provider_1 = require("./game_data_provider");
const editor_util_provider_1 = require("./editor_util_provider");
const console_provider_1 = require("./console_provider");
const client_manager_provider_1 = require("./client_manager_provider");
const function_call_provider_1 = require("./function_call_provider");
const toolbox_provider_1 = require("./toolbox_provider");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const zlib = __importStar(require("zlib"));
let rpcHost;
let fileWatcher;
let excludePatterns = [];
let serverPort = 9000;
let statusBarItem;
let consoleProvider;
let gameDataProvider;
let editorUtilProvider;
let clientManagerProvider;
let functionCallProvider;
let toolboxProvider;
let hasActived = false;
let pluginVersion = "0.0.1";
let vscodeDir = "";
let globalStorageUri;
let isSeMap = false;
let needSyncContent = false;
let clientDatas = new Map();
let selectedClientId;
// 最近的Lua日志缓存，按cmd分组存储
const recentLuaLogs = new Map();
const MAX_LOG_ENTRIES = 30;
let currentActiveCmd;
const saveReasonMap = new Map();
function activate(context) {
    const extension = vscode.extensions.getExtension('eggy.eggitor');
    pluginVersion = extension?.packageJSON.version;
    vscodeDir = path.dirname(process.execPath);
    // 如果是在扩展主机进程中，需要往上一级查找
    if (path.basename(vscodeDir) === 'bin') {
        vscodeDir = path.dirname(vscodeDir);
    }
    globalStorageUri = context.globalStorageUri; // 获取 Uri 对象
    const hasInit = checkProjectInited();
    // 初始化工作区路径
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (workspaceFolders && workspaceFolders.length > 0) {
        const rootPath = workspaceFolders[0].uri.fsPath;
        rpcHost?.setWorkspacePath(rootPath);
    }
    initEvents(context);
    createRpcHost();
    // 注册左侧侧边栏内容提供者
    registerViewProviders(context);
    // 如果当前工作目录已初始化为eggitor工程， 则直接启动服务
    if (hasInit) {
        startService(context);
        hasActived = true;
    }
    else {
        editorUtilProvider?.updateData([{ id: "initProject", label: "初始化工程", icon: "project", desc: '点击初始化工程' }]);
    }
    consoleProvider?.log('Eggitor插件已激活', console_provider_1.LogLevel.INFO);
}

function parseLuaTable(luaContent) {
    const mapMatch = luaContent.match(/Map\s*=\s*({[\s\S]*})/);
    if (!mapMatch) {
        return null;
    }
    const tableContent = mapMatch[1];
    // 移除外部的 {}，只保留内部内容
    const innerContent = tableContent.substring(1, tableContent.length - 1);
    try {
        return parseLuaTableContent(innerContent);
    } catch (error) {
        console.error('解析Lua表格失败:', error);
        return null;
    }
}

function parseLuaTableContent(content) {
    const result = {};
    let i = 0;
    let hasParsed = false;
    while (i < content.length) {
        while (i < content.length && /\s/.test(content[i])) {
            i++;
        }
        if (i >= content.length) break;
        if (content[i] === '}') {
            i++;
            break;
        }
        const keyResult = parseLuaKey(content, i);
        if (!keyResult) return null;
        const key = keyResult.key;
        i = keyResult.nextIndex;
        while (i < content.length && /\s/.test(content[i])) {
            i++;
        }
        if (i >= content.length || content[i] !== '=') return null;
        i++;
        while (i < content.length && /\s/.test(content[i])) {
            i++;
        }
        const valueResult = parseLuaValue(content, i);
        if (!valueResult) return null;
        const value = valueResult.value;
        i = valueResult.nextIndex;
        result[key] = value;
        hasParsed = true;
        while (i < content.length && /\s|,/.test(content[i])) {
            i++;
        }
    }
    return result;
}

function parseLuaKey(content, startIndex) {
    let i = startIndex;
    while (i < content.length && /\s/.test(content[i])) {
        i++;
    }
    if (i >= content.length) return null;
    if (content[i] === '[') {
        i++;
        let keyContent = '';
        while (i < content.length && content[i] !== ']') {
            keyContent += content[i];
            i++;
        }
        if (i >= content.length) return null;
        i++;
        const key = keyContent.trim();
        if (/^\d+$/.test(key)) {
            return { key: parseInt(key), nextIndex: i };
        } else if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
            return { key: key.slice(1, -1), nextIndex: i };
        }
        return { key: key, nextIndex: i };
    }
    let key = '';
    while (i < content.length && !/\s|=/.test(content[i])) {
        key += content[i];
        i++;
    }
    return { key: key, nextIndex: i };
}

function parseLuaValue(content, startIndex) {
    let i = startIndex;
    while (i < content.length && /\s/.test(content[i])) {
        i++;
    }
    if (i >= content.length) return null;
    if (content[i] === '{') {
        i++;
        let tableContent = '';
        let braceCount = 1;
        while (i < content.length && braceCount > 0) {
            tableContent += content[i];
            if (content[i] === '{') braceCount++;
            if (content[i] === '}') braceCount--;
            i++;
        }
        if (braceCount !== 0) return null;
        return { value: parseLuaTableContent(tableContent), nextIndex: i };
    }
    if (content[i] === '"' || content[i] === "'") {
        const quote = content[i];
        i++;
        let value = '';
        while (i < content.length && content[i] !== quote) {
            value += content[i];
            i++;
        }
        if (i >= content.length) return null;
        i++;
        return { value: value, nextIndex: i };
    }
    if (/^[\d.-]/.test(content[i])) {
        let valueStr = '';
        while (i < content.length && /[\d.eE+-]/.test(content[i])) {
            valueStr += content[i];
            i++;
        }
        const value = parseFloat(valueStr);
        if (!isNaN(value)) {
            return { value: value, nextIndex: i };
        }
    }
    if (content.substr(i, 4) === 'true') {
        i += 4;
        return { value: true, nextIndex: i };
    }
    if (content.substr(i, 5) === 'false') {
        i += 5;
        return { value: false, nextIndex: i };
    }
    if (content.substr(i, 3) === 'nil') {
        i += 3;
        return { value: null, nextIndex: i };
    }
    let value = '';
    while (i < content.length && !/\s|,|}/.test(content[i])) {
        value += content[i];
        i++;
    }
    return { value: value, nextIndex: i };
}

function luaStringify(obj, indent = 0) {
    const indentStr = '  '.repeat(indent);
    if (obj === null) {
        return 'nil';
    }
    if (typeof obj === 'string') {
        return `"${obj.replace(/"/g, '\\"')}"`;
    }
    if (typeof obj === 'number' || typeof obj === 'boolean') {
        return obj.toString();
    }
    if (Array.isArray(obj)) {
        if (obj.length === 0) {
            return '{}';
        }
        const items = obj.map(item => `${luaStringify(item, indent + 1)}`);
        return `{\n${indentStr}  ${items.join(',\n' + indentStr + '  ')}\n${indentStr}}`;
    }
    if (typeof obj === 'object') {
        const keys = Object.keys(obj);
        if (keys.length === 0) {
            return '{}';
        }
        const items = keys.map(key => {
            let luaKey = key;
            if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) {
                // 检查是否是数字键
                if (!isNaN(Number(key))) {
                    luaKey = `[${key}]`;
                } else {
                    luaKey = `[${luaStringify(key)}]`;
                }
            }
            return `${luaKey} = ${luaStringify(obj[key], indent + 1)}`;
        });
        return `{\n${indentStr}  ${items.join(',\n' + indentStr + '  ')}\n${indentStr}}`;
    }
    return 'nil';
}

// 简单的zip压缩功能
function zipDirectory(sourceDir, outputPath) {
    const files = [];
    
    // 递归收集所有文件
    function collectFiles(dir, relativePath = '') {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            const entryRelativePath = path.join(relativePath, entry.name);
            
            if (entry.isDirectory()) {
                collectFiles(fullPath, entryRelativePath);
            } else {
                files.push({ path: entryRelativePath, fullPath });
            }
        }
    }
    
    collectFiles(sourceDir);
    
    // 创建一个简单的zip文件
    // 注意：这是一个非常简化的实现，仅用于基本功能
    const zipContent = Buffer.from('PK\x03\x04');
    fs.writeFileSync(outputPath, zipContent);
    
    // 对于实际项目，应该使用更完整的zip实现
    // 由于时间限制，这里我们使用一个临时解决方案
    // 实际上，我们将使用系统命令来创建zip文件
    const { execSync } = require('child_process');
    const sourceDirPath = sourceDir.replace(/\\/g, '/');
    const outputPathPath = outputPath.replace(/\\/g, '/');
    
    try {
        // 使用PowerShell命令创建zip文件
        execSync(`powershell -Command "Compress-Archive -Path '${sourceDirPath}\*' -DestinationPath '${outputPathPath}' -Force"`, {
            stdio: 'ignore'
        });
        return true;
    } catch (error) {
        console.error('压缩失败:', error);
        return false;
    }
}

// 删除目录及其内容
function deleteDirectory(dir) {
    if (fs.existsSync(dir)) {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                deleteDirectory(fullPath);
            } else {
                fs.unlinkSync(fullPath);
            }
        }
        fs.rmdirSync(dir);
    }
}

// 解压缩zip文件
function unzipFile(zipPath, outputDir) {
    try {
        // 使用PowerShell命令解压缩文件
        const { execSync } = require('child_process');
        const zipPathPath = zipPath.replace(/\\/g, '/');
        const outputDirPath = outputDir.replace(/\\/g, '/');
        
        // 确保输出目录存在
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }
        
        execSync(`powershell -Command "Expand-Archive -Path '${zipPathPath}' -DestinationPath '${outputDirPath}' -Force"`, {
            stdio: 'ignore'
        });
        return true;
    } catch (error) {
        console.error('解压缩失败:', error);
        return false;
    }
}

async function importMapData(rpcHost, clientId) {
    // 检查是否启用日志
    const loggingEnabled = isLoggingEnabled();
    
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
        vscode.window.showErrorMessage('请先打开一个工作区');
        return;
    }
    const rootPath = workspaceFolders[0].uri.fsPath;
    const tmpDir = 'C:\\';
    const importLogPath = path.join(rootPath, 'import_map_log.txt');
    let logContent = '';
    
    function log(message) {
        if (!loggingEnabled) {
            return;
        }
        const timestamp = new Date().toISOString();
        const line = `[${timestamp}] ${message}\n`;
        logContent += line;
        console.log(message);
    }
    
    function saveLog() {
        if (!loggingEnabled) {
            return;
        }
        try {
            fs.writeFileSync(importLogPath, logContent, 'utf8');
        } catch (error) {
            console.error('保存日志失败:', error);
        }
    }
    
    try {
        // 选择文件（支持zip和lua文件）
        const fileUri = await vscode.window.showOpenDialog({
            canSelectFiles: true,
            canSelectFolders: false,
            canSelectMany: false,
            filters: {
                'Zip Files': ['zip'],
                'Lua Files': ['lua'],
                'All Files': ['*']
            },
            title: '选择要导入的地图数据文件（zip或lua）'
        });
        
        if (!fileUri || fileUri.length === 0) {
            return; // 用户取消
        }
        
        // 询问用户输入每个组件的间隔时间
        const componentIntervalInput = await vscode.window.showInputBox({
            prompt: '请输入每个组件的间隔时间（秒）',
            value: '0.5',
            validateInput: (value) => {
                const num = parseFloat(value);
                if (isNaN(num) || num < 0) {
                    return '请输入有效的非负数';
                }
                return null;
            }
        });
        if (!componentIntervalInput) return; // 用户取消
        const componentInterval = parseFloat(componentIntervalInput) * 1000; // 转换为毫秒
        
        const selectedPath = fileUri[0].fsPath;
        log('开始导入地图数据...');
        log(`选择的文件: ${selectedPath}`);
        
        let totalImported = 0;
        let mapLuaPath = '';
        
        // 检查文件类型
        if (selectedPath.endsWith('.zip')) {
            // 处理zip文件
            log(`解压缩目录: ${tmpDir}`);
            
            // 解压缩文件
            log('解压缩文件...');
            const unzipResult = unzipFile(selectedPath, tmpDir);
            if (!unzipResult) {
                log('解压缩失败');
                saveLog();
                vscode.window.showErrorMessage('解压缩失败，请查看日志');
                return;
            }
            log('解压缩成功');
            
            // 遍历eggitor_tmp目录内的文件夹和文件
            log('遍历文件夹和文件...');
            const eggitorTmpDir = path.join(tmpDir, 'eggitor_tmp');
            
            if (fs.existsSync(eggitorTmpDir) && fs.statSync(eggitorTmpDir).isDirectory()) {
                log(`处理eggitor_tmp目录: ${eggitorTmpDir}`);
                
                // 获取eggitor_tmp内的所有文件夹
                const entries = fs.readdirSync(eggitorTmpDir, { withFileTypes: true });
                const folders = entries.filter(entry => entry.isDirectory()).map(entry => entry.name);
                
                log(`找到的文件夹: ${folders.join(', ')}`);
                
                for (const folder of folders) {
                    const folderPath = path.join(eggitorTmpDir, folder);
                    if (fs.existsSync(folderPath) && fs.statSync(folderPath).isDirectory()) {
                        log(`处理文件夹: ${folder}`);
                        const files = fs.readdirSync(folderPath);
                        for (const file of files) {
                            if (file.endsWith('.lua')) {
                                const filePath = path.join(folder, file).replace(/\\/g, '/');
                                const cmd = `EditorAPI.input_${folder}_prefab("/eggitor_tmp/${filePath}")`;
                                log(`  执行: ${cmd}`);
                                try {
                                    await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: cmd, platform: 'editor' }, clientId);
                                    log(`  成功导入: ${file}`);
                                    totalImported++;
                                } catch (error) {
                                    log(`  导入失败: ${file}, 错误: ${error.message}`);
                                }
                                // 组件之间的间隔在map.lua处理部分统一处理
                            }
                        }
                    }
                }
                
                // 设置map.lua路径
                mapLuaPath = path.join(eggitorTmpDir, 'map.lua');
            } else {
                log('错误: 未找到eggitor_tmp目录');
                saveLog();
                vscode.window.showErrorMessage('未找到eggitor_tmp目录，请检查zip文件');
                return;
            }
        } else if (selectedPath.endsWith('.lua')) {
            // 直接处理lua文件
            log('直接处理lua文件...');
            mapLuaPath = selectedPath;
        } else {
            log('错误: 不支持的文件类型');
            saveLog();
            vscode.window.showErrorMessage('不支持的文件类型，请选择zip或lua文件');
            return;
        }
        
        // 处理map.lua文件
        if (fs.existsSync(mapLuaPath)) {
            log('');
            log('处理map.lua文件...');
            try {
                const mapContent = fs.readFileSync(mapLuaPath, 'utf8');
                const mapData = parseLuaTable(mapContent);
                if (mapData) {
                    log(`找到Map表，包含 ${Object.keys(mapData).length} 个元素`);
                    
                    for (const key in mapData) {
                        const subTable = mapData[key];
                        // 检查是否有_key属性
                        if (!subTable._key) {
                            log(`  跳过元素 ${key}：没有_key属性`);
                            continue;
                        }
                        
                        const keyValue = subTable._key;
                        log(`  处理元素 ${key}，_key: ${keyValue}`);
                        
                        // 执行create_obstacle命令
                        let obstacleId = null;
                        const createCmd = `print(EditorAPI.create_obstacle(${keyValue}, math.Vector3(0,0,0)))`;
                        log(`  执行: ${createCmd}`);
                        
                        const messagePromise = new Promise((resolve) => {
                            const messageHandler = (rpcMsg) => {
                                if (rpcMsg.method === 'onMessageFromGame') {
                                    const params = rpcMsg.params;
                                    const message = params['message'];
                                    if (message && /^\d+$/.test(message)) {
                                        obstacleId = parseInt(message);
                                        resolve(message);
                                    }
                                }
                            };
                            rpcHost?.onRpc(messageHandler);
                        });
                        
                        try {
                            await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: createCmd, platform: 'editor' }, clientId);
                            await Promise.race([messagePromise, new Promise(r => setTimeout(r, 2000))]);
                        } catch (e) {
                            log(`  执行create_obstacle失败: ${e.message}`);
                            continue;
                        }
                        
                        if (obstacleId === null) {
                            log(`  未收到obstacleId，跳过`);
                            continue;
                        }
                        
                        log(`  成功创建障碍物，ID: ${obstacleId}`);
                        
                        // 遍历子表的所有键值对，不等待响应，直接连续执行
                        // 忽略特定的属性
                        const ignoredAttributes = ['intensity_g', 'physic_lod', 'custom_physics_category', 'material_pattern_emissive', 'material_pattern_roughness', 'repeat_scale'];
                        // 需要特殊处理的向量属性
                        const vectorAttributes = ['position', 'world_position', 'scale'];
                        // 需要特殊处理的角度属性
                        const angleAttributes = ['model_angle'];
                        // 需要特殊处理的颜色属性
                        const colorAttributes = ['paint_area1', 'paint_area2', 'paint_area3', 'paint_area4'];
                        // 需要直接使用表值的属性
                        const tableAttributes = ['model_center_pos', 'model_center_angle'];
                        for (const attrKey in subTable) {
                            const attrValue = subTable[attrKey];
                            // 跳过_key属性和指定忽略的属性
                            if (attrKey === '_key' || ignoredAttributes.includes(attrKey)) {
                                continue;
                            }
                            
                            let setAttrCmd = '';
                            let valueStr = '';
                            
                            // 处理颜色属性
                            if (colorAttributes.includes(attrKey) && typeof attrValue === 'object' && attrValue !== null) {
                                // 提取RGB值
                                const r = Math.max(0, Math.min(255, Math.round(attrValue[1] || 0)));
                                const g = Math.max(0, Math.min(255, Math.round(attrValue[2] || 0)));
                                const b = Math.max(0, Math.min(255, Math.round(attrValue[3] || 0)));
                                // 转换为16进制
                                const hexColor = `0x${(r << 16 | g << 8 | b).toString(16).padStart(6, '0')}`;
                                valueStr = hexColor;
                                setAttrCmd = `EditorAPI.set_unit_attr(${obstacleId}, "${attrKey}", ${valueStr})`;
                            } else if (angleAttributes.includes(attrKey) && typeof attrValue === 'object' && attrValue !== null) {
                                // 处理角度属性，转换为弧度
                                // 提取x, y, z值
                                const x = attrValue[1] || 0;
                                const y = attrValue[2] || 0;
                                const z = attrValue[3] || 0;
                                valueStr = `math.Vector3(math.deg_to_rad(${x}), math.deg_to_rad(${y}), math.deg_to_rad(${z}))`;
                                setAttrCmd = `EditorAPI.set_unit_attr(${obstacleId}, "${attrKey}", ${valueStr})`;
                            } else if (tableAttributes.includes(attrKey) && typeof attrValue === 'object' && attrValue !== null) {
                                // 处理直接使用表值的属性
                                // 构建表字符串
                                let tableStr = '{';
                                const entries = [];
                                for (const key in attrValue) {
                                    entries.push(`[${key}] = ${attrValue[key]}`);
                                }
                                tableStr += entries.join(', ') + '}';
                                valueStr = tableStr;
                                setAttrCmd = `EditorAPI.set_unit_attr(${obstacleId}, "${attrKey}", ${valueStr})`;
                            } else if (vectorAttributes.includes(attrKey) && typeof attrValue === 'object' && attrValue !== null) {
                                // 处理向量属性
                                // 提取x, y, z值
                                const x = attrValue[1] || 0;
                                const y = attrValue[2] || 0;
                                const z = attrValue[3] || 0;
                                valueStr = `math.Vector3(${x}, ${y}, ${z})`;
                                setAttrCmd = `EditorAPI.set_unit_attr(${obstacleId}, "${attrKey}", ${valueStr})`;
                            } else if (typeof attrValue !== 'object') {
                                // 处理普通属性
                                if (typeof attrValue === 'string') {
                                    valueStr = `"${attrValue.replace(/"/g, '\\"')}"`;
                                } else {
                                    valueStr = attrValue.toString();
                                }
                                setAttrCmd = `EditorAPI.set_unit_attr(${obstacleId}, "${attrKey}", ${valueStr})`;
                            } else {
                                // 跳过其他表类型的值
                                continue;
                            }
                            
                            log(`  执行: ${setAttrCmd}`);
                            
                            // 不等待响应，直接执行
                            rpcHost?.callMethod('on_exec_lua_cmd', { cmd: setAttrCmd, platform: 'editor' }, clientId)
                                .then(() => {
                                    log(`  成功设置属性: ${attrKey} = ${valueStr}`);
                                })
                                .catch((e) => {
                                    log(`  设置属性失败: ${attrKey}, 错误: ${e.message}`);
                                });
                        }
                        
                        // 组件之间的间隔
                        await new Promise(resolve => setTimeout(resolve, componentInterval));
                    }
                } else {
                    log('  错误: 无法解析map.lua文件');
                }
            } catch (error) {
                log(`  处理map.lua失败: ${error.message}`);
            }
        } else {
            log('');
            log('未找到map.lua文件，跳过处理');
        }
        
        log('');
        log(`导入完成，共导入 ${totalImported} 个文件`);
        log(`日志已保存到: ${importLogPath}`);
        
        // 清理临时目录（仅当处理zip文件时）
        if (selectedPath.endsWith('.zip')) {
            log('等待3秒后清理临时目录...');
            await new Promise(resolve => setTimeout(resolve, 3000));
            log('清理临时目录...');
            const eggitorTmpDir = path.join(tmpDir, 'eggitor_tmp');
            deleteDirectory(eggitorTmpDir);
            log('临时目录已清理');
        }
        
        saveLog();
        vscode.window.showInformationMessage(`已成功导入`);
    } catch (error) {
        log(`导入失败: ${error.message}`);
        saveLog();
        vscode.window.showErrorMessage(`导入失败: ${error.message}，请查看日志`);
    }
}

async function exportAllData(rpcHost, clientId) {
    // 检查是否启用日志
    const loggingEnabled = isLoggingEnabled();
    
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
        vscode.window.showErrorMessage('请先打开一个工作区');
        return;
    }
    // 询问用户输入运行到开始找key的时间
    const runGameTimeInput = await vscode.window.showInputBox({
        prompt: '请输入运行到开始找key的时间（秒）',
        value: '20',
        validateInput: (value) => {
            const num = parseFloat(value);
            if (isNaN(num) || num <= 0) {
                return '请输入有效的正数';
            }
            return null;
        }
    });
    if (!runGameTimeInput) return; // 用户取消
    const runGameTime = parseFloat(runGameTimeInput) * 1000; // 转换为毫秒
    
    // 询问用户输入每个组件的间隔时间
    const componentIntervalInput = await vscode.window.showInputBox({
        prompt: '请输入每个组件的间隔时间（秒）',
        value: '0.5',
        validateInput: (value) => {
            const num = parseFloat(value);
            if (isNaN(num) || num <= 0) {
                return '请输入有效的正数';
            }
            return null;
        }
    });
    if (!componentIntervalInput) return; // 用户取消
    const componentInterval = parseFloat(componentIntervalInput) * 1000; // 转换为毫秒
    
    const rootPath = workspaceFolders[0].uri.fsPath;
    const tmpDir = 'C:\\eggitor_tmp';
    const exportLogPath = path.join(rootPath, 'export_map_log.txt');
    let logContent = '';
    function log(message) {
        if (!loggingEnabled) {
            return;
        }
        const timestamp = new Date().toISOString();
        const line = `[${timestamp}] ${message}\n`;
        logContent += line;
        console.log(message);
    }
    function saveLog() {
        if (!loggingEnabled) {
            return;
        }
        try {
            fs.writeFileSync(exportLogPath, logContent, 'utf8');
        } catch (error) {
            console.error('保存日志失败:', error);
        }
    }
    try {
        log('开始导出地图数据...');
        log(`工作区目录: ${rootPath}`);
        log(`临时目录: ${tmpDir}`);
        log('');
        if (!fs.existsSync(tmpDir)) {
            fs.mkdirSync(tmpDir, { recursive: true });
            log(`创建临时目录: ${tmpDir}`);
        }
        const subDirs = ['unit', 'trigger', 'creature', 'decoration', 'ability', 'char', 'equipment', 'group', 'modifier', 'virtual_point'];
        for (const subDir of subDirs) {
            const dirPath = path.join(tmpDir, subDir);
            if (!fs.existsSync(dirPath)) {
                fs.mkdirSync(dirPath, { recursive: true });
                log(`创建子目录: ${dirPath}`);
            }
        }
        log('');
        log('调用 get_game_data 获取地图数据...');
        const gameData = await rpcHost?.callMethod('get_game_data', {}, clientId);
        if (!gameData || !Array.isArray(gameData)) {
            log('错误: 获取地图数据失败');
            saveLog();
            vscode.window.showErrorMessage('获取地图数据失败，请查看日志');
            return;
        }
        log(`获取到 ${gameData.length} 个数据项`);
        log('');
        log('所有数据项名称:');
        for (const item of gameData) {
            log(`  - ${item.name} (type: ${typeof item.id}, id: ${item.id})`);
        }
        log('');
        let presetItem = null;
        for (const item of gameData) {
            if (item.name === '预设') {
                presetItem = item;
                break;
            }
        }
        if (!presetItem) {
            log('错误: 未找到"预设"数据项');
            saveLog();
            vscode.window.showErrorMessage('未找到"预设"数据项');
            return;
        }
        log('找到"预设"，正在分析子项...');
        const typeMap = {
            '组件': { type: 'unit', subDir: 'unit' },
            '逻辑体': { type: 'trigger', subDir: 'trigger' },
            '生物': { type: 'creature', subDir: 'creature' },
            '装饰物': { type: 'decoration', subDir: 'decoration' },
            '技能': { type: 'ability', subDir: 'ability' },
            '角色': { type: 'char', subDir: 'char' },
            '物品': { type: 'equipment', subDir: 'equipment' },
            '组件组': { type: 'group', subDir: 'group' },
            '效果': { type: 'modifier', subDir: 'modifier' },
            '路径点': { type: 'virtual_point', subDir: 'virtual_point' }
        };
        let totalExported = 0;
        for (const [targetName, config] of Object.entries(typeMap)) {
            log(`处理 "${targetName}"...`);
            let targetItem = null;
            if (presetItem.items && Array.isArray(presetItem.items)) {
                for (const item of presetItem.items) {
                    if (item.name === targetName) {
                        targetItem = item;
                        break;
                    }
                }
            }
            if (!targetItem) {
                log(`  未找到 "${targetName}" 子项`);
                continue;
            }
            let idList = [];
            if (targetItem.items && Array.isArray(targetItem.items)) {
                idList = targetItem.items.map(item => item.id).filter(id => id !== undefined);
            }
            log(`  找到 ${idList.length} 个ID: ${idList.join(', ')}`);
            if (idList.length === 0) {
                continue;
            }
            log(`  开始导出到 /eggitor_tmp/${config.subDir}...`);
            for (const id of idList) {
                let cmd = '';
                if (targetName === '组件') {
                    cmd = `EditorAPI.output_unit_prefab(${id}, "/eggitor_tmp/unit")`;
                } else {
                    cmd = `EditorAPI.output_${config.type}_prefab(${id}, "/eggitor_tmp/${config.subDir}")`;
                }
                log(`    执行: ${cmd}`);
                try {
                    await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: cmd, platform: 'editor' }, clientId);
                    log(`    成功导出 ID: ${id}`);
                    totalExported++;
                } catch (error) {
                    log(`    导出失败 ID: ${id}, 错误: ${error.message}`);
                }
                await new Promise(resolve => setTimeout(resolve, 500));
            }
            log('');
        }
        log('调用 EditorAPI.get_all_scene_unit_data() 获取场景数据...');
        const getDataCmd = 'print(EditorAPI.get_all_scene_unit_data())';
        log(`执行: ${getDataCmd}`);
        
        let sceneDataMessage = null;
        let messageHandler = null;
        
        const messagePromise = new Promise((resolve) => {
            messageHandler = (rpcMsg) => {
                if (rpcMsg.method === 'onMessageFromGame') {
                    const params = rpcMsg.params;
                    const type = params['type'];
                    const message = params['message'];
                    if (message && !message.startsWith('导出成功')) {
                        sceneDataMessage = message;
                        resolve(message);
                    }
                }
            };
            rpcHost?.onRpc(messageHandler);
        });
        
        await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: getDataCmd, platform: 'editor' }, clientId);
        
        try {
            await Promise.race([messagePromise, new Promise(r => setTimeout(r, 5000))]);
        } catch (e) {
            log('  获取场景数据超时或出错');
        }
        
        if (sceneDataMessage) {
            log(`  收到场景数据，长度: ${sceneDataMessage.length} 字符`);
            
            let cleanedData = sceneDataMessage
                .replace(/\\"/g, '"')
                .replace(/\\n/g, '\n')
                .replace(/\\t/g, '\t')
                .replace(/\\\\/g, '\\');
            
            const mapLuaPath = path.join(tmpDir, 'map.lua');
            const mapLuaContent = `Map = ${cleanedData}`;
            fs.writeFileSync(mapLuaPath, mapLuaContent, 'utf8');
            log(`  场景数据已保存到: ${mapLuaPath}`);
        } else {
            log('  未收到场景数据');
        }
        
        log('');
        log('执行单位属性优化...');
        const optimizeCmd = 'for _,id in ipairs(EditorAPI.get_all_unit_ids()) do \n    EditorAPI.set_unit_attr(id, "MotorOpti", false)\n    EditorAPI.set_unit_attr(id, "unit_auto_opti", false)\nend';
        log(`执行: ${optimizeCmd}`);
        try {
            await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: optimizeCmd, platform: 'editor' }, clientId);
            log('  单位属性优化完成');
        } catch (error) {
            log(`  单位属性优化失败: ${error.message}`);
        }
        
        await new Promise(resolve => setTimeout(resolve, 500));
        
        log('');
        log('执行运行游戏...');
        try {
            await rpcHost?.callMethod('exec_editor_util', { cmd: 'run_game', params: [] }, clientId);
            log('  运行游戏已启动');
        } catch (error) {
            log(`  启动游戏失败: ${error.message}`);
        }
        
        log('');
        log(`等待游戏启动... (${runGameTimeInput}秒)`);
        await new Promise(resolve => setTimeout(resolve, runGameTime));
        
        log('');
        log('开始获取组件 key...');
        const mapLuaPath = path.join(tmpDir, 'map.lua');
        if (!fs.existsSync(mapLuaPath)) {
            log('  错误: map.lua 文件不存在');
        } else {
            try {
                const mapContent = fs.readFileSync(mapLuaPath, 'utf8');
                const mapData = parseLuaTable(mapContent);
                if (mapData) {
                    const componentIds = Object.keys(mapData);
                    log(`  找到 ${componentIds.length} 个组件`);
                    
                    for (const id of componentIds) {
                        log(`  处理组件 ID: ${id}`);
                        let keyMessage = null;
                        
                        const messagePromise = new Promise((resolve) => {
                            const messageHandler = (rpcMsg) => {
                                if (rpcMsg.method === 'onMessageFromGame') {
                                    const params = rpcMsg.params;
                                    const message = params['message'];
                                    if (message && /^\d+$/.test(message)) {
                                        keyMessage = message;
                                        resolve(message);
                                    }
                                }
                            };
                            rpcHost?.onRpc(messageHandler);
                        });
                        
                        const getKeyCmd = `print(GameAPI.get_unit(${id}).get_key())`;
                        try {
                            await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: getKeyCmd, platform: 'framesync' }, clientId);
                        } catch (e) {
                            log(`    执行命令失败: ${e.message}`);
                        }
                        
                        try {
                            await Promise.race([messagePromise, new Promise(r => setTimeout(r, 2000))]);
                        } catch (e) {
                            // 超时，继续下一个
                        }
                        
                        if (keyMessage) {
                            const key = parseInt(keyMessage);
                            if (!isNaN(key)) {
                                mapData[id]._key = key;
                                log(`    成功获取 key: ${key}`);
                            } else {
                                log(`    错误: key 不是有效数字: ${keyMessage}`);
                            }
                        } else {
                            log(`    未收到 key 消息，跳过`);
                            vscode.window.showErrorMessage(`获取组件 ${id} 的 key 失败，已跳过`);
                        }
                        
                        await new Promise(resolve => setTimeout(resolve, componentInterval));
                    }
                    
                    const updatedContent = `Map = ${luaStringify(mapData)}`;
                    fs.writeFileSync(mapLuaPath, updatedContent, 'utf8');
                    log(`  map.lua 已更新，添加了 _key 属性`);
                } else {
                    log('  错误: 无法解析 map.lua 文件');
                }
            } catch (error) {
                log(`  处理 map.lua 失败: ${error.message}`);
            }
        }
        
        log('');
        log(`导出完成，共导出 ${totalExported} 个文件`);
        log(`日志已保存到: ${exportLogPath}`);
        
        // 压缩eggitor_tmp目录
        log('');
        log('开始压缩eggitor_tmp目录...');
        const zipOutputPath = path.join(rootPath, 'map.zip');
        const zipResult = zipDirectory(tmpDir, zipOutputPath);
        if (zipResult) {
            log(`  压缩成功: ${zipOutputPath}`);
            
            // 删除原目录
            log('  删除原eggitor_tmp目录...');
            deleteDirectory(tmpDir);
            log('  原目录已删除');
        } else {
            log('  压缩失败');
        }
        
        saveLog();
        vscode.window.showInformationMessage(`已导出到工作目录map文件`);
    } catch (error) {
        log(`导出失败: ${error.message}`);
        saveLog();
        vscode.window.showErrorMessage(`导出失败: ${error.message}，请查看日志`);
    }
}

async function exportSelectedData(rpcHost, clientId) {
    // 检查是否启用日志
    const loggingEnabled = isLoggingEnabled();
    
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
        vscode.window.showErrorMessage('请先打开一个工作区');
        return;
    }
    // 询问用户输入运行到开始找key的时间
    const runGameTimeInput = await vscode.window.showInputBox({
        prompt: '请输入运行到开始找key的时间（秒）',
        value: '20',
        validateInput: (value) => {
            const num = parseFloat(value);
            if (isNaN(num) || num <= 0) {
                return '请输入有效的正数';
            }
            return null;
        }
    });
    if (!runGameTimeInput) return; // 用户取消
    const runGameTime = parseFloat(runGameTimeInput) * 1000; // 转换为毫秒
    
    // 询问用户输入每个组件的间隔时间
    const componentIntervalInput = await vscode.window.showInputBox({
        prompt: '请输入每个组件的间隔时间（秒）',
        value: '0.5',
        validateInput: (value) => {
            const num = parseFloat(value);
            if (isNaN(num) || num <= 0) {
                return '请输入有效的正数';
            }
            return null;
        }
    });
    if (!componentIntervalInput) return; // 用户取消
    const componentInterval = parseFloat(componentIntervalInput) * 1000; // 转换为毫秒
    
    const rootPath = workspaceFolders[0].uri.fsPath;
    const tmpDir = 'C:\\eggitor_tmp';
    const exportLogPath = path.join(rootPath, 'export_map_log.txt');
    let logContent = '';
    function log(message) {
        if (!loggingEnabled) {
            return;
        }
        const timestamp = new Date().toISOString();
        const line = `[${timestamp}] ${message}\n`;
        logContent += line;
        console.log(message);
    }
    function saveLog() {
        if (!loggingEnabled) {
            return;
        }
        try {
            fs.writeFileSync(exportLogPath, logContent, 'utf8');
        } catch (error) {
            console.error('保存日志失败:', error);
        }
    }
    try {
        log('开始导出所选数据...');
        log(`工作区目录: ${rootPath}`);
        log(`临时目录: ${tmpDir}`);
        log('');
        if (!fs.existsSync(tmpDir)) {
            fs.mkdirSync(tmpDir, { recursive: true });
            log(`创建临时目录: ${tmpDir}`);
        }
        const subDirs = ['unit', 'trigger', 'creature', 'decoration', 'ability', 'char', 'equipment', 'group', 'modifier', 'virtual_point'];
        for (const subDir of subDirs) {
            const dirPath = path.join(tmpDir, subDir);
            if (!fs.existsSync(dirPath)) {
                fs.mkdirSync(dirPath, { recursive: true });
                log(`创建子目录: ${dirPath}`);
            }
        }
        log('');
        log('调用 get_game_data 获取地图数据...');
        const gameData = await rpcHost?.callMethod('get_game_data', {}, clientId);
        if (!gameData || !Array.isArray(gameData)) {
            log('错误: 获取地图数据失败');
            saveLog();
            vscode.window.showErrorMessage('获取地图数据失败，请查看日志');
            return;
        }
        log(`获取到 ${gameData.length} 个数据项`);
        log('');
        log('所有数据项名称:');
        for (const item of gameData) {
            log(`  - ${item.name} (type: ${typeof item.id}, id: ${item.id})`);
        }
        log('');
        let presetItem = null;
        for (const item of gameData) {
            if (item.name === '预设') {
                presetItem = item;
                break;
            }
        }
        if (!presetItem) {
            log('错误: 未找到"预设"数据项');
            saveLog();
            vscode.window.showErrorMessage('未找到"预设"数据项');
            return;
        }
        log('找到"预设"，正在分析子项...');
        const typeMap = {
            '组件': { type: 'unit', subDir: 'unit' },
            '逻辑体': { type: 'trigger', subDir: 'trigger' },
            '生物': { type: 'creature', subDir: 'creature' },
            '装饰物': { type: 'decoration', subDir: 'decoration' },
            '技能': { type: 'ability', subDir: 'ability' },
            '角色': { type: 'char', subDir: 'char' },
            '物品': { type: 'equipment', subDir: 'equipment' },
            '组件组': { type: 'group', subDir: 'group' },
            '效果': { type: 'modifier', subDir: 'modifier' },
            '路径点': { type: 'virtual_point', subDir: 'virtual_point' }
        };
        let totalExported = 0;
        for (const [targetName, config] of Object.entries(typeMap)) {
            log(`处理 "${targetName}"...`);
            let targetItem = null;
            if (presetItem.items && Array.isArray(presetItem.items)) {
                for (const item of presetItem.items) {
                    if (item.name === targetName) {
                        targetItem = item;
                        break;
                    }
                }
            }
            if (!targetItem) {
                log(`  未找到 "${targetName}" 子项`);
                continue;
            }
            let idList = [];
            if (targetItem.items && Array.isArray(targetItem.items)) {
                idList = targetItem.items.map(item => item.id).filter(id => id !== undefined);
            }
            log(`  找到 ${idList.length} 个ID: ${idList.join(', ')}`);
            if (idList.length === 0) {
                continue;
            }
            log(`  开始导出到 /eggitor_tmp/${config.subDir}...`);
            for (const id of idList) {
                let cmd = '';
                if (targetName === '组件') {
                    cmd = `EditorAPI.output_unit_prefab(${id}, "/eggitor_tmp/unit")`;
                } else {
                    cmd = `EditorAPI.output_${config.type}_prefab(${id}, "/eggitor_tmp/${config.subDir}")`;
                }
                log(`    执行: ${cmd}`);
                try {
                    await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: cmd, platform: 'editor' }, clientId);
                    log(`    成功导出 ID: ${id}`);
                    totalExported++;
                } catch (error) {
                    log(`    导出失败 ID: ${id}, 错误: ${error.message}`);
                }
                await new Promise(resolve => setTimeout(resolve, 500));
            }
            log('');
        }
        log('调用 EditorAPI.get_selected_unit_ids() 获取所选场景数据...');
        const getDataCmd = 'local t = {} for _, id in ipairs(EditorAPI.get_selected_unit_ids()) do t[id] = EditorAPI.get_scene_unit_data(id) end print(t)';
        log(`执行: ${getDataCmd}`);
        
        let sceneDataMessage = null;
        let messageHandler = null;
        
        const messagePromise = new Promise((resolve) => {
            messageHandler = (rpcMsg) => {
                if (rpcMsg.method === 'onMessageFromGame') {
                    const params = rpcMsg.params;
                    const type = params['type'];
                    const message = params['message'];
                    if (message && !message.startsWith('导出成功')) {
                        sceneDataMessage = message;
                        resolve(message);
                    }
                }
            };
            rpcHost?.onRpc(messageHandler);
        });
        
        await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: getDataCmd, platform: 'editor' }, clientId);
        
        try {
            await Promise.race([messagePromise, new Promise(r => setTimeout(r, 5000))]);
        } catch (e) {
            log('  获取场景数据超时或出错');
        }
        
        if (sceneDataMessage) {
            log(`  收到场景数据，长度: ${sceneDataMessage.length} 字符`);
            
            let cleanedData = sceneDataMessage
                .replace(/\\"/g, '"')
                .replace(/\\n/g, '\n')
                .replace(/\\t/g, '\t')
                .replace(/\\\\/g, '\\');
            
            const mapLuaPath = path.join(tmpDir, 'map.lua');
            const mapLuaContent = `Map = ${cleanedData}`;
            fs.writeFileSync(mapLuaPath, mapLuaContent, 'utf8');
            log(`  场景数据已保存到: ${mapLuaPath}`);
        } else {
            log('  未收到场景数据');
        }
        
        log('');
        log('执行单位属性优化...');
        const optimizeCmd = 'for _,id in ipairs(EditorAPI.get_all_unit_ids()) do \n    EditorAPI.set_unit_attr(id, "MotorOpti", false)\n    EditorAPI.set_unit_attr(id, "unit_auto_opti", false)\nend';
        log(`执行: ${optimizeCmd}`);
        try {
            await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: optimizeCmd, platform: 'editor' }, clientId);
            log('  单位属性优化完成');
        } catch (error) {
            log(`  单位属性优化失败: ${error.message}`);
        }
        
        await new Promise(resolve => setTimeout(resolve, 500));
        
        log('');
        log('执行运行游戏...');
        try {
            await rpcHost?.callMethod('exec_editor_util', { cmd: 'run_game', params: [] }, clientId);
            log('  运行游戏已启动');
        } catch (error) {
            log(`  启动游戏失败: ${error.message}`);
        }
        
        log('');
        log(`等待游戏启动... (${runGameTimeInput}秒)`);
        await new Promise(resolve => setTimeout(resolve, runGameTime));
        
        log('');
        log('开始获取组件 key...');
        const mapLuaPath = path.join(tmpDir, 'map.lua');
        if (!fs.existsSync(mapLuaPath)) {
            log('  错误: map.lua 文件不存在');
        } else {
            try {
                const mapContent = fs.readFileSync(mapLuaPath, 'utf8');
                const mapData = parseLuaTable(mapContent);
                if (mapData) {
                    const componentIds = Object.keys(mapData);
                    log(`  找到 ${componentIds.length} 个组件`);
                    
                    for (const id of componentIds) {
                        log(`  处理组件 ID: ${id}`);
                        let keyMessage = null;
                        
                        const messagePromise = new Promise((resolve) => {
                            const messageHandler = (rpcMsg) => {
                                if (rpcMsg.method === 'onMessageFromGame') {
                                    const params = rpcMsg.params;
                                    const message = params['message'];
                                    if (message && /^\d+$/.test(message)) {
                                        keyMessage = message;
                                        resolve(message);
                                    }
                                }
                            };
                            rpcHost?.onRpc(messageHandler);
                        });
                        
                        const getKeyCmd = `print(GameAPI.get_unit(${id}).get_key())`;
                        try {
                            await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: getKeyCmd, platform: 'framesync' }, clientId);
                        } catch (e) {
                            log(`    执行命令失败: ${e.message}`);
                        }
                        
                        try {
                            await Promise.race([messagePromise, new Promise(r => setTimeout(r, 2000))]);
                        } catch (e) {
                            // 超时，继续下一个
                        }
                        
                        if (keyMessage) {
                            const key = parseInt(keyMessage);
                            if (!isNaN(key)) {
                                mapData[id]._key = key;
                                log(`    成功获取 key: ${key}`);
                            } else {
                                log(`    错误: key 不是有效数字: ${keyMessage}`);
                            }
                        } else {
                            log(`    未收到 key 消息，跳过`);
                        }
                        await new Promise(resolve => setTimeout(resolve, componentInterval));
                    }
                    
                    // 保存更新后的map.lua
                    // 构建Lua格式的表
                    function tableToLua(obj, indent = 0) {
                        const spaces = '  '.repeat(indent);
                        if (typeof obj === 'table' || typeof obj === 'object' && obj !== null) {
                            if (Array.isArray(obj)) {
                                return '{' + obj.map(item => ' ' + tableToLua(item, indent + 1)).join(',') + '}';
                            } else {
                                const entries = Object.entries(obj).map(([key, value]) => {
                                    let entryStr = '';
                                    if (!isNaN(Number(key))) {
                                        // 数字键
                                        entryStr = `${spaces}  [${key}] = ${tableToLua(value, indent + 1)}`;
                                    } else if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) {
                                        // 有效的Lua标识符，直接使用
                                        entryStr = `${spaces}  ${key} = ${tableToLua(value, indent + 1)}`;
                                    } else {
                                        // 其他情况，使用带引号的形式
                                        entryStr = `${spaces}  ["${key.replace(/"/g, '\\"')}"] = ${tableToLua(value, indent + 1)}`;
                                    }
                                    return entryStr;
                                });
                                return '{' + (entries.length > 0 ? '\n' + entries.join(',\n') + '\n' + spaces : '') + '}';
                            }
                        } else if (typeof obj === 'string') {
                            return `"${obj.replace(/"/g, '\\"')}"`;
                        } else {
                            return obj.toString();
                        }
                    }
                    const updatedMapContent = `Map = ${tableToLua(mapData)}`;
                    fs.writeFileSync(mapLuaPath, updatedMapContent, 'utf8');
                    log(`  map.lua 已更新，添加了 ${componentIds.length} 个组件的 key`);
                } else {
                    log('  错误: 无法解析map.lua文件');
                }
            } catch (error) {
                log(`  处理map.lua失败: ${error.message}`);
            }
        }
        
        log('');
        log('压缩并移动文件...');
        const zipPath = path.join(rootPath, 'map.zip');
        const zipResult = zipDirectory(tmpDir, zipPath);
        if (zipResult) {
            log(`  成功压缩到: ${zipPath}`);
            log('  正在删除临时目录...');
            deleteDirectory(tmpDir);
            log('  临时目录已删除');
        } else {
            log('  压缩失败');
        }
        
        log('');
        log(`导出完成，共导出 ${totalExported} 个文件`);
        log(`日志已保存到: ${exportLogPath}`);
        
        saveLog();
        vscode.window.showInformationMessage(`已导出到工作目录map文件`);
    } catch (error) {
        log(`导出失败: ${error.message}`);
        saveLog();
        vscode.window.showErrorMessage(`导出失败: ${error.message}，请查看日志`);
    }
}

async function exportAllDataNoPreset(rpcHost, clientId) {
    // 检查是否启用日志
    const loggingEnabled = isLoggingEnabled();
    
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
        vscode.window.showErrorMessage('请先打开一个工作区');
        return;
    }
    // 询问用户输入运行到开始找key的时间
    const runGameTimeInput = await vscode.window.showInputBox({
        prompt: '请输入运行到开始找key的时间（秒）',
        value: '20',
        validateInput: (value) => {
            const num = parseFloat(value);
            if (isNaN(num) || num <= 0) {
                return '请输入有效的正数';
            }
            return null;
        }
    });
    if (!runGameTimeInput) return; // 用户取消
    const runGameTime = parseFloat(runGameTimeInput) * 1000; // 转换为毫秒
    
    // 询问用户输入每个组件的间隔时间
    const componentIntervalInput = await vscode.window.showInputBox({
        prompt: '请输入每个组件的间隔时间（秒）',
        value: '0.5',
        validateInput: (value) => {
            const num = parseFloat(value);
            if (isNaN(num) || num <= 0) {
                return '请输入有效的正数';
            }
            return null;
        }
    });
    if (!componentIntervalInput) return; // 用户取消
    const componentInterval = parseFloat(componentIntervalInput) * 1000; // 转换为毫秒
    
    const rootPath = workspaceFolders[0].uri.fsPath;
    const exportLogPath = path.join(rootPath, 'export_map_log.txt');
    let logContent = '';
    function log(message) {
        if (!loggingEnabled) {
            return;
        }
        const timestamp = new Date().toISOString();
        const line = `[${timestamp}] ${message}\n`;
        logContent += line;
        console.log(message);
    }
    function saveLog() {
        if (!loggingEnabled) {
            return;
        }
        try {
            fs.writeFileSync(exportLogPath, logContent, 'utf8');
        } catch (error) {
            console.error('保存日志失败:', error);
        }
    }
    try {
        log('开始导出全部数据（不带预设）...');
        log(`工作区目录: ${rootPath}`);
        log('');
        
        log('调用 EditorAPI.get_all_scene_unit_data() 获取场景数据...');
        const getDataCmd = 'print(EditorAPI.get_all_scene_unit_data())';
        log(`执行: ${getDataCmd}`);
        
        let sceneDataMessage = null;
        let messageHandler = null;
        
        const messagePromise = new Promise((resolve) => {
            messageHandler = (rpcMsg) => {
                if (rpcMsg.method === 'onMessageFromGame') {
                    const params = rpcMsg.params;
                    const type = params['type'];
                    const message = params['message'];
                    if (message && !message.startsWith('导出成功')) {
                        sceneDataMessage = message;
                        resolve(message);
                    }
                }
            };
            rpcHost?.onRpc(messageHandler);
        });
        
        await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: getDataCmd, platform: 'editor' }, clientId);
        
        try {
            await Promise.race([messagePromise, new Promise(r => setTimeout(r, 5000))]);
        } catch (e) {
            log('  获取场景数据超时或出错');
        }
        
        if (sceneDataMessage) {
            log(`  收到场景数据，长度: ${sceneDataMessage.length} 字符`);
            
            let cleanedData = sceneDataMessage
                .replace(/\\"/g, '"')
                .replace(/\\n/g, '\n')
                .replace(/\\t/g, '\t')
                .replace(/\\\\/g, '\\');
            
            const mapLuaPath = path.join(rootPath, 'map.lua');
            const mapLuaContent = `Map = ${cleanedData}`;
            fs.writeFileSync(mapLuaPath, mapLuaContent, 'utf8');
            log(`  场景数据已保存到: ${mapLuaPath}`);
        } else {
            log('  未收到场景数据');
        }
        
        log('');
        log('执行单位属性优化...');
        const optimizeCmd = 'for _,id in ipairs(EditorAPI.get_all_unit_ids()) do \n    EditorAPI.set_unit_attr(id, "MotorOpti", false)\n    EditorAPI.set_unit_attr(id, "unit_auto_opti", false)\nend';
        log(`执行: ${optimizeCmd}`);
        try {
            await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: optimizeCmd, platform: 'editor' }, clientId);
            log('  单位属性优化完成');
        } catch (error) {
            log(`  单位属性优化失败: ${error.message}`);
        }
        
        await new Promise(resolve => setTimeout(resolve, 500));
        
        log('');
        log('执行运行游戏...');
        try {
            await rpcHost?.callMethod('exec_editor_util', { cmd: 'run_game', params: [] }, clientId);
            log('  运行游戏已启动');
        } catch (error) {
            log(`  启动游戏失败: ${error.message}`);
        }
        
        log('');
        log(`等待游戏启动... (${runGameTimeInput}秒)`);
        await new Promise(resolve => setTimeout(resolve, runGameTime));
        
        log('');
        log('开始获取组件 key...');
        const mapLuaPath = path.join(rootPath, 'map.lua');
        if (!fs.existsSync(mapLuaPath)) {
            log('  错误: map.lua 文件不存在');
        } else {
            try {
                const mapContent = fs.readFileSync(mapLuaPath, 'utf8');
                const mapData = parseLuaTable(mapContent);
                if (mapData) {
                    const componentIds = Object.keys(mapData);
                    log(`  找到 ${componentIds.length} 个组件`);
                    
                    for (const id of componentIds) {
                        log(`  处理组件 ID: ${id}`);
                        let keyMessage = null;
                        
                        const messagePromise = new Promise((resolve) => {
                            const messageHandler = (rpcMsg) => {
                                if (rpcMsg.method === 'onMessageFromGame') {
                                    const params = rpcMsg.params;
                                    const message = params['message'];
                                    if (message && /^\d+$/.test(message)) {
                                        keyMessage = message;
                                        resolve(message);
                                    }
                                }
                            };
                            rpcHost?.onRpc(messageHandler);
                        });
                        
                        const getKeyCmd = `print(GameAPI.get_unit(${id}).get_key())`;
                        try {
                            await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: getKeyCmd, platform: 'framesync' }, clientId);
                        } catch (e) {
                            log(`    执行命令失败: ${e.message}`);
                        }
                        
                        try {
                            await Promise.race([messagePromise, new Promise(r => setTimeout(r, 2000))]);
                        } catch (e) {
                            // 超时，继续下一个
                        }
                        
                        if (keyMessage) {
                            const key = parseInt(keyMessage);
                            if (!isNaN(key)) {
                                mapData[id]._key = key;
                                log(`    成功获取 key: ${key}`);
                            } else {
                                log(`    错误: key 不是有效数字: ${keyMessage}`);
                            }
                        } else {
                            log(`    未收到 key 消息，跳过`);
                            vscode.window.showErrorMessage(`获取组件 ${id} 的 key 失败，已跳过`);
                        }
                        
                        await new Promise(resolve => setTimeout(resolve, componentInterval));
                    }
                    
                    const updatedContent = `Map = ${luaStringify(mapData)}`;
                    fs.writeFileSync(mapLuaPath, updatedContent, 'utf8');
                    log(`  map.lua 已更新，添加了 _key 属性`);
                } else {
                    log('  错误: 无法解析 map.lua 文件');
                }
            } catch (error) {
                log(`  处理 map.lua 失败: ${error.message}`);
            }
        }
        
        log('');
        log(`导出完成，仅导出 map.lua 文件`);
        log(`日志已保存到: ${exportLogPath}`);
        
        saveLog();
        vscode.window.showInformationMessage(`已导出到工作目录map文件`);
    } catch (error) {
        log(`导出失败: ${error.message}`);
        saveLog();
        vscode.window.showErrorMessage(`导出失败: ${error.message}，请查看日志`);
    }
}

async function exportSelectedDataNoPreset(rpcHost, clientId) {
    // 检查是否启用日志
    const loggingEnabled = isLoggingEnabled();
    
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
        vscode.window.showErrorMessage('请先打开一个工作区');
        return;
    }
    // 询问用户输入运行到开始找key的时间
    const runGameTimeInput = await vscode.window.showInputBox({
        prompt: '请输入运行到开始找key的时间（秒）',
        value: '20',
        validateInput: (value) => {
            const num = parseFloat(value);
            if (isNaN(num) || num <= 0) {
                return '请输入有效的正数';
            }
            return null;
        }
    });
    if (!runGameTimeInput) return; // 用户取消
    const runGameTime = parseFloat(runGameTimeInput) * 1000; // 转换为毫秒
    
    // 询问用户输入每个组件的间隔时间
    const componentIntervalInput = await vscode.window.showInputBox({
        prompt: '请输入每个组件的间隔时间（秒）',
        value: '0.5',
        validateInput: (value) => {
            const num = parseFloat(value);
            if (isNaN(num) || num <= 0) {
                return '请输入有效的正数';
            }
            return null;
        }
    });
    if (!componentIntervalInput) return; // 用户取消
    const componentInterval = parseFloat(componentIntervalInput) * 1000; // 转换为毫秒
    
    const rootPath = workspaceFolders[0].uri.fsPath;
    const exportLogPath = path.join(rootPath, 'export_map_log.txt');
    let logContent = '';
    function log(message) {
        if (!loggingEnabled) {
            return;
        }
        const timestamp = new Date().toISOString();
        const line = `[${timestamp}] ${message}\n`;
        logContent += line;
        console.log(message);
    }
    function saveLog() {
        if (!loggingEnabled) {
            return;
        }
        try {
            fs.writeFileSync(exportLogPath, logContent, 'utf8');
        } catch (error) {
            console.error('保存日志失败:', error);
        }
    }
    try {
        log('开始导出所选数据（不带预设）...');
        log(`工作区目录: ${rootPath}`);
        log('');
        
        log('调用 EditorAPI.get_selected_unit_ids() 获取所选场景数据...');
        const getDataCmd = 'local t = {} for _, id in ipairs(EditorAPI.get_selected_unit_ids()) do t[id] = EditorAPI.get_scene_unit_data(id) end print(t)';
        log(`执行: ${getDataCmd}`);
        
        let sceneDataMessage = null;
        let messageHandler = null;
        
        const messagePromise = new Promise((resolve) => {
            messageHandler = (rpcMsg) => {
                if (rpcMsg.method === 'onMessageFromGame') {
                    const params = rpcMsg.params;
                    const type = params['type'];
                    const message = params['message'];
                    if (message && !message.startsWith('导出成功')) {
                        sceneDataMessage = message;
                        resolve(message);
                    }
                }
            };
            rpcHost?.onRpc(messageHandler);
        });
        
        await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: getDataCmd, platform: 'editor' }, clientId);
        
        try {
            await Promise.race([messagePromise, new Promise(r => setTimeout(r, 5000))]);
        } catch (e) {
            log('  获取场景数据超时或出错');
        }
        
        if (sceneDataMessage) {
            log(`  收到场景数据，长度: ${sceneDataMessage.length} 字符`);
            
            let cleanedData = sceneDataMessage
                .replace(/\\"/g, '"')
                .replace(/\\n/g, '\n')
                .replace(/\\t/g, '\t')
                .replace(/\\\\/g, '\\');
            
            const mapLuaPath = path.join(rootPath, 'map.lua');
            const mapLuaContent = `Map = ${cleanedData}`;
            fs.writeFileSync(mapLuaPath, mapLuaContent, 'utf8');
            log(`  场景数据已保存到: ${mapLuaPath}`);
        } else {
            log('  未收到场景数据');
        }
        
        log('');
        log('执行单位属性优化...');
        const optimizeCmd = 'for _,id in ipairs(EditorAPI.get_all_unit_ids()) do \n    EditorAPI.set_unit_attr(id, "MotorOpti", false)\n    EditorAPI.set_unit_attr(id, "unit_auto_opti", false)\nend';
        log(`执行: ${optimizeCmd}`);
        try {
            await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: optimizeCmd, platform: 'editor' }, clientId);
            log('  单位属性优化完成');
        } catch (error) {
            log(`  单位属性优化失败: ${error.message}`);
        }
        
        await new Promise(resolve => setTimeout(resolve, 500));
        
        log('');
        log('执行运行游戏...');
        try {
            await rpcHost?.callMethod('exec_editor_util', { cmd: 'run_game', params: [] }, clientId);
            log('  运行游戏已启动');
        } catch (error) {
            log(`  启动游戏失败: ${error.message}`);
        }
        
        log('');
        log(`等待游戏启动... (${runGameTimeInput}秒)`);
        await new Promise(resolve => setTimeout(resolve, runGameTime));
        
        log('');
        log('开始获取组件 key...');
        const mapLuaPath = path.join(rootPath, 'map.lua');
        if (!fs.existsSync(mapLuaPath)) {
            log('  错误: map.lua 文件不存在');
        } else {
            try {
                const mapContent = fs.readFileSync(mapLuaPath, 'utf8');
                const mapData = parseLuaTable(mapContent);
                if (mapData) {
                    const componentIds = Object.keys(mapData);
                    log(`  找到 ${componentIds.length} 个组件`);
                    
                    for (const id of componentIds) {
                        log(`  处理组件 ID: ${id}`);
                        let keyMessage = null;
                        
                        const messagePromise = new Promise((resolve) => {
                            const messageHandler = (rpcMsg) => {
                                if (rpcMsg.method === 'onMessageFromGame') {
                                    const params = rpcMsg.params;
                                    const message = params['message'];
                                    if (message && /^\d+$/.test(message)) {
                                        keyMessage = message;
                                        resolve(message);
                                    }
                                }
                            };
                            rpcHost?.onRpc(messageHandler);
                        });
                        
                        const getKeyCmd = `print(GameAPI.get_unit(${id}).get_key())`;
                        try {
                            await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: getKeyCmd, platform: 'framesync' }, clientId);
                        } catch (e) {
                            log(`    执行命令失败: ${e.message}`);
                        }
                        
                        try {
                            await Promise.race([messagePromise, new Promise(r => setTimeout(r, 2000))]);
                        } catch (e) {
                            // 超时，继续下一个
                        }
                        
                        if (keyMessage) {
                            const key = parseInt(keyMessage);
                            if (!isNaN(key)) {
                                mapData[id]._key = key;
                                log(`    成功获取 key: ${key}`);
                            } else {
                                log(`    错误: key 不是有效数字: ${keyMessage}`);
                            }
                        } else {
                            log(`    未收到 key 消息，跳过`);
                            vscode.window.showErrorMessage(`获取组件 ${id} 的 key 失败，已跳过`);
                        }
                        
                        await new Promise(resolve => setTimeout(resolve, componentInterval));
                    }
                    
                    // 构建Lua格式的表
                    function tableToLua(obj, indent = 0) {
                        const spaces = '  '.repeat(indent);
                        if (typeof obj === 'table' || typeof obj === 'object' && obj !== null) {
                            if (Array.isArray(obj)) {
                                return '{' + obj.map(item => ' ' + tableToLua(item, indent + 1)).join(',') + '}';
                            } else {
                                const entries = Object.entries(obj).map(([key, value]) => {
                                    let entryStr = '';
                                    if (!isNaN(Number(key))) {
                                        // 数字键
                                        entryStr = `${spaces}  [${key}] = ${tableToLua(value, indent + 1)}`;
                                    } else if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) {
                                        // 有效的Lua标识符，直接使用
                                        entryStr = `${spaces}  ${key} = ${tableToLua(value, indent + 1)}`;
                                    } else {
                                        // 其他情况，使用带引号的形式
                                        entryStr = `${spaces}  ["${key.replace(/"/g, '\\"')}"] = ${tableToLua(value, indent + 1)}`;
                                    }
                                    return entryStr;
                                });
                                return '{' + (entries.length > 0 ? '\n' + entries.join(',\n') + '\n' + spaces : '') + '}';
                            }
                        } else if (typeof obj === 'string') {
                            return `"${obj.replace(/"/g, '\\"')}"`;
                        } else {
                            return obj.toString();
                        }
                    }
                    const updatedMapContent = `Map = ${tableToLua(mapData)}`;
                    fs.writeFileSync(mapLuaPath, updatedMapContent, 'utf8');
                    log(`  map.lua 已更新，添加了 ${componentIds.length} 个组件的 key`);
                } else {
                    log('  错误: 无法解析map.lua文件');
                }
            } catch (error) {
                log(`  处理map.lua失败: ${error.message}`);
            }
        }
        
        log('');
        log(`导出完成，仅导出 map.lua 文件`);
        log(`日志已保存到: ${exportLogPath}`);
        
        saveLog();
        vscode.window.showInformationMessage(`已导出到工作目录map文件`);
    } catch (error) {
        log(`导出失败: ${error.message}`);
        saveLog();
        vscode.window.showErrorMessage(`导出失败: ${error.message}，请查看日志`);
    }
}

async function exportPresetData(rpcHost, clientId) {
    // 检查是否启用日志
    const loggingEnabled = isLoggingEnabled();
    
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
        vscode.window.showErrorMessage('请先打开一个工作区');
        return;
    }
    const rootPath = workspaceFolders[0].uri.fsPath;
    const tmpDir = 'C:\\eggitor_tmp';
    const exportLogPath = path.join(rootPath, 'export_map_log.txt');
    let logContent = '';
    function log(message) {
        if (!loggingEnabled) {
            return;
        }
        const timestamp = new Date().toISOString();
        const line = `[${timestamp}] ${message}\n`;
        logContent += line;
        console.log(message);
    }
    function saveLog() {
        if (!loggingEnabled) {
            return;
        }
        try {
            fs.writeFileSync(exportLogPath, logContent, 'utf8');
        } catch (error) {
            console.error('保存日志失败:', error);
        }
    }
    try {
        log('开始导出预设数据...');
        log(`工作区目录: ${rootPath}`);
        log(`临时目录: ${tmpDir}`);
        log('');
        if (!fs.existsSync(tmpDir)) {
            fs.mkdirSync(tmpDir, { recursive: true });
            log(`创建临时目录: ${tmpDir}`);
        }
        const subDirs = ['unit', 'trigger', 'creature', 'decoration', 'ability', 'char', 'equipment', 'group', 'modifier', 'virtual_point'];
        for (const subDir of subDirs) {
            const dirPath = path.join(tmpDir, subDir);
            if (!fs.existsSync(dirPath)) {
                fs.mkdirSync(dirPath, { recursive: true });
                log(`创建子目录: ${dirPath}`);
            }
        }
        log('');
        log('调用 get_game_data 获取地图数据...');
        const gameData = await rpcHost?.callMethod('get_game_data', {}, clientId);
        if (!gameData || !Array.isArray(gameData)) {
            log('错误: 获取地图数据失败');
            saveLog();
            vscode.window.showErrorMessage('获取地图数据失败，请查看日志');
            return;
        }
        log(`获取到 ${gameData.length} 个数据项`);
        log('');
        log('所有数据项名称:');
        for (const item of gameData) {
            log(`  - ${item.name} (type: ${typeof item.id}, id: ${item.id})`);
        }
        log('');
        let presetItem = null;
        for (const item of gameData) {
            if (item.name === '预设') {
                presetItem = item;
                break;
            }
        }
        if (!presetItem) {
            log('错误: 未找到"预设"数据项');
            saveLog();
            vscode.window.showErrorMessage('未找到"预设"数据项');
            return;
        }
        log('找到"预设"，正在分析子项...');
        const typeMap = {
            '组件': { type: 'unit', subDir: 'unit' },
            '逻辑体': { type: 'trigger', subDir: 'trigger' },
            '生物': { type: 'creature', subDir: 'creature' },
            '装饰物': { type: 'decoration', subDir: 'decoration' },
            '技能': { type: 'ability', subDir: 'ability' },
            '角色': { type: 'char', subDir: 'char' },
            '物品': { type: 'equipment', subDir: 'equipment' },
            '组件组': { type: 'group', subDir: 'group' },
            '效果': { type: 'modifier', subDir: 'modifier' },
            '路径点': { type: 'virtual_point', subDir: 'virtual_point' }
        };
        let totalExported = 0;
        for (const [targetName, config] of Object.entries(typeMap)) {
            log(`处理 "${targetName}"...`);
            let targetItem = null;
            if (presetItem.items && Array.isArray(presetItem.items)) {
                for (const item of presetItem.items) {
                    if (item.name === targetName) {
                        targetItem = item;
                        break;
                    }
                }
            }
            if (!targetItem) {
                log(`  未找到 "${targetName}" 子项`);
                continue;
            }
            let idList = [];
            if (targetItem.items && Array.isArray(targetItem.items)) {
                idList = targetItem.items.map(item => item.id).filter(id => id !== undefined);
            }
            log(`  找到 ${idList.length} 个ID: ${idList.join(', ')}`);
            if (idList.length === 0) {
                continue;
            }
            log(`  开始导出到 /eggitor_tmp/${config.subDir}...`);
            for (const id of idList) {
                let cmd = '';
                if (targetName === '组件') {
                    cmd = `EditorAPI.output_unit_prefab(${id}, "/eggitor_tmp/unit")`;
                } else {
                    cmd = `EditorAPI.output_${config.type}_prefab(${id}, "/eggitor_tmp/${config.subDir}")`;
                }
                log(`    执行: ${cmd}`);
                try {
                    await rpcHost?.callMethod('on_exec_lua_cmd', { cmd: cmd, platform: 'editor' }, clientId);
                    log(`    成功导出 ID: ${id}`);
                    totalExported++;
                } catch (error) {
                    log(`    导出失败 ID: ${id}, 错误: ${error.message}`);
                }
                await new Promise(resolve => setTimeout(resolve, 500));
            }
            log('');
        }
        
        // 压缩eggitor_tmp目录
        log('');
        log('开始压缩eggitor_tmp目录...');
        const zipOutputPath = path.join(rootPath, 'map.zip');
        const zipResult = zipDirectory(tmpDir, zipOutputPath);
        if (zipResult) {
            log(`  压缩成功: ${zipOutputPath}`);
            
            // 删除原目录
            log('  删除原eggitor_tmp目录...');
            deleteDirectory(tmpDir);
            log('  原目录已删除');
        } else {
            log('  压缩失败');
        }
        
        log('');
        log(`导出完成，共导出 ${totalExported} 个预设文件`);
        log(`日志已保存到: ${exportLogPath}`);
        
        saveLog();
        vscode.window.showInformationMessage(`已导出预设数据到工作目录map.zip文件`);
    } catch (error) {
        log(`导出失败: ${error.message}`);
        saveLog();
        vscode.window.showErrorMessage(`导出失败: ${error.message}，请查看日志`);
    }
}
function deactivate() {
    // 清理会通过context.subscriptions自动处理
    stopFileWatching();
    consoleProvider?.log('Eggitor功能已失活', console_provider_1.LogLevel.INFO);
}
function initEvents(context) {
    context.subscriptions.push(vscode.commands.registerCommand('Eggitor.project.init', function () {
        initEggSyncProject(context);
    }), 
    // 注册供其他插件调用的API命令
    vscode.commands.registerCommand('eggitor.api.execLuaCmdInEditorEnv', function (cmd) {
        execLuaCmdInEditorEnv(cmd);
    }), vscode.commands.registerCommand('eggitor.api.getRecentLuaLogInEditorEnv', function () {
        return getRecentLuaLogInEditorEnv();
    }));
}
function startService(context) {
    // 启动服务
    // serverPort = vscode.workspace.getConfiguration('eggitor').get("server.port", serverPort);
    serverPort = getEggitorConfig("serverPort", serverPort);
    isSeMap = getEggitorConfig("isSEMap", isSeMap);
    const ret = rpcHost ? rpcHost.start(serverPort) : false;
    if (!hasActived) {
        // 开启文件监听
        startFileWatching(context);
        // 添加状态栏按钮
        createStatusBarButton(context);
        // 监听工作区文件夹变化
        context.subscriptions.push(vscode.workspace.onDidChangeWorkspaceFolders(() => {
            const workspaceFolders = vscode.workspace.workspaceFolders;
            if (workspaceFolders && workspaceFolders.length > 0) {
                const rootPath = workspaceFolders[0].uri.fsPath;
                rpcHost?.setWorkspacePath(rootPath);
            }
        }));
    }
    editorUtilProvider?.updateData([]);
    gameDataProvider?.updateGameData([]);
    return ret;
}
// 注册视图提供者 (这不会显示视图，只是准备好提供者)
function registerViewProviders(context) {
    // 初始化客户端面板显示状态
    vscode.commands.executeCommand('setContext', 'eggitor.clients.multipleClientsConnected', false);
    // 注册客户端管理器
    clientManagerProvider = new client_manager_provider_1.ClientManagerProvider(rpcHost);
    clientManagerProvider.registerCommands(context);
    vscode.window.registerTreeDataProvider(client_manager_provider_1.ClientManagerProvider.viewType, clientManagerProvider);
    // 注册文件装饰提供器以增强选中效果
    context.subscriptions.push(vscode.window.registerFileDecorationProvider(clientManagerProvider));
    // 设置客户端选择同步回调
    clientManagerProvider.onClientSelectionChanged = (clientId) => {
        selectedClientId = clientId;
        // 更新状态栏显示
        updateStatusBar();
        // 更新UI
        onSelectClientChanged(clientId);
    };
    // 注册游戏数据
    gameDataProvider = new game_data_provider_1.GameDataProvider();
    gameDataProvider.registerGameDataCommands(context);
    vscode.window.registerTreeDataProvider(game_data_provider_1.GameDataProvider.viewType, gameDataProvider);
    gameDataProvider.onDataRefresh(() => {
        if (selectedClientId) {
            // 主动刷新地图数据操作
            rpcHost?.callMethod('get_game_data', {}, selectedClientId)
                .then((data) => onSyncDataFromGame(selectedClientId, data))
                .catch(() => onSyncDataFromGame(selectedClientId, []));
        }
    });
    gameDataProvider.onItemFocus((item) => {
        if (selectedClientId) {
            rpcHost?.callMethod("on_focus_target", item, selectedClientId);
        }
    });
    // 注册功能面板
    editorUtilProvider = new editor_util_provider_1.EditorUtilProvider();
    editorUtilProvider.registerGameDataCommands(context);
    vscode.window.registerTreeDataProvider(editor_util_provider_1.EditorUtilProvider.viewType, editorUtilProvider);
    editorUtilProvider.onClick(async (item) => {
        // 初始化工程特殊处理下
        if (item.id === "initProject") {
            initEggSyncProject(context);
            return;
        }
        if (selectedClientId) {
            const result = await rpcHost?.callMethod("exec_editor_util", { cmd: item.contextValue, params: item.getParams() }, selectedClientId);
            if (result !== undefined && result !== "") {
                consoleProvider?.log(result, console_provider_1.LogLevel.INFO);
            }
        }
    });
    // 注册控制台
    consoleProvider = new console_provider_1.ConsoleProvider(context.extensionUri, context);
    vscode.window.registerWebviewViewProvider(console_provider_1.ConsoleProvider.viewType, consoleProvider, {
        webviewOptions: {
            retainContextWhenHidden: true,
        }
    });
    // 监听控制台命令输入， 直接发送给远端去执行
    consoleProvider.onCmdExec(async (cmd) => {
        if (rpcHost?.status !== websocket_service_1.ConnectionStatus.CONNECTED) {
            consoleProvider?.log("请先连接游戏后再试");
            return;
        }
        rpcHost?.callMethod("on_exec_lua_cmd", { cmd: cmd.cmd, platform: cmd.platform }, selectedClientId);
    });
    // 监听控制台命令补全事件，请求客户端去补全
    consoleProvider.onCmdComplete(async (cmdInfo) => {
        rpcHost?.callMethod(`on_lua_console_tip`, cmdInfo, selectedClientId);
    });
    // 注册函数调用面板
    functionCallProvider = new function_call_provider_1.FunctionCallProvider(context.extensionUri, context, rpcHost);
    vscode.window.registerWebviewViewProvider(function_call_provider_1.FunctionCallProvider.viewType, functionCallProvider, {
        webviewOptions: {
            retainContextWhenHidden: true,
        }
    });
    // 注册工具箱面板
    toolboxProvider = new toolbox_provider_1.ToolboxProvider();
    vscode.window.registerTreeDataProvider(toolbox_provider_1.ToolboxProvider.viewType, toolboxProvider);
    toolboxProvider.registerCommands(context);
    toolboxProvider.onClick(async (item) => {
        if (selectedClientId) {
            switch (item.id) {
                case 'exportAllData':
                    await exportAllData(rpcHost, selectedClientId);
                    break;
                case 'exportSelectedData':
                    await exportSelectedData(rpcHost, selectedClientId);
                    break;
                case 'exportAllDataNoPreset':
                    await exportAllDataNoPreset(rpcHost, selectedClientId);
                    break;
                case 'exportSelectedDataNoPreset':
                    await exportSelectedDataNoPreset(rpcHost, selectedClientId);
                    break;
                case 'exportPresetData':
                    await exportPresetData(rpcHost, selectedClientId);
                    break;
                case 'importMapData':
                    await importMapData(rpcHost, selectedClientId);
                    break;
            }
        } else {
            vscode.window.showWarningMessage('请先连接客户端');
        }
    });
    
    // 注册自定义板块
    let storagePath;
    if (context.storageUri) {
        storagePath = context.storageUri.fsPath;
    } else {
        // 兼容性处理，使用工作区目录作为备选
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (workspaceFolders && workspaceFolders.length > 0) {
            storagePath = path.join(workspaceFolders[0].uri.fsPath, '.eggitor');
        } else {
            storagePath = path.join(require('os').homedir(), '.eggitor');
        }
    }
    console.log('自定义板块存储路径:', storagePath);
    const customProvider = new toolbox_provider_1.CustomProvider(storagePath);
    vscode.window.registerTreeDataProvider(toolbox_provider_1.CustomProvider.viewType, customProvider);
    customProvider.registerCommands(context);
    
    // 注册自定义项目执行命令
    context.subscriptions.push(
        vscode.commands.registerCommand('eggitor.custom.execute_item', async (item) => {
            if (!item || !item.filePath) {
                return;
            }
            
            try {
                // 读取Lua文件内容
                const luaContent = fs.readFileSync(item.filePath, 'utf8');
                console.log('执行Lua文件:', item.filePath);
                
                if (selectedClientId) {
                    // 执行RPC调用
                    await rpcHost?.callMethod('on_exec_lua_cmd', {
                        cmd: luaContent,
                        platform: 'editor'
                    }, selectedClientId);
                    vscode.window.showInformationMessage(`已执行项目: ${item.label}`);
                } else {
                    vscode.window.showWarningMessage('请先连接客户端');
                }
            } catch (error) {
                console.error('执行项目失败:', error);
                vscode.window.showErrorMessage(`执行项目失败: ${error.message}`);
            }
        })
    );
}
function checkProjectInited() {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
        return false;
    }
    const rootPath = workspaceFolders[0].uri.fsPath;
    const eggyConfigPath = path.join(rootPath, 'eggy.json');
    // 检查文件是否已存在
    return fs.existsSync(eggyConfigPath);
}

function isLoggingEnabled() {
    return vscode.workspace.getConfiguration('eggitor').get('enableLogging', false);
}

// 初始化Egg同步项目，创建egg.json文件
async function initEggSyncProject(context) {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
        vscode.window.showErrorMessage('请先打开一个项目文件夹');
        return;
    }
    const rootPath = workspaceFolders[0].uri.fsPath;
    const eggyConfigPath = path.join(rootPath, 'eggy.json');
    // 检查文件是否已存在
    if (fs.existsSync(eggyConfigPath)) {
        const overwrite = await vscode.window.showWarningMessage('eggy.json已存在。是否覆盖？', '覆盖', '取消');
        if (overwrite !== '覆盖') {
            return;
        }
    }
    // 创建默认配置
    const defaultConfig = {
        projectName: path.basename(rootPath),
        syncEnabled: true,
        excludePatterns: [".vscode", ".git", "EggyAPI.lua"],
        version: "1.0.0"
    };
    try {
        fs.writeFileSync(eggyConfigPath, JSON.stringify(defaultConfig, null, 2));
        const ret = startService(context);
        vscode.window.showInformationMessage('Eggitor同步项目初始化成功, 请打开编辑器插件进行连接');
    }
    catch (error) {
        vscode.window.showErrorMessage(`创建eggy.json失败: ${error}`);
    }
}
// 状态栏按钮实现
function createStatusBarButton(context) {
    // 创建一个状态栏项目
    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, // 靠右对齐
    -100 // 优先级，数字越大越靠左
    );
    // 设置显示的文本和图标
    statusBarItem.text = "🐣 已断开";
    statusBarItem.tooltip = "显示当前是否和游戏端建立连接"; // 鼠标悬停时的提示信息
    // 显示状态栏项
    statusBarItem.show();
    return statusBarItem;
}
function getEggitorConfig(key, defaultValue) {
    // 从工作区根目录读取eggy.json配置文件
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
        console.error('没有打开的工作区，无法读取eggy.json配置');
        return defaultValue;
    }
    const rootPath = workspaceFolders[0].uri.fsPath;
    const eggyConfigPath = path.join(rootPath, 'eggy.json');
    try {
        // 检查配置文件是否存在
        if (fs.existsSync(eggyConfigPath)) {
            const configContent = fs.readFileSync(eggyConfigPath, 'utf8');
            const eggyConfig = JSON.parse(configContent);
            // 根据key获取对应的值，如果不存在则返回默认值
            if (key in eggyConfig) {
                return eggyConfig[key];
            }
            else {
                console.log(`eggy.json中未找到配置项: ${key}，使用默认值`);
                return defaultValue;
            }
        }
        else {
            console.log('未找到eggy.json配置文件，使用默认值');
            return defaultValue;
        }
    }
    catch (err) {
        console.error('读取或解析eggy.json配置失败:', err);
        vscode.window.showErrorMessage(`无法读取eggy.json配置: ${err}`);
        return defaultValue;
    }
}
function shouldExcludeFile(filePath, excludePatterns) {
    if (!excludePatterns || excludePatterns.length === 0) {
        return false;
    }
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
        return false;
    }
    const rootPath = workspaceFolders[0].uri.fsPath;
    const relativePath = path.relative(rootPath, filePath);
    const normalizedPath = relativePath.replace(/\\/g, '/');
    return excludePatterns.some(pattern => {
        // 处理精确匹配（排除指定文件）
        if (normalizedPath === pattern) {
            return true;
        }
        // 处理目录匹配（排除整个目录及其内容）
        if (normalizedPath === pattern ||
            normalizedPath.startsWith(pattern + '/') ||
            normalizedPath.includes('/' + pattern + '/')) {
            return true;
        }
        // 如果模式包含通配符，则使用通配符匹配
        if (pattern.includes('*') || pattern.includes('?')) {
            const regexPattern = pattern
                .replace(/\./g, '\\.')
                .replace(/\*/g, '.*')
                .replace(/\?/g, '.')
                .replace(/\[!/g, '[^');
            const regex = new RegExp(`^${regexPattern}$`);
            return regex.test(normalizedPath);
        }
        return false;
    });
}
// 开启文件监听
function startFileWatching(context) {
    const fileTypes = getEggitorConfig('fileTypes', ['.lua']);
    excludePatterns = getEggitorConfig('excludePatterns', []);
    const pattern = `**/*{${fileTypes.join(',')}}`;
    fileWatcher = vscode.workspace.createFileSystemWatcher(pattern);
    fileWatcher.onDidCreate((uri) => {
        syncFileChanged("create", uri.fsPath, "文件创建");
    });
    fileWatcher.onDidChange((uri) => {
        const reason = saveReasonMap.get(uri.toString()) || vscode.TextDocumentSaveReason.Manual;
        if (saveReasonMap.has(uri.toString())) {
            saveReasonMap.delete(uri.toString()); // 清理记录
        }
        if (reason === vscode.TextDocumentSaveReason.Manual) {
            syncFileChanged("modify", uri.fsPath, "文件修改");
        }
    });
    fileWatcher.onDidDelete((uri) => {
        syncFileChanged("delete", uri.fsPath, "文件删除");
    });
    // 记录下是否为自动保存，如果是自动保存， 则无需实时同步
    context.subscriptions.push(vscode.workspace.onWillSaveTextDocument((e) => {
        saveReasonMap.set(e.document.uri.toString(), e.reason);
        if (e.reason !== vscode.TextDocumentSaveReason.Manual) {
            return;
        }
        // 兼容下，一级子目录下有软连接的情况, 只处理修改的情况，创建和删除不支持监听
        try {
            const fsPath = e.document.uri.fsPath;
            const workspaceFolders = vscode.workspace.workspaceFolders;
            if (!workspaceFolders || workspaceFolders.length === 0) {
                return;
            }
            const rootPath = workspaceFolders[0].uri.fsPath;
            const relativePath = vscode.workspace.asRelativePath(fsPath);
            const subDir = relativePath.split('/')[0];
            // 一级子目录是软连接， 触发下文件修改
            if (fs.lstatSync(path.join(rootPath, subDir)).isSymbolicLink()) {
                syncFileChanged("modify", fsPath, "文件修改");
            }
        }
        catch (error) {
        }
    }));
    // 确保正确注销监听器
    context.subscriptions.push(fileWatcher);
}
// 停止文件监听
function stopFileWatching() {
    if (fileWatcher) {
        fileWatcher.dispose();
        fileWatcher = undefined;
    }
}
function createRpcHost() {
    if (!rpcHost) {
        rpcHost = new websocket_service_1.WebSocketHost();
        rpcHost.onMessage((message) => {
            console.log('收到消息:', message);
        });
        rpcHost.onStatusChange((status) => {
            console.log('状态改变:', status);
            updateStatusBar();
            if (status === websocket_service_1.ConnectionStatus.DISCONNECTED) {
                editorUtilProvider?.updateData([]);
                consoleProvider?.updateCmdPlatformTypes([]);
                vscode.window.showInformationMessage("Eggitor: 所有客户端已断开");
                consoleProvider?.log("所有客户端已断开连接", console_provider_1.LogLevel.INFO);
            }
            if (status === websocket_service_1.ConnectionStatus.ERROR) {
                vscode.window.showErrorMessage(`Eggitor: 服务启动失败，${serverPort}端口被占用, 请手动修改eggy.json中的serverPort!`);
                consoleProvider?.log("启动服务失败", console_provider_1.LogLevel.ERROR);
            }
            else if (status === websocket_service_1.ConnectionStatus.CONNECTED) {
                // 连接成功后，打开插件面板和控制台
                vscode.commands.executeCommand('eggitor.explorer.map_data.focus');
                vscode.commands.executeCommand('eggitor.console.show');
            }
        });
        // 监听客户端连接变化
        rpcHost.onClientConnected((client) => {
            consoleProvider?.log(`客户端 ${client.name} 已连接`, console_provider_1.LogLevel.INFO);
            vscode.window.showInformationMessage(`客户端 ${client.name} 已连接`);
            updateStatusBar();
            // 通知客户端已连接
            const workspaceFolders = vscode.workspace.workspaceFolders;
            if (!workspaceFolders || workspaceFolders.length === 0) {
                return false;
            }
            const rootPath = workspaceFolders[0].uri.fsPath;
            rpcHost?.setWorkspacePath(rootPath);
            rpcHost?.callMethod("on_workspace_connected", { path: rootPath, vscode_dir: vscodeDir, version: pluginVersion, exclude_patterns: excludePatterns }, client.id);
            requestClientData(client.id);
        });
        rpcHost.onClientDisconnected((client) => {
            consoleProvider?.log(`客户端 ${client.name} 已断开`, console_provider_1.LogLevel.INFO);
            updateStatusBar();
        });
        // 监听客户端列表变化，传递给控制台提供者
        rpcHost.onClientsChanged((clients) => {
            // consoleProvider?.updateConnectedClients(clients);
        });
        rpcHost.onError((error) => {
            consoleProvider?.log(error, console_provider_1.LogLevel.ERROR);
        });
        rpcHost.onTrace((trace) => {
            consoleProvider?.log(trace, console_provider_1.LogLevel.ERROR);
        });
        rpcHost.onRpc((rpc) => {
            let clientId = rpc.clientId;
            if (rpc.method === "onSaveLuaProject") {
                onSaveLuaProject();
            }
            else if (rpc.method === "onMessageFromGame") {
                const params = rpc.params;
                const type = params['type'];
                const message = params['message'];
                onMessageFromGame(clientId, type, message);
            }
            else if (rpc.method === "onSyncDataFromGame") {
                const params = rpc.params;
                const map_data = params['map_data'];
                // const map_name = params['map_name'];
                onSyncDataFromGame(clientId, map_data);
            }
            else if (rpc.method === "onSyncEditorUtils") {
                const params = rpc.params;
                const utils = params['utils'];
                onSyncEditorUtils(clientId, utils);
            }
            else if (rpc.method === "onSyncCmdPlatforms") {
                const params = rpc.params;
                const platforms = params['platforms'];
                onSyncCmdPlatforms(clientId, platforms);
            }
            else if (rpc.method === "onSyncCodeMakerToken") {
                const params = rpc.params;
                const token = params['token'];
                onSyncCodeMakerToken(token);
            }
            else if (rpc.method === "onLuaConsoleTipResult") {
                const params = rpc.params;
                const result = params['result'];
                const tipTag = params['tipTag'];
                consoleProvider?.onLuaConsoleTipResult(result, tipTag);
            }
            else if (rpc.method === "setSyncContentEnabled") {
                const params = rpc.params;
                needSyncContent = params["value"];
            }
        });
    }
}
// 同步文件修改到游戏编辑器端
async function syncFileChanged(action, filePath, tag) {
    if (rpcHost?.status !== websocket_service_1.ConnectionStatus.CONNECTED) {
        return;
    }
    if (shouldExcludeFile(filePath, excludePatterns)) {
        return;
    }
    const relativePath = vscode.workspace.asRelativePath(filePath);
    // 文件内容修改，同步给所有的客户端
    const allClients = clientManagerProvider?.getAllClientIds();
    for (const clientId of allClients || []) {
        await rpcHost?.callMethod(`on_sync_file`, { path: relativePath, action: action }, clientId);
    }
    consoleProvider?.log(`${tag}已同步: ${relativePath}`, console_provider_1.LogLevel.INFO);
    // 是否需要同步文件内容
    if (needSyncContent && action !== "delete") {
        // 根据filePath获取文件内容
        try {
            let content = "";
            if (action !== "delete") {
                content = fs.readFileSync(filePath, 'utf8');
            }
            // 同步给所有客户端
            for (const clientId of allClients || []) {
                rpcHost?.callMethod(`on_sync_file_content`, { path: relativePath, content: content, action: action }, clientId);
            }
        }
        catch (error) {
            vscode.window.showErrorMessage(`读取文件内容失败: ${error}`);
        }
    }
}
// 编辑器端主动调用了保存
async function onSaveLuaProject() {
    try {
        // 检查是否有未保存的更改
        const dirtyDocuments = vscode.workspace.textDocuments.filter(doc => doc.isDirty);
        const hasUnsavedChanges = dirtyDocuments.length > 0;
        // 保存所有打开的文件
        await vscode.workspace.saveAll(false);
        // 获取当前工作区
        const workspaceFolders = vscode.workspace.workspaceFolders;
        const workspaceName = workspaceFolders && workspaceFolders.length > 0
            ? workspaceFolders[0].name
            : "未打开工作区";
        if (hasUnsavedChanges) {
            vscode.window.showInformationMessage(`已保存 ${dirtyDocuments.length} 个文件的更改。当前工作区: ${workspaceName}`);
        }
        else {
        }
    }
    catch (error) {
        vscode.window.showErrorMessage(`操作文件时出错: ${error}`);
    }
}
// 收到来自游戏编辑器端的消息
function onMessageFromGame(clientId, type, message) {
    if (message === '') {
        return;
    }
    // 记录日志到当前活跃的cmd缓存中
    if (currentActiveCmd) {
        const logEntry = {
            clientId,
            type,
            message,
            timestamp: Date.now()
        };
        if (!recentLuaLogs.has(currentActiveCmd)) {
            recentLuaLogs.set(currentActiveCmd, []);
        }
        const logs = recentLuaLogs.get(currentActiveCmd);
        logs.push(logEntry);
        // 保持上限30条
        if (logs.length > MAX_LOG_ENTRIES) {
            logs.shift();
        }
    }
    if (type === console_provider_1.LogLevel.WARN) {
        vscode.window.showWarningMessage(message);
    }
    else if (type === console_provider_1.LogLevel.ERROR) {
        vscode.window.showErrorMessage(message);
    }
    consoleProvider?.log(message, type, clientId);
}
// 收到来自游戏编辑端的地图同步数据
function onSyncDataFromGame(clientId, data) {
    if (!clientId) {
        gameDataProvider?.updateGameData([]);
        return;
    }
    const clientData = getClientData(clientId);
    if (data) {
        clientData.mapData = data;
    }
    if (clientId === selectedClientId) {
        gameDataProvider?.updateGameData(clientData.mapData);
    }
}
// 收到来自游戏编辑端的编辑器功能函数列表
function onSyncEditorUtils(clientId, editorUtils) {
    if (!clientId) {
        editorUtilProvider?.updateData([]);
        return;
    }
    const clientData = getClientData(clientId);
    if (editorUtils) {
        clientData.editorUtils = editorUtils;
    }
    if (clientId === selectedClientId) {
        const utils = clientData.editorUtils;
        editorUtilProvider?.updateData(utils);
        let gameRunning = false;
        for (let index = 0; index < utils.length; index++) {
            const element = utils[index];
            if (element.id === "stop_game") {
                gameRunning = true;
                break;
            }
        }
        consoleProvider?.onRunningStateChanged(gameRunning, isSeMap);
    }
}
// 收到来自游戏编辑端的编辑器的Lua命令执行平台
function onSyncCmdPlatforms(clientId, cmdPlatforms) {
    if (!clientId) {
        consoleProvider?.updateCmdPlatformTypes([]);
        return;
    }
    const clientData = getClientData(clientId);
    if (cmdPlatforms) {
        clientData.cmdPlatforms = cmdPlatforms;
    }
    if (clientId === selectedClientId) {
        consoleProvider?.updateCmdPlatformTypes(clientData.cmdPlatforms);
    }
}
// 收到来自游戏编辑端的编辑器控制台日志类型列表
function onSyncMsgTypes(clientId, msgTypes) {
    if (!clientId) {
        consoleProvider?.updateMessageTypes([]);
        return;
    }
    const clientData = getClientData(clientId);
    if (msgTypes) {
        clientData.msgTypes = msgTypes;
    }
    if (clientId === selectedClientId) {
        consoleProvider?.updateMessageTypes(clientData.msgTypes);
    }
}
// 收到来自游戏编辑端的编辑器控制台日志平台列表
function onSyncMsgPlatforms(clientId, msgPlatforms) {
    if (!clientId) {
        consoleProvider?.updateMessageFilters([]);
        return;
    }
    const clientData = getClientData(clientId);
    if (msgPlatforms) {
        clientData.msgPlatforms = msgPlatforms;
    }
    if (clientId === selectedClientId) {
        consoleProvider?.updateMessageFilters(clientData.msgPlatforms);
    }
}
// 收到来自游戏编辑器端同步的CodeMaker Token数据, 写入本地文件，方便CodeMaker读取
async function onSyncCodeMakerToken(token) {
    const fileUri = vscode.Uri.joinPath(globalStorageUri, 'eggy.token');
    await vscode.workspace.fs.writeFile(fileUri, Buffer.from(token));
}
// 更新状态栏显示
function updateStatusBar() {
    if (!statusBarItem || !rpcHost) {
        return;
    }
    const clients = rpcHost.getClients();
    const clientCount = clients.length;
    const status = rpcHost.status;
    let statusText = '';
    let tooltip = '';
    if (status === websocket_service_1.ConnectionStatus.ERROR) {
        statusText = '服务启动失败';
        tooltip = `服务启动失败，端口${serverPort}被占用`;
    }
    else if (status === websocket_service_1.ConnectionStatus.DISCONNECTED) {
        statusText = '已断开';
        tooltip = '没有客户端连接';
    }
    else if (status === websocket_service_1.ConnectionStatus.CONNECTED) {
        statusText = `已连接 (${clientCount})`;
        if (clientCount === 0) {
            tooltip = '服务已启动，等待客户端连接...';
        }
        else if (clientCount === 1) {
            const client = clients[0];
            tooltip = `已连接1个客户端: ${client.name}\n连接时间: ${client.connectedAt.toLocaleString('zh-CN')}`;
        }
        else {
            tooltip = `已连接${clientCount}个客户端:\n` +
                clients.map((c, i) => `${i + 1}. ${c.name} (${c.connectedAt.toLocaleString('zh-CN')})`).join('\n');
        }
        if (selectedClientId) {
            const selectedClient = clients.find(c => c.id === selectedClientId);
            if (selectedClient) {
                statusText += ` [${selectedClient.name}]`;
            }
        }
    }
    statusBarItem.text = `🐣 ${statusText}`;
    statusBarItem.tooltip = tooltip;
}
function getClientData(clientId) {
    // 确保clientDatas中存在该客户端的条目
    if (!clientDatas.has(clientId)) {
        clientDatas.set(clientId, {
            msgTypes: [],
            msgPlatforms: [],
            editorUtils: [],
            cmdPlatforms: [],
            mapData: [],
        });
    }
    // 异步请求最新数据并更新缓存
    return clientDatas.get(clientId);
}
function requestClientData(clientId) {
    // 请求消息类型和平台数据
    rpcHost?.callMethod('on_get_msg_types', {}, clientId)
        .then((data) => onSyncMsgTypes(clientId, data))
        .catch(() => onSyncMsgTypes(clientId, []));
    rpcHost?.callMethod('on_get_msg_platforms', {}, clientId)
        .then((data) => onSyncMsgPlatforms(clientId, data))
        .catch(() => onSyncMsgPlatforms(clientId, []));
    // 同步地图数据
    rpcHost?.callMethod('get_game_data', {}, clientId)
        .then((data) => onSyncDataFromGame(clientId, data))
        .catch(() => onSyncDataFromGame(clientId, []));
    // 同步编辑器工具
    rpcHost?.callMethod('get_editor_utils', {}, clientId)
        .then((data) => onSyncEditorUtils(clientId, data))
        .catch(() => onSyncEditorUtils(clientId, []));
    // 同步Lua命令执行平台
    rpcHost?.callMethod('get_cmd_platforms', {}, clientId)
        .then((data) => onSyncCmdPlatforms(clientId, data))
        .catch(() => onSyncCmdPlatforms(clientId, []));
}
function onSelectClientChanged(clientId) {
    // 刷新下功能面板
    onSyncEditorUtils(clientId);
    // 刷新下地图数据面板
    onSyncDataFromGame(clientId);
    // 刷新下控制台
    onSyncCmdPlatforms(clientId);
    onSyncMsgTypes(clientId);
    onSyncMsgPlatforms(clientId);
    // 更新控制台的选中客户端ID，用于日志过滤
    consoleProvider?.updateSelectedClientId(clientId);
    // 更新函数调用面板的选中客户端ID
    functionCallProvider?.setSelectedClientId(clientId);
    toolboxProvider?.setSelectedClientId(clientId);
}
// 对外接口，方便CodeMaker端调用该接口，实现调用编辑器端的API
function execLuaCmdInEditorEnv(cmd) {
    if (rpcHost?.status !== websocket_service_1.ConnectionStatus.CONNECTED) {
        consoleProvider?.log("请先连接游戏后再试");
        return false;
    }
    if (selectedClientId) {
        // 设置当前活跃的cmd，用于后续日志记录
        currentActiveCmd = cmd;
        rpcHost?.callMethod("on_exec_lua_cmd", { cmd: cmd, platform: "editor" }, selectedClientId);
        return true;
    }
    return false;
}
/**
 * 获取上次调用到这次调用之间的Lua日志
 * @returns 日志条目数组，按时间正序排列，最多30条
 */
function getRecentLuaLogInEditorEnv() {
    let cmd = currentActiveCmd;
    // 获取该cmd对应的日志
    const logs = recentLuaLogs.get(cmd) || [];
    // 清除该cmd的日志缓存，为下次调用做准备
    recentLuaLogs.delete(cmd);
    // 根据指定的clientId, 且只需要编辑器日志过滤日志，保持原始时间顺序
    return logs.filter(log => log.clientId === selectedClientId && log.type.startsWith("editor_"));
}
//# sourceMappingURL=extension.js.map