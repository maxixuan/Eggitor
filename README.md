# 蛋仔开发助手（Eggitor VSCode Extension）

[![Version](https://img.shields.io/badge/version-0.3.3-blue.svg)](https://github.com/your-repo/eggitor)
[![VSCode](https://img.shields.io/badge/VSCode-1.80.0+-purple.svg)](https://code.visualstudio.com/)

蛋仔开发助手是专为蛋仔PC编辑器开发设计，提供实时文件同步、WebSocket 通信、控制台调试和游戏数据管理等功能。

> 此为魔改版 详细介绍见b站视频

## ✨ 核心功能

### 🔄 实时文件同步
- 与蛋仔编辑器实时同步脚本文件
- 智能监控文件更改（创建、修改、删除）
- 支持多种文件类型，可在 `egg.json` 中配置
- 双向同步确保代码一致性

### 🖥️ 控制台调试
- **Eggitor控制台**：支持发送指令到客户端执行
- **日志管理**：支持日志过滤、搜索和分类显示
- **实时监控**：查看游戏引擎输出的所有日志信息
- **多级别日志**：支持 debug、info、warn、error 等级别

### 🎮 游戏数据管理
- **层次结构面板**：展示游戏地图数据和场景节点树
- **预设管理**：查看和管理游戏预设资源
- **对象操作**：复制 ID/名称，单击聚焦游戏对象
- **数据同步**：实时同步游戏状态和玩家数据

### ⚡ 开发工具集成
- **侧边栏功能**：调用游戏端方法（导出数据、运行游戏、重载脚本）
- **命令面板**：快捷访问所有功能
- **快捷键支持**：提高开发效率
- **WebSocket 通信**：基于 JSON-RPC 2.0 的稳定通信协议
- **多客户端支持**：支持多个蛋仔编辑器同时连接，客户端持久化身份识别

## 📋 系统要求

- **VSCode 版本**: 1.80.0 或更高版本

## 🚀 快速开始

### 1. 安装扩展
```bash
# 从 VSIX 文件手动安装
code --install-extension eggitor.vsix

# 或通过 蛋仔PC编辑器自动安装
```

### 2. 连接蛋仔编辑器
1. 启动蛋仔 PC 编辑器
2. 在编辑器中选择：**LUA → 蛋仔开发助手**
3. 点击 **连接** 按钮
4. 验证 VSCode 中显示连接成功状态

### 3. 文档
**[查看工坊手册](https://u5.gsf.netease.com/eggy_manual_3068736/pc_md/lua/lua_eggitor.html)**