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
exports.EditorUtilProvider = exports.CustomTreeItem = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
class CustomTreeItem extends vscode.TreeItem {
    id;
    label;
    collapsibleState;
    children;
    icon;
    desc;
    tooltip;
    extra;
    checked;
    constructor(id, label, collapsibleState, children, icon, desc, tooltip, extra, checked) {
        super(label, collapsibleState);
        this.id = id;
        this.label = label;
        this.collapsibleState = collapsibleState;
        this.children = children;
        this.icon = icon;
        this.desc = desc;
        this.tooltip = tooltip;
        this.extra = extra;
        this.checked = checked;
        this.contextValue = id;
        // 设置图标
        if (checked !== undefined) {
            this.checkboxState = checked ? vscode.TreeItemCheckboxState.Checked : vscode.TreeItemCheckboxState.Unchecked;
        }
        if (icon) {
            this.iconPath = this.getThemeIconByType(icon);
        }
        if (desc) {
            this.description = desc;
        }
        // 设置提示信息
        if (tooltip) {
            this.tooltip = tooltip;
        }
        // 设置点击命令
        this.command = {
            title: 'Click Item',
            command: checked === undefined ? 'eggitor.explorer.click_tree_item' : "eggitor.explorer.check_tree_item",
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
    getParams() {
        let params = [];
        if (this.children && this.children?.length > 0) {
            for (let i = 0; i < this.children.length; i++) {
                if (this.children[i].checkboxState === vscode.TreeItemCheckboxState.Checked) {
                    params.push(this.children[i].id);
                }
            }
        }
        return params;
    }
}
exports.CustomTreeItem = CustomTreeItem;
class EditorUtilProvider {
    static viewType = 'eggitor.explorer.editor_util';
    _onDidChangeTreeData = new vscode.EventEmitter();
    onDidChangeTreeData = this._onDidChangeTreeData.event;
    _treeData = [];
    onClickEmitter = new vscode.EventEmitter();
    onClick = this.onClickEmitter.event;
    constructor() {
        this.updateData([]);
    }
    refresh() {
        this._onDidChangeTreeData.fire();
    }
    updateData(data) {
        this._treeData = this.convertToTreeItems(data);
        this.refresh();
    }
    getTreeItem(element) {
        return element;
    }
    getChildren(element) {
        if (!element) {
            return Promise.resolve(this._treeData);
        }
        return Promise.resolve(element.children || []);
    }
    convertToTreeItems(data) {
        const items = [];
        if (!data || !Array.isArray(data) || data.length === 0) {
            // 如果没有数据，显示一个提示项
            return [new CustomTreeItem("", '暂无数据，请确保游戏连接正常', vscode.TreeItemCollapsibleState.None)];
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
                return new CustomTreeItem(item.id, item.name || item.label || String(item), hasChildren ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None, children, item.icon || "file", item.desc || "", item.tooltip || "", item.extra || "", item.checked);
            });
        };
        return processItems(data);
    }
    // 注册命令处理器
    registerGameDataCommands(context) {
        // 点击事件
        context.subscriptions.push(vscode.commands.registerCommand('eggitor.explorer.click_tree_item', async (itemData) => {
            if (!itemData) {
                return;
            }
            this.onClickEmitter.fire(itemData);
        }), vscode.commands.registerCommand('eggitor.explorer.check_tree_item', async (itemData) => {
            if (!itemData) {
                return;
            }
            itemData.checked = !itemData.checked;
            itemData.checkboxState = itemData.checked ? vscode.TreeItemCheckboxState.Checked : vscode.TreeItemCheckboxState.Unchecked;
        }));
    }
}
exports.EditorUtilProvider = EditorUtilProvider;
//# sourceMappingURL=editor_util_provider.js.map