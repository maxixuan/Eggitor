# Eggitor RPC 函数文档

本文档列出 Eggitor 插件与游戏编辑器之间通信的 RPC 函数。

## 目录

1. [编辑器 -> 游戏端调用](#编辑器---游戏端调用)
2. [游戏端 -> 编辑器调用](#游戏端---编辑器调用)

---

## 编辑器 -> 游戏端调用

以下函数由 VS Code 插件端发起，发送给游戏编辑器端执行。

### 1. get_game_data

获取游戏地图数据。

**参数 (params):** `{}` (空对象)

**返回值:** `Array`
- 地图数据数组，包含游戏中的各种数据项

**调用示例:**
```
函数名: get_game_data
参数: {}
```

---

### 2. on_focus_target

当用户在地图数据面板中聚焦某个项目时触发。

**参数 (params):** `Object`
```json
{
  "id": "number - 数据项ID",
  "name": "string - 数据项名称",
  "type": "string - 数据项类型"
}
```

**返回值:** 无

---

### 3. exec_editor_util

执行编辑器工具功能。

**参数 (params):** `Object`
```json
{
  "cmd": "string - 命令名称",
  "params": "object - 命令参数"
}
```

**返回值:** `string` - 执行结果

---

### 4. on_exec_lua_cmd

执行 Lua 命令。

**参数 (params):** `Object`
```json
{
  "cmd": "string - Lua命令内容",
  "platform": "string - 执行平台 (editor/client/server/framesync)"
}
```

**返回值:** 无 (结果通过日志返回)

**调用示例:**
```
函数名: on_exec_lua_cmd
参数: {"cmd": "print('hello')", "platform": "editor"}
```

---

### 5. on_lua_console_tip

请求 Lua 命令补全提示。

**参数 (params):** `Object`
```json
{
  "content": "string - 当前输入的命令内容",
  "tip_tag": "number - 提示标签",
  "platform": "string - 执行平台"
}
```

**返回值:** `Array` - 补全建议数组

---

### 6. on_workspace_connected

工作区连接通知。

**参数 (params):** `Object`
```json
{
  "path": "string - 工作区根目录路径",
  "vscode_dir": "string - VS Code 安装目录",
  "version": "string - 插件版本",
  "exclude_patterns": "Array - 排除的文件模式"
}
```

**返回值:** 无

---

### 7. on_sync_file

同步文件变更事件。

**参数 (params):** `Object`
```json
{
  "path": "string - 文件相对路径",
  "action": "string - 操作类型 (create/modify/delete)"
}
```

**返回值:** 无

---

### 8. on_sync_file_content

同步文件内容。

**参数 (params):** `Object`
```json
{
  "path": "string - 文件相对路径",
  "content": "string - 文件内容",
  "action": "string - 操作类型"
}
```

**返回值:** 无

---

### 9. on_get_msg_types

获取消息类型列表。

**参数 (params):** `{}` (空对象)

**返回值:** `Array`
- 消息类型数组，格式: `[[id, prefix, color], ...]`

---

### 10. on_get_msg_platforms

获取消息平台列表。

**参数 (params):** `{}` (空对象)

**返回值:** `Array`
- 消息平台数组，格式: `[[id, platform, value], ...]`

---

### 11. get_editor_utils

获取编辑器工具列表。

**参数 (params):** `{}` (空对象)

**返回值:** `Array`
- 编辑器工具数组，每个工具包含:
  ```json
  {
    "id": "string - 工具ID",
    "label": "string - 显示名称",
    "icon": "string - 图标名称",
    "contextValue": "string - 命令标识",
    "desc": "string - 描述"
  }
  ```

---

### 12. get_cmd_platforms

获取 Lua 命令执行平台列表。

**参数 (params):** `{}` (空对象)

**返回值:** `Array`
- 执行平台数组，格式: `[[platformType, platformName], ...]`

---

## 游戏端 -> 编辑器调用

以下函数由游戏编辑器端发起，VS Code 插件端接收处理。

### 1. onSaveLuaProject

保存 Lua 项目。

**参数 (params):** 无

**返回值:** 无

---

### 2. onMessageFromGame

从游戏端发送的消息。

**参数 (params):** `Object`
```json
{
  "type": "string - 消息类型 (info/warn/error/command)",
  "message": "string - 消息内容"
}
```

**返回值:** 无

---

### 3. onSyncDataFromGame

同步游戏数据。

**参数 (params):** `Object`
```json
{
  "map_data": "Array - 地图数据",
  "map_name": "string - 地图名称 (可选)"
}
```

**返回值:** 无

---

### 4. onSyncEditorUtils

同步编辑器工具列表。

**参数 (params):** `Object`
```json
{
  "utils": "Array - 工具列表"
}
```

**返回值:** 无

---

### 5. onSyncCmdPlatforms

同步 Lua 命令执行平台。

**参数 (params):** `Object`
```json
{
  "platforms": "Array - 平台列表"
}
```

**返回值:** 无

---

### 6. onSyncCodeMakerToken

同步 CodeMaker Token。

**参数 (params):** `Object`
```json
{
  "token": "string - Token内容"
}
```

**返回值:** 无

---

### 7. onLuaConsoleTipResult

Lua 控制台补全结果。

**参数 (params):** `Object`
```json
{
  "result": "Array - 补全建议",
  "tipTag": "number - 提示标签"
}
```

**返回值:** 无

---

### 8. setSyncContentEnabled

设置是否同步文件内容。

**参数 (params):** `Object`
```json
{
  "value": "boolean - 是否启用"
}
```

**返回值:** 无

---

## 函数调用面板使用示例

在函数调用面板中，可以直接调用上述函数。例如：

### 示例 1: 获取游戏数据
```
函数名: get_game_data
参数: {}
```

### 示例 2: 执行 Lua 命令
```
函数名: on_exec_lua_cmd
参数: {"cmd": "print('Hello World')", "platform": "editor"}
```

### 示例 3: 获取编辑器工具
```
函数名: get_editor_utils
参数: {}
```

### 示例 4: 自定义函数调用
```
函数名: [你游戏端定义的函数名]
参数: {"key": "value"}
```

---

## 注意事项

1. 调用前需要先连接游戏编辑器
2. 部分函数需要选择客户端后才能调用
3. 返回值格式可能因游戏端实现而异
