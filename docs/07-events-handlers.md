# 事件处理机制

本文档详细说明 Eggitor VSCode 扩展的事件处理架构、事件类型、处理器实现以及事件流转机制。

## 目录

- [事件系统概述](#事件系统概述)
- [事件类型分类](#事件类型分类)
- [事件处理器架构](#事件处理器架构)
- [WebSocket事件](#websocket事件)
- [VSCode扩展事件](#vscode扩展事件)
- [文件系统事件](#文件系统事件)
- [自定义事件](#自定义事件)
- [事件中间件](#事件中间件)
- [错误处理和恢复](#错误处理和恢复)

## 事件系统概述

Eggitor 扩展采用基于事件的异步架构，通过统一的事件系统来处理各种类型的消息和状态变化。事件系统确保了组件之间的松散耦合，并提供了良好的可扩展性和可维护性。

### 核心设计原则

1. **异步处理**: 所有事件都异步处理，避免阻塞主线程
2. **类型安全**: 使用 TypeScript 泛型确保事件类型安全
3. **松散耦合**: 事件发送者和接收者之间无直接依赖
4. **可观测性**: 所有事件都有详细的日志和监控
5. **容错性**: 单个事件处理失败不影响其他事件处理

### 事件系统架构

```mermaid
graph TB
    A[事件源] --> B[事件总线]
    B --> C[事件路由器]
    C --> D[事件处理器1]
    C --> E[事件处理器2]
    C --> F[事件处理器N]
    D --> G[副作用处理]
    E --> H[状态更新]
    F --> I[通知发送]
```

## 事件类型分类

### 系统级事件

#### ExtensionEvent

扩展生命周期相关事件：

```typescript
interface ExtensionEvent {
    type: 'extension.activate' | 'extension.deactivate' | 'extension.error';
    timestamp: number;
    data: {
        extensionId: string;
        version: string;
        reason?: string;
        error?: Error;
    };
}
```

**事件类型**:
- `extension.activate`: 扩展激活
- `extension.deactivate`: 扩展停用
- `extension.error`: 扩展错误

**处理器**: `ExtensionLifecycleHandler`

#### ConfigurationEvent

配置变化事件：

```typescript
interface ConfigurationEvent {
    type: 'config.changed' | 'config.reset' | 'config.validated';
    timestamp: number;
    data: {
        section: string;
        key: string;
        oldValue: any;
        newValue: any;
        source: 'user' | 'workspace' | 'default';
    };
}
```

### 连接相关事件

#### WebSocketEvent

WebSocket连接和通信事件：

```typescript
interface WebSocketEvent {
    type: 'ws.server.started' | 'ws.server.stopped' | 'ws.client.connected' 
        | 'ws.client.disconnected' | 'ws.message.received' | 'ws.message.sent'
        | 'ws.error' | 'ws.ping' | 'ws.pong';
    timestamp: number;
    data: {
        serverPort?: number;
        clientId?: string;
        clientInfo?: ClientInfo;
        message?: any;
        error?: Error;
        latency?: number;
    };
}
```

**主要事件类型**:

1. **服务器事件**:
   - `ws.server.started`: WebSocket服务器启动
   - `ws.server.stopped`: WebSocket服务器停止
   - `ws.server.error`: 服务器错误

2. **客户端事件**:
   - `ws.client.connected`: 客户端连接
   - `ws.client.disconnected`: 客户端断开连接
   - `ws.client.authenticated`: 客户端认证完成

3. **消息事件**:
   - `ws.message.received`: 接收到消息
   - `ws.message.sent`: 发送消息
   - `ws.message.failed`: 消息发送失败

**处理器**: `WebSocketEventHandler`

```typescript
class WebSocketEventHandler implements EventHandler<WebSocketEvent> {
    async handle(event: WebSocketEvent): Promise<void> {
        switch (event.type) {
            case 'ws.client.connected':
                await this.handleClientConnected(event.data.clientId!, event.data.clientInfo!);
                break;
            case 'ws.client.disconnected':
                await this.handleClientDisconnected(event.data.clientId!);
                break;
            case 'ws.message.received':
                await this.handleMessageReceived(event.data.clientId!, event.data.message);
                break;
            default:
                this.logger.warn(`未处理的WebSocket事件类型: ${event.type}`);
        }
    }

    private async handleClientConnected(clientId: string, clientInfo: ClientInfo): Promise<void> {
        // 更新客户端列表
        this.clientManager.addClient(clientId, clientInfo);
        
        // 更新状态栏
        this.statusBar.updateClientCount(this.clientManager.getClientCount());
        
        // 通知其他组件
        this.eventBus.emit('client.registered', { clientId, clientInfo });
        
        // 发送欢迎消息
        await this.sendWelcomeMessage(clientId);
    }

    private async handleMessageReceived(clientId: string, message: any): Promise<void> {
        try {
            // 验证消息格式
            const validatedMessage = this.messageValidator.validate(message);
            
            // 路由到相应的RPC处理器
            await this.rpcRouter.route(clientId, validatedMessage);
            
            // 记录消息
            this.messageLogger.log('received', clientId, validatedMessage);
            
        } catch (error) {
            this.logger.error(`处理客户端消息失败: ${error.message}`, { clientId, message });
            await this.sendErrorResponse(clientId, error);
        }
    }
}
```

### 数据同步事件

#### DataSyncEvent

数据同步相关事件：

```typescript
interface DataSyncEvent {
    type: 'data.sync.start' | 'data.sync.complete' | 'data.sync.failed'
        | 'data.game.updated' | 'data.hierarchy.changed' | 'data.property.changed';
    timestamp: number;
    data: {
        clientId: string;
        syncId?: string;
        dataType: 'gameobject' | 'component' | 'property' | 'hierarchy';
        payload: any;
        error?: Error;
        metadata?: {
            deltaSize: number;
            totalObjects: number;
            syncDuration: number;
        };
    };
}
```

**处理器实现**:

```typescript
class DataSyncEventHandler implements EventHandler<DataSyncEvent> {
    async handle(event: DataSyncEvent): Promise<void> {
        switch (event.type) {
            case 'data.game.updated':
                await this.updateGameDataProvider(event.data);
                break;
            case 'data.hierarchy.changed':
                await this.refreshHierarchyView(event.data);
                break;
            case 'data.property.changed':
                await this.updatePropertyInspector(event.data);
                break;
        }
    }

    private async updateGameDataProvider(data: any): Promise<void> {
        const { clientId, payload } = data;
        
        // 更新数据提供者
        await this.gameDataProvider.updateData(clientId, payload);
        
        // 刷新树视图
        this.gameDataProvider.refresh();
        
        // 发出数据更新事件
        this.eventBus.emit('ui.treeview.refresh', { view: 'gameData', clientId });
        
        // 更新统计信息
        this.updateSyncStatistics(clientId, payload);
    }
}
```

### 日志事件

#### LogEvent

日志消息事件：

```typescript
interface LogEvent {
    type: 'log.message.received' | 'log.level.changed' | 'log.filter.applied' | 'log.exported';
    timestamp: number;
    data: {
        clientId: string;
        logEntry: {
            level: 'debug' | 'info' | 'warn' | 'error' | 'fatal';
            message: string;
            timestamp: string;
            category?: string;
            stackTrace?: string;
            metadata?: Record<string, any>;
        };
        filterCriteria?: LogFilter;
        exportFormat?: 'json' | 'txt' | 'csv';
    };
}
```

## 事件处理器架构

### 基础事件处理器接口

```typescript
interface EventHandler<T extends BaseEvent> {
    handle(event: T): Promise<void>;
    canHandle(eventType: string): boolean;
    priority?: number;
}

interface BaseEvent {
    type: string;
    timestamp: number;
    data: any;
}
```

### 事件总线实现

```typescript
class EventBus {
    private handlers: Map<string, EventHandler<any>[]> = new Map();
    private middleware: EventMiddleware[] = [];
    private logger: Logger;

    constructor(logger: Logger) {
        this.logger = logger;
    }

    // 注册事件处理器
    register<T extends BaseEvent>(
        eventType: string,
        handler: EventHandler<T>,
        priority: number = 0
    ): void {
        if (!this.handlers.has(eventType)) {
            this.handlers.set(eventType, []);
        }

        const handlers = this.handlers.get(eventType)!;
        handlers.push({ ...handler, priority });
        
        // 按优先级排序
        handlers.sort((a, b) => (b.priority || 0) - (a.priority || 0));
    }

    // 发送事件
    async emit<T extends BaseEvent>(eventType: string, data: T['data']): Promise<void> {
        const event: T = {
            type: eventType,
            timestamp: Date.now(),
            data
        } as T;

        // 应用中间件
        let processedEvent = event;
        for (const middleware of this.middleware) {
            processedEvent = await middleware.process(processedEvent);
        }

        // 获取处理器
        const handlers = this.handlers.get(eventType) || [];
        
        if (handlers.length === 0) {
            this.logger.warn(`没有找到事件类型 ${eventType} 的处理器`);
            return;
        }

        // 并发执行所有处理器
        const promises = handlers.map(async handler => {
            try {
                await handler.handle(processedEvent);
                this.logger.debug(`事件处理完成: ${eventType}`, { handlerName: handler.constructor.name });
            } catch (error) {
                this.logger.error(`事件处理失败: ${eventType}`, { 
                    error: error.message,
                    handlerName: handler.constructor.name,
                    eventData: processedEvent.data
                });
                
                // 发送错误事件
                this.emit('event.handler.error', {
                    originalEvent: processedEvent,
                    handlerName: handler.constructor.name,
                    error: error.message
                });
            }
        });

        await Promise.allSettled(promises);
    }

    // 添加中间件
    use(middleware: EventMiddleware): void {
        this.middleware.push(middleware);
    }

    // 移除处理器
    unregister(eventType: string, handler: EventHandler<any>): void {
        const handlers = this.handlers.get(eventType);
        if (handlers) {
            const index = handlers.indexOf(handler);
            if (index > -1) {
                handlers.splice(index, 1);
            }
        }
    }
}
```

### 事件路由器

```typescript
class EventRouter {
    private routes: Map<string, EventHandler<any>[]> = new Map();
    
    // 注册路由
    route<T extends BaseEvent>(
        pattern: string | RegExp,
        handler: EventHandler<T>
    ): void {
        const patternKey = pattern.toString();
        if (!this.routes.has(patternKey)) {
            this.routes.set(patternKey, []);
        }
        this.routes.get(patternKey)!.push(handler);
    }

    // 路由事件
    async routeEvent(event: BaseEvent): Promise<void> {
        const matchingHandlers: EventHandler<any>[] = [];

        for (const [pattern, handlers] of this.routes) {
            if (this.matchesPattern(event.type, pattern)) {
                matchingHandlers.push(...handlers);
            }
        }

        // 执行匹配的处理器
        await Promise.all(
            matchingHandlers.map(handler => handler.handle(event))
        );
    }

    private matchesPattern(eventType: string, pattern: string): boolean {
        if (pattern.startsWith('/') && pattern.endsWith('/')) {
            // 正则表达式模式
            const regex = new RegExp(pattern.slice(1, -1));
            return regex.test(eventType);
        } else {
            // 简单字符串匹配或通配符
            return eventType.match(new RegExp(pattern.replace('*', '.*'))) !== null;
        }
    }
}
```

## WebSocket事件

### 连接生命周期事件

```typescript
// 客户端连接事件
eventBus.emit('ws.client.connected', {
    clientId: 'unity-client-123',
    clientInfo: {
        platform: 'Unity',
        version: '2022.3.7f1',
        projectName: 'MyGame',
        userAgent: 'Unity/2022.3.7f1 (Windows)',
        capabilities: ['rpc', 'sync', 'logging']
    }
});

// 客户端断开连接事件
eventBus.emit('ws.client.disconnected', {
    clientId: 'unity-client-123',
    reason: 'normal_closure',
    lastActivity: Date.now() - 30000
});
```

### 消息处理事件

```typescript
// RPC调用事件
eventBus.emit('rpc.method.called', {
    clientId: 'unity-client-123',
    method: 'onMessageFromGame',
    params: {
        type: 'info',
        message: 'Player spawned successfully',
        timestamp: '2024-01-15T10:30:45.123Z'
    },
    requestId: 'req-12345'
});

// RPC响应事件
eventBus.emit('rpc.response.sent', {
    clientId: 'unity-client-123',
    requestId: 'req-12345',
    result: { success: true },
    executionTime: 25
});
```

## VSCode扩展事件

### 视图事件

```typescript
// 树视图刷新事件
eventBus.emit('ui.treeview.refresh', {
    view: 'gameData',
    clientId: 'unity-client-123',
    reason: 'data_updated'
});

// WebView消息事件
eventBus.emit('ui.webview.message', {
    webviewId: 'eggitorConsole',
    message: {
        command: 'clearLogs',
        data: null
    }
});
```

### 命令执行事件

```typescript
// 命令执行前事件
eventBus.emit('command.before.execute', {
    commandId: 'eggitor.connection.restart',
    args: [],
    source: 'palette'
});

// 命令执行后事件
eventBus.emit('command.after.execute', {
    commandId: 'eggitor.connection.restart',
    success: true,
    duration: 1500,
    result: 'WebSocket服务器重启完成'
});
```

## 文件系统事件

### 文件变化监听

```typescript
class FileSystemEventHandler implements EventHandler<FileSystemEvent> {
    private watcher: vscode.FileSystemWatcher;

    constructor() {
        // 监听工作空间文件变化
        this.watcher = vscode.workspace.createFileSystemWatcher('**/*.{cs,js,ts,unity}');
        
        this.watcher.onDidCreate(this.handleFileCreated.bind(this));
        this.watcher.onDidChange(this.handleFileChanged.bind(this));
        this.watcher.onDidDelete(this.handleFileDeleted.bind(this));
    }

    private async handleFileCreated(uri: vscode.Uri): Promise<void> {
        eventBus.emit('file.created', {
            path: uri.fsPath,
            extension: path.extname(uri.fsPath),
            size: (await vscode.workspace.fs.stat(uri)).size
        });
    }

    private async handleFileChanged(uri: vscode.Uri): Promise<void> {
        // 检查是否是配置文件
        if (uri.fsPath.includes('eggitor.config')) {
            eventBus.emit('config.file.changed', {
                path: uri.fsPath,
                timestamp: Date.now()
            });
        }

        eventBus.emit('file.changed', {
            path: uri.fsPath,
            timestamp: Date.now()
        });
    }

    async handle(event: FileSystemEvent): Promise<void> {
        switch (event.type) {
            case 'file.created':
                await this.processNewFile(event.data);
                break;
            case 'config.file.changed':
                await this.reloadConfiguration(event.data);
                break;
        }
    }
}
```

## 自定义事件

### 游戏状态事件

```typescript
interface GameStateEvent extends BaseEvent {
    type: 'game.state.changed' | 'game.scene.loaded' | 'game.player.spawned';
    data: {
        clientId: string;
        gameState: {
            scene: string;
            playerCount: number;
            gameTime: number;
            isPaused: boolean;
        };
        previousState?: any;
    };
}

class GameStateEventHandler implements EventHandler<GameStateEvent> {
    async handle(event: GameStateEvent): Promise<void> {
        switch (event.type) {
            case 'game.scene.loaded':
                await this.handleSceneLoaded(event.data);
                break;
            case 'game.player.spawned':
                await this.updatePlayerCount(event.data);
                break;
        }
    }

    private async handleSceneLoaded(data: any): Promise<void> {
        const { clientId, gameState } = data;
        
        // 更新场景信息显示
        this.sceneInfoProvider.updateScene(clientId, gameState.scene);
        
        // 清空之前场景的游戏对象
        this.gameDataProvider.clearScene(clientId);
        
        // 请求新场景的游戏对象数据
        await this.requestSceneData(clientId);
    }
}
```

### 性能监控事件

```typescript
interface PerformanceEvent extends BaseEvent {
    type: 'perf.memory.usage' | 'perf.cpu.usage' | 'perf.network.latency';
    data: {
        clientId: string;
        metrics: {
            memoryUsage?: number;
            cpuUsage?: number;
            networkLatency?: number;
            frameRate?: number;
            gcCollections?: number;
        };
        threshold?: number;
        alertLevel?: 'info' | 'warning' | 'critical';
    };
}

class PerformanceMonitorHandler implements EventHandler<PerformanceEvent> {
    async handle(event: PerformanceEvent): Promise<void> {
        const { metrics, alertLevel } = event.data;
        
        // 更新性能面板
        this.perfDashboard.updateMetrics(event.data.clientId, metrics);
        
        // 检查是否超过阈值
        if (alertLevel === 'critical') {
            vscode.window.showWarningMessage(
                `性能警告: ${this.formatMetricsAlert(metrics)}`
            );
        }
        
        // 记录性能数据
        this.perfLogger.log(event.data);
    }
}
```

## 事件中间件

### 日志中间件

```typescript
class LoggingMiddleware implements EventMiddleware {
    private logger: Logger;

    constructor(logger: Logger) {
        this.logger = logger;
    }

    async process<T extends BaseEvent>(event: T): Promise<T> {
        // 记录事件
        this.logger.debug(`事件发送: ${event.type}`, {
            timestamp: event.timestamp,
            dataKeys: Object.keys(event.data || {})
        });

        return event;
    }
}
```

### 验证中间件

```typescript
class ValidationMiddleware implements EventMiddleware {
    async process<T extends BaseEvent>(event: T): Promise<T> {
        // 验证事件结构
        if (!event.type || typeof event.type !== 'string') {
            throw new Error('事件类型无效');
        }

        if (!event.timestamp || typeof event.timestamp !== 'number') {
            throw new Error('事件时间戳无效');
        }

        // 验证特定事件类型的数据
        await this.validateEventData(event);

        return event;
    }

    private async validateEventData(event: BaseEvent): Promise<void> {
        switch (event.type.split('.')[0]) {
            case 'ws':
                await this.validateWebSocketEvent(event);
                break;
            case 'data':
                await this.validateDataEvent(event);
                break;
            case 'rpc':
                await this.validateRpcEvent(event);
                break;
        }
    }
}
```

### 限流中间件

```typescript
class RateLimitingMiddleware implements EventMiddleware {
    private counters: Map<string, { count: number; resetTime: number }> = new Map();
    private limits: Map<string, number> = new Map([
        ['ws.message.received', 1000], // 每分钟最多1000条消息
        ['data.property.changed', 500], // 每分钟最多500次属性变更
        ['log.message.received', 2000]  // 每分钟最多2000条日志
    ]);

    async process<T extends BaseEvent>(event: T): Promise<T> {
        const limit = this.limits.get(event.type);
        if (!limit) {
            return event; // 没有限制的事件类型
        }

        const now = Date.now();
        const key = event.type;
        const counter = this.counters.get(key) || { count: 0, resetTime: now + 60000 };

        // 重置计数器
        if (now > counter.resetTime) {
            counter.count = 0;
            counter.resetTime = now + 60000;
        }

        // 检查限流
        if (counter.count >= limit) {
            throw new Error(`事件类型 ${event.type} 超过速率限制`);
        }

        counter.count++;
        this.counters.set(key, counter);

        return event;
    }
}
```

## 错误处理和恢复

### 错误事件

```typescript
interface ErrorEvent extends BaseEvent {
    type: 'error.handler.failed' | 'error.validation.failed' | 'error.connection.lost';
    data: {
        originalEvent?: BaseEvent;
        error: {
            message: string;
            stack?: string;
            code?: string;
        };
        recovery?: {
            strategy: 'retry' | 'fallback' | 'ignore';
            attempts?: number;
            maxAttempts?: number;
        };
    };
}
```

### 错误恢复处理器

```typescript
class ErrorRecoveryHandler implements EventHandler<ErrorEvent> {
    async handle(event: ErrorEvent): Promise<void> {
        const { originalEvent, error, recovery } = event.data;
        
        this.logger.error(`事件处理错误: ${error.message}`, {
            originalEvent: originalEvent?.type,
            stack: error.stack
        });

        if (recovery) {
            await this.executeRecoveryStrategy(recovery, originalEvent);
        }
    }

    private async executeRecoveryStrategy(
        recovery: any,
        originalEvent?: BaseEvent
    ): Promise<void> {
        switch (recovery.strategy) {
            case 'retry':
                if ((recovery.attempts || 0) < (recovery.maxAttempts || 3)) {
                    await this.retryEvent(originalEvent!, recovery.attempts + 1);
                }
                break;
            case 'fallback':
                await this.executeFallbackHandler(originalEvent!);
                break;
            case 'ignore':
                this.logger.warn('错误被忽略，继续处理其他事件');
                break;
        }
    }
}
```

### 断路器模式

```typescript
class CircuitBreakerMiddleware implements EventMiddleware {
    private failures: Map<string, { count: number; lastFailure: number }> = new Map();
    private states: Map<string, 'closed' | 'open' | 'half-open'> = new Map();

    async process<T extends BaseEvent>(event: T): Promise<T> {
        const eventType = event.type;
        const state = this.states.get(eventType) || 'closed';
        const failure = this.failures.get(eventType) || { count: 0, lastFailure: 0 };

        switch (state) {
            case 'open':
                if (Date.now() - failure.lastFailure > 60000) { // 1分钟后尝试半开
                    this.states.set(eventType, 'half-open');
                } else {
                    throw new Error(`断路器开启: ${eventType}`);
                }
                break;
            case 'half-open':
                // 允许一定数量的请求通过
                break;
        }

        return event;
    }

    recordSuccess(eventType: string): void {
        this.failures.delete(eventType);
        this.states.set(eventType, 'closed');
    }

    recordFailure(eventType: string): void {
        const failure = this.failures.get(eventType) || { count: 0, lastFailure: 0 };
        failure.count++;
        failure.lastFailure = Date.now();
        this.failures.set(eventType, failure);

        if (failure.count >= 5) { // 5次失败后开启断路器
            this.states.set(eventType, 'open');
        }
    }
}
```

本文档详细描述了 Eggitor 扩展的事件处理机制，包括事件类型、处理器实现、中间件系统和错误恢复策略。这套事件系统为扩展提供了强大的异步处理能力和良好的可扩展性。