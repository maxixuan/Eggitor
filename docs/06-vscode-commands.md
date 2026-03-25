# VSCode 命令和快捷键

本文档详细说明 Eggitor VSCode 扩展提供的所有命令、快捷键绑定、菜单项以及用户交互功能。

## 目录

- [命令概述](#命令概述)
- [核心命令列表](#核心命令列表)
- [快捷键绑定](#快捷键绑定)
- [菜单集成](#菜单集成)
- [状态栏交互](#状态栏交互)
- [命令面板集成](#命令面板集成)
- [自定义命令](#自定义命令)

## 命令概述

Eggitor 扩展提供了一系列命令来管理与游戏编辑器的连接、数据同步、日志查看等功能。所有命令都遵循 VSCode 命令规范，可以通过命令面板、快捷键或菜单项调用。

### 命名规范

所有 Eggitor 扩展命令都以 `eggitor.` 为前缀，确保命名空间的唯一性。

### 命令分类

| 分类 | 前缀 | 描述 |
|------|------|------|
| 连接管理 | `eggitor.connection.*` | WebSocket连接相关命令 |
| 数据同步 | `eggitor.sync.*` | 数据同步相关命令 |
| 日志管理 | `eggitor.console.*` | 日志查看和管理命令 |
| 工具功能 | `eggitor.tools.*` | 各种工具和实用功能 |
| 配置管理 | `eggitor.config.*` | 设置和配置相关命令 |

## 核心命令列表

### 连接管理命令

#### eggitor.connection.start

**描述**: 启动 WebSocket 服务器

**功能**: 
- 在默认端口 3021 启动 WebSocket 服务器
- 开始监听游戏编辑器连接
- 更新状态栏显示

**参数**: 无

**使用场景**: 
- 扩展激活时自动调用
- 手动重启服务器时调用

**实现位置**: `src/extension.ts`

```typescript
vscode.commands.registerCommand('eggitor.connection.start', async () => {
    try {
        await webSocketService.start(3021);
        vscode.window.showInformationMessage('Eggitor WebSocket 服务器已启动，端口: 3021');
        updateStatusBar('服务器运行中');
    } catch (error) {
        vscode.window.showErrorMessage(`启动服务器失败: ${error.message}`);
    }
});
```

#### eggitor.connection.stop

**描述**: 停止 WebSocket 服务器

**功能**:
- 断开所有客户端连接
- 关闭 WebSocket 服务器
- 清理资源和状态

**参数**: 无

**使用场景**:
- 扩展停用时自动调用
- 手动停止服务时调用

#### eggitor.connection.restart

**描述**: 重启 WebSocket 服务器

**功能**:
- 先停止现有服务器
- 清理所有连接状态
- 重新启动服务器

**参数**: 无

**快捷键**: `Ctrl+Shift+R` (Windows/Linux) / `Cmd+Shift+R` (Mac)

#### eggitor.connection.showClients

**描述**: 显示已连接的客户端列表

**功能**:
- 打开客户端管理面板
- 显示每个客户端的详细信息
- 提供断开连接选项

**参数**: 无

**快捷键**: `Ctrl+Shift+C` (Windows/Linux) / `Cmd+Shift+C` (Mac)

### 数据同步命令

#### eggitor.sync.refreshGameData

**描述**: 刷新游戏数据树视图

**功能**:
- 清空当前游戏数据缓存
- 请求客户端重新发送数据
- 更新树视图显示

**参数**: 无

**使用场景**:
- 数据显示异常时手动刷新
- 强制更新游戏对象层次结构

#### eggitor.sync.exportGameData

**描述**: 导出当前游戏数据

**功能**:
- 将游戏数据导出为 JSON 文件
- 提供文件保存对话框
- 包含时间戳和元信息

**参数**: 可选的导出格式 (`json` | `xml` | `yaml`)

**实现示例**:

```typescript
vscode.commands.registerCommand('eggitor.sync.exportGameData', async (format: string = 'json') => {
    const gameData = gameDataProvider.getCurrentData();
    if (!gameData) {
        vscode.window.showWarningMessage('当前没有游戏数据可导出');
        return;
    }
    
    const saveOptions = {
        defaultUri: vscode.Uri.file(`game-data-${Date.now()}.${format}`),
        filters: {
            'JSON Files': ['json'],
            'XML Files': ['xml'], 
            'YAML Files': ['yaml']
        }
    };
    
    const uri = await vscode.window.showSaveDialog(saveOptions);
    if (uri) {
        const content = formatGameData(gameData, format);
        await vscode.workspace.fs.writeFile(uri, Buffer.from(content, 'utf8'));
        vscode.window.showInformationMessage(`游戏数据已导出到: ${uri.fsPath}`);
    }
});
```

#### eggitor.sync.clearData

**描述**: 清空所有同步的数据

**功能**:
- 清空游戏数据树视图
- 清空日志缓存
- 重置所有Provider状态

**参数**: 无

**确认对话框**: 是 (防止误操作)

### 日志管理命令

#### eggitor.console.show

**描述**: 显示 Eggitor 控制台

**功能**:
- 打开或聚焦到控制台WebView
- 显示最新的日志消息
- 自动滚动到底部

**参数**: 无

**快捷键**: `Ctrl+Shift+L` (Windows/Linux) / `Cmd+Shift+L` (Mac)

#### eggitor.console.clear

**描述**: 清空控制台日志

**功能**:
- 清除所有日志消息
- 重置日志计数器
- 更新控制台显示

**参数**: 无

**快捷键**: `Ctrl+K` (在控制台焦点时)

#### eggitor.console.filter

**描述**: 设置日志过滤条件

**功能**:
- 显示过滤选项面板
- 支持按级别、时间、客户端过滤
- 实时更新显示结果

**参数**: 可选的预设过滤器名称

**使用示例**:
```typescript
// 只显示错误日志
vscode.commands.executeCommand('eggitor.console.filter', 'errors');

// 只显示特定客户端的日志
vscode.commands.executeCommand('eggitor.console.filter', 'client:unity-123');
```

#### eggitor.console.export

**描述**: 导出控制台日志

**功能**:
- 将当前显示的日志导出到文件
- 支持多种格式 (txt, json, csv)
- 包含过滤条件信息

**参数**: 可选的导出格式

### 工具功能命令

#### eggitor.tools.openTestClient

**描述**: 在浏览器中打开测试客户端

**功能**:
- 启动本地HTTP服务器 (如需要)
- 在默认浏览器中打开测试客户端页面
- 自动配置连接参数

**参数**: 无

**实现示例**:

```typescript
vscode.commands.registerCommand('eggitor.tools.openTestClient', async () => {
    const testClientPath = path.join(__dirname, '..', '..', 'eggitor-test-client', 'index.html');
    
    if (!fs.existsSync(testClientPath)) {
        const result = await vscode.window.showWarningMessage(
            '测试客户端未找到，是否要创建？',
            '创建', '取消'
        );
        
        if (result === '创建') {
            await vscode.commands.executeCommand('eggitor.tools.createTestClient');
            return;
        }
    }
    
    const uri = vscode.Uri.file(testClientPath);
    await vscode.env.openExternal(uri);
});
```

#### eggitor.tools.generateClientCode

**描述**: 生成客户端连接代码

**功能**:
- 根据选择的语言生成示例代码
- 包含完整的连接和RPC调用逻辑
- 提供代码模板和最佳实践

**参数**: 目标语言 (`javascript` | `csharp` | `python` | `cpp`)

#### eggitor.tools.validateConnection

**描述**: 验证WebSocket连接

**功能**:
- 检查服务器状态
- 测试端口可用性
- 诊断连接问题

**参数**: 可选的目标主机和端口

### 配置管理命令

#### eggitor.config.open

**描述**: 打开扩展配置

**功能**:
- 打开 VSCode 设置页面
- 定位到 Eggitor 扩展配置节
- 高亮显示可配置项

**参数**: 可选的配置项名称

#### eggitor.config.reset

**描述**: 重置扩展配置

**功能**:
- 将所有配置恢复到默认值
- 显示确认对话框
- 重新加载扩展设置

**参数**: 无

**确认对话框**: 是

## 快捷键绑定

### 默认快捷键

| 快捷键 | 命令 | 描述 | 作用域 |
|--------|------|------|-------|
| `Ctrl+Shift+E` | `eggitor.connection.start` | 启动服务器 | 全局 |
| `Ctrl+Shift+R` | `eggitor.connection.restart` | 重启服务器 | 全局 |
| `Ctrl+Shift+C` | `eggitor.connection.showClients` | 显示客户端 | 全局 |
| `Ctrl+Shift+L` | `eggitor.console.show` | 显示控制台 | 全局 |
| `Ctrl+K` | `eggitor.console.clear` | 清空日志 | 控制台焦点时 |
| `F5` | `eggitor.sync.refreshGameData` | 刷新数据 | 游戏数据视图焦点时 |

### 自定义快捷键

用户可以在 `keybindings.json` 中自定义快捷键：

```json
{
    "key": "ctrl+alt+e",
    "command": "eggitor.console.export",
    "when": "eggitorConsoleVisible"
},
{
    "key": "ctrl+alt+t", 
    "command": "eggitor.tools.openTestClient"
},
{
    "key": "f12",
    "command": "eggitor.tools.validateConnection"
}
```

### 上下文条件

| 条件名称 | 描述 | 使用场景 |
|----------|------|----------|
| `eggitorServerRunning` | 服务器正在运行 | 服务器相关命令 |
| `eggitorHasClients` | 有客户端连接 | 需要客户端的命令 |
| `eggitorConsoleVisible` | 控制台可见 | 控制台相关操作 |
| `eggitorGameDataAvailable` | 有游戏数据 | 数据操作命令 |

## 菜单集成

### 命令面板

所有命令都在命令面板中可用，搜索关键词：

- `Eggitor:` - 显示所有扩展命令
- `WebSocket` - 连接相关命令
- `Console` - 日志相关命令
- `Sync` - 数据同步命令

### 活动栏菜单

在资源管理器活动栏中添加 Eggitor 专用面板：

```json
{
    "contributes": {
        "viewsContainers": {
            "activitybar": [
                {
                    "id": "eggitor",
                    "title": "Eggitor",
                    "icon": "$(broadcast)"
                }
            ]
        }
    }
}
```

### 上下文菜单

#### 游戏数据树节点右键菜单

```json
{
    "command": "eggitor.gamedata.copyId",
    "when": "view == eggitorGameData && viewItem == gameobject",
    "group": "1_copy"
},
{
    "command": "eggitor.gamedata.exportNode", 
    "when": "view == eggitorGameData",
    "group": "2_export"
}
```

#### 控制台右键菜单

```json
{
    "command": "eggitor.console.copyLog",
    "when": "webviewId == eggitorConsole",
    "group": "1_copy"
},
{
    "command": "eggitor.console.filter",
    "when": "webviewId == eggitorConsole", 
    "group": "2_filter"
}
```

## 状态栏交互

### 状态栏项目

Eggitor 在状态栏显示连接状态信息：

```typescript
// 状态栏项目定义
const statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100 // 优先级
);

statusBarItem.command = 'eggitor.connection.showClients';
statusBarItem.tooltip = '点击查看连接的客户端';
```

### 状态显示格式

| 状态 | 显示文本 | 图标 | 颜色 |
|------|----------|------|------|
| 未启动 | `$(broadcast) Eggitor 未运行` | broadcast | 灰色 |
| 运行中无连接 | `$(broadcast) Eggitor (0)` | broadcast | 黄色 |
| 有连接 | `$(broadcast) Eggitor (2)` | broadcast | 绿色 |
| 错误状态 | `$(error) Eggitor 错误` | error | 红色 |

### 状态栏点击行为

```typescript
statusBarItem.command = {
    command: 'eggitor.connection.showClients',
    title: '显示客户端列表',
    arguments: ['statusbar']
};
```

## 命令面板集成

### 命令分组

在命令面板中，Eggitor 命令按功能分组显示：

```json
{
    "contributes": {
        "commands": [
            {
                "command": "eggitor.connection.start",
                "title": "Start WebSocket Server",
                "category": "Eggitor Connection"
            },
            {
                "command": "eggitor.console.show",
                "title": "Show Console",
                "category": "Eggitor Console"
            },
            {
                "command": "eggitor.sync.refreshGameData",
                "title": "Refresh Game Data", 
                "category": "Eggitor Sync"
            }
        ]
    }
}
```

### 快速访问

常用命令支持快速访问前缀：

- `eggitor start` → `eggitor.connection.start`
- `eggitor console` → `eggitor.console.show`
- `eggitor refresh` → `eggitor.sync.refreshGameData`

## 自定义命令

### 命令注册 API

扩展提供 API 允许其他扩展注册自定义命令：

```typescript
export interface EggitorAPI {
    registerCommand(
        commandId: string,
        handler: (...args: any[]) => any,
        metadata?: CommandMetadata
    ): vscode.Disposable;
    
    executeCommand(commandId: string, ...args: any[]): Promise<any>;
}

interface CommandMetadata {
    title: string;
    description?: string;
    category?: string;
    icon?: string;
    keybinding?: string;
}
```

### 使用示例

```typescript
// 在其他扩展中使用
const eggitorAPI = vscode.extensions.getExtension('your-publisher.eggitor')?.exports;

if (eggitorAPI) {
    // 注册自定义命令
    eggitorAPI.registerCommand(
        'myextension.customGameAction',
        async (gameObjectId: string) => {
            // 自定义游戏对象操作
            console.log(`操作游戏对象: ${gameObjectId}`);
        },
        {
            title: '自定义游戏操作',
            category: 'My Extension',
            icon: 'game'
        }
    );
}
```

### 命令链接

支持命令之间的链接调用：

```typescript
// 命令链定义
const commandChain = [
    'eggitor.connection.stop',
    'eggitor.sync.clearData', 
    'eggitor.connection.start'
];

vscode.commands.registerCommand('eggitor.connection.fullRestart', async () => {
    for (const cmd of commandChain) {
        await vscode.commands.executeCommand(cmd);
    }
});
```

## 命令调试和日志

### 命令执行日志

所有命令执行都会记录到输出通道：

```typescript
const outputChannel = vscode.window.createOutputChannel('Eggitor Commands');

function logCommand(commandId: string, args: any[], result?: any) {
    const timestamp = new Date().toISOString();
    outputChannel.appendLine(`[${timestamp}] 执行命令: ${commandId}`);
    if (args.length > 0) {
        outputChannel.appendLine(`  参数: ${JSON.stringify(args)}`);
    }
    if (result !== undefined) {
        outputChannel.appendLine(`  结果: ${JSON.stringify(result)}`);
    }
}
```

### 错误处理

命令执行错误的统一处理：

```typescript
function wrapCommand(commandId: string, handler: Function) {
    return async (...args: any[]) => {
        try {
            logCommand(commandId, args);
            const result = await handler(...args);
            logCommand(commandId, args, result);
            return result;
        } catch (error) {
            vscode.window.showErrorMessage(`命令执行失败: ${error.message}`);
            outputChannel.appendLine(`[ERROR] ${commandId}: ${error.message}`);
            throw error;
        }
    };
}
```

本文档涵盖了 Eggitor 扩展所有的命令和快捷键功能。通过这些命令，用户可以高效地管理WebSocket连接、查看日志、同步数据，并与游戏编辑器进行交互。