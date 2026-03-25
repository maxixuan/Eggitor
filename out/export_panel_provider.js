"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ExportPanelProvider = void 0;
// exportPanelProvider.ts
const vscode = __importStar(require("vscode"));
const websocket_service_1 = require("./websocket_service");
class ExportPanelProvider {
    _extensionUri;
    static viewType = 'eggitor.explorer.map_export';
    _view;
    _exportOptions = [];
    _rpcClient;
    constructor(_extensionUri, rpcClient) {
        this._extensionUri = _extensionUri;
        this._rpcClient = rpcClient;
        this._rpcClient?.onStatusChange(async (status) => {
            if (status === websocket_service_1.ConnectionStatus.CONNECTED) {
                const types = await this._rpcClient?.callMethod("get_export_types");
                console.log(types);
                this.updateOptions(types);
            }
            else {
                this.updateOptions([]);
            }
        });
    }
    resolveWebviewView(webviewView, context, _token) {
        this._view = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };
        // 初始化WebView内容
        this._updateWebview();
        // 处理来自WebView的消息
        webviewView.webview.onDidReceiveMessage(message => {
            switch (message.command) {
                case 'export':
                    this.handleExport(message.options);
                    return;
                case 'updateOption':
                    this.handleOptionUpdate(message.optionId, message.checked);
                    return;
                case 'requestOptions':
                    this.refreshOptions();
                    return;
                case 'exportAPI':
                    this.handleExportAPI();
                    return;
            }
        });
    }
    /**
     * 更新导出选项列表
     * @param options 新的选项数组
     */
    updateOptions(options) {
        this._exportOptions = options;
        this.refreshOptions();
    }
    /**
     * 添加新的导出选项
     * @param option 要添加的选项
     */
    addOption(option) {
        const existingIndex = this._exportOptions.findIndex(o => o.id === option.id);
        if (existingIndex >= 0) {
            this._exportOptions[existingIndex] = option;
        }
        else {
            this._exportOptions.push(option);
        }
        this.refreshOptions();
    }
    /**
     * 移除导出选项
     * @param optionId 要移除的选项ID
     */
    removeOption(optionId) {
        this._exportOptions = this._exportOptions.filter(o => o.id !== optionId);
        this.refreshOptions();
    }
    /**
     * 刷新WebView中的选项
     */
    refreshOptions() {
        if (this._view) {
            this._view.webview.postMessage({
                command: 'updateOptions',
                options: this._exportOptions
            });
        }
    }
    /**
     * 调用游戏编辑器端的导出数据
     */
    async handleExport(options) {
        if (this._rpcClient?.status !== websocket_service_1.ConnectionStatus.CONNECTED) {
            vscode.window.showErrorMessage(`导出错误:请先连接游戏编辑器`);
            return;
        }
        // 处理导出逻辑
        const selectOptions = [];
        for (const key in options) {
            if (options[key]) {
                selectOptions.push(key);
            }
        }
        try {
            const error = await this._rpcClient?.callMethod("export_data", { select_types: selectOptions });
            if (error) {
                vscode.window.showErrorMessage(`导出错误: " ${error}`);
                return;
            }
        }
        catch (error) {
            vscode.window.showErrorMessage(`导出错误: 请在输出窗口中查看详细日志"`);
            return;
        }
        vscode.window.showInformationMessage(`导出成功`);
    }
    /**
    * 调用游戏编辑器端的导出数据
    */
    async handleExportAPI() {
        if (this._rpcClient?.status !== websocket_service_1.ConnectionStatus.CONNECTED) {
            vscode.window.showErrorMessage(`导出API错误:请先连接游戏编辑器`);
            return;
        }
        try {
            const error = await this._rpcClient?.callMethod("export_api");
            if (error) {
                vscode.window.showErrorMessage(`导出API错误: ${error}`);
                return;
            }
        }
        catch (error) {
            vscode.window.showErrorMessage(`导出API错误 ${error}`);
            return;
        }
        vscode.window.showInformationMessage(`导出API成功`);
    }
    /**
     * 处理选项更新
     */
    handleOptionUpdate(optionId, checked) {
        const option = this._exportOptions.find(o => o.id === optionId);
        if (option) {
            option.checked = checked;
        }
    }
    /**
     * 更新整个WebView内容
     */
    _updateWebview() {
        if (this._view) {
            this._view.webview.html = this._getHtmlForWebview();
        }
    }
    _getHtmlForWebview() {
        // 将选项转换为JSON字符串，用于初始化
        const optionsJson = JSON.stringify(this._exportOptions);
        return `<!DOCTYPE html>
      <html lang="zh-CN">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body { padding: 10px; font-family: var(--vscode-font-family); }
          .option-group { margin-bottom: 15px; }
          .group-title { margin-top: 5px; margin-bottom: 5px; }
          .checkbox-label { display: block; margin: 5px 0; }
          button { 
            background-color: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            border: none;
            padding: 6px 14px;
            cursor: pointer;
            margin-top: 10px;
          }
        </style>
      </head>
      <body>
        <button id="exportAPIButton">导出API</button>
        <h3>导出选择</h3>
        <div id="options-container"></div>
        <button id="exportButton">导出</button>
        
        <script>
          const vscode = acquireVsCodeApi();
          let exportOptions = ${optionsJson};
          
          // 渲染选项
          function renderOptions() {
            const container = document.getElementById('options-container');
            container.innerHTML = '';
            
            // 按组分类选项
            const groups = {};
            exportOptions.forEach(option => {
              const group = option.group || '其他';
              if (!groups[group]) {
                groups[group] = [];
              }
              groups[group].push(option);
            });
            
            // 渲染每个组
            Object.keys(groups).forEach(group => {
              // 添加组标题
              const groupTitle = document.createElement('h4');
              groupTitle.className = 'group-title';
              groupTitle.textContent = group;
              container.appendChild(groupTitle);
              
              // 添加组内选项
              const groupDiv = document.createElement('div');
              groupDiv.className = 'option-group';
              
              groups[group].forEach(option => {
                const label = document.createElement('label');
                label.className = 'checkbox-label';
                
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.id = option.id;
                checkbox.checked = option.checked;
                checkbox.addEventListener('change', (e) => {
                  // 将更改发送回扩展
                  vscode.postMessage({
                    command: 'updateOption',
                    optionId: option.id,
                    checked: e.target.checked
                  });
                });
                
                label.appendChild(checkbox);
                label.appendChild(document.createTextNode(' ' + option.label));
                groupDiv.appendChild(label);
              });
              
              container.appendChild(groupDiv);
            });
          }
          
          // 初始渲染
          renderOptions();
          
          // 处理来自扩展的消息
          window.addEventListener('message', event => {
            const message = event.data;
            
            switch (message.command) {
              case 'updateOptions':
                exportOptions = message.options;
                renderOptions();
                break;
            }
          });
          
          // 导出按钮
          document.getElementById('exportButton').addEventListener('click', () => {
            // 收集当前选中的选项
            const selectedOptions = {};
            exportOptions.forEach(option => {
              const checkbox = document.getElementById(option.id);
              if (checkbox) {
                selectedOptions[option.id] = checkbox.checked;
              }
            });
            
            vscode.postMessage({
              command: 'export',
              options: selectedOptions
            });
          });
          // 导出API按钮
          document.getElementById('exportAPIButton').addEventListener('click', () => {
            vscode.postMessage({
              command: 'exportAPI',
            });
          });

          
          // 请求最新的选项数据
          vscode.postMessage({ command: 'requestOptions' });
        </script>
      </body>
      </html>`;
    }
}
exports.ExportPanelProvider = ExportPanelProvider;
//# sourceMappingURL=export_panel_provider.js.map