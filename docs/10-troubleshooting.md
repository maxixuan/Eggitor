# Eggitor VSCode Extension - 故障排除指南

本文档包含 Eggitor VSCode Extension 常见问题的诊断和解决方案。

## 目录

1. [常见问题和快速解决方案](#常见问题和快速解决方案)
2. [连接问题](#连接问题)
3. [性能问题](#性能问题)
4. [UI 界面问题](#ui-界面问题)
5. [配置问题](#配置问题)
6. [错误消息解释](#错误消息解释)
7. [调试和诊断工具](#调试和诊断工具)
8. [日志分析](#日志分析)
9. [重置和恢复](#重置和恢复)
10. [技术支持](#技术支持)

## 常见问题和快速解决方案

### Q: 扩展安装后没有显示在 VSCode 中
**解决方案:**
1. 重启 VSCode
2. 检查扩展是否正确安装：`code --list-extensions | grep eggitor`
3. 验证 VSCode 版本兼容性 (最低要求 1.74.0)

### Q: WebSocket 连接失败
**解决方案:**
1. 检查端口是否被占用：`netstat -an | grep 3457`
2. 重启 VSCode Extension Host：`Ctrl+Shift+P` > "Developer: Reload Window"
3. 检查防火墙设置

### Q: Console 或 Hierarchy 面板不显示数据
**解决方案:**
1. 检查 WebSocket 连接状态
2. 验证消息格式是否正确
3. 查看 VSCode 开发者控制台中的错误信息

### Q: 扩展运行缓慢或占用大量内存
**解决方案:**
1. 减少 Console 最大条目数：`"eggitor.console.maxEntries": 200`
2. 限制 Hierarchy 节点数：`"eggitor.hierarchy.maxNodes": 500`
3. 重启 VSCode

## 连接问题

### 问题：无法启动 WebSocket 服务器

**症状:**
- 扩展激活时显示错误
- Console 显示端口被占用错误
- 测试客户端无法连接

**诊断步骤:**
```bash
# 1. 检查端口占用
netstat -an | grep 3457

# 2. 查看进程占用端口
# Windows
netstat -ano | findstr :3457

# macOS/Linux
lsof -i :3457

# 3. 检查 VSCode 进程
ps aux | grep "Code"
```

**解决方案:**
1. **更改端口:**
   ```json
   {
     "eggitor.websocket.port": 3458
   }
   ```

2. **终止占用端口的进程:**
   ```bash
   # Windows
   taskkill /PID <PID> /F
   
   # macOS/Linux
   kill -9 <PID>
   ```

3. **重启 VSCode:**
   - 关闭所有 VSCode 窗口
   - 重新启动 VSCode

### 问题：测试客户端连接被拒绝

**症状:**
- 连接按钮点击后无响应
- 浏览器控制台显示连接错误
- 状态显示为"未连接"

**诊断步骤:**
1. **检查 VSCode Extension 状态:**
   ```bash
   code --list-extensions --show-versions | grep eggitor
   ```

2. **验证网络连通性:**
   ```bash
   telnet localhost 3457
   ```

3. **检查防火墙设置:**
   ```bash
   # Windows
   netsh advfirewall firewall show rule name="VSCode"
   
   # macOS
   sudo /usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate
   
   # Linux
   sudo ufw status
   ```

**解决方案:**
1. **启用 VSCode Extension:**
   - 打开命令面板：`Ctrl+Shift+P`
   - 运行：`Eggitor: Start WebSocket Server`

2. **配置防火墙:**
   ```bash
   # Windows
   netsh advfirewall firewall add rule name="Eggitor" dir=in action=allow protocol=TCP localport=3457
   
   # macOS
   # 通过系统偏好设置 > 安全性与隐私 > 防火墙 > 选项
   
   # Linux
   sudo ufw allow 3457
   ```

3. **使用 localhost 连接:**
   - 在测试客户端中使用 `127.0.0.1` 而不是 `localhost`

### 问题：连接频繁断开

**症状:**
- 连接建立后几秒钟内断开
- 自动重连失败
- 数据传输中断

**诊断步骤:**
```bash
# 检查系统资源
top -p $(pgrep -f "Code")

# 监控网络连接
watch -n 1 "netstat -an | grep 3457"

# 查看 VSCode 日志
tail -f ~/.vscode/logs/*/exthost*/output.log
```

**解决方案:**
1. **增加超时时间:**
   ```json
   {
     "eggitor.websocket.timeout": 10000,
     "eggitor.websocket.heartbeat": 60000
   }
   ```

2. **启用重连机制:**
   ```json
   {
     "eggitor.websocket.autoReconnect": true,
     "eggitor.websocket.maxRetries": 10,
     "eggitor.websocket.retryInterval": 2000
   }
   ```

3. **检查网络稳定性:**
   - 切换到有线网络连接
   - 禁用省电模式

## 性能问题

### 问题：扩展启动缓慢

**症状:**
- VSCode 启动时间明显增长
- Extension Host 进程占用高 CPU
- 扩展激活耗时过长

**诊断步骤:**
1. **检查扩展激活时间:**
   - 打开命令面板：`Ctrl+Shift+P`
   - 运行：`Developer: Show Running Extensions`

2. **监控系统资源:**
   ```bash
   # 监控 CPU 和内存使用
   top -p $(pgrep -f "extensionHost")
   ```

3. **分析启动日志:**
   ```bash
   code --verbose --log trace
   ```

**解决方案:**
1. **延迟激活:**
   ```json
   {
     "activationEvents": [
       "onCommand:eggitor.startServer",
       "onLanguage:javascript"
     ]
   }
   ```

2. **优化配置:**
   ```json
   {
     "eggitor.websocket.autoStart": false,
     "eggitor.console.maxEntries": 100,
     "eggitor.hierarchy.autoRefresh": false
   }
   ```

3. **禁用其他扩展:**
   - 临时禁用不必要的扩展
   - 使用 `code --disable-extensions` 测试

### 问题：内存使用过高

**症状:**
- VSCode 进程内存占用持续增长
- 系统响应缓慢
- 出现"内存不足"警告

**诊断步骤:**
```bash
# 监控内存使用
ps -o pid,ppid,%mem,rss,cmd -p $(pgrep -f "Code")

# 检查内存泄露
node --inspect-brk=9229 $(which code) --extensionDevelopmentPath=.
```

**解决方案:**
1. **限制缓存大小:**
   ```json
   {
     "eggitor.console.maxEntries": 200,
     "eggitor.hierarchy.maxNodes": 300,
     "eggitor.cache.enabled": false
   }
   ```

2. **定期清理:**
   ```json
   {
     "eggitor.console.autoClean": true,
     "eggitor.console.cleanInterval": 300000
   }
   ```

3. **重启 Extension Host:**
   - `Ctrl+Shift+P` > `Developer: Restart Extension Host`

## UI 界面问题

### 问题：Console 面板不显示内容

**症状:**
- Console 面板空白
- 收到消息但不显示
- 面板加载失败

**诊断步骤:**
1. **检查 Webview 状态:**
   ```javascript
   // 在 VSCode 开发者控制台中执行
   vscode.window.activeTextEditor
   ```

2. **验证消息格式:**
   ```json
   {
     "level": "info",
     "message": "Test message",
     "timestamp": "2024-01-01T12:00:00.000Z",
     "source": "Test"
   }
   ```

3. **查看控制台错误:**
   - `Ctrl+Shift+P` > `Developer: Toggle Developer Tools`

**解决方案:**
1. **重新加载面板:**
   - 右键点击 Console 面板
   - 选择"重新加载"

2. **重置面板配置:**
   ```json
   {
     "eggitor.console.maxEntries": 1000,
     "eggitor.console.autoScroll": true,
     "eggitor.console.showTimestamp": true
   }
   ```

3. **清除缓存:**
   - 关闭 VSCode
   - 删除 `~/.vscode/User/workspaceStorage/**/eggitor-*`
   - 重启 VSCode

### 问题：Hierarchy 面板数据不更新

**症状:**
- 发送数据后 Hierarchy 面板不刷新
- 数据结构显示错误
- 展开/折叠功能失效

**诊断步骤:**
1. **验证数据格式:**
   ```json
   {
     "gameState": {
       "level": 1,
       "score": 100
     },
     "playerStats": {
       "health": 100
     }
   }
   ```

2. **检查刷新机制:**
   - 手动触发刷新：`Ctrl+Shift+P` > `Eggitor: Refresh Hierarchy`

**解决方案:**
1. **启用自动刷新:**
   ```json
   {
     "eggitor.hierarchy.autoRefresh": true,
     "eggitor.hierarchy.refreshDelay": 1000
   }
   ```

2. **重置 TreeDataProvider:**
   ```typescript
   // 在扩展代码中
   hierarchyProvider.refresh();
   ```

## 配置问题

### 问题：配置不生效

**症状:**
- 修改设置后没有变化
- 默认值被使用
- 工作区设置被忽略

**诊断步骤:**
1. **检查配置优先级:**
   - 用户设置 vs 工作区设置
   - 环境变量 vs 配置文件

2. **验证配置格式:**
   ```json
   {
     "eggitor.websocket.port": 3457,
     "eggitor.console.maxEntries": 1000
   }
   ```

3. **查看有效配置:**
   - `Ctrl+Shift+P` > `Preferences: Open Settings (JSON)`

**解决方案:**
1. **检查配置文件:**
   ```bash
   # 全局配置
   ~/.vscode/User/settings.json
   
   # 工作区配置
   .vscode/settings.json
   ```

2. **重新加载配置:**
   - `Ctrl+Shift+P` > `Developer: Reload Window`

3. **使用环境变量:**
   ```bash
   export EGGITOR_WS_PORT=3457
   ```

### 问题：多工作区配置冲突

**症状:**
- 不同项目使用不同的配置
- 端口冲突
- 设置相互覆盖

**解决方案:**
1. **使用工作区特定配置:**
   ```json
   // .vscode/settings.json
   {
     "eggitor.websocket.port": 3458
   }
   ```

2. **动态端口分配:**
   ```json
   {
     "eggitor.websocket.port": 0,
     "eggitor.websocket.autoPort": true
   }
   ```

## 错误消息解释

### 错误：`EADDRINUSE: address already in use`

**含义:** 指定的端口已被其他进程占用

**解决方案:**
1. 更改端口号
2. 终止占用端口的进程
3. 使用自动端口分配

### 错误：`Extension host terminated unexpectedly`

**含义:** 扩展宿主进程异常终止

**解决方案:**
1. 重启 Extension Host
2. 检查扩展代码错误
3. 减少内存使用

### 错误：`WebSocket connection failed`

**含义:** WebSocket 连接建立失败

**解决方案:**
1. 检查服务器是否启动
2. 验证网络连接
3. 检查防火墙设置

### 错误：`JSON-RPC parse error`

**含义:** 接收到的消息不是有效的 JSON-RPC 格式

**解决方案:**
1. 验证消息格式
2. 检查 JSON 语法
3. 确保包含必要字段

## 调试和诊断工具

### VSCode 内置工具

1. **开发者控制台:**
   - `Ctrl+Shift+P` > `Developer: Toggle Developer Tools`

2. **扩展日志:**
   - `Ctrl+Shift+P` > `Developer: Show Logs...` > Extension Host

3. **进程监控:**
   - `Ctrl+Shift+P` > `Developer: Show Running Extensions`

### 外部工具

1. **网络监控:**
   ```bash
   # 监控 WebSocket 连接
   netstat -an | grep 3457
   
   # 监控网络流量
   tcpdump -i lo port 3457
   ```

2. **性能分析:**
   ```bash
   # 监控进程性能
   top -p $(pgrep -f "Code")
   
   # 内存分析
   valgrind --tool=massif code
   ```

3. **日志分析:**
   ```bash
   # 实时查看日志
   tail -f ~/.vscode/logs/*/exthost*/output.log
   
   # 分析错误模式
   grep -i error ~/.vscode/logs/*/exthost*/output.log
   ```

### 调试配置

```json
{
  // launch.json
  "type": "extensionHost",
  "request": "launch",
  "name": "Debug Eggitor",
  "runtimeExecutable": "${execPath}",
  "args": [
    "--extensionDevelopmentPath=${workspaceFolder}"
  ],
  "outFiles": [
    "${workspaceFolder}/out/**/*.js"
  ]
}
```

## 日志分析

### 启用详细日志

```json
{
  "eggitor.logging.level": "debug",
  "eggitor.logging.outputToFile": true,
  "eggitor.logging.filePath": "${workspaceFolder}/logs/eggitor.log"
}
```

### 常见日志模式

1. **连接日志:**
   ```
   [INFO] WebSocket server started on port 3457
   [INFO] Client connected: TestClient
   [DEBUG] Received RPC: onMessageFromGame
   ```

2. **错误日志:**
   ```
   [ERROR] Failed to parse JSON-RPC message
   [WARN] Client disconnected unexpectedly
   [ERROR] Port 3457 already in use
   ```

3. **性能日志:**
   ```
   [DEBUG] Processing message took 15ms
   [WARN] Memory usage exceeded 100MB
   [INFO] Cleaned up 500 console entries
   ```

### 日志分析脚本

```bash
#!/bin/bash
# analyze-logs.sh

LOG_FILE="$1"

echo "=== Error Analysis ==="
grep -E "(ERROR|FATAL)" "$LOG_FILE" | tail -10

echo "=== Performance Issues ==="
grep -E "(slow|timeout|memory|performance)" "$LOG_FILE" | tail -10

echo "=== Connection Issues ==="
grep -E "(connection|connect|disconnect)" "$LOG_FILE" | tail -10
```

## 重置和恢复

### 完全重置扩展

1. **卸载扩展:**
   ```bash
   code --uninstall-extension eggitor
   ```

2. **清除缓存和配置:**
   ```bash
   # Windows
   rm -rf "%APPDATA%\Code\User\workspaceStorage\*eggitor*"
   rm -rf "%APPDATA%\Code\logs\*"
   
   # macOS
   rm -rf ~/Library/Application\ Support/Code/User/workspaceStorage/*eggitor*
   rm -rf ~/Library/Application\ Support/Code/logs/*
   
   # Linux
   rm -rf ~/.config/Code/User/workspaceStorage/*eggitor*
   rm -rf ~/.config/Code/logs/*
   ```

3. **重新安装:**
   ```bash
   code --install-extension eggitor-1.0.0.vsix
   ```

### 恢复默认配置

```json
{
  "eggitor.websocket.port": 3457,
  "eggitor.websocket.host": "0.0.0.0",
  "eggitor.websocket.autoStart": true,
  "eggitor.console.maxEntries": 1000,
  "eggitor.console.autoScroll": true,
  "eggitor.hierarchy.autoRefresh": true,
  "eggitor.hierarchy.expandDepth": 3,
  "eggitor.logging.level": "info"
}
```

### 备份和恢复

```bash
# 备份配置
cp ~/.vscode/User/settings.json ~/.vscode/User/settings.json.backup

# 恢复配置
cp ~/.vscode/User/settings.json.backup ~/.vscode/User/settings.json
```

## 技术支持

### 收集诊断信息

运行以下脚本收集诊断信息：

```bash
#!/bin/bash
# collect-diagnostics.sh

echo "=== System Information ==="
uname -a
code --version

echo "=== Extension Information ==="
code --list-extensions --show-versions | grep eggitor

echo "=== Network Information ==="
netstat -an | grep 3457

echo "=== Process Information ==="
ps aux | grep -E "(Code|eggitor)"

echo "=== Recent Logs ==="
tail -50 ~/.vscode/logs/*/exthost*/output.log 2>/dev/null || echo "No logs found"

echo "=== Configuration ==="
cat ~/.vscode/User/settings.json | grep -A 10 -B 5 "eggitor" || echo "No eggitor config found"
```

### 提交问题报告

包含以下信息：

1. **系统环境:**
   - 操作系统版本
   - VSCode 版本
   - Node.js 版本

2. **扩展信息:**
   - Eggitor 版本
   - 配置设置
   - 其他相关扩展

3. **问题描述:**
   - 详细的重现步骤
   - 预期行为 vs 实际行为
   - 错误消息或截图

4. **日志文件:**
   - VSCode 日志
   - 扩展日志
   - 系统日志 (如果相关)

### 联系方式

- **GitHub Issues:** [项目仓库 Issues 页面]
- **邮件支持:** support@eggitor.com
- **社区论坛:** [论坛链接]
- **文档网站:** [文档站点链接]

---

**提示:** 在联系技术支持之前，请先尝试本文档中的解决方案。大多数问题都可以通过重启 VSCode 或重置配置来解决。