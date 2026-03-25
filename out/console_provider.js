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
exports.ConsoleProvider = exports.LogLevel = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
// 定义日志级别类型
var LogLevel;
(function (LogLevel) {
    LogLevel["COMMAND"] = "command";
    LogLevel["INFO"] = "vscode_info";
    LogLevel["WARN"] = "vscode_warn";
    LogLevel["ERROR"] = "vscode_error";
})(LogLevel || (exports.LogLevel = LogLevel = {}));
class ConsoleProvider {
    _extensionUri;
    _extensionContext;
    // 创建事件发射器
    onCmdExecuteEmitter = new vscode.EventEmitter();
    onCmdCompleteEmitter = new vscode.EventEmitter();
    // 公开的事件
    onCmdExec = this.onCmdExecuteEmitter.event;
    onCmdComplete = this.onCmdCompleteEmitter.event;
    static viewType = 'eggitor.console';
    _view;
    _isVisible = false;
    _isFocused = false;
    // 添加命令历史和建议相关属性
    commandHistory = [];
    commandSuggestions = [];
    // 保存日志历史记录
    logHistory = [];
    messageTypes = new Map();
    messageFilters = new Map();
    logEntryBatchTimer = null;
    logEntryBatchQueue = [];
    cmdPlatform = "";
    includePlatforms = [];
    _isSeMap = false;
    _isGameRunning = true;
    // 添加一个 Promise resolver 引用
    _pendingLuaTipResolver = null;
    // lua补全提示tag
    _tip_tag = 0;
    // 当前选中的客户端ID
    _selectedClientId;
    constructor(_extensionUri, _extensionContext) {
        this._extensionUri = _extensionUri;
        this._extensionContext = _extensionContext;
        // 从扩展上下文中恢复历史记录
        this.restoreState();
        this.registerCommands();
        this.clearConsole();
        this.updateMessageTypes([]);
        this.updateMessageFilters([]);
        this.log('Eggitor Console 已启动\n', LogLevel.INFO);
    }
    registerCommands() {
        const context = this._extensionContext;
        // 添加清空控制台的命令
        context.subscriptions.push(vscode.commands.registerCommand('eggitor.console.clear', () => {
            this.clearConsole();
        }));
        // 添加显示控制台的命令
        context.subscriptions.push(vscode.commands.registerCommand('eggitor.console.show', () => {
            context.workspaceState.update('eggitor.console.visible', true);
            vscode.commands.executeCommand('setContext', 'eggitor.console.visible', true);
            vscode.commands.executeCommand('eggitor.console.focus');
        }));
        // 添加隐藏控制台的命令
        context.subscriptions.push(vscode.commands.registerCommand('eggitor.console.hide', () => {
            vscode.commands.executeCommand('setContext', 'eggitor.console.visible', false);
            context.workspaceState.update('eggitor.console.visible', false);
        }));
        // 添加切换控制台显示状态的命令
        context.subscriptions.push(vscode.commands.registerCommand('eggitor.console.toggle', async () => {
            // 获取当前的显示状态
            const isVisible = context.workspaceState.get('eggitor.console.visible', false);
            // 切换状态
            const newState = !isVisible;
            // 更新状态
            context.workspaceState.update('eggitor.console.visible', newState);
            // 设置上下文变量
            await vscode.commands.executeCommand('setContext', 'eggitor.console.visible', newState);
            // 如果是显示，则聚焦
            if (newState) {
                vscode.commands.executeCommand('eggitor.console.focus');
            }
        }));
        // 初始化时默认隐藏控制台
        context.workspaceState.update('eggitor.console.visible', false);
        vscode.commands.executeCommand('setContext', 'eggitor.console.visible', false);
    }
    // 保存状态到扩展存储
    saveState() {
        this._extensionContext.workspaceState.update('eggitor.console.logHistory', this.logHistory);
        this._extensionContext.workspaceState.update('eggitor.console.commandHistory', this.commandHistory);
    }
    // 从扩展存储中恢复状态
    restoreState() {
        const savedLogs = this._extensionContext.workspaceState.get('eggitor.console.logHistory');
        const savedCommands = this._extensionContext.workspaceState.get('eggitor.console.commandHistory');
        if (savedLogs) {
            this.logHistory = savedLogs;
        }
        if (savedCommands) {
            this.commandHistory = savedCommands;
        }
    }
    resolveWebviewView(webviewView, context, _token) {
        this._view = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
            // WebviewView 不支持 retainContextWhenHidden，这是 WebviewPanel 的特性
        };
        // 初始化WebView内容
        webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);
        // 设置消息处理器
        webviewView.webview.onDidReceiveMessage(message => {
            switch (message.type) {
                case 'input':
                    this.handleUserInput(message.value);
                    this.onCmdExecuteEmitter.fire({ "cmd": message.value, "platform": this.cmdPlatform });
                    break;
                case 'openFile':
                    this.openFile(message.file, message.line);
                    break;
                case 'requestSuggestions':
                    this.provideSuggestions(message.text);
                    break;
                case 'ready':
                    // WebView准备就绪，恢复历史记录
                    this.restoreHistoryToWebView();
                    break;
                case "focusChanged":
                    this._isFocused = message.focused;
                    break;
                case "updateCommandPlatform":
                    this.cmdPlatform = message.commandPlatform;
                    break;
                case "clearConsole":
                    this.clearConsole();
                    break;
            }
        });
        // 当面板可见性改变时的处理
        webviewView.onDidChangeVisibility(() => {
            this._isVisible = webviewView.visible;
            if (!this._isVisible) {
                this._isFocused = false;
            }
            if (webviewView.visible && this._view) {
                // 当面板再次变为可见时，恢复历史记录
                this.restoreHistoryToWebView();
            }
        });
        // 主动刷新下拉框
        if (this.includePlatforms.length === 0) {
            this.updateCmdPlatformTypes([]);
        }
        else {
            this.refreshCmdPlatformTypes(this.includePlatforms, this.cmdPlatform);
        }
        // 主动发送过滤器选项
        this.refreshMessageFilters();
    }
    // 恢复历史记录到WebView
    restoreHistoryToWebView() {
        if (!this._view) {
            return;
        }
        // 发送之前的日志历史和过滤器配置
        this._view.webview.postMessage({
            type: 'restoreHistory',
            logHistory: this.logHistory,
            commandHistory: this.commandHistory,
        });
    }
    // 基础写入方法
    _write(text, level = LogLevel.INFO, metadata) {
        // 对于特定类型的日志，跳过Table检测，直接显示原始文本
        const shouldSkipTableDetection = level === LogLevel.COMMAND ||
            level.includes('command') ||
            level.includes('error') ||
            metadata?.skipTableDetection;
        if (shouldSkipTableDetection) {
            // 不进行Table预处理，保持原始文本
        }
        else {
            // 预处理：提取所有Table结构并用特殊分隔符分段
            text = this.preprocessTextWithTables(text);
        }
        // 创建日志条目
        const logEntry = {
            time: this.formatDate(),
            content: text,
            level,
            metadata
        };
        // 保存到历史记录
        this.logHistory.push(logEntry);
        // 限制历史记录大小，防止内存占用过多
        if (this.logHistory.length > 1000) {
            this.logHistory = this.logHistory.slice(-1000);
        }
        // 保存状态
        this.saveState();
        // 发送到WebView
        if (this._view) {
            this.batchLogEntryPostMessage(logEntry);
        }
    }
    // 批量发送消息
    batchLogEntryPostMessage(logEntry) {
        if (!this._view) {
            return;
        }
        this.logEntryBatchQueue.push(logEntry);
        if (!this.logEntryBatchTimer) {
            this.logEntryBatchTimer = setTimeout(() => {
                if (this.logEntryBatchQueue.length > 0) {
                    this._view?.webview.postMessage({
                        type: 'batchOutput',
                        entries: this.logEntryBatchQueue
                    });
                }
                this.logEntryBatchQueue = [];
                this.logEntryBatchTimer = null;
            }, 800);
        }
    }
    // 当前时间 - YYYY-MM-DD HH:MM:SS 格式
    formatDate() {
        const date = new Date();
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        const seconds = String(date.getSeconds()).padStart(2, '0');
        return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
    }
    updateMessageFilters(data) {
        this.messageFilters.clear();
        for (const [id, platform, value] of data) {
            this.messageFilters.set(platform, { id, platform, value });
        }
        // 添加上默认的过滤器
        if (!this.messageFilters.has("VSCODE")) {
            this.messageFilters.set("VSCODE", { id: 0, platform: "VSCODE", value: 'vscode' });
        }
        // 通知前端更新过滤器选项
        this.refreshMessageFilters();
    }
    refreshMessageFilters() {
        if (this._view) {
            const filters = [];
            for (const filter of this.messageFilters.values()) {
                filters.push({
                    "label": filter.platform,
                    "id": filter.id,
                    "value": filter.value
                });
            }
            this._view.webview.postMessage({
                type: 'updateMessageFilters',
                messageFilters: filters
            });
        }
    }
    updateMessageTypes(data) {
        this.messageTypes.clear();
        for (const [id, prefix, color] of data) {
            this.messageTypes.set(id, { id, prefix, color });
        }
        // 添加上默认的
        if (!this.messageTypes.has(LogLevel.INFO)) {
            this.messageTypes.set(LogLevel.INFO, { id: LogLevel.INFO, prefix: "info/vscode", color: '#94ac88' });
        }
        if (!this.messageTypes.has(LogLevel.WARN)) {
            this.messageTypes.set(LogLevel.WARN, { id: LogLevel.WARN, prefix: "warn/vscode", color: '#cca700' });
        }
        if (!this.messageTypes.has(LogLevel.ERROR)) {
            this.messageTypes.set(LogLevel.ERROR, { id: LogLevel.ERROR, prefix: "error/vscode", color: '#f14c4c' });
        }
    }
    onRunningStateChanged(gameRunning, isSeMap) {
        this._isGameRunning = gameRunning;
        this._isSeMap = isSeMap;
    }
    // 输出日志到控制台
    log(text, level = LogLevel.INFO, clientId) {
        let prefix = '';
        let color = '';
        if (level && this.messageTypes.has(level)) {
            const messageType = this.messageTypes.get(level);
            prefix = messageType.prefix;
            color = messageType.color;
        }
        this._write(text, level, { prefix, color, clientId });
    }
    // 处理用户输入
    async handleUserInput(input) {
        // 临时先这样兼容下帧同步， 等下次visual层cmd接入后， 再统一改
        let cmdPlat = this.cmdPlatform;
        if (cmdPlat === "framesync") {
            cmdPlat = "client";
        }
        let prefix = `${LogLevel.COMMAND}/${cmdPlat}`;
        let color = 'var(--vscode-notificationsInfoIcon-foreground, #537544)';
        let clientId = this._selectedClientId;
        this._write(`> ${input}\n`, `${cmdPlat}_${LogLevel.COMMAND}`, { prefix, color, clientId });
        // 添加到命令历史
        if (input) {
            if (this.commandHistory.includes(input)) {
                this.commandHistory.slice(this.commandHistory.indexOf(input), 1);
            }
            this.commandHistory.push(input);
            // 更新命令历史到前端
            this.updateCommandHistory();
            // 保存状态
            this.saveState();
        }
    }
    isVisible() {
        return this._isVisible;
    }
    isFocused() {
        return this._isFocused;
    }
    // 清空控制台
    clearConsole() {
        // 清空历史记录
        this.logHistory = [];
        // 保存状态
        this.saveState();
        if (this._view) {
            this._view.webview.postMessage({ type: 'clear' });
        }
    }
    updateCmdPlatformTypes(platforms) {
        this.includePlatforms = [];
        if (!platforms || !Array.isArray(platforms) || platforms.length === 0) {
            this.includePlatforms = [{ platformType: "none", platformName: "无" }];
        }
        else {
            for (let index = 0; index < platforms.length; index++) {
                const elem = platforms[index];
                this.includePlatforms.push({ platformType: elem[0], platformName: elem[1] });
            }
        }
        // 默认选择第一项
        this.cmdPlatform = this.includePlatforms[0].platformType;
        this.refreshCmdPlatformTypes(this.includePlatforms, this.cmdPlatform);
    }
    // 更新当前选中的客户端ID
    updateSelectedClientId(clientId) {
        this._selectedClientId = clientId;
        // 通知前端更新客户端过滤
        this.updateClientFilter();
    }
    // 通知前端更新客户端过滤状态
    updateClientFilter() {
        if (this._view) {
            this._view.webview.postMessage({
                type: 'updateClientFilter',
                selectedClientId: this._selectedClientId
            });
        }
    }
    refreshCmdPlatformTypes(includePlatforms, selectPlatform) {
        if (this._view) {
            const platforms = [];
            for (let index = 0; index < includePlatforms.length; index++) {
                const elem = includePlatforms[index];
                platforms.push({ "label": elem.platformName, "id": elem.platformType, "value": elem.platformType });
            }
            this._view.webview.postMessage({ type: 'updatePlatformTypes', platformTypes: platforms, selectPlatform: selectPlatform });
        }
    }
    // 预处理文本，提取Table结构并用分隔符分段
    preprocessTextWithTables(text) {
        // 使用特殊分隔符，不会与正常日志内容冲突
        const SEGMENT_SEPARATOR = '🔹TABLE_SEGMENT🔹';
        // 检测所有Table结构
        const tables = this.detectAllTables(text);
        if (tables.length === 0) {
            // 没有Table，直接返回原文本
            return text;
        }
        // 如果只有一个Table且占据整个文本（去掉首尾空白），使用原有逻辑
        if (tables.length === 1) {
            const table = tables[0];
            const beforeText = text.substring(0, table.start).trim();
            const afterText = text.substring(table.end).trim();
            if (beforeText === '' && afterText === '') {
                // 整个文本就是一个Table，不需要分段处理
                return text;
            }
        }
        // 构建分段结果
        const segments = [];
        let lastIndex = 0;
        // 按位置排序
        tables.sort((a, b) => a.start - b.start);
        tables.forEach(table => {
            // 添加Table前的文本
            if (table.start > lastIndex) {
                const textBefore = text.substring(lastIndex, table.start);
                if (textBefore.trim()) {
                    segments.push(textBefore);
                }
            }
            // 添加Table（保持原始格式用于正确解析）
            segments.push(table.text);
            lastIndex = table.end;
        });
        // 添加最后一个Table后的文本
        if (lastIndex < text.length) {
            const textAfter = text.substring(lastIndex);
            if (textAfter.trim()) {
                segments.push(textAfter);
            }
        }
        // 用分隔符连接所有段
        return segments.join(SEGMENT_SEPARATOR);
    }
    // 检测文本中的所有顶层Table结构（不包括嵌套Table）
    detectAllTables(text) {
        const tables = [];
        let i = 0;
        while (i < text.length) {
            const openIndex = text.indexOf('{', i);
            if (openIndex === -1) {
                break;
            }
            // 查找匹配的闭合大括号
            const closeIndex = this.findMatchingBrace(text, openIndex);
            if (closeIndex !== -1) {
                const tableText = text.substring(openIndex, closeIndex + 1);
                // 验证是否为有效的Lua表格
                if (this.isValidLuaTable(tableText)) {
                    tables.push({
                        start: openIndex,
                        end: closeIndex + 1,
                        text: tableText
                    });
                    // 跳到这个Table结束后继续查找，避免找到嵌套Table
                    i = closeIndex + 1;
                }
                else {
                    i = openIndex + 1;
                }
            }
            else {
                i = openIndex + 1;
            }
        }
        return tables;
    }
    // 查找匹配的大括号
    findMatchingBrace(text, startIndex) {
        let braceCount = 0;
        let inString = false;
        let stringChar = '';
        let escapeNext = false;
        for (let i = startIndex; i < text.length; i++) {
            const char = text[i];
            if (escapeNext) {
                escapeNext = false;
                continue;
            }
            if (char === '\\\\') {
                escapeNext = true;
                continue;
            }
            if (!inString) {
                if (char === '"' || char === "'") {
                    inString = true;
                    stringChar = char;
                }
                else if (char === '{') {
                    braceCount++;
                }
                else if (char === '}') {
                    braceCount--;
                    if (braceCount === 0) {
                        return i;
                    }
                }
            }
            else {
                if (char === stringChar) {
                    inString = false;
                    stringChar = '';
                }
            }
        }
        return -1;
    }
    // 验证是否为有效的Lua表格（改进版，支持多行）
    isValidLuaTable(tableText) {
        const trimmed = tableText.trim();
        if (trimmed.length < 2 || !trimmed.startsWith('{') || !trimmed.endsWith('}')) {
            return false;
        }
        // 移除外层大括号
        const content = trimmed.slice(1, -1);
        // 空表是有效的
        if (content.trim() === '') {
            return true;
        }
        // 检查是否包含典型的Lua表格模式（支持多行）
        const patterns = [
            /\w+\s*=\s*[^,}]+/, // key = value
            /\[\s*[^\]]+\s*\]\s*=\s*[^,}]+/, // [key] = value
            /^\s*[^,}]+\s*(,\s*[^,}]+\s*)*\s*,?\s*$/, // 数组形式
            /\w+\s*=\s*\{[^}]*\}/, // key = {nested}
            /\{\s*\}/, // 嵌套空表
        ];
        // 移除注释和字符串中的内容进行检查
        const cleanContent = content
            .replace(/--[^\r\n]*/g, '') // 移除单行注释
            .replace(/"[^"]*"/g, '""') // 替换字符串为空字符串
            .replace(/'[^']*'/g, "''"); // 替换字符串为空字符串
        return patterns.some(pattern => pattern.test(cleanContent)) ||
            /=/.test(cleanContent) || // 包含赋值符号
            /,/.test(cleanContent); // 包含逗号分隔符
    }
    // 更新命令历史到前端
    updateCommandHistory() {
        if (this._view) {
            this._view.webview.postMessage({
                type: 'updateHistory',
                history: this.commandHistory
            });
        }
    }
    // 提供命令建议
    async provideSuggestions(text) {
        if (!this._view) {
            return;
        }
        // 处理不同类型的建议逻辑
        const parts = text.split(' ');
        if (parts.length === 1) {
            // 命令建议
            await this.provideCommandSuggestions(text);
        }
        else if (parts[0] === 'open') {
            // 文件路径建议
            await this.provideFileSuggestions(text, parts.slice(1).join(' '));
        }
        else {
            // 其他建议
            await this.provideCommandSuggestions(text);
        }
    }
    // 提供命令建议
    async provideCommandSuggestions(text) {
        if (!this._view) {
            return;
        }
        let allSuggestions = [];
        let showLuaTips = this._isSeMap;
        // lua补全
        if (showLuaTips) {
            // 创建一个 Promise 来等待 onLuaConsoleTipResult 的回调
            const luaTipsPromise = new Promise((resolve) => {
                this._pendingLuaTipResolver = resolve;
                this._tip_tag += 1;
                this.onCmdCompleteEmitter.fire({ content: text, tip_tag: this._tip_tag, "platform": this.cmdPlatform });
            });
            // 添加超时逻辑，1秒后如果没有回复则继续执行
            const timeoutPromise = new Promise(resolve => {
                setTimeout(() => resolve([]), 1000);
            });
            // 等待结果返回或超时
            const tips = await Promise.race([luaTipsPromise, timeoutPromise]);
            // 清除 _pendingLuaTipResolver 引用
            this._pendingLuaTipResolver = null;
            if (tips && Array.isArray(tips)) {
                allSuggestions.push(...tips);
            }
        }
        let hasLuaTips = allSuggestions.length > 0;
        // 基本命令建议
        const baseSuggestions = this.commandSuggestions.map(cmd => cmd);
        allSuggestions.push(...baseSuggestions);
        if (!showLuaTips || !hasLuaTips) {
            // 添加历史命令记录
            const historySuggestions = this.commandHistory.filter(cmd => !baseSuggestions.includes(cmd));
            allSuggestions.push(...historySuggestions);
        }
        // 过滤匹配的建议
        const matchingSuggestions = text ?
            allSuggestions.filter(cmd => cmd.toLowerCase().startsWith(text.toLowerCase())) :
            allSuggestions;
        // 发送建议到WebView
        this._view.webview.postMessage({
            type: 'provideSuggestions',
            suggestions: matchingSuggestions.slice(0, 10)
        });
    }
    onLuaConsoleTipResult(result, tipTag) {
        // 检查提示标记是否匹配
        if (this._tip_tag !== tipTag) {
            return;
        }
        // 触发 resolve 回调
        if (this._pendingLuaTipResolver) {
            this._pendingLuaTipResolver(result, tipTag);
            this._pendingLuaTipResolver = null;
        }
    }
    // 提供文件路径建议 (open命令)
    async provideFileSuggestions(fullText, currentPath) {
        if (!this._view) {
            return;
        }
        try {
            let basePath = '';
            // 获取工作区根目录
            if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
                basePath = vscode.workspace.workspaceFolders[0].uri.fsPath;
            }
            // 构建要搜索的目录路径
            let searchDir = basePath;
            let partialFile = '';
            if (currentPath) {
                const isAbsolute = path.isAbsolute(currentPath);
                const fullPath = isAbsolute ? currentPath : path.join(basePath, currentPath);
                try {
                    // 检查是路径还是部分文件名
                    const stats = await vscode.workspace.fs.stat(vscode.Uri.file(fullPath));
                    if ((stats.type & vscode.FileType.Directory) > 0) {
                        // 是目录
                        searchDir = fullPath;
                    }
                    else {
                        // 是文件
                        searchDir = path.dirname(fullPath);
                        partialFile = path.basename(fullPath);
                    }
                }
                catch {
                    // 可能是部分路径
                    searchDir = path.dirname(fullPath);
                    partialFile = path.basename(fullPath);
                }
            }
            // 读取目录内容
            const entries = await vscode.workspace.fs.readDirectory(vscode.Uri.file(searchDir));
            // 过滤匹配的文件/目录
            const fileSuggestions = entries
                .filter(([name, type]) => !partialFile || name.toLowerCase().startsWith(partialFile.toLowerCase()))
                .map(([name, type]) => {
                // 为目录添加斜杠
                const isDir = (type & vscode.FileType.Directory) > 0;
                const displayName = name + (isDir ? '/' : '');
                // 构建完整命令
                return `open ${path.join(searchDir, name).replace(/\\/g, '/')}${isDir ? '/' : ''}`;
            });
            // 发送建议
            this._view.webview.postMessage({
                type: 'provideSuggestions',
                suggestions: fileSuggestions.slice(0, 10)
            });
        }
        catch (error) {
            // 如果出现错误，发送空建议
            this._view.webview.postMessage({
                type: 'provideSuggestions',
                suggestions: []
            });
        }
    }
    // 打开文件
    async openFile(filePath, line = 1) {
        try {
            const workspaceFolders = vscode.workspace.workspaceFolders;
            if (workspaceFolders && workspaceFolders.length > 0) {
                const rootPath = workspaceFolders[0].uri.fsPath.replace(/\\/g, '/');
                filePath = rootPath + "/" + filePath;
            }
            const document = await vscode.workspace.openTextDocument(filePath);
            await vscode.window.showTextDocument(document, {
                selection: new vscode.Selection(line - 1, 0, line - 1, 0),
                preserveFocus: false
            });
        }
        catch (err) {
        }
    }
    _getHtmlForWebview(webview) {
        const scriptPathOnDisk = vscode.Uri.file(path.join(this._extensionUri.fsPath, 'media', 'console.js'));
        const scriptUri = webview.asWebviewUri(scriptPathOnDisk);
        const stylePathOnDisk = vscode.Uri.file(path.join(this._extensionUri.fsPath, 'media', 'console.css'));
        const styleUri = webview.asWebviewUri(stylePathOnDisk);
        const htmlPathOnDisk = path.join(this._extensionUri.fsPath, 'media', 'console.html');
        let htmlContent = fs.readFileSync(htmlPathOnDisk, 'utf-8');
        htmlContent = htmlContent.replace('{{scriptUri}}', scriptUri.toString());
        htmlContent = htmlContent.replace('{{styleUri}}', styleUri.toString());
        return htmlContent;
    }
}
exports.ConsoleProvider = ConsoleProvider;
//# sourceMappingURL=console_provider.js.map