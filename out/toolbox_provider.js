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
exports.CustomProvider = exports.ToolboxProvider = void 0;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
class ToolboxItem extends vscode.TreeItem {
    id;
    label;
    icon;
    desc;
    constructor(id, label, icon, desc = '') {
        super(label, vscode.TreeItemCollapsibleState.None);
        this.id = id;
        this.label = label;
        this.icon = icon;
        this.desc = desc;
        this.contextValue = id;
        if (desc) {
            this.description = desc;
        }
        if (icon) {
            this.iconPath = new vscode.ThemeIcon(icon);
        }
        this.command = {
            title: 'Click Item',
            command: 'eggitor.toolbox.click_item',
            arguments: [this]
        };
    }
}
class ToolboxProvider {
    static viewType = 'eggitor.explorer.toolbox';
    _onDidChangeTreeData = new vscode.EventEmitter();
    onDidChangeTreeData = this._onDidChangeTreeData.event;
    _treeData = [
        new ToolboxItem('exportAllData', '导出全部数据', 'export', '带预设'),
        new ToolboxItem('exportSelectedData', '导出所选数据', 'export', '带预设'),
        new ToolboxItem('exportAllDataNoPreset', '导出全部数据', 'export', '不带预设'),
        new ToolboxItem('exportSelectedDataNoPreset', '导出所选数据', 'export', '不带预设'),
        new ToolboxItem('exportPresetData', '导出预设数据', 'export'),
        new ToolboxItem('importMapData', '导入地图数据', 'import')
    ];
    onClickEmitter = new vscode.EventEmitter();
    onClick = this.onClickEmitter.event;
    refresh() {
        this._onDidChangeTreeData.fire();
    }
    getTreeItem(element) {
        return element;
    }
    getChildren(element) {
        return this._treeData;
    }
    registerCommands(context) {
        context.subscriptions.push(vscode.commands.registerCommand('eggitor.toolbox.click_item', async (itemData) => {
            if (!itemData) {
                return;
            }
            this.onClickEmitter.fire(itemData);
        }));
    }
}
class CustomItem extends vscode.TreeItem {
    id;
    label;
    filePath;
    constructor(id, label, filePath) {
        super(label, vscode.TreeItemCollapsibleState.None);
        this.id = id;
        this.label = label;
        this.filePath = filePath;
        this.contextValue = 'customItem';
        this.iconPath = new vscode.ThemeIcon('file-code');
        // 添加点击命令
        this.command = {
            title: '执行项目',
            command: 'eggitor.custom.execute_item',
            arguments: [this]
        };
        // 添加删除图标
        this.actions = [
            {
                command: 'eggitor.custom.delete_item',
                tooltip: '删除项目',
                icon: new vscode.ThemeIcon('trash')
            }
        ];
    }
}
class CustomProvider {
    static viewType = 'eggitor.explorer.custom';
    _onDidChangeTreeData = new vscode.EventEmitter();
    onDidChangeTreeData = this._onDidChangeTreeData.event;
    _customItems = [];
    _storagePath;
    constructor(storagePath) {
        this._storagePath = storagePath;
        this.loadItems();
    }
    loadItems() {
        try {
            // 确保存储目录存在
            if (!fs.existsSync(this._storagePath)) {
                fs.mkdirSync(this._storagePath, { recursive: true });
                console.log('创建存储目录:', this._storagePath);
            }
            const itemsPath = path.join(this._storagePath, 'customItems.json');
            console.log('加载自定义项目从:', itemsPath);
            if (fs.existsSync(itemsPath)) {
                const itemsData = fs.readFileSync(itemsPath, 'utf8');
                this._customItems = JSON.parse(itemsData);
                console.log('加载成功，项目数量:', this._customItems.length);
            } else {
                console.log('customItems.json 文件不存在，初始化空数组');
                this._customItems = [];
            }
        } catch (error) {
            console.error('加载自定义项目失败:', error);
            this._customItems = [];
        }
    }
    saveItems() {
        try {
            // 确保存储目录存在
            if (!fs.existsSync(this._storagePath)) {
                fs.mkdirSync(this._storagePath, { recursive: true });
                console.log('创建存储目录:', this._storagePath);
            }
            const itemsPath = path.join(this._storagePath, 'customItems.json');
            console.log('保存自定义项目到:', itemsPath);
            fs.writeFileSync(itemsPath, JSON.stringify(this._customItems, null, 2), 'utf8');
            console.log('保存成功，项目数量:', this._customItems.length);
        } catch (error) {
            console.error('保存自定义项目失败:', error);
        }
    }
    refresh() {
        this._onDidChangeTreeData.fire();
    }
    getTreeItem(element) {
        return element;
    }
    getChildren(element) {
        if (!element) {
            // 根节点，返回自定义项目和加号按钮
            const items = this._customItems.map(item => new CustomItem(item.id, item.label, item.filePath));
            // 添加加号按钮
            const addButton = new ToolboxItem('addCustomItem', '添加项目', 'add');
            addButton.command = {
                title: '添加项目',
                command: 'eggitor.custom.add_item',
                arguments: []
            };
            // 确保加号按钮在最上方
            items.unshift(addButton);
            return items;
        }
        return [];
    }
    async addItem() {
        const fileUri = await vscode.window.showOpenDialog({
            canSelectFiles: true,
            canSelectFolders: false,
            canSelectMany: false,
            filters: {
                'Lua Files': ['lua'],
                'All Files': ['*']
            },
            title: '选择要添加的Lua文件'
        });
        if (!fileUri || fileUri.length === 0) {
            return;
        }
        const filePath = fileUri[0].fsPath;
        let fileName = path.basename(filePath);
        // 移除.lua后缀
        if (fileName.endsWith('.lua')) {
            fileName = fileName.substring(0, fileName.length - 4);
        }
        const id = `custom_${Date.now()}`;
        this._customItems.push({ id, label: fileName, filePath });
        this.saveItems();
        this.refresh();
    }
    async deleteItem(item) {
        const confirmed = await vscode.window.showInformationMessage(
            `确定要删除项目 "${item.label}" 吗？`,
            '确定',
            '取消'
        );
        if (confirmed === '确定') {
            this._customItems = this._customItems.filter(i => i.id !== item.id);
            this.saveItems();
            this.refresh();
        }
    }
    async renameItem(item) {
        const newName = await vscode.window.showInputBox({
            prompt: '请输入新的项目名称',
            value: item.label
        });
        if (!newName) {
            return;
        }
        const itemIndex = this._customItems.findIndex(i => i.id === item.id);
        if (itemIndex !== -1) {
            this._customItems[itemIndex].label = newName;
            this.saveItems();
            this.refresh();
        }
    }
    registerCommands(context) {
        context.subscriptions.push(
            vscode.commands.registerCommand('eggitor.custom.add_item', async () => {
                await this.addItem();
            }),
            vscode.commands.registerCommand('eggitor.custom.rename_item', async (item) => {
                await this.renameItem(item);
            }),
            vscode.commands.registerCommand('eggitor.custom.delete_item', async (item) => {
                await this.deleteItem(item);
            })
        );
    }
}
exports.ToolboxProvider = ToolboxProvider;
exports.CustomProvider = CustomProvider;
