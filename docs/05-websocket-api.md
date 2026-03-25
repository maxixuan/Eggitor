# WebSocket API 接口文档

本文档详细说明 Eggitor VSCode 扩展的 WebSocket RPC 接口规范，包括连接协议、消息格式、支持的 RPC 方法、错误处理等。

## 目录

- [概述](#概述)
- [连接协议](#连接协议)
- [消息格式](#消息格式)
- [RPC 方法列表](#rpc-方法列表)
- [错误处理](#错误处理)
- [示例代码](#示例代码)

## 概述

### 协议规范

- **传输协议**: WebSocket (RFC 6455)
- **应用协议**: JSON-RPC 2.0 (RFC 7159)
- **字符编码**: UTF-8
- **默认端口**: 3021
- **路径**: `/` (根路径)

### 特性支持

| 特性 | 支持状态 | 说明 |
|------|----------|------|
| 请求/响应模式 | ✅ | 支持异步请求响应 |
| 通知模式 | ✅ | 支持单向通知消息 |
| 批量请求 | ❌ | 暂不支持批量RPC调用 |
| 消息压缩 | ❌ | 暂不支持消息压缩 |
| 连接认证 | ❌ | 当前无认证机制 |
| 心跳保活 | ✅ | 支持 ping/pong 心跳 |

## 连接协议

### 连接建立

#### 1. WebSocket 握手

```http
GET / HTTP/1.1
Host: localhost:3021
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: [base64-key]
Sec-WebSocket-Version: 13
```

#### 2. 连接确认

服务端返回 HTTP 101 状态码确认 WebSocket 连接建立。

#### 3. 客户端标识注册 (可选)

连接建立后，客户端可以发送身份信息：

```json
{
    "jsonrpc": "2.0",
    "method": "client.register",
    "params": {
        "platform": "Unity2022.3",
        "version": "1.0.0",
        "name": "Unity Editor"
    },
    "id": "register-1"
}
```

### 连接保活

#### Ping/Pong 机制

客户端应定期发送 ping 帧，服务端会自动回复 pong 帧：

```javascript
// 客户端发送 ping
websocket.ping();

// 服务端自动回复 pong
websocket.on('pong', () => {
    console.log('收到服务端 pong 响应');
});
```

建议心跳间隔：**30秒**

### 连接关闭

#### 正常关闭

客户端主动关闭：

```javascript
websocket.close(1000, "正常关闭");
```

#### 异常关闭

常见异常关闭代码：

| 关闭代码 | 说明 | 处理建议 |
|---------|------|----------|
| 1001 | 服务端正在关闭 | 等待重启后重连 |
| 1006 | 连接异常中断 | 立即重连 |
| 1011 | 服务器内部错误 | 检查错误后重连 |

## 消息格式

### JSON-RPC 2.0 标准

所有消息都遵循 JSON-RPC 2.0 规范。

#### 请求消息

```json
{
    "jsonrpc": "2.0",
    "id": "request-unique-id",
    "method": "method_name",
    "params": {
        "param1": "value1",
        "param2": "value2"
    }
}
```

#### 响应消息

成功响应：

```json
{
    "jsonrpc": "2.0",
    "id": "request-unique-id",
    "result": {
        "success": true,
        "data": "response_data"
    }
}
```

错误响应：

```json
{
    "jsonrpc": "2.0",
    "id": "request-unique-id",
    "error": {
        "code": -32602,
        "message": "Invalid params",
        "data": {
            "details": "参数验证失败"
        }
    }
}
```

#### 通知消息 (无需响应)

```json
{
    "jsonrpc": "2.0",
    "method": "notification_method",
    "params": {
        "data": "notification_data"
    }
}
```

## RPC 方法列表

### 1. onMessageFromGame

**描述**: 从游戏编辑器发送日志消息到 VSCode

**类型**: 通知 (无响应)

**参数**:

| 参数名 | 类型 | 必需 | 描述 |
|--------|------|------|------|
| type | string | ✅ | 日志级别: "debug", "info", "warn", "error" |
| message | string | ✅ | 日志消息内容 |
| timestamp | string | ❌ | ISO8601 时间戳，默认使用当前时间 |
| category | string | ❌ | 日志分类，用于过滤 |

**示例**:

```json
{
    "jsonrpc": "2.0",
    "method": "onMessageFromGame",
    "params": {
        "type": "info",
        "message": "游戏场景加载完成",
        "timestamp": "2024-01-01T10:00:00.000Z",
        "category": "Scene"
    }
}
```

### 2. onSyncDataFromGame

**描述**: 从游戏编辑器同步游戏对象数据到 VSCode

**类型**: 通知 (无响应)

**参数**:

| 参数名 | 类型 | 必需 | 描述 |
|--------|------|------|------|
| data | object | ✅ | 游戏数据对象 |
| sceneId | string | ✅ | 场景标识符 |
| syncType | string | ❌ | 同步类型: "full", "incremental" |

**data 对象结构**:

```typescript
interface GameDataNode {
    id: string;                    // 唯一标识符
    name: string;                  // 显示名称
    type: string;                  // 节点类型
    value?: any;                   // 节点值
    children?: GameDataNode[];     // 子节点
    metadata?: Record<string, any>; // 扩展元数据
}
```

**示例**:

```json
{
    "jsonrpc": "2.0",
    "method": "onSyncDataFromGame",
    "params": {
        "sceneId": "MainScene",
        "syncType": "full",
        "data": {
            "id": "scene-root",
            "name": "场景根节点",
            "type": "Scene",
            "children": [
                {
                    "id": "player-001",
                    "name": "玩家",
                    "type": "GameObject",
                    "value": {
                        "position": {"x": 0, "y": 0, "z": 0},
                        "rotation": {"x": 0, "y": 0, "z": 0}
                    },
                    "children": [
                        {
                            "id": "player-mesh",
                            "name": "网格渲染器",
                            "type": "Component",
                            "value": {
                                "material": "DefaultMaterial",
                                "mesh": "CharacterMesh"
                            }
                        }
                    ]
                }
            ]
        }
    }
}
```

### 3. onSyncEditorUtils

**描述**: 同步编辑器工具和实用功能列表

**类型**: 通知 (无响应)

**参数**:

| 参数名 | 类型 | 必需 | 描述 |
|--------|------|------|------|
| utils | array | ✅ | 工具列表 |
| version | string | ❌ | 工具版本 |

**utils 数组元素结构**:

```typescript
interface EditorUtil {
    id: string;          // 工具标识符
    name: string;        // 工具名称
    description: string; // 工具描述
    category: string;    // 工具分类
    enabled: boolean;    // 是否启用
    parameters?: object; // 工具参数
}
```

**示例**:

```json
{
    "jsonrpc": "2.0",
    "method": "onSyncEditorUtils",
    "params": {
        "version": "1.0.0",
        "utils": [
            {
                "id": "scene-baker",
                "name": "场景烘焙器",
                "description": "烘焙场景光照和阴影",
                "category": "Rendering",
                "enabled": true,
                "parameters": {
                    "quality": "high",
                    "progressive": true
                }
            },
            {
                "id": "asset-optimizer",
                "name": "资源优化器",
                "description": "优化纹理和模型资源",
                "category": "Performance",
                "enabled": false
            }
        ]
    }
}
```

### 4. on_sync_file

**描述**: 同步文件内容到 VSCode 工作区

**类型**: 请求/响应

**参数**:

| 参数名 | 类型 | 必需 | 描述 |
|--------|------|------|------|
| file_path | string | ✅ | 文件相对路径 |
| content | string | ✅ | 文件内容 |
| encoding | string | ❌ | 编码格式，默认 "utf8" |
| force | boolean | ❌ | 是否强制覆盖，默认 false |

**响应**:

```typescript
interface FileSyncResponse {
    success: boolean;
    message: string;
    file_size: number;
    timestamp: string;
}
```

**示例**:

请求:
```json
{
    "jsonrpc": "2.0",
    "id": "file-sync-1",
    "method": "on_sync_file",
    "params": {
        "file_path": "Assets/Scripts/PlayerController.cs",
        "content": "using UnityEngine;\n\npublic class PlayerController : MonoBehaviour\n{\n    // Player controller logic\n}",
        "encoding": "utf8",
        "force": false
    }
}
```

响应:
```json
{
    "jsonrpc": "2.0",
    "id": "file-sync-1",
    "result": {
        "success": true,
        "message": "文件同步成功",
        "file_size": 156,
        "timestamp": "2024-01-01T10:00:00.000Z"
    }
}
```

### 5. client.register (可选)

**描述**: 客户端注册身份信息

**类型**: 请求/响应

**参数**:

| 参数名 | 类型 | 必需 | 描述 |
|--------|------|------|------|
| platform | string | ✅ | 平台标识 (如 "Unity2022.3", "Unreal5.1") |
| version | string | ✅ | 客户端版本号 |
| name | string | ❌ | 客户端名称 |
| features | array | ❌ | 支持的功能列表 |

**响应**:

```typescript
interface ClientRegisterResponse {
    client_id: string;
    welcome_message: string;
    server_version: string;
    supported_methods: string[];
}
```

**示例**:

请求:
```json
{
    "jsonrpc": "2.0",
    "id": "register-1",
    "method": "client.register",
    "params": {
        "platform": "Unity2022.3",
        "version": "1.0.0",
        "name": "Unity Editor",
        "features": ["file_sync", "data_sync", "logging"]
    }
}
```

响应:
```json
{
    "jsonrpc": "2.0",
    "id": "register-1",
    "result": {
        "client_id": "unity-client-123456",
        "welcome_message": "欢迎连接到 Eggitor VSCode 扩展",
        "server_version": "1.0.0",
        "supported_methods": [
            "onMessageFromGame",
            "onSyncDataFromGame", 
            "onSyncEditorUtils",
            "on_sync_file"
        ]
    }
}
```

## 错误处理

### JSON-RPC 标准错误码

| 错误码 | 错误名称 | 描述 |
|--------|----------|------|
| -32700 | Parse error | JSON 解析错误 |
| -32600 | Invalid Request | 无效的请求格式 |
| -32601 | Method not found | 方法不存在 |
| -32602 | Invalid params | 无效的参数 |
| -32603 | Internal error | 服务器内部错误 |

### 自定义错误码

| 错误码 | 错误名称 | 描述 |
|--------|----------|------|
| -1001 | File Error | 文件操作错误 |
| -1002 | Permission Denied | 权限不足 |
| -1003 | Connection Error | 连接错误 |
| -1004 | Validation Error | 数据验证错误 |
| -1005 | Timeout Error | 操作超时 |

### 错误响应示例

```json
{
    "jsonrpc": "2.0",
    "id": "request-123",
    "error": {
        "code": -1001,
        "message": "File operation failed",
        "data": {
            "file_path": "Assets/Scripts/test.cs",
            "reason": "Permission denied",
            "timestamp": "2024-01-01T10:00:00.000Z"
        }
    }
}
```

### 错误处理建议

1. **网络错误**: 实现指数退避重连机制
2. **参数错误**: 验证参数格式和类型
3. **文件错误**: 检查文件路径和权限
4. **超时错误**: 设置合理的超时时间
5. **服务器错误**: 记录详细错误日志

## 示例代码

### JavaScript 客户端示例

```javascript
class EggitorWebSocketClient {
    constructor(url = 'ws://localhost:3021') {
        this.url = url;
        this.socket = null;
        this.requestId = 0;
        this.pendingRequests = new Map();
    }
    
    connect() {
        return new Promise((resolve, reject) => {
            this.socket = new WebSocket(this.url);
            
            this.socket.onopen = () => {
                console.log('连接到 Eggitor 服务器成功');
                this.startHeartbeat();
                resolve();
            };
            
            this.socket.onmessage = (event) => {
                this.handleMessage(event.data);
            };
            
            this.socket.onerror = (error) => {
                console.error('WebSocket 错误:', error);
                reject(error);
            };
            
            this.socket.onclose = (event) => {
                console.log('连接关闭:', event.code, event.reason);
                this.stopHeartbeat();
            };
        });
    }
    
    // 发送日志消息
    sendLog(level, message, category = null) {
        const notification = {
            jsonrpc: '2.0',
            method: 'onMessageFromGame',
            params: {
                type: level,
                message: message,
                timestamp: new Date().toISOString(),
                category: category
            }
        };
        
        this.send(notification);
    }
    
    // 同步文件
    async syncFile(filePath, content, options = {}) {
        const request = {
            jsonrpc: '2.0',
            id: ++this.requestId,
            method: 'on_sync_file',
            params: {
                file_path: filePath,
                content: content,
                encoding: options.encoding || 'utf8',
                force: options.force || false
            }
        };
        
        return this.sendRequest(request);
    }
    
    // 同步游戏数据
    syncGameData(sceneId, data, syncType = 'full') {
        const notification = {
            jsonrpc: '2.0',
            method: 'onSyncDataFromGame',
            params: {
                sceneId: sceneId,
                data: data,
                syncType: syncType
            }
        };
        
        this.send(notification);
    }
    
    // 发送请求并等待响应
    sendRequest(request) {
        return new Promise((resolve, reject) => {
            this.pendingRequests.set(request.id, { resolve, reject });
            this.send(request);
            
            // 30秒超时
            setTimeout(() => {
                if (this.pendingRequests.has(request.id)) {
                    this.pendingRequests.delete(request.id);
                    reject(new Error('请求超时'));
                }
            }, 30000);
        });
    }
    
    // 处理收到的消息
    handleMessage(data) {
        try {
            const message = JSON.parse(data);
            
            if (message.id && this.pendingRequests.has(message.id)) {
                const { resolve, reject } = this.pendingRequests.get(message.id);
                this.pendingRequests.delete(message.id);
                
                if (message.error) {
                    reject(new Error(message.error.message));
                } else {
                    resolve(message.result);
                }
            }
        } catch (error) {
            console.error('解析消息失败:', error);
        }
    }
    
    // 发送消息
    send(message) {
        if (this.socket && this.socket.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify(message));
        } else {
            throw new Error('WebSocket 连接未建立');
        }
    }
    
    // 心跳保活
    startHeartbeat() {
        this.heartbeatInterval = setInterval(() => {
            if (this.socket && this.socket.readyState === WebSocket.OPEN) {
                this.socket.ping();
            }
        }, 30000);
    }
    
    stopHeartbeat() {
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
            this.heartbeatInterval = null;
        }
    }
    
    // 关闭连接
    close() {
        this.stopHeartbeat();
        if (this.socket) {
            this.socket.close(1000, '正常关闭');
        }
    }
}

// 使用示例
const client = new EggitorWebSocketClient();

client.connect().then(() => {
    // 发送日志
    client.sendLog('info', '客户端连接成功', 'System');
    
    // 同步文件
    client.syncFile('test.cs', 'using UnityEngine;\n\npublic class Test {}')
        .then(result => console.log('文件同步成功:', result))
        .catch(error => console.error('文件同步失败:', error));
    
    // 同步游戏数据
    client.syncGameData('MainScene', {
        id: 'scene-root',
        name: '主场景',
        type: 'Scene',
        children: []
    });
}).catch(error => {
    console.error('连接失败:', error);
});
```

### C# Unity 客户端示例

```csharp
using System;
using System.Collections.Generic;
using System.Text;
using WebSocketSharp;
using Newtonsoft.Json;
using UnityEngine;

public class EggitorWebSocketClient : MonoBehaviour
{
    private WebSocket ws;
    private int requestId = 0;
    private Dictionary<int, Action<object>> pendingRequests = new Dictionary<int, Action<object>>();
    
    [SerializeField] private string serverUrl = "ws://localhost:3021";
    
    private void Start()
    {
        ConnectToEggitor();
    }
    
    public void ConnectToEggitor()
    {
        ws = new WebSocket(serverUrl);
        
        ws.OnOpen += (sender, e) =>
        {
            Debug.Log("连接到 Eggitor 服务器成功");
            RegisterClient();
        };
        
        ws.OnMessage += (sender, e) =>
        {
            HandleMessage(e.Data);
        };
        
        ws.OnError += (sender, e) =>
        {
            Debug.LogError($"WebSocket 错误: {e.Message}");
        };
        
        ws.OnClose += (sender, e) =>
        {
            Debug.Log($"连接关闭: {e.Code} {e.Reason}");
        };
        
        ws.Connect();
    }
    
    // 注册客户端
    private void RegisterClient()
    {
        var request = new
        {
            jsonrpc = "2.0",
            id = ++requestId,
            method = "client.register",
            @params = new
            {
                platform = $"Unity{Application.unityVersion}",
                version = "1.0.0",
                name = "Unity Editor",
                features = new[] { "file_sync", "data_sync", "logging" }
            }
        };
        
        SendMessage(request);
    }
    
    // 发送日志消息
    public void SendLog(string level, string message, string category = null)
    {
        var notification = new
        {
            jsonrpc = "2.0",
            method = "onMessageFromGame",
            @params = new
            {
                type = level,
                message = message,
                timestamp = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ"),
                category = category
            }
        };
        
        SendMessage(notification);
    }
    
    // 同步文件
    public void SyncFile(string filePath, string content, Action<object> callback = null)
    {
        var request = new
        {
            jsonrpc = "2.0",
            id = ++requestId,
            method = "on_sync_file",
            @params = new
            {
                file_path = filePath,
                content = content,
                encoding = "utf8",
                force = false
            }
        };
        
        if (callback != null)
        {
            pendingRequests[requestId] = callback;
        }
        
        SendMessage(request);
    }
    
    // 发送消息
    private void SendMessage(object message)
    {
        if (ws != null && ws.ReadyState == WebSocketState.Open)
        {
            string json = JsonConvert.SerializeObject(message);
            ws.Send(json);
        }
        else
        {
            Debug.LogWarning("WebSocket 连接未建立");
        }
    }
    
    // 处理收到的消息
    private void HandleMessage(string data)
    {
        try
        {
            var message = JsonConvert.DeserializeObject<dynamic>(data);
            
            if (message.id != null)
            {
                int id = (int)message.id;
                if (pendingRequests.ContainsKey(id))
                {
                    var callback = pendingRequests[id];
                    pendingRequests.Remove(id);
                    
                    if (message.error != null)
                    {
                        Debug.LogError($"RPC 错误: {message.error.message}");
                    }
                    else
                    {
                        callback?.Invoke(message.result);
                    }
                }
            }
        }
        catch (Exception ex)
        {
            Debug.LogError($"解析消息失败: {ex.Message}");
        }
    }
    
    private void OnDestroy()
    {
        if (ws != null)
        {
            ws.Close();
            ws = null;
        }
    }
}
```

## 最佳实践

### 1. 连接管理
- 实现自动重连机制
- 使用指数退避策略
- 设置合理的超时时间

### 2. 消息处理
- 验证消息格式和参数
- 实现幂等操作
- 处理重复消息

### 3. 错误处理
- 记录详细的错误信息
- 提供有意义的错误消息
- 实现优雅降级

### 4. 性能优化
- 批量发送日志消息
- 限制消息大小
- 使用消息队列缓冲

### 5. 安全考虑
- 验证文件路径安全性
- 限制文件大小
- 防止路径遍历攻击

本文档为 Eggitor WebSocket API 的完整规范。遵循此规范可以确保客户端与 VSCode 扩展的正确通信。