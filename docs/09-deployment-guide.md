# Eggitor VSCode Extension - 部署指南

本文档提供了 Eggitor VSCode Extension 的完整安装、配置和部署指南。

## 目录

1. [系统要求](#系统要求)
2. [开发环境安装](#开发环境安装)
3. [扩展安装方式](#扩展安装方式)
4. [配置说明](#配置说明)
5. [测试客户端部署](#测试客户端部署)
6. [生产环境部署](#生产环境部署)
7. [性能优化](#性能优化)
8. [监控和日志](#监控和日志)

## 系统要求

### 最低要求
- **操作系统**: Windows 10/11, macOS 10.15+, Linux (Ubuntu 18.04+)
- **VSCode 版本**: 1.74.0 或更高版本
- **Node.js**: 16.x 或更高版本
- **内存**: 4GB RAM (推荐 8GB+)
- **存储**: 100MB 可用空间

### 推荐配置
- **操作系统**: Windows 11, macOS 12+, Ubuntu 20.04+
- **VSCode 版本**: 最新稳定版
- **Node.js**: 18.x LTS
- **内存**: 16GB RAM
- **存储**: 1GB 可用空间 (用于日志和缓存)

### 网络要求
- **端口**: 默认使用端口 3457 (可配置)
- **防火墙**: 允许入站连接到配置的端口
- **带宽**: 无特殊要求 (本地通信)

## 开发环境安装

### 1. 克隆项目
```bash
git clone <repository-url>
cd Eggitor
```

### 2. 安装依赖
```bash
npm install
```

### 3. 编译项目
```bash
npm run compile
```

### 4. 开发模式运行
```bash
# 在 VSCode 中打开项目
code .

# 按 F5 或选择 "Run Extension" 启动开发模式
```

### 5. 构建发布版本
```bash
npm run package
```

## 扩展安装方式

### 方式一：从 VSIX 文件安装 (推荐)

1. **构建 VSIX 包**:
   ```bash
   npm install -g vsce
   vsce package
   ```

2. **安装扩展**:
   ```bash
   code --install-extension eggitor-1.0.0.vsix
   ```

3. **通过 VSCode 界面安装**:
   - 打开 VSCode
   - 按 `Ctrl+Shift+P` 打开命令面板
   - 输入 "Extensions: Install from VSIX"
   - 选择生成的 `.vsix` 文件

### 方式二：开发模式安装

1. **复制扩展到 VSCode 扩展目录**:
   ```bash
   # Windows
   cp -r . "%USERPROFILE%\.vscode\extensions\eggitor"
   
   # macOS
   cp -r . ~/.vscode/extensions/eggitor
   
   # Linux
   cp -r . ~/.vscode/extensions/eggitor
   ```

2. **重启 VSCode**

### 方式三：从 VSCode Marketplace 安装 (计划中)

```bash
# 将来可通过以下方式安装
code --install-extension eggitor
```

## 配置说明

### 扩展配置

在 VSCode 设置中配置 Eggitor 扩展：

```json
{
  "eggitor.websocket.port": 3457,
  "eggitor.websocket.host": "0.0.0.0",
  "eggitor.websocket.autoStart": true,
  "eggitor.console.maxEntries": 1000,
  "eggitor.console.autoScroll": true,
  "eggitor.hierarchy.autoRefresh": true,
  "eggitor.hierarchy.expandDepth": 3,
  "eggitor.logging.level": "info",
  "eggitor.logging.outputToFile": false,
  "eggitor.logging.filePath": "${workspaceFolder}/logs/eggitor.log"
}
```

### 配置说明

#### WebSocket 配置
- **`websocket.port`**: WebSocket 服务器监听端口 (默认: 3457)
- **`websocket.host`**: 监听地址 (默认: "0.0.0.0", 接受所有连接)
- **`websocket.autoStart`**: VSCode 启动时自动启动 WebSocket 服务器

#### Console 配置
- **`console.maxEntries`**: Console 面板最大显示条目数
- **`console.autoScroll`**: 新消息时自动滚动到底部

#### Hierarchy 配置
- **`hierarchy.autoRefresh`**: 数据更新时自动刷新层次结构
- **`hierarchy.expandDepth`**: 默认展开层级深度

#### 日志配置
- **`logging.level`**: 日志级别 (debug, info, warn, error)
- **`logging.outputToFile`**: 是否输出日志到文件
- **`logging.filePath`**: 日志文件路径

### 工作区配置

在项目根目录创建 `.vscode/settings.json`:

```json
{
  "eggitor.websocket.port": 3457,
  "eggitor.console.maxEntries": 500,
  "eggitor.hierarchy.expandDepth": 2
}
```

### 环境变量配置

支持通过环境变量覆盖配置：

```bash
# Windows
set EGGITOR_WS_PORT=3457
set EGGITOR_LOG_LEVEL=debug

# macOS/Linux
export EGGITOR_WS_PORT=3457
export EGGITOR_LOG_LEVEL=debug
```

## 测试客户端部署

### 1. 部署到本地文件系统

```bash
# 复制测试客户端文件到目标目录
cp -r eggitor-test-client /path/to/deployment/
cd /path/to/deployment/eggitor-test-client

# 直接在浏览器中打开
open index.html  # macOS
start index.html # Windows
xdg-open index.html # Linux
```

### 2. 部署到本地 Web 服务器

使用 Node.js 静态服务器：
```bash
# 安装静态服务器
npm install -g http-server

# 启动服务器
cd eggitor-test-client
http-server -p 8080

# 访问 http://localhost:8080
```

使用 Python 静态服务器：
```bash
cd eggitor-test-client

# Python 3
python -m http.server 8080

# Python 2
python -m SimpleHTTPServer 8080

# 访问 http://localhost:8080
```

### 3. 部署到 Nginx

Nginx 配置示例：
```nginx
server {
    listen 80;
    server_name localhost;
    root /path/to/eggitor-test-client;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }

    # 启用 CORS (如果需要)
    add_header Access-Control-Allow-Origin *;
    add_header Access-Control-Allow-Methods "GET, POST, OPTIONS";
    add_header Access-Control-Allow-Headers "Content-Type";
}
```

### 4. Docker 部署

创建 `Dockerfile`:
```dockerfile
FROM nginx:alpine
COPY eggitor-test-client/ /usr/share/nginx/html/
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

构建和运行：
```bash
docker build -t eggitor-test-client .
docker run -d -p 8080:80 eggitor-test-client
```

## 生产环境部署

### 1. 扩展分发

#### 打包为 VSIX
```bash
# 安装 vsce
npm install -g vsce

# 打包扩展
vsce package

# 生成 eggitor-1.0.0.vsix 文件
```

#### 发布到 VSCode Marketplace
```bash
# 登录到 Visual Studio Marketplace
vsce login <publisher-name>

# 发布扩展
vsce publish
```

### 2. 企业内部部署

#### 内部扩展市场
1. 设置内部扩展服务器
2. 上传 VSIX 文件到内部服务器
3. 配置用户的 VSCode 使用内部市场

#### 批量安装脚本
```bash
#!/bin/bash
# install-eggitor.sh

# 下载扩展
wget https://your-server.com/eggitor-1.0.0.vsix

# 安装到所有用户
for user in $(ls /home/); do
    sudo -u $user code --install-extension eggitor-1.0.0.vsix
done
```

### 3. 配置管理

#### 使用组策略 (Windows)
创建 VSCode 策略模板配置 Eggitor 设置

#### 使用配置文件
```bash
# 创建全局配置
sudo mkdir -p /etc/vscode/
sudo cat > /etc/vscode/eggitor-config.json << EOF
{
  "eggitor.websocket.port": 3457,
  "eggitor.console.maxEntries": 1000,
  "eggitor.logging.level": "info"
}
EOF
```

## 性能优化

### 1. WebSocket 优化

```json
{
  "eggitor.websocket.maxConnections": 10,
  "eggitor.websocket.messageQueue": true,
  "eggitor.websocket.compression": true,
  "eggitor.websocket.heartbeat": 30000
}
```

### 2. 内存优化

```json
{
  "eggitor.console.maxEntries": 500,
  "eggitor.hierarchy.maxNodes": 1000,
  "eggitor.cache.enabled": true,
  "eggitor.cache.maxSize": "100MB"
}
```

### 3. 网络优化

```json
{
  "eggitor.websocket.bufferSize": 8192,
  "eggitor.websocket.timeout": 5000,
  "eggitor.websocket.retryInterval": 1000,
  "eggitor.websocket.maxRetries": 5
}
```

## 监控和日志

### 1. 日志配置

#### 文件日志
```json
{
  "eggitor.logging.outputToFile": true,
  "eggitor.logging.filePath": "${workspaceFolder}/logs/eggitor.log",
  "eggitor.logging.maxFileSize": "10MB",
  "eggitor.logging.maxFiles": 5
}
```

#### 日志轮转
```bash
# 使用 logrotate (Linux)
sudo cat > /etc/logrotate.d/eggitor << EOF
/path/to/logs/eggitor.log {
    daily
    rotate 7
    compress
    delaycompress
    missingok
    notifempty
    create 644 user user
}
EOF
```

### 2. 性能监控

#### VSCode 扩展主机监控
```typescript
// 监控内存使用
const memUsage = process.memoryUsage();
console.log('Memory usage:', memUsage);

// 监控 WebSocket 连接数
const connectionCount = webSocketService.getConnectionCount();
console.log('Active connections:', connectionCount);
```

#### 系统监控
```bash
# 监控 VSCode 进程
ps aux | grep "Code"

# 监控网络连接
netstat -an | grep 3457

# 监控资源使用
top -p $(pgrep -f "Code")
```

### 3. 错误处理

#### 错误日志
```json
{
  "eggitor.logging.errorLevel": "error",
  "eggitor.logging.stackTrace": true,
  "eggitor.logging.errorNotification": true
}
```

#### 崩溃报告
```bash
# 收集崩溃转储 (Windows)
reg add "HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\Windows Error Reporting\LocalDumps\Code.exe" /v DumpType /t REG_DWORD /d 2

# 分析崩溃日志 (macOS)
console show --predicate 'process == "Code"' --last 1h
```

## 故障排除

### 常见问题和解决方案

#### 端口冲突
```bash
# 检查端口占用
netstat -an | grep 3457

# 更改端口配置
"eggitor.websocket.port": 3458
```

#### 连接失败
```bash
# 检查防火墙设置
sudo ufw allow 3457

# 检查 VSCode 扩展状态
code --list-extensions --show-versions | grep eggitor
```

#### 性能问题
```json
{
  "eggitor.console.maxEntries": 200,
  "eggitor.hierarchy.maxNodes": 500,
  "eggitor.websocket.maxConnections": 5
}
```

## 安全考虑

### 1. 网络安全
- 仅在可信网络中使用
- 考虑使用 localhost-only 配置
- 定期更新扩展版本

### 2. 数据保护
```json
{
  "eggitor.security.encryptCommunication": false,
  "eggitor.security.allowedOrigins": ["localhost", "127.0.0.1"],
  "eggitor.security.maxMessageSize": "1MB"
}
```

### 3. 访问控制
- 配置 VSCode 工作区权限
- 限制扩展的文件系统访问
- 使用 VSCode 的安全策略

## 版本管理

### 1. 版本更新
```bash
# 检查当前版本
code --list-extensions --show-versions | grep eggitor

# 更新到新版本
code --install-extension eggitor-1.1.0.vsix
```

### 2. 回滚版本
```bash
# 卸载当前版本
code --uninstall-extension eggitor

# 安装旧版本
code --install-extension eggitor-1.0.0.vsix
```

### 3. 版本兼容性
- 检查 VSCode 版本兼容性
- 验证 API 变更
- 测试向后兼容性

---

**注意**: 部署前请在测试环境中验证所有配置和功能。建议定期备份配置和日志文件。