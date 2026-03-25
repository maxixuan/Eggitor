# Eggitor 技术栈与依赖关系

## 1. 技术栈概述

Eggitor插件采用现代Web技术栈，基于TypeScript开发，充分利用VSCode扩展API和Node.js生态系统，实现高性能的实时通信和用户界面。

## 2. 核心技术栈

### 2.1 开发语言与运行时
```
TypeScript 5.7.3
├── 类型安全的JavaScript超集
├── ES2022语法支持
├── 严格模式类型检查
└── 现代异步编程模式

Node.js Runtime
├── Node16模块系统
├── ES2022目标平台
├── Buffer和Stream API
└── 文件系统操作
```

### 2.2 VSCode扩展平台
```
VSCode Extension API ^1.80.0
├── Extension Context生命周期
├── Command注册与执行
├── TreeDataProvider模式
├── WebviewProvider模式
├── FileSystemWatcher
├── StatusBarItem
├── Configuration管理
└── Event Emitter模式
```

### 2.3 通信协议栈
```
WebSocket (ws 8.18.1)
├── 双向实时通信
├── 多客户端连接管理
├── 连接状态监控
└── 错误处理与重连

JSON-RPC 2.0
├── 标准化远程过程调用
├── 请求/响应模式
├── 批量调用支持
└── 错误码规范
```

### 2.4 前端技术
```
HTML5 + CSS3 + JavaScript (Webview)
├── 现代浏览器特性
├── 响应式布局
├── 交互式控制台
└── 实时数据展示
```

## 3. 项目依赖分析

### 3.1 生产依赖 (dependencies)
| 依赖包 | 版本 | 用途 | 重要性 |
|--------|------|------|---------|
| `ws` | ^8.18.1 | WebSocket服务器实现 | 核心 |

**依赖说明**：
- **ws**: 轻量级、高性能的WebSocket库，提供服务器端WebSocket实现
  - 支持多客户端连接
  - 内置心跳检测
  - 良好的错误处理机制
  - 与Node.js原生集成

### 3.2 开发依赖 (devDependencies)

#### 类型定义
| 依赖包 | 版本 | 用途 |
|--------|------|------|
| `@types/vscode` | ^1.80.0 | VSCode API类型定义 |
| `@types/node` | 20.x | Node.js API类型定义 |
| `@types/ws` | ^8.18.0 | WebSocket库类型定义 |
| `@types/mocha` | ^10.0.10 | 单元测试框架类型定义 |

#### 构建工具
| 依赖包 | 版本 | 用途 |
|--------|------|------|
| `typescript` | ^5.7.3 | TypeScript编译器 |

#### 代码质量
| 依赖包 | 版本 | 用途 |
|--------|------|------|
| `eslint` | ^9.21.0 | 代码风格检查 |
| `@typescript-eslint/parser` | ^8.25.0 | TypeScript语法解析 |
| `@typescript-eslint/eslint-plugin` | ^8.25.0 | TypeScript专用规则 |

#### 测试框架
| 依赖包 | 版本 | 用途 |
|--------|------|------|
| `@vscode/test-cli` | ^0.0.10 | VSCode扩展测试CLI |
| `@vscode/test-electron` | ^2.4.1 | 电子环境测试运行器 |

## 4. 技术架构层次

### 4.1 应用层 (Application Layer)
```typescript
// 业务逻辑与用户界面
extension.ts           // 主控制器
├── TreeDataProvider   // 数据展示组件
├── WebviewProvider   // 控制台界面
├── CommandHandler    // 命令处理器
└── ConfigManager     // 配置管理
```

### 4.2 服务层 (Service Layer)
```typescript
// 核心业务服务
websocket_service.ts   // 通信服务
├── ClientManager     // 客户端管理
├── RpcHandler       // RPC调用处理
├── EventEmitter     // 事件分发
└── ErrorHandler     // 错误处理
```

### 4.3 数据层 (Data Layer)
```typescript
// 数据模型与接口定义
interfaces/
├── ClientInfo       // 客户端信息
├── RpcMessage      // RPC消息格式
├── ClientData      // 客户端数据
└── LuaLogEntry     // 日志条目
```

## 5. 编译与构建配置

### 5.1 TypeScript配置 (tsconfig.json)
```json
{
  "compilerOptions": {
    "module": "Node16",        // Node.js模块系统
    "target": "ES2022",       // 现代JavaScript特性
    "outDir": "out",          // 编译输出目录
    "sourceMap": true,        // 调试支持
    "strict": true            // 严格类型检查
  }
}
```

### 5.2 构建脚本
```json
{
  "scripts": {
    "compile": "tsc -p ./",           // 编译TypeScript
    "watch": "tsc -watch -p ./",      // 监听模式编译
    "lint": "eslint src",             // 代码检查
    "test": "vscode-test"             // 运行测试
  }
}
```

## 6. 运行时环境要求

### 6.1 最低系统要求
- **VSCode版本**: ≥ 1.80.0
- **Node.js版本**: ≥ 16.0.0
- **操作系统**: Windows/macOS/Linux
- **内存**: ≥ 512MB可用内存
- **网络**: 本地网络连接

### 6.2 推荐配置
- **VSCode版本**: 最新稳定版
- **Node.js版本**: LTS版本
- **内存**: ≥ 2GB可用内存
- **CPU**: 多核处理器
- **网络**: 低延迟本地网络

## 7. 性能特性

### 7.1 内存使用优化
- 事件监听器自动清理
- 客户端数据按需加载
- WebSocket连接池管理
- 垃圾回收友好的数据结构

### 7.2 网络性能
- JSON压缩传输
- 请求去重与合并
- 连接复用
- 超时与重试机制

### 7.3 异步处理
- Promise-based API
- 非阻塞I/O操作
- 事件驱动架构
- 流式数据处理

## 8. 安全考量

### 8.1 网络安全
- 本地网络通信限制
- WebSocket连接验证
- 输入数据验证
- 错误信息脱敏

### 8.2 代码安全
- TypeScript严格模式
- ESLint安全规则
- 依赖漏洞扫描
- 最小权限原则

## 9. 技术选型理由

### 9.1 为什么选择TypeScript
- **类型安全**: 编译时错误检查，减少运行时错误
- **开发效率**: 强大的IDE支持和代码补全
- **代码质量**: 自文档化的接口定义
- **社区支持**: VSCode官方推荐的扩展开发语言

### 9.2 为什么选择WebSocket
- **实时性**: 低延迟双向通信
- **效率**: 避免HTTP轮询开销
- **标准化**: Web标准协议，跨平台支持
- **扩展性**: 支持多客户端连接

### 9.3 为什么选择JSON-RPC
- **标准化**: 成熟的远程调用协议
- **简洁性**: 基于JSON的轻量级格式
- **可调试性**: 人类可读的消息格式
- **兼容性**: 广泛的客户端支持