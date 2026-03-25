# 模块设计

本文档详细说明 Eggitor VSCode 扩展的各个核心模块设计，包括模块职责、接口定义、数据结构和依赖关系。

## 目录

- [核心模块概览](#核心模块概览)
- [扩展主模块 (extension.ts)](#扩展主模块-extensionts)
- [WebSocket 服务模块 (websocket_service.ts)](#websocket-服务模块-websocket_servicets)
- [游戏数据提供器 (game_data_provider.ts)](#游戏数据提供器-game_data_providerts)
- [控制台提供器 (console_provider.ts)](#控制台提供器-console_providerts)
- [客户端管理提供器 (client_manager_provider.ts)](#客户端管理提供器-client_manager_providerts)
- [WebView 提供器 (webview_provider.ts)](#webview-提供器-webview_providerts)
- [模块依赖关系](#模块依赖关系)

## 核心模块概览

| 模块名称 | 文件路径 | 主要职责 | 对外接口 |
|---------|----------|----------|----------|
| 扩展主模块 | `src/extension.ts` | 扩展生命周期管理、RPC路由 | activate(), deactivate() |
| WebSocket服务 | `src/websocket_service.ts` | WebSocket服务器管理、消息传递 | WebSocketService类 |
| 游戏数据提供器 | `src/game_data_provider.ts` | 游戏数据树视图管理 | GameDataProvider类 |
| 控制台提供器 | `src/console_provider.ts` | 控制台日志展示 | ConsoleProvider类 |
| 客户端管理提供器 | `src/client_manager_provider.ts` | 客户端连接管理 | ClientManagerProvider类 |
| WebView提供器 | `src/webview_provider.ts` | Web视图界面管理 | WebViewProvider类 |

## 扩展主模块 (extension.ts)

### 模块职责

扩展主模块是整个 VSCode 扩展的入口点和协调中心，负责：

1. **扩展生命周期管理**：处理扩展的激活和销毁
2. **模块初始化**：创建和配置所有核心服务模块
3. **RPC消息路由**：将WebSocket接收的RPC消息分发到对应的处理器
4. **VSCode API集成**：注册命令、视图、状态栏等VSCode UI元素

### 核心数据结构

```typescript
interface RpcMessage {
    id?: string | number;
    method: string;
    params?: any;
    clientId: string;
}

interface ClientInfo {
    id: string;
    socket: WebSocket;
    platform?: string;
    version?: string;
    lastActivity: Date;
}
```

### 主要接口

#### activate(context: vscode.ExtensionContext)

**功能**：扩展激活入口函数

**参数**：
- `context`: VSCode扩展上下文对象

**处理流程**：
1. 初始化WebSocket服务器（端口3021）
2. 创建并注册各Provider实例
3. 设置RPC消息路由器
4. 注册VSCode命令和视图
5. 启动状态栏显示

#### deactivate()

**功能**：扩展销毁函数

**处理流程**：
1. 关闭WebSocket服务器
2. 清理所有Provider资源
3. 销毁状态栏元素

### RPC消息处理器

#### onMessageFromGame(clientId: string, type: string, message: string)

**功能**：处理来自游戏编辑器的日志消息

**参数**：
- `clientId`: 客户端标识符
- `type`: 消息类型（debug/info/warn/error）
- `message`: 日志消息内容

**处理流程**：
1. 验证客户端ID有效性
2. 格式化消息（添加时间戳、平台信息）
3. 更新控制台Provider显示
4. 记录到VSCode输出通道

#### onSyncDataFromGame(clientId: string, data: any)

**功能**：处理游戏数据同步请求

**参数**：
- `clientId`: 客户端标识符
- `data`: 同步的游戏数据对象

**处理流程**：
1. 验证数据格式和完整性
2. 更新游戏数据Provider的树结构
3. 触发VSCode树视图刷新

#### onSyncEditorUtils(clientId: string, utils: any[])

**功能**：处理编辑器工具同步

**参数**：
- `clientId`: 客户端标识符
- `utils`: 编辑器工具列表

**处理流程**：
1. 更新工具缓存
2. 刷新相关UI组件

## WebSocket 服务模块 (websocket_service.ts)

### 模块职责

WebSocket服务模块负责：

1. **WebSocket服务器管理**：创建、启动、关闭WebSocket服务器
2. **连接管理**：维护客户端连接状态和元信息
3. **消息传递**：实现JSON-RPC 2.0协议的消息收发
4. **错误处理**：处理网络异常和连接中断

### 核心类：WebSocketService

#### 属性

```typescript
class WebSocketService {
    private server: WebSocketServer;
    private clients: Map<string, ClientInfo>;
    private port: number;
    private rpcHost: RpcHost;
}
```

#### 主要方法

##### start(port: number): Promise<void>

**功能**：启动WebSocket服务器

**参数**：
- `port`: 监听端口号

**实现细节**：
1. 创建WebSocketServer实例
2. 设置连接事件监听器
3. 配置消息处理管道
4. 启动心跳检测机制

##### stop(): Promise<void>

**功能**：停止WebSocket服务器

**实现细节**：
1. 断开所有客户端连接
2. 清理客户端映射表
3. 关闭服务器监听

##### sendToClient(clientId: string, message: any): void

**功能**：向指定客户端发送消息

**参数**：
- `clientId`: 目标客户端ID
- `message`: 要发送的消息对象

**实现细节**：
1. 查找客户端连接
2. 序列化消息为JSON
3. 通过WebSocket发送
4. 处理发送失败情况

##### broadcastMessage(message: any): void

**功能**：向所有连接的客户端广播消息

**参数**：
- `message`: 广播消息对象

**实现细节**：
1. 遍历所有活跃连接
2. 并行发送消息
3. 处理部分发送失败

### JSON-RPC 2.0 实现

#### 消息格式

```json
{
    "jsonrpc": "2.0",
    "id": "unique-id",
    "method": "method_name",
    "params": {
        "key": "value"
    }
}
```

#### 支持的RPC方法

| 方法名 | 描述 | 参数 |
|--------|------|------|
| `onMessageFromGame` | 日志消息 | `type`, `message` |
| `onSyncDataFromGame` | 数据同步 | `data` |
| `onSyncEditorUtils` | 工具同步 | `utils` |
| `on_sync_file` | 文件同步 | `file_path`, `content` |

## 游戏数据提供器 (game_data_provider.ts)

### 模块职责

游戏数据提供器实现VSCode的TreeDataProvider接口，负责：

1. **数据模型管理**：维护游戏数据的树形结构
2. **视图更新**：响应数据变化并刷新树视图
3. **交互处理**：处理用户的展开、选择等操作

### 核心类：GameDataProvider

#### 实现接口

```typescript
class GameDataProvider implements vscode.TreeDataProvider<GameDataItem>
```

#### 主要方法

##### getTreeItem(element: GameDataItem): vscode.TreeItem

**功能**：获取树节点的显示信息

**返回**：包含标签、图标、状态的TreeItem对象

##### getChildren(element?: GameDataItem): GameDataItem[]

**功能**：获取指定节点的子节点列表

**参数**：
- `element`: 父节点，undefined表示根节点

**返回**：子节点数组

##### updateData(newData: any): void

**功能**：更新游戏数据并刷新视图

**参数**：
- `newData`: 新的游戏数据对象

## 控制台提供器 (console_provider.ts)

### 模块职责

控制台提供器负责：

1. **日志管理**：收集和存储来自游戏编辑器的日志消息
2. **视图展示**：在VSCode的WebView中显示格式化的日志
3. **过滤功能**：支持按级别、时间等条件过滤日志

### 核心类：ConsoleProvider

#### 日志数据结构

```typescript
interface LogEntry {
    timestamp: Date;
    level: 'debug' | 'info' | 'warn' | 'error';
    message: string;
    clientId: string;
    platform?: string;
}
```

#### 主要方法

##### addLog(entry: LogEntry): void

**功能**：添加新的日志条目

**参数**：
- `entry`: 日志条目对象

##### clearLogs(): void

**功能**：清空所有日志

##### setFilter(filter: LogFilter): void

**功能**：设置日志过滤条件

## 客户端管理提供器 (client_manager_provider.ts)

### 模块职责

客户端管理提供器负责：

1. **客户端状态监控**：实时显示连接的客户端信息
2. **连接管理**：提供断开、重连等操作
3. **统计信息**：显示连接时长、消息数量等统计数据

### 核心类：ClientManagerProvider

#### 主要方法

##### refreshClients(): void

**功能**：刷新客户端列表显示

##### disconnectClient(clientId: string): void

**功能**：断开指定客户端连接

**参数**：
- `clientId`: 要断开的客户端ID

## WebView 提供器 (webview_provider.ts)

### 模块职责

WebView提供器负责：

1. **Web视图管理**：创建和管理VSCode的WebView面板
2. **前后端通信**：处理WebView和扩展之间的消息传递
3. **用户界面**：提供丰富的交互式用户界面

### 核心类：WebViewProvider

#### 实现接口

```typescript
class WebViewProvider implements vscode.WebviewViewProvider
```

#### 主要方法

##### resolveWebviewView(webviewView: vscode.WebviewView): void

**功能**：解析和初始化WebView视图

##### postMessage(message: any): void

**功能**：向WebView发送消息

## 模块依赖关系

```mermaid
graph TB
    A[extension.ts] --> B[websocket_service.ts]
    A --> C[game_data_provider.ts]
    A --> D[console_provider.ts]
    A --> E[client_manager_provider.ts]
    A --> F[webview_provider.ts]
    
    B --> G[外部WebSocket连接]
    C --> H[VSCode TreeView API]
    D --> I[VSCode WebView API]
    E --> B
    F --> I
```

### 依赖说明

1. **extension.ts** 是核心协调器，依赖所有其他模块
2. **websocket_service.ts** 是独立的网络服务模块
3. **各Provider模块** 依赖VSCode API和extension.ts提供的数据
4. **client_manager_provider.ts** 通过extension.ts间接依赖websocket_service.ts

### 模块间通信

1. **RPC消息流**：WebSocket → extension.ts → 相应Provider
2. **状态更新流**：Provider → extension.ts → WebSocket（可选）
3. **UI事件流**：VSCode UI → Provider → extension.ts → WebSocket（可选）

## 设计原则

1. **单一职责**：每个模块只负责一个明确的功能域
2. **松耦合**：模块间通过接口和事件通信，减少直接依赖
3. **可测试性**：模块设计支持单元测试和集成测试
4. **可扩展性**：新功能可以通过添加新Provider轻松扩展
5. **错误隔离**：单个模块的异常不会影响整个扩展的稳定性