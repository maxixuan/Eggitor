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
exports.ClientManagerProvider = exports.ClientTreeItem = void 0;
const vscode = __importStar(require("vscode"));
class ClientTreeItem extends vscode.TreeItem {
    clientInfo;
    isSelected;
    collapsibleState;
    constructor(clientInfo, isSelected = false, collapsibleState = vscode.TreeItemCollapsibleState.None) {
        super(clientInfo.name || clientInfo.id, collapsibleState);
        this.clientInfo = clientInfo;
        this.isSelected = isSelected;
        this.collapsibleState = collapsibleState;
        this.tooltip = this.generateTooltip();
        this.description = this.generateDescription();
        this.contextValue = 'client';
        this.iconPath = this.getStatusIcon();
        // 支持双击选择
        this.command = {
            command: 'eggitor.client.select',
            title: '选择客户端',
            arguments: [this]
        };
    }
    generateTooltip() {
        const info = this.clientInfo;
        return `客户端ID: ${info.id}\n` +
            `名称: ${info.name || '未设置'}\n` +
            `状态: ${this.getStatusText()}\n` +
            `连接时间: ${this.formatDate(info.connectedAt)}\n` +
            `最后活动: ${this.formatDate(info.lastActivity)}\n`;
    }
    getStatusText() {
        return this.clientInfo.status === 'connected' ? '已连接' : '已断开';
    }
    getStatusIcon() {
        return this.clientInfo.status === 'connected'
            ? new vscode.ThemeIcon('circle-filled', new vscode.ThemeColor('charts.green'))
            : new vscode.ThemeIcon('circle-outline', new vscode.ThemeColor('charts.red'));
    }
    generateDescription() {
        const baseDesc = `${this.getStatusText()} - ${this.formatDate(this.clientInfo.connectedAt)}`;
        return this.isSelected ? `✓ 当前选中 | ${baseDesc}` : baseDesc;
    }
    formatDate(date) {
        return date.toLocaleString('zh-CN');
    }
}
exports.ClientTreeItem = ClientTreeItem;
class ClientManagerProvider {
    rpcClient;
    static viewType = 'eggitor.explorer.clients';
    _onDidChangeTreeData = new vscode.EventEmitter();
    onDidChangeTreeData = this._onDidChangeTreeData.event;
    _onDidChangeFileDecorations = new vscode.EventEmitter();
    onDidChangeFileDecorations = this._onDidChangeFileDecorations.event;
    clients = [];
    selectedClientId;
    constructor(rpcClient) {
        this.rpcClient = rpcClient;
        // 监听客户端变化
        if (this.rpcClient) {
            this.rpcClient.onClientsChanged((clients) => {
                this.clients = clients;
                // 控制客户端管理面板的显示 - 只有多个客户端时才显示
                const shouldShowPanel = clients.length > 1;
                vscode.commands.executeCommand('setContext', 'eggitor.clients.multipleClientsConnected', shouldShowPanel);
                // 如果选中的客户端断开了，需要选择另一个客户端
                if (this.selectedClientId && !clients.find(c => c.id === this.selectedClientId)) {
                    this.selectedClientId = undefined;
                    this.onClientSelectionChanged?.(this.selectedClientId);
                }
                // 确保客户端列表非空时选择也非空
                if (clients.length > 0 && !this.selectedClientId) {
                    this.selectedClientId = clients[0].id;
                    // 触发选择变化事件
                    this.onClientSelectionChanged?.(this.selectedClientId);
                }
                else if (clients.length === 0) {
                    // 没有客户端时，清除选择
                    if (this.selectedClientId) {
                        this.selectedClientId = undefined;
                        this.onClientSelectionChanged?.(this.selectedClientId);
                    }
                }
                this.refresh();
            });
        }
        // 初始化时设置上下文变量
        vscode.commands.executeCommand('setContext', 'eggitor.clients.multipleClientsConnected', false);
    }
    refresh() {
        this._onDidChangeTreeData.fire();
        this.updateDecorations();
    }
    getTreeItem(element) {
        return element;
    }
    getChildren(element) {
        if (element) {
            // 如果有子元素，这里可以扩展显示客户端的详细信息
            return Promise.resolve([]);
        }
        else {
            // 返回所有客户端
            const items = this.clients.map(client => {
                const isSelected = client.id === this.selectedClientId;
                const item = new ClientTreeItem(client, isSelected);
                // 为选中的客户端设置更醒目的视觉效果
                if (isSelected) {
                    // 使用更醒目的选中图标 - 结合连接状态和选中状态
                    if (client.status === 'connected') {
                        item.iconPath = new vscode.ThemeIcon('target', new vscode.ThemeColor('list.activeSelectionIconForeground'));
                    }
                    else {
                        item.iconPath = new vscode.ThemeIcon('circle-slash', new vscode.ThemeColor('list.deemphasizedForeground'));
                    }
                    // 设置资源状态，这会影响树项目的外观
                    item.resourceUri = vscode.Uri.parse(`selected:${client.id}`);
                    // 增加上下文值以便于样式化
                    item.contextValue = 'client-selected';
                }
                else {
                    // 未选中的客户端保持原来的状态图标
                    item.iconPath = client.status === 'connected'
                        ? new vscode.ThemeIcon('circle-filled', new vscode.ThemeColor('charts.green'))
                        : new vscode.ThemeIcon('circle-outline', new vscode.ThemeColor('charts.red'));
                }
                return item;
            });
            return Promise.resolve(items);
        }
    }
    /**
     * 设置选中的客户端
     */
    setSelectedClient(clientId) {
        this.selectedClientId = clientId;
        this.refresh();
    }
    /**
     * 获取选中的客户端ID
     */
    getSelectedClientId() {
        return this.selectedClientId;
    }
    /**
     * 获取选中的客户端信息
     */
    getSelectedClient() {
        if (!this.selectedClientId) {
            return undefined;
        }
        return this.clients.find(c => c.id === this.selectedClientId);
    }
    getAllClientIds() {
        return this.clients.map(c => c.id);
    }
    /**
     * 注册相关命令
     */
    registerCommands(context) {
        const commands = [
            vscode.commands.registerCommand('eggitor.client.refresh', () => {
                this.refresh();
            }),
            vscode.commands.registerCommand('eggitor.client.select', (item) => {
                this.handleSelectClient(item);
            }),
            vscode.commands.registerCommand('eggitor.client.disconnect', (item) => {
                if (this.rpcClient) {
                    const success = this.rpcClient.disconnectClient(item.clientInfo.id);
                    if (success) {
                        vscode.window.showInformationMessage(`已断开客户端: ${item.clientInfo.name || item.clientInfo.id}`);
                    }
                    else {
                        vscode.window.showErrorMessage(`断开客户端失败: ${item.clientInfo.name || item.clientInfo.id}`);
                    }
                }
            })
        ];
        commands.forEach(cmd => context.subscriptions.push(cmd));
    }
    /**
     * 处理选择客户端
     */
    handleSelectClient(item) {
        const clientId = item.clientInfo.id;
        // 如果点击的是已选中的客户端，则什么都不做
        if (this.selectedClientId === clientId) {
            return;
        }
        // 选择新的客户端
        this.selectedClientId = clientId;
        this.refresh();
        // 触发客户端选择变化事件，用于与控制台同步
        this.onClientSelectionChanged?.(this.selectedClientId);
    }
    /**
     * 客户端选择变化事件处理器
     */
    onClientSelectionChanged;
    /**
     * 文件装饰提供器 - 为选中的客户端提供视觉装饰
     */
    provideFileDecoration(uri) {
        if (uri.scheme === 'selected') {
            const clientId = uri.path;
            // 只为当前选中的客户端提供装饰
            if (clientId === this.selectedClientId) {
                return {
                    badge: '●', // 使用圆点作为徽章
                    color: new vscode.ThemeColor('list.activeSelectionForeground'),
                    tooltip: '当前选中的客户端',
                    propagate: true // 传播装饰到父级
                };
            }
        }
        return undefined;
    }
    /**
     * 触发装饰更新
     */
    updateDecorations() {
        // 触发所有客户端的装饰更新
        const uris = this.clients.map(client => vscode.Uri.parse(`selected:${client.id}`));
        this._onDidChangeFileDecorations.fire(uris);
    }
}
exports.ClientManagerProvider = ClientManagerProvider;
//# sourceMappingURL=client_manager_provider.js.map