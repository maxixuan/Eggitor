# WebSocket客户端身份识别指南

## 功能概述

Eggitor支持通过URL查询参数传递用户标识，实现客户端身份的持久化识别。这样即使客户端重连，VSCode也能识别出是同一个用户。

## 使用方法

### 基本连接（无用户标识）
```javascript
// 传统方式，每次连接都会生成新的客户端ID
const ws = new WebSocket('ws://localhost:8080');
```

### 带用户标识的连接（推荐）
```javascript
// 使用用户ID进行连接
const userId = 'user123';  // 用户唯一标识符
const userName = '张三';    // 可选的用户显示名称
const ws = new WebSocket(`ws://localhost:8080?userId=${encodeURIComponent(userId)}&userName=${encodeURIComponent(userName)}`);
```

## 参数说明

| 参数名 | 类型 | 必需 | 说明 |
|--------|------|------|------|
| `userId` | string | 否 | 用户的唯一标识符。如果提供，将作为客户端ID使用 |
| `userName` | string | 否 | 用户的显示名称，在VSCode中显示 |

## 行为说明

### 1. 没有提供用户标识
- 生成随机客户端ID（如：`client_1647123456789_abc123def`）
- 每次连接都是新的客户端
- 客户端名称：`客户端-N`（N为递增编号）

### 2. 提供了用户标识
- 使用清理后的`userId`作为客户端ID
- 重连时保持相同的客户端ID
- 客户端名称：使用`userName`（如果提供），否则保持原有名称

### 3. 重连检测
- 如果检测到相同`userId`的客户端已存在：
  - 旧连接已关闭：标记为"重连"，保持原有信息
  - 旧连接仍活跃：强制关闭旧连接，建立新连接

## 示例代码

### JavaScript/TypeScript客户端
```typescript
class EggitorClient {
    private ws: WebSocket | null = null;
    private userId: string;
    private userName?: string;

    constructor(userId: string, userName?: string) {
        this.userId = userId;
        this.userName = userName;
    }

    connect(host: string = 'localhost', port: number = 8080): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                const params = new URLSearchParams();
                params.append('userId', this.userId);
                if (this.userName) {
                    params.append('userName', this.userName);
                }
                
                const url = `ws://${host}:${port}?${params.toString()}`;
                this.ws = new WebSocket(url);

                this.ws.onopen = () => {
                    console.log('连接成功，客户端ID:', this.userId);
                    resolve();
                };

                this.ws.onerror = (error) => {
                    console.error('连接失败:', error);
                    reject(error);
                };

                this.ws.onmessage = (event) => {
                    this.handleMessage(event.data);
                };

            } catch (error) {
                reject(error);
            }
        });
    }

    private handleMessage(data: string) {
        try {
            const message = JSON.parse(data);
            if (message.method === 'welcome') {
                console.log('收到欢迎消息:', message.params);
            }
        } catch (e) {
            console.log('收到消息:', data);
        }
    }
}

// 使用示例
const client = new EggitorClient('user123', '张三');
client.connect().then(() => {
    console.log('客户端连接成功');
}).catch(error => {
    console.error('连接失败:', error);
});
```

### Python客户端
```python
import asyncio
import websockets
import json
import urllib.parse

class EggitorClient:
    def __init__(self, user_id: str, user_name: str = None):
        self.user_id = user_id
        self.user_name = user_name
        self.ws = None
    
    async def connect(self, host: str = 'localhost', port: int = 8080):
        params = {'userId': self.user_id}
        if self.user_name:
            params['userName'] = self.user_name
        
        query_string = urllib.parse.urlencode(params)
        url = f'ws://{host}:{port}?{query_string}'
        
        self.ws = await websockets.connect(url)
        print(f'连接成功，客户端ID: {self.user_id}')
        
        # 监听消息
        async for message in self.ws:
            await self.handle_message(message)
    
    async def handle_message(self, data: str):
        try:
            message = json.loads(data)
            if message.get('method') == 'welcome':
                print('收到欢迎消息:', message.get('params'))
        except json.JSONDecodeError:
            print('收到消息:', data)

# 使用示例
async def main():
    client = EggitorClient('user123', '张三')
    await client.connect()

if __name__ == '__main__':
    asyncio.run(main())
```

## 安全考虑

1. **用户ID清理**: 系统会自动清理用户ID，只保留字母、数字和基本符号（`-`、`_`、`.`）
2. **长度限制**: 虽然没有硬性限制，但建议用户ID长度保持在50字符以内
3. **唯一性**: 相同用户ID的连接会相互替换，请确保用户ID在您的系统中是唯一的

## 向后兼容性

该功能完全向后兼容。不提供用户标识的客户端将继续使用原有的随机ID生成机制，不会影响现有的客户端代码。