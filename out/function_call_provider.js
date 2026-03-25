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
exports.FunctionCallProvider = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
class FunctionCallProvider {
    _extensionUri;
    _extensionContext;
    _rpcHost;
    _selectedClientId;
    _view;
    _currentRequestId = null;
    _isVisible = false;
    static viewType = 'eggitor.explorer.function_call';
    onCallFunctionEmitter = new vscode.EventEmitter();
    onCallFunction = this.onCallFunctionEmitter.event;
    constructor(_extensionUri, _extensionContext, rpcHost) {
        this._extensionUri = _extensionUri;
        this._extensionContext = _extensionContext;
        this._rpcHost = rpcHost;
        this.registerCommands();
    }
    registerCommands() {
        const context = this._extensionContext;
        context.subscriptions.push(vscode.commands.registerCommand('eggitor.functionCall.show', () => {
            vscode.commands.executeCommand('setContext', 'eggitor.functionCall.visible', true);
            vscode.commands.executeCommand('eggitor.functionCall.focus');
        }));
        context.subscriptions.push(vscode.commands.registerCommand('eggitor.functionCall.hide', () => {
            vscode.commands.executeCommand('setContext', 'eggitor.functionCall.visible', false);
            context.workspaceState.update('eggitor.functionCall.visible', false);
        }));
    }
    setSelectedClientId(clientId) {
        this._selectedClientId = clientId;
    }
    resolveWebviewView(webviewView, context, _token) {
        this._view = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };
        webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);
        webviewView.webview.onDidReceiveMessage(message => {
            switch (message.type) {
                case 'callFunction':
                    this.handleCallFunction(message.functionName, message.params, message.isJsonPath);
                    break;
                case 'cancelCall':
                    this.cancelCall();
                    break;
                case 'exportResult':
                    this.exportResult(message.content, message.fileName);
                    break;
            }
        });
        webviewView.onDidChangeVisibility(() => {
            this._isVisible = webviewView.visible;
        });
    }
    async handleCallFunction(functionName, paramsStr, isJsonPath) {
        if (!this._selectedClientId) {
            this._view?.webview.postMessage({
                type: 'callResult',
                success: false,
                error: '请先选择连接的客户端'
            });
            return;
        }
        if (!functionName || functionName.trim() === '') {
            this._view?.webview.postMessage({
                type: 'callResult',
                success: false,
                error: '请输入函数名'
            });
            return;
        }
        let params = {};
        if (paramsStr && paramsStr.trim() !== '') {
            if (isJsonPath) {
                try {
                    const filePath = paramsStr.trim();
                    if (fs.existsSync(filePath)) {
                        const content = fs.readFileSync(filePath, 'utf8');
                        params = JSON.parse(content);
                    }
                    else {
                        this._view?.webview.postMessage({
                            type: 'callResult',
                            success: false,
                            error: `JSON文件不存在: ${filePath}`
                        });
                        return;
                    }
                }
                catch (error) {
                    this._view?.webview.postMessage({
                        type: 'callResult',
                        success: false,
                        error: `读取JSON文件失败: ${error.message}`
                    });
                    return;
                }
            }
            else {
                try {
                    params = JSON.parse(paramsStr);
                }
                catch (error) {
                    this._view?.webview.postMessage({
                        type: 'callResult',
                        success: false,
                        error: `JSON格式错误: ${error.message}`
                    });
                    return;
                }
            }
        }
        try {
            const requestId = this._rpcHost?.pendingRequests.size || 0;
            this._currentRequestId = requestId + 1;
            const result = await this._rpcHost?.callMethod(functionName.trim(), params, this._selectedClientId);
            this._currentRequestId = null;
            this._view?.webview.postMessage({
                type: 'callResult',
                success: true,
                result: result
            });
        }
        catch (error) {
            this._currentRequestId = null;
            this._view?.webview.postMessage({
                type: 'callResult',
                success: false,
                error: error.message
            });
        }
    }
    cancelCall() {
        if (this._currentRequestId !== null && this._rpcHost) {
            for (const [id, pending] of this._rpcHost.pendingRequests) {
                if (id === this._currentRequestId) {
                    pending.reject(new Error('用户取消调用'));
                    this._rpcHost.pendingRequests.delete(id);
                    break;
                }
            }
        }
        this._currentRequestId = null;
        this._view?.webview.postMessage({
            type: 'callResult',
            success: false,
            error: '已取消调用'
        });
    }
    async exportResult(content, defaultFileName) {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) {
            vscode.window.showErrorMessage('请先打开一个工作区');
            return;
        }
        const rootPath = workspaceFolders[0].uri.fsPath;
        const fileName = defaultFileName || 'function_result.json';
        const filePath = await vscode.window.showSaveDialog({
            defaultUri: vscode.Uri.joinPath(vscode.Uri.file(rootPath), fileName),
            filters: {
                'JSON': ['json'],
                'All Files': ['*']
            }
        });
        if (filePath) {
            try {
                await vscode.workspace.fs.writeFile(filePath, Buffer.from(content, 'utf8'));
                vscode.window.showInformationMessage(`结果已导出到: ${filePath.fsPath}`);
            }
            catch (error) {
                vscode.window.showErrorMessage(`导出失败: ${error.message}`);
            }
        }
    }
    _getHtmlForWebview(webview) {
        const scriptPathOnDisk = vscode.Uri.file(path.join(this._extensionUri.fsPath, 'media', 'function_call.js'));
        const scriptUri = webview.asWebviewUri(scriptPathOnDisk);
        const stylePathOnDisk = vscode.Uri.file(path.join(this._extensionUri.fsPath, 'media', 'function_call.css'));
        const styleUri = webview.asWebviewUri(stylePathOnDisk);
        const htmlPathOnDisk = path.join(this._extensionUri.fsPath, 'media', 'function_call.html');
        let htmlContent = fs.readFileSync(htmlPathOnDisk, 'utf-8');
        htmlContent = htmlContent.replace('{{scriptUri}}', scriptUri.toString());
        htmlContent = htmlContent.replace('{{styleUri}}', styleUri.toString());
        return htmlContent;
    }
}
exports.FunctionCallProvider = FunctionCallProvider;
