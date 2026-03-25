# 数据流和消息传递

本文档描述 Eggitor VSCode 扩展中的数据流向和消息传递机制，包括WebSocket通信流程、RPC消息路由、以及各模块间的数据交换。

## 目录

- [系统数据流概览](#系统数据流概览)
- [WebSocket连接流程](#websocket连接流程)
- [RPC消息处理流程](#rpc消息处理流程)
- [文件同步数据流](#文件同步数据流)
- [日志消息传递流程](#日志消息传递流程)
- [游戏数据同步流程](#游戏数据同步流程)
- [UI交互数据流](#ui交互数据流)
- [错误处理和异常流程](#错误处理和异常流程)

## 系统数据流概览

```mermaid
graph TD
    A[游戏编辑器/测试客户端] -->|WebSocket| B[websocket_service.ts]
    B -->|RPC消息| C[extension.ts RPC路由器]
    C -->|日志消息| D[console_provider.ts]
    C -->|游戏数据| E[game_data_provider.ts]
    C -->|文件内容| F[文件系统]
    C -->|客户端信息| G[client_manager_provider.ts]
    
    D -->|更新UI| H[VSCode WebView]
    E -->|更新UI| I[VSCode TreeView]
    G -->|更新UI| J[VSCode状态栏]
    
    K[用户操作] -->|命令| C
    C -->|响应| B
    B -->|响应消息| A
```

### 数据流特点

1. **单向消息流**：大部分数据从客户端流向VSCode扩展
2. **异步处理**：所有网络通信和UI更新都是异步的
3. **事件驱动**：基于WebSocket事件和RPC调用驱动数据流转
4. **状态同步**：扩展状态与多个客户端保持实时同步

## WebSocket连接流程

### 连接建立序列

```mermaid
sequenceDiagram
    participant Client as 游戏编辑器
    participant WS as WebSocketService
    participant Ext as Extension
    participant UI as VSCode UI
    
    Client->>WS: WebSocket连接请求
    WS->>WS: 生成客户端ID
    WS->>Ext: 触发客户端连接事件
    Ext->>UI: 更新客户端列表
    WS-->>Client: 连接建立确认
    
    Note over Client,WS: 连接保活
    loop 心跳检测
        Client->>WS: ping消息
        WS-->>Client: pong响应
    end
    
    Client->>WS: 客户端信息注册
    Note right of Client: 包含平台、版本等信息
    WS->>Ext: 更新客户端信息
    Ext->>UI: 刷新状态显示
```

### 连接管理数据结构

```typescript
interface ConnectionEstablishment {
    // 连接阶段
    phase: 'connecting' | 'handshake' | 'authenticated' | 'active' | 'disconnecting';
    
    // 客户端信息
    clientInfo: {
        id: string;
        platform: string;
        version: string;
        connectTime: Date;
        lastActivity: Date;
    };
    
    // 连接状态
    connectionState: {
        isAlive: boolean;
        messageCount: number;
        errorCount: number;
    };
}
```

## RPC消息处理流程

### JSON-RPC 2.0 消息格式

```json
{
    "jsonrpc": "2.0",
    "id": "request-id-123",
    "method": "onMessageFromGame",
    "params": {
        "type": "info",
        "message": "游戏启动成功",
        "timestamp": "2024-01-01T10:00:00.000Z"
    }
}
```

### 消息处理流水线

```mermaid
graph LR
    A[原始WebSocket消息] --> B[JSON解析]
    B --> C[RPC格式验证]
    C --> D[方法路由]
    D --> E[参数验证]
    E --> F[业务处理]
    F --> G[响应生成]
    G --> H[JSON序列化]
    H --> I[WebSocket发送]
```

### RPC方法映射表

| RPC方法 | 处理函数 | 参数 | 数据流向 |
|---------|----------|------|----------|
| `onMessageFromGame` | `onMessageFromGame()` | `type`, `message` | Client → Console |
| `onSyncDataFromGame` | `onSyncDataFromGame()` | `data` | Client → GameData |
| `onSyncEditorUtils` | `onSyncEditorUtils()` | `utils` | Client → Cache |
| `on_sync_file` | `onSyncFile()` | `file_path`, `content` | Client → FileSystem |

### 消息路由实现

```typescript
class RPCMessageRouter {
    private handlers: Map<string, RPCHandler> = new Map();
    
    route(message: RPCMessage): void {
        const handler = this.handlers.get(message.method);
        if (handler) {
            handler.process(message.clientId, message.params);
        } else {
            this.handleUnknownMethod(message);
        }
    }
}
```

## 文件同步数据流

### 文件同步序列图

```mermaid
sequenceDiagram
    participant Game as 游戏编辑器
    participant WS as WebSocketService
    participant Ext as Extension
    participant FS as 文件系统
    participant Watch as FileSystemWatcher
    
    Game->>WS: on_sync_file RPC
    Note right of Game: 包含文件路径和内容
    WS->>Ext: 路由到文件同步处理器
    Ext->>FS: 写入文件内容
    FS-->>Watch: 文件变更事件
    Watch->>Ext: 通知文件已更新
    Ext->>WS: 同步完成响应
    WS-->>Game: 返回操作结果
```

### 文件同步数据结构

```typescript
interface FileSyncMessage {
    method: 'on_sync_file';
    params: {
        file_path: string;           // 相对路径
        content: string;             // 文件内容
        encoding?: 'utf8' | 'binary'; // 编码格式
        force?: boolean;             // 是否强制覆盖
    };
}

interface FileSyncResult {
    success: boolean;
    message: string;
    timestamp: Date;
    fileSize: number;
}
```

### 文件监听机制

```typescript
// FileSystemWatcher配置
const watcher = vscode.workspace.createFileSystemWatcher(
    '**/*', // 监听所有文件
    false,  // 不忽略创建
    false,  // 不忽略修改
    false   // 不忽略删除
);

// 事件处理
watcher.onDidCreate((uri) => handleFileCreate(uri));
watcher.onDidChange((uri) => handleFileChange(uri));
watcher.onDidDelete((uri) => handleFileDelete(uri));
```

## 日志消息传递流程

### 日志处理流水线

```mermaid
graph TD
    A[客户端日志] -->|RPC| B[消息接收]
    B --> C[日志级别过滤]
    C --> D[格式化处理]
    D --> E[时间戳添加]
    E --> F[平台标识]
    F --> G[存储到缓存]
    G --> H[更新Console UI]
    G --> I[输出到VSCode通道]
```

### 日志数据结构

```typescript
interface LogMessage {
    // 基础信息
    clientId: string;
    timestamp: Date;
    level: 'debug' | 'info' | 'warn' | 'error';
    message: string;
    
    // 扩展信息
    platform?: string;
    category?: string;
    stackTrace?: string;
    context?: Record<string, any>;
}

interface LogFilter {
    levels: Set<string>;
    startTime?: Date;
    endTime?: Date;
    clientIds?: Set<string>;
    searchText?: string;
}
```

### 日志批处理机制

```typescript
class LogBatchProcessor {
    private buffer: LogMessage[] = [];
    private flushTimer?: NodeJS.Timeout;
    
    addLog(log: LogMessage): void {
        this.buffer.push(log);
        
        // 达到批次大小或时间间隔，触发处理
        if (this.buffer.length >= BATCH_SIZE || !this.flushTimer) {
            this.scheduleFlush();
        }
    }
    
    private scheduleFlush(): void {
        if (this.flushTimer) clearTimeout(this.flushTimer);
        this.flushTimer = setTimeout(() => this.flush(), FLUSH_DELAY);
    }
}
```

## 游戏数据同步流程

### 数据同步架构

```mermaid
sequenceDiagram
    participant Game as 游戏编辑器
    participant WS as WebSocketService
    participant Ext as Extension
    participant Tree as TreeDataProvider
    participant UI as VSCode TreeView
    
    Game->>WS: onSyncDataFromGame
    Note right of Game: 包含游戏对象层次结构
    WS->>Ext: 数据同步事件
    Ext->>Ext: 数据验证和转换
    Ext->>Tree: 更新数据模型
    Tree->>Tree: 重建树结构
    Tree->>UI: 触发refresh事件
    UI->>Tree: getChildren调用
    Tree-->>UI: 返回节点列表
    UI->>UI: 渲染更新的树视图
```

### 游戏数据结构

```typescript
interface GameDataNode {
    id: string;
    name: string;
    type: 'scene' | 'gameobject' | 'component' | 'property';
    value?: any;
    children?: GameDataNode[];
    
    // UI显示属性
    label?: string;
    description?: string;
    iconPath?: string;
    contextValue?: string;
}

interface GameDataSyncPayload {
    timestamp: Date;
    sceneId: string;
    rootNodes: GameDataNode[];
    metadata: {
        totalObjects: number;
        syncVersion: string;
        platform: string;
    };
}
```

### 树视图更新机制

```typescript
class GameDataProvider implements vscode.TreeDataProvider<GameDataNode> {
    private _onDidChangeTreeData = new vscode.EventEmitter<GameDataNode | undefined>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;
    
    updateData(newData: GameDataSyncPayload): void {
        // 增量更新优化
        const changes = this.compareData(this.currentData, newData);
        this.currentData = newData;
        
        // 只刷新变更的节点
        if (changes.length > 0) {
            this._onDidChangeTreeData.fire(undefined);
        }
    }
}
```

## UI交互数据流

### 用户命令处理流程

```mermaid
sequenceDiagram
    participant User as 用户
    participant UI as VSCode UI
    participant Ext as Extension
    participant WS as WebSocketService
    participant Game as 游戏编辑器
    
    User->>UI: 点击命令/按钮
    UI->>Ext: 调用注册的命令处理器
    Ext->>Ext: 验证操作权限
    Ext->>WS: 生成RPC调用
    WS->>Game: 发送WebSocket消息
    Game-->>WS: 返回执行结果
    WS->>Ext: 响应回调
    Ext->>UI: 更新界面状态
    UI->>User: 显示操作结果
```

### 状态栏更新流程

```typescript
class StatusBarManager {
    private statusItem: vscode.StatusBarItem;
    
    updateConnectionStatus(clientCount: number): void {
        this.statusItem.text = `$(broadcast) ${clientCount} 客户端已连接`;
        this.statusItem.color = clientCount > 0 ? undefined : 'yellow';
        this.statusItem.tooltip = `Eggitor: ${clientCount} 个活跃连接`;
    }
    
    updateSyncStatus(isSync: boolean): void {
        this.statusItem.text += isSync ? ' $(sync)' : ' $(sync~spin)';
    }
}
```

## 错误处理和异常流程

### 错误传播路径

```mermaid
graph TD
    A[异常发生] --> B{异常类型}
    B -->|网络错误| C[WebSocket错误处理]
    B -->|RPC错误| D[RPC错误响应]
    B -->|文件错误| E[文件操作错误]
    B -->|UI错误| F[界面错误恢复]
    
    C --> G[连接重试机制]
    D --> H[错误消息返回]
    E --> I[用户提示]
    F --> J[界面重置]
    
    G --> K[记录错误日志]
    H --> K
    I --> K
    J --> K
```

### 错误处理数据结构

```typescript
interface ErrorInfo {
    code: string;
    message: string;
    timestamp: Date;
    source: 'websocket' | 'rpc' | 'filesystem' | 'ui';
    details?: Record<string, any>;
    stackTrace?: string;
}

interface ErrorResponse {
    jsonrpc: '2.0';
    id: string | number;
    error: {
        code: number;
        message: string;
        data?: any;
    };
}
```

### 重试和恢复机制

```typescript
class RetryManager {
    async executeWithRetry<T>(
        operation: () => Promise<T>,
        maxRetries: number = 3,
        delay: number = 1000
    ): Promise<T> {
        let lastError: Error;
        
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                return await operation();
            } catch (error) {
                lastError = error as Error;
                
                if (attempt < maxRetries) {
                    await this.delay(delay * attempt); // 指数退避
                } else {
                    throw lastError;
                }
            }
        }
        
        throw lastError!;
    }
}
```

### 数据流监控

```typescript
interface DataFlowMetrics {
    messagesReceived: number;
    messagesSent: number;
    bytesReceived: number;
    bytesSent: number;
    errorsCount: number;
    avgProcessingTime: number;
    lastActivityTime: Date;
}

class DataFlowMonitor {
    private metrics: DataFlowMetrics;
    
    recordMessage(direction: 'in' | 'out', size: number, processingTime?: number): void {
        if (direction === 'in') {
            this.metrics.messagesReceived++;
            this.metrics.bytesReceived += size;
        } else {
            this.metrics.messagesSent++;
            this.metrics.bytesSent += size;
        }
        
        if (processingTime) {
            this.updateAvgProcessingTime(processingTime);
        }
        
        this.metrics.lastActivityTime = new Date();
    }
}
```

## 性能优化策略

### 消息压缩

```typescript
// 对大型消息进行压缩
interface CompressedMessage {
    compressed: true;
    algorithm: 'gzip' | 'deflate';
    originalSize: number;
    data: string; // Base64编码的压缩数据
}
```

### 批量处理

```typescript
// 批量处理日志消息以提高性能
interface BatchMessage {
    type: 'batch';
    items: RPCMessage[];
    batchId: string;
    timestamp: Date;
}
```

### 内存管理

```typescript
// 限制内存中保存的日志数量
class LogBuffer {
    private maxSize: number = 10000;
    private logs: LogMessage[] = [];
    
    addLog(log: LogMessage): void {
        this.logs.push(log);
        
        // 超过限制时清理旧日志
        if (this.logs.length > this.maxSize) {
            this.logs.splice(0, this.logs.length - this.maxSize);
        }
    }
}
```

本文档描述了系统中所有主要的数据流动路径和消息传递机制。理解这些流程对于系统维护、调试和扩展功能都至关重要。