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
exports.GameDataProvider = exports.GameDataItem = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
class GameDataItem extends vscode.TreeItem {
    label;
    collapsibleState;
    children;
    data;
    type;
    icon;
    desc;
    constructor(label, collapsibleState, children, data, type, icon, desc) {
        super(label, collapsibleState);
        this.label = label;
        this.collapsibleState = collapsibleState;
        this.children = children;
        this.data = data;
        this.type = type;
        this.icon = icon;
        this.desc = desc;
        // 根据类型设置不同图标
        if (type) {
            this.contextValue = type; // 用于右键菜单区分
        }
        // 设置图标
        if (icon) {
            this.iconPath = this.getThemeIconByType(icon);
        }
        if (desc) {
            this.description = desc;
        }
        // 设置提示信息
        if (data) {
            const tooltipInfo = this.generateTooltip(data);
            this.tooltip = tooltipInfo;
        }
        // 设置点击命令
        this.command = {
            title: 'Open Item',
            command: 'eggitor.explorer.view_item',
            arguments: [this]
        };
    }
    getThemeIconByType(icon) {
        if (icon.startsWith('editor_')) {
            const localIcon = path.join(__filename, '..', '..', 'images', icon + ".png");
            return { light: localIcon, dark: localIcon };
        }
        return new vscode.ThemeIcon(icon);
    }
    generateTooltip(data) {
        // 根据数据生成悬停提示
        if (!data) {
            return '';
        }
        if (typeof data === 'object') {
            // 展示一些关键属性
            const props = [];
            if (data.id) {
                props.push(`ID: ${data.id}`);
            }
            if (data.name) {
                props.push(`名称: ${data.name}`);
            }
            if (data.type) {
                props.push(`类型: ${data.type}`);
            }
            if (data.desc) {
                props.push(`描述: ${data.desc}`);
            }
            if (data.extra) {
                props.push(data.extra);
            }
            return props.join('\n');
        }
        return String(data);
    }
}
exports.GameDataItem = GameDataItem;
class GameDataProvider {
    static viewType = 'eggitor.explorer.map_data';
    _onDidChangeTreeData = new vscode.EventEmitter();
    onDidChangeTreeData = this._onDidChangeTreeData.event;
    gameData = [];
    // 创建事件发射器
    onDataRefreshEmitter = new vscode.EventEmitter();
    onItemFocusEmitter = new vscode.EventEmitter();
    // 公开的事件
    onDataRefresh = this.onDataRefreshEmitter.event;
    onItemFocus = this.onItemFocusEmitter.event;
    constructor() {
    }
    refresh() {
        this._onDidChangeTreeData.fire();
    }
    updateGameData(data) {
        this.gameData = this.convertToTreeItems(data);
        this.refresh();
    }
    getTreeItem(element) {
        return element;
    }
    getChildren(element) {
        if (!element) {
            return Promise.resolve(this.gameData);
        }
        return Promise.resolve(element.children || []);
    }
    createButtonItem(label, command) {
        // 创建一个特殊的树项作为按钮
        const buttonItem = new GameDataItem(label, vscode.TreeItemCollapsibleState.None);
        // 设置命令(点击时触发)
        buttonItem.command = {
            title: label,
            command: command,
            arguments: []
        };
        // 添加特殊上下文值，用于CSS样式定位
        buttonItem.contextValue = 'button';
        // 添加图标(可选，使用内置图标或自定义SVG图标)
        buttonItem.iconPath = new vscode.ThemeIcon('add', new vscode.ThemeColor('button.background'));
        // 设置按钮描述文本(可选)
        buttonItem.description = '点击执行';
        // 设置工具提示
        buttonItem.tooltip = `点击执行: ${label}`;
        return buttonItem;
    }
    convertToTreeItems(data) {
        const items = [];
        if (!data || !Array.isArray(data) || data.length === 0) {
            // 如果没有数据，显示一个提示项
            return [new GameDataItem('暂无数据，请确保游戏连接正常', vscode.TreeItemCollapsibleState.None)];
        }
        // 递归处理数据结构
        const processItems = (items) => {
            return items.map(item => {
                // 检查是否有子项
                const hasChildren = Array.isArray(item.items) && item.items.length > 0 ||
                    Array.isArray(item.children) && item.children.length > 0;
                // 获取子项数组 (支持items或children命名)
                const childItems = item.items || item.children || [];
                // 处理子项
                let children = [];
                if (hasChildren) {
                    children = processItems(childItems);
                }
                // 创建树项
                return new GameDataItem(item.name || item.label || String(item), hasChildren ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None, children, item, item.type || (hasChildren ? 'category' : 'item'), item.icon || "file", item.desc || "");
            });
        };
        return processItems(data);
    }
    // 注册命令处理器
    registerGameDataCommands(context) {
        // 手动刷新命令
        context.subscriptions.push(vscode.commands.registerCommand('eggitor.explorer.map_data.refresh', async (itemData, itemType) => {
            this.onDataRefreshEmitter.fire();
        }));
        // 项目右键复制ID
        context.subscriptions.push(vscode.commands.registerCommand('eggitor.explorer.map_data.copy_id', async (itemData) => {
            await vscode.env.clipboard.writeText("" + itemData.data.id);
        }));
        // 项目右键复制名称
        context.subscriptions.push(vscode.commands.registerCommand('eggitor.explorer.map_data.copy_name', async (itemData) => {
            await vscode.env.clipboard.writeText(itemData.label);
        }));
        // 项目点击事件
        context.subscriptions.push(vscode.commands.registerCommand('eggitor.explorer.view_item', async (itemData) => {
            if (!itemData) {
                return;
            }
            if (itemData.data && itemData.data.id && itemData.data.group) {
                this.onItemFocusEmitter.fire({ id: itemData.data.id, group: itemData.data.group });
            }
        }));
    }
}
exports.GameDataProvider = GameDataProvider;
//# sourceMappingURL=game_data_provider.js.map