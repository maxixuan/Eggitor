# 配置参数和环境变量

本文档详细说明 Eggitor VSCode 扩展的所有配置选项、环境变量、设置管理以及配置最佳实践。

## 目录

- [配置系统概述](#配置系统概述)
- [VSCode设置配置](#vscode设置配置)
- [环境变量](#环境变量)
- [配置文件](#配置文件)
- [动态配置](#动态配置)
- [配置验证](#配置验证)
- [配置迁移](#配置迁移)
- [最佳实践](#最佳实践)

## 配置系统概述

Eggitor 扩展采用分层配置系统，优先级从高到低：

1. **命令行参数** (测试模式)
2. **环境变量**
3. **工作空间设置** (`.vscode/settings.json`)
4. **用户设置** (`settings.json`)
5. **默认配置** (内置默认值)

### 配置加载流程

```mermaid
graph TD
    A[扩展激活] --> B[加载默认配置]
    B --> C[读取用户设置]
    C --> D[读取工作空间设置]
    D --> E[读取环境变量]
    E --> F[应用命令行参数]
    F --> G[验证配置]
    G --> H[初始化服务]
    H --> I{配置监听}
    I --> J[配置变更]
    J --> K[重新验证]
    K --> L[热更新服务]
    L --> I
```

## VSCode设置配置

### 连接配置

#### eggitor.websocket.port

**描述**: WebSocket服务器监听端口

**类型**: `number`

**默认值**: `3021`

**范围**: `1024-65535`

**示例**:
```json
{
    "eggitor.websocket.port": 8080
}
```

#### eggitor.websocket.host

**描述**: WebSocket服务器绑定的主机地址

**类型**: `string`

**默认值**: `"localhost"`

**可选值**: `localhost`, `0.0.0.0`, 或具体IP地址

**示例**:
```json
{
    "eggitor.websocket.host": "0.0.0.0"
}
```

#### eggitor.websocket.autoStart

**描述**: 扩展激活时自动启动WebSocket服务器

**类型**: `boolean`

**默认值**: `true`

**示例**:
```json
{
    "eggitor.websocket.autoStart": false
}
```

#### eggitor.websocket.ssl.enabled

**描述**: 启用SSL/TLS加密连接

**类型**: `boolean`

**默认值**: `false`

**示例**:
```json
{
    "eggitor.websocket.ssl.enabled": true,
    "eggitor.websocket.ssl.cert": "./certs/server.crt",
    "eggitor.websocket.ssl.key": "./certs/server.key"
}
```

### 日志配置

#### eggitor.console.maxLines

**描述**: 控制台最大保留日志行数

**类型**: `number`

**默认值**: `1000`

**范围**: `100-10000`

**示例**:
```json
{
    "eggitor.console.maxLines": 5000
}
```

#### eggitor.console.defaultLevel

**描述**: 默认显示的日志级别

**类型**: `string`

**默认值**: `"info"`

**可选值**: `debug`, `info`, `warn`, `error`, `fatal`

**示例**:
```json
{
    "eggitor.console.defaultLevel": "debug"
}
```

#### eggitor.console.timestampFormat

**描述**: 日志时间戳显示格式

**类型**: `string`

**默认值**: `"HH:mm:ss.SSS"`

**示例**:
```json
{
    "eggitor.console.timestampFormat": "yyyy-MM-dd HH:mm:ss"
}
```

#### eggitor.console.colorScheme

**描述**: 控制台配色方案

**类型**: `string`

**默认值**: `"auto"`

**可选值**: `auto`, `light`, `dark`, `high-contrast`

**示例**:
```json
{
    "eggitor.console.colorScheme": "dark"
}
```

### 数据同步配置

#### eggitor.sync.autoRefresh

**描述**: 自动刷新游戏数据的间隔(毫秒)

**类型**: `number`

**默认值**: `0` (禁用自动刷新)

**范围**: `0` (禁用) 或 `1000-60000`

**示例**:
```json
{
    "eggitor.sync.autoRefresh": 5000
}
```

#### eggitor.sync.batchSize

**描述**: 数据同步批处理大小

**类型**: `number`

**默认值**: `100`

**范围**: `10-1000`

**示例**:
```json
{
    "eggitor.sync.batchSize": 250
}
```

#### eggitor.sync.compressionEnabled

**描述**: 启用数据压缩传输

**类型**: `boolean`

**默认值**: `true`

**示例**:
```json
{
    "eggitor.sync.compressionEnabled": false
}
```

### 客户端管理配置

#### eggitor.clients.maxConnections

**描述**: 最大同时连接的客户端数量

**类型**: `number`

**默认值**: `10`

**范围**: `1-100`

**示例**:
```json
{
    "eggitor.clients.maxConnections": 20
}
```

#### eggitor.clients.timeoutMs

**描述**: 客户端超时时间(毫秒)

**类型**: `number`

**默认值**: `30000`

**范围**: `5000-300000`

**示例**:
```json
{
    "eggitor.clients.timeoutMs": 60000
}
```

#### eggitor.clients.heartbeatInterval

**描述**: 心跳检测间隔(毫秒)

**类型**: `number`

**默认值**: `10000`

**范围**: `1000-30000`

**示例**:
```json
{
    "eggitor.clients.heartbeatInterval": 15000
}
```

### 安全配置

#### eggitor.security.allowedOrigins

**描述**: 允许的客户端来源列表

**类型**: `string[]`

**默认值**: `["*"]`

**示例**:
```json
{
    "eggitor.security.allowedOrigins": [
        "unity://localhost",
        "http://localhost:*",
        "https://my-game-editor.com"
    ]
}
```

#### eggitor.security.requireAuthentication

**描述**: 是否要求客户端认证

**类型**: `boolean`

**默认值**: `false`

**示例**:
```json
{
    "eggitor.security.requireAuthentication": true,
    "eggitor.security.authToken": "your-secret-token"
}
```

### 性能配置

#### eggitor.performance.messageQueueSize

**描述**: 消息队列最大大小

**类型**: `number`

**默认值**: `1000`

**范围**: `100-10000`

**示例**:
```json
{
    "eggitor.performance.messageQueueSize": 2500
}
```

#### eggitor.performance.enableProfiling

**描述**: 启用性能分析

**类型**: `boolean`

**默认值**: `false`

**示例**:
```json
{
    "eggitor.performance.enableProfiling": true
}
```

### UI配置

#### eggitor.ui.treeView.expandLevel

**描述**: 树视图默认展开级别

**类型**: `number`

**默认值**: `2`

**范围**: `0-5`

**示例**:
```json
{
    "eggitor.ui.treeView.expandLevel": 3
}
```

#### eggitor.ui.statusBar.showClientCount

**描述**: 状态栏显示客户端数量

**类型**: `boolean`

**默认值**: `true`

**示例**:
```json
{
    "eggitor.ui.statusBar.showClientCount": false
}
```

#### eggitor.ui.notifications.level

**描述**: 通知显示级别

**类型**: `string`

**默认值**: `"info"`

**可选值**: `none`, `error`, `warn`, `info`, `debug`

**示例**:
```json
{
    "eggitor.ui.notifications.level": "warn"
}
```

## 环境变量

### 系统环境变量

#### EGGITOR_PORT

**描述**: 覆盖WebSocket服务器端口

**类型**: 数字字符串

**示例**: 
```bash
export EGGITOR_PORT=8080
```

#### EGGITOR_HOST

**描述**: 覆盖WebSocket服务器主机

**类型**: 字符串

**示例**:
```bash
export EGGITOR_HOST=0.0.0.0
```

#### EGGITOR_LOG_LEVEL

**描述**: 设置扩展日志级别

**类型**: 字符串

**可选值**: `debug`, `info`, `warn`, `error`

**示例**:
```bash
export EGGITOR_LOG_LEVEL=debug
```

#### EGGITOR_SSL_CERT

**描述**: SSL证书文件路径

**类型**: 文件路径

**示例**:
```bash
export EGGITOR_SSL_CERT=/path/to/server.crt
export EGGITOR_SSL_KEY=/path/to/server.key
```

#### EGGITOR_AUTH_TOKEN

**描述**: 客户端认证令牌

**类型**: 字符串

**示例**:
```bash
export EGGITOR_AUTH_TOKEN=your-secret-token-here
```

#### EGGITOR_CONFIG_FILE

**描述**: 自定义配置文件路径

**类型**: 文件路径

**示例**:
```bash
export EGGITOR_CONFIG_FILE=/custom/path/eggitor.config.json
```

### 开发环境变量

#### EGGITOR_DEV_MODE

**描述**: 启用开发模式

**类型**: 布尔字符串

**示例**:
```bash
export EGGITOR_DEV_MODE=true
```

#### EGGITOR_DEBUG_WEBSOCKET

**描述**: 启用WebSocket调试日志

**类型**: 布尔字符串

**示例**:
```bash
export EGGITOR_DEBUG_WEBSOCKET=true
```

## 配置文件

### 工作空间配置文件

#### .vscode/eggitor.json

项目特定的Eggitor配置文件：

```json
{
    "version": "1.0",
    "server": {
        "port": 3021,
        "host": "localhost",
        "autoStart": true
    },
    "clients": {
        "maxConnections": 5,
        "allowedPlatforms": ["Unity", "Unreal"],
        "timeout": 30000
    },
    "logging": {
        "level": "info",
        "maxLines": 1000,
        "enableFileLogging": false,
        "logFile": "./logs/eggitor.log"
    },
    "sync": {
        "autoRefresh": 0,
        "batchSize": 100,
        "compression": true
    },
    "security": {
        "authentication": {
            "enabled": false,
            "method": "token",
            "token": "${EGGITOR_AUTH_TOKEN}"
        },
        "ssl": {
            "enabled": false,
            "cert": "${EGGITOR_SSL_CERT}",
            "key": "${EGGITOR_SSL_KEY}"
        }
    }
}
```

### 用户全局配置

#### ~/.vscode/eggitor-global.json

用户全局配置文件：

```json
{
    "defaults": {
        "server": {
            "port": 3021,
            "autoStart": true
        },
        "ui": {
            "theme": "auto",
            "notifications": "info"
        }
    },
    "workspaces": {
        "/path/to/project1": {
            "server": { "port": 3022 }
        },
        "/path/to/project2": {
            "server": { "port": 3023 }
        }
    }
}
```

## 动态配置

### 配置更新API

```typescript
interface ConfigurationAPI {
    // 获取配置值
    get<T>(key: string): T;
    
    // 设置配置值
    set(key: string, value: any, target?: ConfigurationTarget): Promise<void>;
    
    // 监听配置变更
    onDidChange(listener: (event: ConfigurationChangeEvent) => void): Disposable;
    
    // 重置配置
    reset(key: string, target?: ConfigurationTarget): Promise<void>;
    
    // 导出配置
    export(target?: ConfigurationTarget): object;
    
    // 导入配置
    import(config: object, target?: ConfigurationTarget): Promise<void>;
}
```

### 配置变更处理

```typescript
class ConfigurationManager {
    private disposables: vscode.Disposable[] = [];
    
    constructor() {
        // 监听VSCode配置变更
        this.disposables.push(
            vscode.workspace.onDidChangeConfiguration(this.handleConfigurationChange.bind(this))
        );
    }
    
    private async handleConfigurationChange(event: vscode.ConfigurationChangeEvent): Promise<void> {
        if (event.affectsConfiguration('eggitor')) {
            const changes = this.getChangedConfiguration(event);
            await this.applyConfigurationChanges(changes);
        }
    }
    
    private getChangedConfiguration(event: vscode.ConfigurationChangeEvent): ConfigurationChanges {
        const changes: ConfigurationChanges = {};
        
        // 检查各个配置节是否发生变更
        const sections = [
            'eggitor.websocket',
            'eggitor.console',
            'eggitor.sync',
            'eggitor.clients',
            'eggitor.security',
            'eggitor.performance',
            'eggitor.ui'
        ];
        
        for (const section of sections) {
            if (event.affectsConfiguration(section)) {
                changes[section] = vscode.workspace.getConfiguration(section);
            }
        }
        
        return changes;
    }
    
    private async applyConfigurationChanges(changes: ConfigurationChanges): Promise<void> {
        for (const [section, config] of Object.entries(changes)) {
            switch (section) {
                case 'eggitor.websocket':
                    await this.updateWebSocketConfig(config);
                    break;
                case 'eggitor.console':
                    await this.updateConsoleConfig(config);
                    break;
                case 'eggitor.sync':
                    await this.updateSyncConfig(config);
                    break;
                // ... 其他配置节
            }
        }
    }
}
```

### 热重载支持

支持的热重载配置：

| 配置项 | 热重载 | 需要重启 | 说明 |
|--------|--------|----------|------|
| `websocket.port` | ❌ | ✅ | 需要重启WebSocket服务器 |
| `websocket.host` | ❌ | ✅ | 需要重启WebSocket服务器 |
| `console.maxLines` | ✅ | ❌ | 立即生效 |
| `console.defaultLevel` | ✅ | ❌ | 立即生效 |
| `sync.autoRefresh` | ✅ | ❌ | 立即生效 |
| `clients.maxConnections` | ✅ | ❌ | 立即生效 |
| `ui.*` | ✅ | ❌ | 立即生效 |

## 配置验证

### 验证规则

```typescript
interface ConfigurationValidation {
    'eggitor.websocket.port': {
        type: 'number';
        minimum: 1024;
        maximum: 65535;
        errorMessage: 'WebSocket端口必须在1024-65535之间';
    };
    
    'eggitor.console.maxLines': {
        type: 'number';
        minimum: 100;
        maximum: 10000;
        errorMessage: '最大日志行数必须在100-10000之间';
    };
    
    'eggitor.console.defaultLevel': {
        type: 'string';
        enum: ['debug', 'info', 'warn', 'error', 'fatal'];
        errorMessage: '无效的日志级别';
    };
    
    'eggitor.security.allowedOrigins': {
        type: 'array';
        items: {
            type: 'string';
            pattern: '^(\\*|https?://.*|unity://.*)$';
        };
        errorMessage: '无效的客户端来源格式';
    };
}
```

### 验证器实现

```typescript
class ConfigurationValidator {
    private validationRules: ConfigurationValidation;
    
    validate(key: string, value: any): ValidationResult {
        const rule = this.validationRules[key];
        if (!rule) {
            return { valid: true };
        }
        
        const errors = this.validateValue(value, rule);
        return {
            valid: errors.length === 0,
            errors: errors
        };
    }
    
    private validateValue(value: any, rule: ValidationRule): string[] {
        const errors: string[] = [];
        
        // 类型验证
        if (rule.type && typeof value !== rule.type) {
            errors.push(`期望类型 ${rule.type}，实际类型 ${typeof value}`);
            return errors;
        }
        
        // 数值范围验证
        if (rule.type === 'number') {
            if (rule.minimum !== undefined && value < rule.minimum) {
                errors.push(`值必须大于等于 ${rule.minimum}`);
            }
            if (rule.maximum !== undefined && value > rule.maximum) {
                errors.push(`值必须小于等于 ${rule.maximum}`);
            }
        }
        
        // 枚举验证
        if (rule.enum && !rule.enum.includes(value)) {
            errors.push(`值必须是以下之一: ${rule.enum.join(', ')}`);
        }
        
        // 数组验证
        if (rule.type === 'array' && Array.isArray(value) && rule.items) {
            for (let i = 0; i < value.length; i++) {
                const itemErrors = this.validateValue(value[i], rule.items);
                errors.push(...itemErrors.map(err => `项目 ${i}: ${err}`));
            }
        }
        
        return errors;
    }
}
```

## 配置迁移

### 版本兼容性

```typescript
interface ConfigurationMigration {
    fromVersion: string;
    toVersion: string;
    migrations: Migration[];
}

interface Migration {
    type: 'rename' | 'remove' | 'transform' | 'add';
    oldKey?: string;
    newKey?: string;
    defaultValue?: any;
    transform?: (oldValue: any) => any;
}

const migrations: ConfigurationMigration[] = [
    {
        fromVersion: '1.0.0',
        toVersion: '1.1.0',
        migrations: [
            {
                type: 'rename',
                oldKey: 'eggitor.server.port',
                newKey: 'eggitor.websocket.port'
            },
            {
                type: 'add',
                newKey: 'eggitor.websocket.ssl.enabled',
                defaultValue: false
            }
        ]
    }
];
```

### 迁移器实现

```typescript
class ConfigurationMigrator {
    async migrateConfiguration(currentVersion: string, targetVersion: string): Promise<void> {
        const relevantMigrations = this.findMigrationPath(currentVersion, targetVersion);
        
        for (const migration of relevantMigrations) {
            await this.applyMigration(migration);
        }
    }
    
    private async applyMigration(migration: ConfigurationMigration): Promise<void> {
        const config = vscode.workspace.getConfiguration();
        
        for (const step of migration.migrations) {
            switch (step.type) {
                case 'rename':
                    await this.renameConfigKey(config, step.oldKey!, step.newKey!);
                    break;
                case 'remove':
                    await this.removeConfigKey(config, step.oldKey!);
                    break;
                case 'transform':
                    await this.transformConfigValue(config, step.oldKey!, step.newKey!, step.transform!);
                    break;
                case 'add':
                    await this.addConfigKey(config, step.newKey!, step.defaultValue);
                    break;
            }
        }
    }
}
```

## 最佳实践

### 配置组织

1. **按功能分组**: 将相关配置项归类到同一命名空间
2. **使用描述性命名**: 配置键名应该清晰表达其用途
3. **提供合理默认值**: 确保扩展在默认配置下能正常工作
4. **文档化配置**: 为每个配置项提供详细说明

### 安全考虑

1. **敏感信息**: 使用环境变量存储密码、令牌等敏感信息
2. **配置验证**: 始终验证配置值的合法性
3. **权限控制**: 限制配置文件的访问权限
4. **加密存储**: 对敏感配置进行加密存储

### 性能优化

1. **延迟加载**: 只在需要时读取配置
2. **配置缓存**: 缓存经常访问的配置值
3. **批量更新**: 批量处理配置变更
4. **避免频繁验证**: 合理设置验证频率

### 用户体验

1. **智能默认值**: 根据环境自动选择合适的默认值
2. **配置向导**: 为复杂配置提供向导界面
3. **即时反馈**: 配置变更后立即显示效果
4. **错误提示**: 提供清晰的配置错误信息

### 示例配置文件

完整的生产环境配置示例：

```json
{
    "eggitor.websocket": {
        "port": 3021,
        "host": "localhost",
        "autoStart": true,
        "ssl": {
            "enabled": false,
            "cert": "",
            "key": ""
        }
    },
    "eggitor.console": {
        "maxLines": 2000,
        "defaultLevel": "info",
        "timestampFormat": "HH:mm:ss.SSS",
        "colorScheme": "auto"
    },
    "eggitor.sync": {
        "autoRefresh": 0,
        "batchSize": 100,
        "compressionEnabled": true
    },
    "eggitor.clients": {
        "maxConnections": 10,
        "timeoutMs": 30000,
        "heartbeatInterval": 10000
    },
    "eggitor.security": {
        "allowedOrigins": ["*"],
        "requireAuthentication": false
    },
    "eggitor.performance": {
        "messageQueueSize": 1000,
        "enableProfiling": false
    },
    "eggitor.ui": {
        "treeView": {
            "expandLevel": 2
        },
        "statusBar": {
            "showClientCount": true
        },
        "notifications": {
            "level": "info"
        }
    }
}
```

本文档详细说明了 Eggitor 扩展的所有配置选项和最佳实践。通过合理的配置，用户可以根据自己的需求优化扩展的行为和性能。