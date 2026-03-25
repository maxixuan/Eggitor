const vscode = acquireVsCodeApi();

const outputElement = document.getElementById('output');
const inputElement = document.getElementById('input');
const suggestionsElement = document.getElementById('suggestions');
const topContainer = document.getElementById('top-container');
const filterContainer = document.getElementById('filter-container');
const clearButton = document.getElementById('clear-button');
const autoScrollButton = document.getElementById('auto-scroll-button');
const searchInput = document.getElementById('search-input');
const searchClear = document.getElementById('search-clear');
const searchNavigation = document.getElementById('search-navigation');
const searchCount = document.getElementById('search-count');
const searchPrevButton = document.getElementById('search-prev');
const searchNextButton = document.getElementById('search-next');

// 默认的过滤选项，只保留 VSCODE，其他的由后端 messageFilters 动态更新
let filterOptions = [
    { id: 4, label: 'VSCODE', value: 'vscode' },
]

// 更新过滤选项
function updateFilterOptions(messageFilters) {
    // 将后端的 messageFilters 转换为前端的 filterOptions 格式
    filterOptions = messageFilters.map(filter => ({
        id: filter.id,
        label: filter.label,  // 使用后端传递的 label
        value: filter.value
    }));
    
    // 重置选中状态，默认全选
    selectedFilters = new Set(filterOptions.map(o => o.value));
    
    // 重新渲染过滤器UI
    const filterOptionsContainer = document.getElementById('filterOptionsList');
    if (filterOptionsContainer) {
        renderFilterOptionsList(filterOptions, filterOptionsContainer);
    }
    
    // 更新过滤器头部显示
    updateFilterHeaderText();
    
    // 更新CSS过滤状态
    updateFilterDataState();
}

// 更新客户端过滤器
function updateClientFilter(newSelectedClientId) {
    selectedClientId = newSelectedClientId;
    applyClientFilter();
}

// 应用客户端过滤器
function applyClientFilter() {
    // 确保DOM元素存在
    const outputEl = outputElement || document.getElementById('output');
    if (!outputEl) {
        console.warn('输出容器未找到，无法应用客户端过滤');
        return;
    }
    
    const logLines = outputEl.querySelectorAll('.log-line');
    
    logLines.forEach(logLine => {
        const clientId = logLine.getAttribute('data-client-id');
        const shouldShow = !selectedClientId || 
                          clientId === 'default' || 
                          clientId === selectedClientId;
        
        if (shouldShow) {
            logLine.classList.remove('hidden-by-client-filter');
        } else {
            logLine.classList.add('hidden-by-client-filter');
        }
    });
}

const levelFilterOptions = [
    { id: 1, label: '信息', value: 'info' },
    { id: 2, label: '警告', value: 'warn' },
    { id: 3, label: '错误', value: 'error' },
    { id: 4, label: '命令', value: 'command' },
]

let selectedFilters = new Set(filterOptions.map(o => o.value));
let selectedLevels = new Set(levelFilterOptions.map(o => o.value));

// 命令历史相关变量
let commandHistory = [];
let historyCursor = -1;

// 自动补全相关变量
let suggestions = [];
let selectedSuggestionIndex = -1;
let userInputBeforeSuggestion = '';

// 文件路径正则表达式
// const filePathRegex = /((?:[a-zA-Z]:)?[\\\/]?(?:[\\.\\w\\-\\s]+[\\\/])+[\\.\\w\\-\\s]+)/g;
// const filePathRegex = /([A-Za-z0-9_\\\\/]+\\.lua):(\\d+)/g;
const filePathRegex = /([A-Za-z0-9_\\\/.\-]+\.lua):(\d+)/g;

// 创建包含文件路径链接的内容元素
function createContentWithFileLinks(text) {
    const content = document.createElement('span');
    content.className = 'log-content';
    content.style.whiteSpace = 'pre';
    
    // 重置正则表达式状态
    filePathRegex.lastIndex = 0;
    
    let lastIndex = 0;
    let match;
    
    while ((match = filePathRegex.exec(text)) !== null) {
        // 添加匹配前的文本
        if (match.index > lastIndex) {
            content.appendChild(document.createTextNode(
                text.substring(lastIndex, match.index)
            ));
        }
        
        // 添加文件链接
        const filePath = match[1];
        const fileLine = match[2];
        const link = document.createElement('a');
        link.className = 'file-link';
        link.textContent = match[0];
        link.onclick = ((path) => {
            return () => {
                vscode.postMessage({
                    type: 'openFile',
                    file: path,
                    line: parseInt(fileLine)
                });
            };
        })(filePath);
        content.appendChild(link);
        
        lastIndex = match.index + match[0].length;
    }
    
    // 添加剩余的文本
    if (lastIndex < text.length) {
        content.appendChild(document.createTextNode(text.substring(lastIndex)));
    }
    
    return content;
}

// 状态保存与恢复功能
let isFirstLoad = true;

// 搜索相关变量
let searchQuery = '';
let searchMatches = [];
let currentMatchIndex = -1;

// 自动滚动相关变量
let autoScrollEnabled = true;
let isUserScrolling = false;
let scrollTimeout = null;

// 客户端过滤相关变量
let selectedClientId = undefined; // 当前选中的客户端ID

// 更新筛选状态
function updateFilterDataState() {
    // 更新 body class
    filterOptions.forEach(option => {
        if (selectedFilters.has(option.value)) {
            document.body.classList.add('show-' + option.value);
        } else {
            document.body.classList.remove('show-' + option.value);
        }
    });

    updateFilterHeaderText();
    updateFilterSelectAllState();
    
    // 当过滤器改变时，重新计算搜索结果
    if (searchQuery && searchQuery.trim().length > 0) {
        performSearch();
        updateSearchNavigation();
    }
}

function updateFilterSelectAllState() {
    const selectAllCheckbox = document.getElementById('filterSelectAll');
    if (selectAllCheckbox) {
        selectAllCheckbox.checked = selectedFilters.size === filterOptions.length;
    }
}

function updateFilterHeaderText() {
    const headerText = document.querySelector('.dropdown-header span');
    if (!headerText) return;

    if (selectedFilters.size === 0) {
        headerText.textContent = '无来源';
    } else if (selectedFilters.size === filterOptions.length) {
        headerText.textContent = '所有来源';
    } else {
        const selectedLabels = filterOptions
            .filter(option => selectedFilters.has(option.value))
            .map(option => option.label);

        if (selectedLabels.length <= 2) {
            headerText.textContent = selectedLabels.join(', ');
        } else {
            headerText.textContent = `${selectedLabels.length} 个来源`;
        }
    }
}

// 更新级别筛选状态
function updateLevelFilterState() {
    // 更新 body class
    levelFilterOptions.forEach(option => {
        if (selectedLevels.has(option.value)) {
            document.body.classList.add('show-' + option.value);
        } else {
            document.body.classList.remove('show-' + option.value);
        }
    });

    updateLevelFilterHeaderText();
    updateLevelFilterSelectAllState();
    
    // 当过滤器改变时，重新计算搜索结果
    if (searchQuery && searchQuery.trim().length > 0) {
        performSearch();
        updateSearchNavigation();
    }
}

function updateLevelFilterSelectAllState() {
    const selectAllCheckbox = document.getElementById('levelFilterSelectAll');
    if (selectAllCheckbox) {
        selectAllCheckbox.checked = selectedLevels.size === levelFilterOptions.length;
    }
}

function updateLevelFilterHeaderText() {
    const headerText = document.querySelector('#levelFilterContainer .dropdown-header span');
    if (!headerText) return;

    if (selectedLevels.size === 0) {
        headerText.textContent = '无级别';
    } else if (selectedLevels.size === levelFilterOptions.length) {
        headerText.textContent = '所有级别';
    } else {
        const selectedLabels = levelFilterOptions
            .filter(option => selectedLevels.has(option.value))
            .map(option => option.label);

        if (selectedLabels.length <= 2) {
            headerText.textContent = selectedLabels.join(', ');
        } else {
            headerText.textContent = `${selectedLabels.length} 个级别`;
        }
    }
}

// 渲染选项列表
function renderFilterOptionsList(items, container) {
    const listContainer = container || document.getElementById('filterOptionsList');
    if (!listContainer) return;

    listContainer.innerHTML = '';
    items.forEach(item => {
        const itemElement = document.createElement('div');
        itemElement.className = 'dropdown-item';
        itemElement.innerHTML =
            '<label class="checkbox-container">' +
            '<input type="checkbox" value="' + item.value + '" ' +
            (selectedFilters.has(item.value) ? 'checked' : '') + '>' +
            '<span>' + item.label + '</span>' +
            '</label>';
        listContainer.appendChild(itemElement);
        // 添加复选框事件监听
        const checkbox = itemElement.querySelector('input[type="checkbox"]');
        checkbox.addEventListener('change', (e) => {
            if (e.target.checked) {
                selectedFilters.add(item.value);
            }
            else {
                selectedFilters.delete(item.value);
            }
            updateFilterDataState();
            updateFilterSelectAllState();
        });
    })
}

function createLogFilterElement() {
    if (!filterContainer) {
        return;
    }
    // 创建容器
    const logFilterContainer = document.createElement('div');
    logFilterContainer.className = 'dropdown-container';
    // 插入到过滤器容器中
    filterContainer.appendChild(logFilterContainer);
    // 创建头部
    const header = document.createElement('div');
    header.className = 'dropdown-header';
    header.innerHTML = [
        '<span>所有消息</span>',
        '<svg class="dropdown-icon" viewBox="0 0 16 16">',
        '<path fill="currentColor" d="M4.5 6L8 9.5L11.5 6H4.5z"/>',
        '</svg>'
    ].join('');
    // 创建下拉内容
    const content = document.createElement('div');
    content.className = 'dropdown-content';
    // 创建全选复选框
    const selectAll = document.createElement('div');
    selectAll.className = 'select-all';
    selectAll.innerHTML = [
        '<label class="checkbox-container">',
        '	<input type="checkbox" id="filterSelectAll">',
        '	<span>全选</span>',
        '</label>'
    ].join('');
    // 创建选项列表
    const optionsList = document.createElement('div');
    optionsList.id = 'filterOptionsList';
    // 将所有部分添加到内容中
    content.appendChild(selectAll);
    content.appendChild(optionsList);
    // 将头部和内容添加到容器中
    logFilterContainer.appendChild(header);
    logFilterContainer.appendChild(content);
    // 添加事件监听器
    header.addEventListener('click', () => {
        content.classList.toggle('show');
    });
    // 点击外部关闭下拉框
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.dropdown-container')) {
            content.classList.remove('show');
        }
    });
    renderFilterOptionsList(filterOptions, optionsList);
    updateFilterDataState(); // 初始化 body class

    // 全选复选框事件
    const selectAllCheckbox = document.getElementById('filterSelectAll');
    selectAllCheckbox.addEventListener('change', (e) => {
        const checkboxes = optionsList.querySelectorAll('input[type="checkbox"]');
        checkboxes.forEach(checkbox => {
            checkbox.checked = e.target.checked;
            if (e.target.checked) {
                selectedFilters.add(checkbox.value);
            }
            else {
                selectedFilters.delete(checkbox.value);
            }
        });
        updateFilterDataState();
    });
}

function createLevelFilterElement() {
    if (!filterContainer) {
        return;
    }
    // 创建容器
    const levelFilterContainer = document.createElement('div');
    levelFilterContainer.id = 'levelFilterContainer';
    levelFilterContainer.className = 'dropdown-container';
    // 插入到过滤器容器中
    filterContainer.appendChild(levelFilterContainer);
    // 创建头部
    const header = document.createElement('div');
    header.className = 'dropdown-header';
    header.innerHTML = [
        '<span>所有级别</span>',
        '<svg class="dropdown-icon" viewBox="0 0 16 16">',
        '<path fill="currentColor" d="M4.5 6L8 9.5L11.5 6H4.5z"/>',
        '</svg>'
    ].join('');
    // 创建下拉内容
    const content = document.createElement('div');
    content.className = 'dropdown-content';

    // 创建全选复选框
    const selectAll = document.createElement('div');
    selectAll.className = 'select-all';
    selectAll.innerHTML = [
        '<label class="checkbox-container">',
        '	<input type="checkbox" id="levelFilterSelectAll">',
        '	<span>全选</span>',
        '</label>'
    ].join('');

    // 创建选项列表
    const optionsList = document.createElement('div');

    levelFilterOptions.forEach(item => {
        const itemElement = document.createElement('div');
        itemElement.className = 'dropdown-item';
        itemElement.innerHTML =
            '<label class="checkbox-container">' +
            '<input type="checkbox" value="' + item.value + '" ' +
            (selectedLevels.has(item.value) ? 'checked' : '') + '>' +
            '<span>' + item.label + '</span>' +
            '</label>';
        optionsList.appendChild(itemElement);

        // 添加复选框事件监听
        const checkbox = itemElement.querySelector('input[type="checkbox"]');
        checkbox.addEventListener('change', (e) => {
            if (e.target.checked) {
                selectedLevels.add(item.value);
            }
            else {
                selectedLevels.delete(item.value);
            }
            updateLevelFilterState();
        });
    });

    // 将所有部分添加到内容中
    content.appendChild(selectAll);
    content.appendChild(optionsList);
    // 将头部和内容添加到容器中
    levelFilterContainer.appendChild(header);
    levelFilterContainer.appendChild(content);
    // 添加事件监听器
    header.addEventListener('click', () => {
        content.classList.toggle('show');
    });
    // 点击外部关闭下拉框
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#levelFilterContainer')) {
            content.classList.remove('show');
        }
    });

    // 全选复选框事件
    const selectAllCheckbox = document.getElementById('levelFilterSelectAll');
    selectAllCheckbox.addEventListener('change', (e) => {
        const checkboxes = optionsList.querySelectorAll('input[type="checkbox"]');
        checkboxes.forEach(checkbox => {
            checkbox.checked = e.target.checked;
            if (e.target.checked) {
                selectedLevels.add(checkbox.value);
            }
            else {
                selectedLevels.delete(checkbox.value);
            }
        });
        updateLevelFilterState();
    });

    updateLevelFilterState();
}

createLogFilterElement();
createLevelFilterElement();
topContainer.style.display = 'flex';

// 清除按钮事件
if (clearButton) {
    clearButton.addEventListener('click', () => {
        // 清空前端显示
        outputElement.innerHTML = '';
        // 清空搜索状态
        clearSearch();
        // 调用后端的 clearConsole 接口
        vscode.postMessage({
            type: 'clearConsole'
        });
    });
}

// 搜索功能
if (searchInput) {
    // 搜索输入事件
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        performSearch();
        updateSearchNavigation();
    });

    // 回车键搜索下一个
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (searchMatches.length > 0) {
                if (e.shiftKey) {
                    navigateToPrevMatch();
                } else {
                    navigateToNextMatch();
                }
            }
        } else if (e.key === 'Escape') {
            clearSearch();
            // 失去焦点，返回到命令输入框
            if (inputElement) {
                inputElement.focus();
            }
        }
    });
}

if (searchClear) {
    searchClear.addEventListener('click', () => {
        clearSearch();
    });
}

// 搜索导航按钮事件
if (searchPrevButton) {
    searchPrevButton.addEventListener('click', () => {
        if (searchMatches.length > 0) {
            navigateToPrevMatch();
        }
    });
}

if (searchNextButton) {
    searchNextButton.addEventListener('click', () => {
        if (searchMatches.length > 0) {
            navigateToNextMatch();
        }
    });
}

// 全局键盘快捷键
document.addEventListener('keydown', (e) => {
    // Ctrl+F 聚焦搜索框
    if (e.ctrlKey && e.key === 'f') {
        e.preventDefault();
        if (searchInput) {
            searchInput.focus();
            searchInput.select(); // 选中已有内容，方便用户直接替换
        }
    }
});

function showLogFilterElement(isShow) {
    if (!topContainer) {
        return;
    }
    if (isShow) {
        topContainer.style.display = 'flex';
    }
    else {
        topContainer.style.display = 'none';
    }
}

// 渲染命令行平台选择
function renderCommandPlatformSelect(platformTypes, selectPlatform) {
    const platformSelect = document.querySelector('.command-platform-select');
    platformSelect.innerHTML = '';
    platformOptions = platformTypes;
    platformOptions.forEach(option => {
        const optionElement = document.createElement('option');
        optionElement.value = option.value;
        optionElement.textContent = option.label;
        platformSelect.appendChild(optionElement);
    });
    platformSelect.value = selectPlatform;
    platformSelect.addEventListener('change', (e) => {
        vscode.postMessage({
            type: 'updateCommandPlatform',
            commandPlatform: e.target.value
        });
    })
}


// Lua Table 检测函数
function detectLuaTable(text) {
    const trimmed = text.trim();

    // 基本格式检查
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) {
        return false;
    }

    // 检查括号是否匹配
    let braceCount = 0;
    let inString = false;
    let stringChar = null;

    for (let i = 0; i < trimmed.length; i++) {
        const char = trimmed[i];

        if (!inString) {
            if (char === '"' || char === "'") {
                inString = true;
                stringChar = char;
            } else if (char === '{') {
                braceCount++;
            } else if (char === '}') {
                braceCount--;
                if (braceCount < 0) return false;
            }
        } else {
            if (char === stringChar && (i === 0 || trimmed[i - 1] !== '\\')) {
                inString = false;
                stringChar = null;
            }
        }
    }

    // 括号必须匹配且不能在字符串中未闭合
    return braceCount === 0 && !inString;
}

// 改进的Lua Table解析器
function parseLuaTable(text) {
    try {
        const cleanText = text.trim();
        if (!cleanText.startsWith('{') || !cleanText.endsWith('}')) {
            return null;
        }

        const content = cleanText.slice(1, -1).trim();
        if (!content) {
            return {};
        }

        return parseLuaTableContent(content);
    } catch (error) {
        console.warn('Lua table parsing failed:', error);
        return null;
    }
}

// 解析Lua表内容
function parseLuaTableContent(content) {
    const result = {};
    let arrayIndex = 1;
    let i = 0;

    while (i < content.length) {
        // 跳过空白字符和逗号
        while (i < content.length && (/\s|,/.test(content[i]))) {
            i++;
        }

        if (i >= content.length) break;

        let key = null;
        let value = null;

        // 检查是否为方括号键名格式 [key] = value
        if (content[i] === '[') {
            const bracketMatch = content.substr(i).match(/^\[([^\]]+)\]\s*=\s*/);
            if (bracketMatch) {
                let bracketKey = bracketMatch[1].trim();
                // 处理数字键
                if (/^\d+$/.test(bracketKey)) {
                    key = parseInt(bracketKey);
                } else if (bracketKey.startsWith('"') && bracketKey.endsWith('"')) {
                    key = bracketKey.slice(1, -1);
                } else if (bracketKey.startsWith("'") && bracketKey.endsWith("'")) {
                    key = bracketKey.slice(1, -1);
                } else {
                    key = bracketKey;
                }
                i += bracketMatch[0].length;
            }
        }
        // 检查是否为普通键名格式 key = value
        else {
            // 更宽松的键名匹配，支持中文字符和特殊符号
            // 匹配非空白、非等号、非逗号、非大括号的字符作为键名
            const keyMatch = content.substr(i).match(/^([^\s=,{}]+)\s*=\s*/);
            if (keyMatch) {
                let keyName = keyMatch[1].trim();
                // 如果键名被引号包围，去掉引号
                if ((keyName.startsWith('"') && keyName.endsWith('"')) || 
                    (keyName.startsWith("'") && keyName.endsWith("'"))) {
                    keyName = keyName.slice(1, -1);
                }
                key = keyName;
                i += keyMatch[0].length;
            } else {
                // 数组式元素，使用数字索引
                key = arrayIndex++;
            }
        }

        // 跳过空白字符
        while (i < content.length && /\s/.test(content[i])) {
            i++;
        }

        // 解析值
        const valueResult = parseValue(content, i);
        if (valueResult) {
            value = valueResult.value;
            i = valueResult.nextIndex;
        } else {
            break;
        }

        result[key] = value;

        // 跳过逗号和空白字符
        while (i < content.length && (/\s|,/.test(content[i]))) {
            i++;
        }
    }

    return result;
}

// 解析单个值
function parseValue(content, startIndex) {
    let i = startIndex;

    // 跳过空白字符
    while (i < content.length && /\s/.test(content[i])) {
        i++;
    }

    if (i >= content.length) return null;

    const char = content[i];

    // 字符串值
    if (char === '"' || char === "'") {
        return parseStringValue(content, i, char);
    }

    // 嵌套表
    if (char === '{') {
        return parseNestedTable(content, i);
    }

    // 数字、布尔值、nil等
    return parseLiteralValue(content, i);
}

// 解析字符串值
function parseStringValue(content, startIndex, quote) {
    let i = startIndex + 1;
    let value = '';

    while (i < content.length) {
        if (content[i] === quote) {
            return {
                value: value,
                nextIndex: i + 1
            };
        } else if (content[i] === '\\' && i + 1 < content.length) {
            // 处理转义字符
            const nextChar = content[i + 1];
            switch (nextChar) {
                case 'n': value += '\n'; break;
                case 't': value += '\t'; break;
                case 'r': value += '\r'; break;
                case '\\': value += '\\'; break;
                case '"': value += '"'; break;
                case "'": value += "'"; break;
                default: value += nextChar; break;
            }
            i += 2;
        } else {
            value += content[i];
            i++;
        }
    }

    return null; // 未闭合的字符串
}

// 解析嵌套表
function parseNestedTable(content, startIndex) {
    let i = startIndex;
    let braceCount = 0;
    let tableContent = '';

    while (i < content.length) {
        const char = content[i];
        if (char === '{') {
            braceCount++;
        } else if (char === '}') {
            braceCount--;
        }

        tableContent += char;
        i++;

        if (braceCount === 0) {
            break;
        }
    }

    if (braceCount !== 0) {
        return null; // 未闭合的表
    }

    const nestedTable = parseLuaTable(tableContent);
    return {
        value: nestedTable,
        nextIndex: i
    };
}

// 解析字面量值（数字、布尔值、nil等）
function parseLiteralValue(content, startIndex) {
    let i = startIndex;
    let value = '';
    let parenCount = 0;
    let inString = false;
    let stringChar = '';

    // 检查是否是 function: 地址格式的开始
    const functionMatch = content.substr(startIndex).match(/^function:\s*[0-9A-Fa-f]+/i);
    if (functionMatch) {
        // 直接返回完整的 function: 地址
        return { 
            value: functionMatch[0], 
            nextIndex: startIndex + functionMatch[0].length 
        };
    }

    // 改进的值解析逻辑，支持带括号的对象值
    while (i < content.length) {
        const char = content[i];
        
        // 处理字符串
        if (!inString && (char === '"' || char === "'")) {
            inString = true;
            stringChar = char;
        } else if (inString && char === stringChar) {
            inString = false;
            stringChar = '';
        }
        
        // 如果在字符串内，直接添加字符
        if (inString) {
            value += char;
            i++;
            continue;
        }
        
        // 处理括号
        if (char === '(') {
            parenCount++;
        } else if (char === ')') {
            parenCount--;
        }
        
        // 如果遇到逗号或大括号，且不在括号内，则停止
        if (parenCount === 0 && /[,}]/.test(char)) {
            break;
        }
        
        // 对于空白字符，需要向前查看以决定是否停止
        if (parenCount === 0 && /\s/.test(char)) {
            // 检查是否是值的结束（下一个有效字符是逗号、大括号或字符串结束）
            let nextIndex = i + 1;
            while (nextIndex < content.length && /\s/.test(content[nextIndex])) {
                nextIndex++;
            }
            
            if (nextIndex >= content.length || /[,}]/.test(content[nextIndex])) {
                // 这是值的结束
                break;
            }
        }
        
        value += char;
        i++;
    }

    value = value.trim();

    // 转换值
    if (value === 'true') {
        return { value: true, nextIndex: i };
    } else if (value === 'false') {
        return { value: false, nextIndex: i };
    } else if (value === 'nil') {
        return { value: null, nextIndex: i };
    } else if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(value)) {
        return { value: parseFloat(value), nextIndex: i };
    } else if (value.match(/^function\s*\(/) || value.match(/^function:\s*[0-9A-Fa-f]+$/i)) {
        // 匹配 function(...) 或 function: 地址 格式
        return { value: value, nextIndex: i };
    } else {
        // 其他情况保持原样（包括像 Vector3(1.000, 1.0000, 1.000) 这样的对象值）
        return { value: value, nextIndex: i };
    }
}

// 创建Lua Table树形显示
function createLuaTableView(tableData, originalText = '') {
    const container = document.createElement('div');
    container.className = 'lua-table-container';

    if (typeof tableData !== 'object' || tableData === null) {
        container.textContent = String(tableData);
        return container;
    }

    const keys = Object.keys(tableData);

    // 如果是空表，直接显示 {}
    if (keys.length === 0) {
        const emptyTable = document.createElement('span');
        emptyTable.textContent = '{}';
        emptyTable.className = 'empty-table root-empty';
        container.appendChild(emptyTable);
        return container;
    }

    // 非空表的处理
    // 改进数组检测：检查是否所有的键都是连续的数字（从1开始）
    // 只有当所有键都是纯数字字符串或数字类型时，才认为是数组
    const numericKeys = keys.filter(key => {
        const keyStr = key.toString();
        return /^\d+$/.test(keyStr);
    }).map(key => parseInt(key.toString()));
    
    const isArray = numericKeys.length === keys.length &&
        numericKeys.length > 0 &&
        numericKeys.sort((a, b) => a - b).every((key, index) => key === index + 1);

    // 创建折叠头部显示 ▶ {...}
    const header = document.createElement('span');
    header.className = 'table-header';

    const toggle = document.createElement('span');
    toggle.className = 'table-toggle';

    const preview = document.createElement('span');
    preview.className = 'table-preview';
    preview.textContent = '{...}';

    header.appendChild(toggle);
    header.appendChild(preview);

    // 创建展开后的详细内容
    const detailsContainer = document.createElement('span');
    detailsContainer.className = 'table-details';

    // 添加开始大括号（直接在header后面）
    const openBrace = document.createElement('span');
    openBrace.textContent = '{';
    openBrace.className = 'table-brace inline';
    detailsContainer.appendChild(openBrace);

    // 添加表项容器
    const itemsContainer = document.createElement('div');
    itemsContainer.className = 'table-items';

    keys.forEach((key) => {
        const value = tableData[key];
        const itemElement = createTableItem(key, value, isArray, true);
        itemsContainer.appendChild(itemElement);
    });

    detailsContainer.appendChild(itemsContainer);

    // 添加结束大括号（与表项在同一容器中）
    const closeBrace = document.createElement('span');
    closeBrace.textContent = '}';
    closeBrace.className = 'table-brace end-brace';
    itemsContainer.appendChild(closeBrace);

    // 添加点击事件
    header.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleRootTable(toggle, detailsContainer, preview);
    });

    container.appendChild(header);
    container.appendChild(detailsContainer);

    return container;
}

// 创建单个表项元素
function createTableItem(key, value, isArrayKey, isChild) {
    const itemElement = document.createElement('div');
    itemElement.className = isChild ? 'table-item' : 'table-item root';

    // 创建键名
    const keyElement = document.createElement('span');
    keyElement.className = 'table-key';
    keyElement.textContent = isArrayKey ? '[' + key + ']' : key;

    // 创建值元素
    const valueElement = document.createElement('span');
    valueElement.className = 'table-value';

    // 创建等号元素
    const equalSign = document.createElement('span');
    equalSign.textContent = ' = ';
    equalSign.className = 'equal-sign';

    if (typeof value === 'object' && value !== null) {
        // 对象类型 - 首先检查是否为空表
        const childKeys = Object.keys(value);

        // 如果是空表，直接显示 {}
        if (childKeys.length === 0) {
            const emptyTable = document.createElement('span');
            emptyTable.textContent = '{}';
            emptyTable.className = 'empty-table';
            valueElement.appendChild(emptyTable);
        } else {
            // 非空表 - 创建内联折叠显示
            // 改进子数组检测：只有当所有键都是纯数字时才认为是数组
            const childNumericKeys = childKeys.filter(key => {
                const keyStr = key.toString();
                return /^\d+$/.test(keyStr);
            }).map(key => parseInt(key.toString()));
            
            const isChildArray = childNumericKeys.length === childKeys.length &&
                childNumericKeys.length > 0 &&
                childNumericKeys.sort((a, b) => a - b).every((key, index) => key === index + 1);

            // 创建内联折叠结构
            const inlineContainer = document.createElement('span');
            inlineContainer.className = 'inline-table-container';

            // 创建切换按钮
            const toggle = document.createElement('span');
            toggle.className = 'table-toggle inline-toggle';

            // 创建折叠预览
            const preview = document.createElement('span');
            preview.className = 'inline-preview';
            preview.textContent = '{...}';

            // 创建展开内容容器
            const expandedContent = document.createElement('span');
            expandedContent.className = 'inline-expanded-content';

            // 添加开始大括号（内联，紧跟toggle）
            const openBrace = document.createElement('span');
            openBrace.textContent = '{';
            openBrace.className = 'inline-brace inline';

            // 创建子项容器
            const childItemsContainer = document.createElement('div');
            childItemsContainer.className = 'inline-child-items';

            // 添加子项
            childKeys.forEach(childKey => {
                const childValue = value[childKey];
                const childItem = createTableItem(childKey, childValue, isChildArray, true);
                childItemsContainer.appendChild(childItem);
            });


            // 添加结束大括号（与子项在同一个容器中，避免换行）
            const closeBrace = document.createElement('span');
            closeBrace.textContent = '}';
            closeBrace.className = 'inline-brace end-brace';

            // 将结束大括号添加到子项容器的最后，避免单独的div导致换行
            childItemsContainer.appendChild(closeBrace);

            // 重新组织结构：toggle和大括号要在同一行
            // 先添加toggle
            inlineContainer.appendChild(toggle);

            // 创建内联行容器，包含预览或展开内容
            const inlineRow = document.createElement('span');
            inlineRow.className = 'inline-row';

            // 添加预览
            inlineRow.appendChild(preview);

            // 重新调整展开内容结构
            const inlineExpandedRow = document.createElement('span');
            inlineExpandedRow.className = 'inline-expanded-row';

            // 开始大括号直接跟在toggle后面
            inlineExpandedRow.appendChild(openBrace);

            // 添加换行和缩进的子项
            const childrenBlock = document.createElement('div');
            childrenBlock.className = 'inline-children-block';
            childrenBlock.appendChild(childItemsContainer);

            inlineExpandedRow.appendChild(childrenBlock);

            inlineContainer.appendChild(inlineRow);
            inlineContainer.appendChild(inlineExpandedRow);

            // 设置初始状态（折叠）
            inlineExpandedRow.style.display = 'none';

            // 添加点击事件
            toggle.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleInlineTable(toggle, inlineRow, inlineExpandedRow);
            });

            valueElement.appendChild(inlineContainer);
        }
    } else {
        // 简单值 - 不可展开
        const simpleValue = document.createElement('span');
        simpleValue.textContent = formatValue(value);
        simpleValue.className = getValueType(value);
        valueElement.appendChild(simpleValue);
    }

    // 组装元素
    itemElement.appendChild(keyElement);
    itemElement.appendChild(equalSign);
    itemElement.appendChild(valueElement);

    return itemElement;
}

// 切换根表的展开/折叠状态
function toggleRootTable(toggleElement, detailsContainer, previewElement) {
    const isExpanded = toggleElement.classList.contains('expanded');

    if (isExpanded) {
        // 折叠：显示 ▶ {...}
        toggleElement.classList.remove('expanded');
        detailsContainer.classList.remove('expanded');
        previewElement.style.display = 'inline';
    } else {
        // 展开：显示 ▼ 和详细内容
        toggleElement.classList.add('expanded');
        detailsContainer.classList.add('expanded');
        previewElement.style.display = 'none';
    }
}

// 切换内联表的展开/折叠状态
function toggleInlineTable(toggleElement, previewRow, expandedRow) {
    const isExpanded = toggleElement.classList.contains('expanded');

    if (isExpanded) {
        // 折叠：显示 ▶ {...}
        toggleElement.classList.remove('expanded');
        previewRow.style.display = 'inline';
        expandedRow.style.display = 'none';
    } else {
        // 展开：显示展开的表内容
        toggleElement.classList.add('expanded');
        previewRow.style.display = 'none';
        expandedRow.style.display = 'inline';
    }
}

// 切换表项的展开/折叠状态
function toggleTableItem(toggleElement, childrenContainer) {
    if (toggleElement && childrenContainer) {
        const isExpanded = toggleElement.classList.contains('expanded');

        if (isExpanded) {
            // 折叠
            toggleElement.classList.remove('expanded');
            childrenContainer.classList.remove('expanded');
        } else {
            // 展开
            toggleElement.classList.add('expanded');
            childrenContainer.classList.add('expanded');
        }
    }
}

// 格式化值显示
function formatValue(value) {
    if (typeof value === 'string') {
        // 检查是否是对象值（包含括号的函数调用或构造函数调用）
        // 如果看起来像 Vector3(...) 或 function(...) 这样的对象值，不添加引号
        if (/^[a-zA-Z_][a-zA-Z0-9_]*\s*\(.+\)$/.test(value.trim())) {
            return value;
        }
        return '"' + value + '"';
    } else if (value === null) {
        return 'nil';
    } else if (typeof value === 'boolean') {
        return value.toString();
    } else if (typeof value === 'number') {
        return value.toString();
    } else if (typeof value === 'function') {
        return 'function()';
    }
    return String(value);
}

// 获取值类型用于CSS类名
function getValueType(value) {
    if (typeof value === 'string') {
        // 检查是否为函数类型的字符串表示
        if (value.match(/^function\s*\(/) || value.match(/^function:\s*[0-9A-Fa-f]+$/i)) {
            return 'function';
        }
        return 'string';
    }
    if (typeof value === 'number') return 'number';
    if (typeof value === 'boolean') return 'boolean';
    if (value === null) return 'nil';
    if (typeof value === 'function') return 'function';
    return '';
}

// 创建日志行
function createLogLine(container, text, time, level = 'INFO', metadata = null) {
    const logLine = document.createElement('div');
    logLine.className = 'log-line';

    // 添加通用级别类名
    let genericLevel = 'info';
    const lowerLevel = level.toLowerCase();
    if (lowerLevel.includes('warn')) genericLevel = 'warn';
    else if (lowerLevel.includes('error')) genericLevel = 'error';
    else if (lowerLevel.includes('command')) genericLevel = 'command';

    logLine.classList.add('level-' + genericLevel);

    // 添加来源类名
    let source = 'vscode'; // 默认
    if (lowerLevel.includes('client')) source = 'client';
    else if (lowerLevel.includes('server')) source = 'server';
    else if (lowerLevel.includes('editor')) source = 'editor';
    else if (lowerLevel.includes('vscode')) source = 'vscode';

    logLine.classList.add('source-' + source);

    // 添加客户端ID到数据属性
    if (metadata && metadata.clientId) {
        logLine.setAttribute('data-client-id', metadata.clientId);
        logLine.classList.add('client-' + metadata.clientId);
    } else {
        // 没有clientId的日志被认为是默认日志
        logLine.setAttribute('data-client-id', 'default');
        logLine.classList.add('client-default');
    }

    // 添加时间
    const logTime = document.createElement('span');
    logTime.className = 'log-level TIME';
    logTime.textContent = time;
    logLine.appendChild(logTime);

    let prefix = level;
    if (metadata && metadata.prefix) {
        prefix = metadata.prefix;
    }

    // 添加日志级别标识
    const logLevel = document.createElement('span');
    logLevel.className = 'log-level ' + level;
    logLevel.textContent = '[' + prefix + ']';
    logLine.appendChild(logLevel);

    // 使用自定义的颜色
    if (metadata && metadata.color) {
        logLevel.style.color = metadata.color;
    }

    // 检查是否包含分段标记
    const SEGMENT_SEPARATOR = '🔹TABLE_SEGMENT🔹';

    if (text.includes(SEGMENT_SEPARATOR)) {
        // 分段处理模式
        const segments = text.split(SEGMENT_SEPARATOR);
        let isFirstSegment = true;

        segments.forEach((segment, index) => {
            if (segment.trim()) {
                createSegmentContent(container, segment.trim(), time, level, metadata, isFirstSegment);
                isFirstSegment = false;
            }
        });
        return;
    }

    // 原有的单行处理逻辑
    const lines = text.split('\n');
    const firstLineText = lines[0];

    // 先检测整个文本是否为单个Table（支持多行Table）
    // Error 类型的消息不进行 LuaTable 解析
    const shouldParseLuaTable = !lowerLevel.includes('error') && detectLuaTable(text);
    
    if (shouldParseLuaTable) {
        const tableData = parseLuaTable(text);
        if (tableData !== null) {
            const contentWrapper = document.createElement('div');
            contentWrapper.className = 'log-content';

            // 添加调试信息（仅在DEBUG级别显示）
            if (level === 'DEBUG') {
                const debugInfo = document.createElement('div');
                debugInfo.style.fontSize = '0.8em';
                debugInfo.style.color = '#888';
                debugInfo.style.marginBottom = '4px';
                debugInfo.textContent = 'Parsed as: ' + JSON.stringify(tableData);
                contentWrapper.appendChild(debugInfo);
            }

            // 创建Lua Table视图
            const tableView = createLuaTableView(tableData, text);
            contentWrapper.appendChild(tableView);
            logLine.appendChild(contentWrapper);
            container.appendChild(logLine);

            // 应用搜索过滤到新添加的日志行
            applySearchToNewLogLine(logLine);
            return;
        }
    }

    // 检测第一行是否为Lua Table（兼容旧的单行Table）
    // Error 类型的消息不进行 LuaTable 解析
    if (!lowerLevel.includes('error') && detectLuaTable(firstLineText)) {
        const tableData = parseLuaTable(firstLineText);
        if (tableData !== null) {
            const contentWrapper = document.createElement('div');
            contentWrapper.className = 'log-content';

            // 添加调试信息（仅在DEBUG级别显示）
            if (level === 'DEBUG') {
                const debugInfo = document.createElement('div');
                debugInfo.style.fontSize = '0.8em';
                debugInfo.style.color = '#888';
                debugInfo.style.marginBottom = '4px';
                debugInfo.textContent = 'Parsed as: ' + JSON.stringify(tableData);
                contentWrapper.appendChild(debugInfo);
            }

            // 创建Lua Table视图
            const tableView = createLuaTableView(tableData, firstLineText);
            contentWrapper.appendChild(tableView);
            logLine.appendChild(contentWrapper);
            container.appendChild(logLine);

            // 应用搜索过滤到新添加的日志行
            applySearchToNewLogLine(logLine);

                // 处理其余行 - 传递级别和元数据以保持过滤一致性
                for (let i = 1; i < lines.length; i++) {
                    const line = lines[i];
                    if (line.trim()) {
                        createNormalLogContent(container, line, level, metadata);
                    }
                }
            return;
        }
    }

    // 普通文本处理
    const firstLine = document.createElement('span');
    firstLine.className = 'log-content';
    firstLine.textContent = firstLineText;
    logLine.appendChild(firstLine);
    container.appendChild(logLine);

    // 应用搜索过滤到新添加的日志行
    applySearchToNewLogLine(logLine);

    // 处理其余行 - 传递级别和元数据以保持过滤一致性
    for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (line.trim()) {
            createNormalLogContent(container, line, level, metadata);
        }
    }
}

// 创建分段内容（每个段独立处理）
function createSegmentContent(container, segment, time, level, metadata, isFirstSegment) {
    const segmentLine = document.createElement('div');
    segmentLine.className = 'log-line segment-line';
    
    // 添加通用级别类名
    let genericLevel = 'info';
    const lowerLevel = level.toLowerCase();
    if (lowerLevel.includes('warn')) genericLevel = 'warn';
    else if (lowerLevel.includes('error')) genericLevel = 'error';
    else if (lowerLevel.includes('command')) genericLevel = 'command';
    
    segmentLine.classList.add('level-' + genericLevel);

    // 添加来源类名
    let source = 'vscode'; // 默认
    if (lowerLevel.includes('client')) source = 'client';
    else if (lowerLevel.includes('server')) source = 'server';
    else if (lowerLevel.includes('editor')) source = 'editor';
    else if (lowerLevel.includes('vscode')) source = 'vscode';
    
    segmentLine.classList.add('source-' + source);

    // 添加客户端ID到数据属性 - 与主日志行保持一致
    if (metadata && metadata.clientId) {
        segmentLine.setAttribute('data-client-id', metadata.clientId);
        segmentLine.classList.add('client-' + metadata.clientId);
    } else {
        // 没有clientId的日志被认为是默认日志
        segmentLine.setAttribute('data-client-id', 'default');
        segmentLine.classList.add('client-default');
    }

    // 添加时间（只在第一段显示）
    const logTime = document.createElement('span');
    logTime.className = 'log-level TIME';
    if (isFirstSegment) {
        logTime.textContent = time;
    } else {
        logTime.textContent = '';  // 后续段不显示时间，但保持占位
        logTime.style.visibility = 'hidden';
    }
    segmentLine.appendChild(logTime);

    // 添加日志级别标识（只在第一段显示）
    const logLevel = document.createElement('span');
    logLevel.className = 'log-level ' + level;
    if (isFirstSegment) {
        let prefix = level;
        if (metadata && metadata.prefix) {
            prefix = metadata.prefix;
        }
        logLevel.textContent = '[' + prefix + ']';
        // 使用自定义的颜色
        if (metadata && metadata.color) {
            logLevel.style.color = metadata.color;
        }
    } else {
        logLevel.textContent = '';  // 后续段不显示级别，但保持占位
        logLevel.style.visibility = 'hidden';
    }
    segmentLine.appendChild(logLevel);

    // 处理段内容
    // Error 类型的消息不进行 LuaTable 解析
    const shouldParseLuaTable = !lowerLevel.includes('error') && detectLuaTable(segment);
    
    if (shouldParseLuaTable) {
        // 这是一个Table段
        const tableData = parseLuaTable(segment);
        if (tableData !== null) {
            const contentWrapper = document.createElement('div');
            contentWrapper.className = 'log-content';

            // 添加调试信息（仅在DEBUG级别显示）
            if (level === 'DEBUG' && isFirstSegment) {
                const debugInfo = document.createElement('div');
                debugInfo.style.fontSize = '0.8em';
                debugInfo.style.color = '#888';
                debugInfo.style.marginBottom = '4px';
                debugInfo.textContent = 'Parsed as: ' + JSON.stringify(tableData);
                contentWrapper.appendChild(debugInfo);
            }

            // 创建Lua Table视图
            const tableView = createLuaTableView(tableData, segment);
            contentWrapper.appendChild(tableView);
            segmentLine.appendChild(contentWrapper);
        } else {
            // 解析失败，当作普通文本 - 检查文件路径链接
            const contentElement = createContentWithFileLinks(segment);
            segmentLine.appendChild(contentElement);
        }
    } else {
        // 普通文本段 - 检查文件路径链接
        const contentElement = createContentWithFileLinks(segment);
        segmentLine.appendChild(contentElement);
    }

    container.appendChild(segmentLine);
}

// 创建普通日志内容 - 需要传入父级的 level 和 metadata 来保持过滤一致性
function createNormalLogContent(container, line, level = 'INFO', metadata = null) {
    const logLine = document.createElement('div');
    logLine.className = 'log-line';
    
    // 添加通用级别类名 - 与父级日志行保持一致
    let genericLevel = 'info';
    const lowerLevel = level.toLowerCase();
    if (lowerLevel.includes('warn')) genericLevel = 'warn';
    else if (lowerLevel.includes('error')) genericLevel = 'error';
    else if (lowerLevel.includes('command')) genericLevel = 'command';
    
    logLine.classList.add('level-' + genericLevel);

    // 添加来源类名 - 与父级日志行保持一致
    let source = 'vscode'; // 默认
    if (lowerLevel.includes('client')) source = 'client';
    else if (lowerLevel.includes('server')) source = 'server';
    else if (lowerLevel.includes('editor')) source = 'editor';
    else if (lowerLevel.includes('vscode')) source = 'vscode';
    
    logLine.classList.add('source-' + source);
    
    // 添加客户端ID到数据属性 - 与父级日志行保持一致
    if (metadata && metadata.clientId) {
        logLine.setAttribute('data-client-id', metadata.clientId);
        logLine.classList.add('client-' + metadata.clientId);
    } else {
        // 没有clientId的日志被认为是默认日志
        logLine.setAttribute('data-client-id', 'default');
        logLine.classList.add('client-default');
    }
    
    // 使用统一的文件路径链接处理函数
    const logContent = createContentWithFileLinks(line);
    logLine.appendChild(logContent);
    container.appendChild(logLine);
    
    // 应用搜索过滤到新添加的日志行
    applySearchToNewLogLine(logLine);
}

// 请求自动补全建议
function requestSuggestions(text) {
    vscode.postMessage({
        type: 'requestSuggestions',
        text: text
    });
}

// 显示建议列表
function showSuggestions(items) {
    suggestions = items;
    suggestionsElement.innerHTML = '';

    if (items.length === 0) {
        suggestionsElement.style.display = 'none';
        return;
    }

    selectedSuggestionIndex = -1;

    items.forEach((item, index) => {
        const element = document.createElement('div');
        element.className = 'suggestion-item';
        element.textContent = item;
        element.addEventListener('click', () => {
            inputElement.value = item;
            suggestionsElement.style.display = 'none';
            inputElement.focus();
        });
        element.addEventListener('mouseover', () => {
            selectSuggestion(index);
        });
        suggestionsElement.appendChild(element);
    });

    suggestionsElement.style.display = 'block';
}

// 隐藏建议列表
function hideSuggestions() {
    suggestionsElement.style.display = 'none';
    selectedSuggestionIndex = -1;
}

// 选择特定建议
function selectSuggestion(index) {
    const items = suggestionsElement.querySelectorAll('.suggestion-item');
    items.forEach(item => item.classList.remove('selected'));

    selectedSuggestionIndex = index;
    if (index >= 0 && index < items.length) {
        items[index].classList.add('selected');
        items[index].scrollIntoView({ block: 'nearest' });
    }
}

// 处理键盘导航
function navigateSuggestions(direction) {
    let newIndex = selectedSuggestionIndex + direction;

    if (newIndex < 0) {
        newIndex = suggestions.length - 1; // 循环到最后
    } else if (newIndex >= suggestions.length) {
        newIndex = 0; // 循环到开始
    }

    selectSuggestion(newIndex);
}

// 恢复日志历史
function restoreLogHistory(logEntries) {
    outputElement.innerHTML = '';
    logEntries.forEach(entry => {
        createLogLine(
            outputElement,
            entry.content,
            entry.time,
            entry.level,
            entry.metadata
        );
    });

    // 滚动到底部
    scrollToBottom();
}
// 批量添加日志
function batchCreateLogLine(logEntries) {
    logEntries.forEach(entry => {
        createLogLine(
            outputElement,
            entry.content,
            entry.time,
            entry.level,
            entry.metadata
        );
    });
    
    // 应用客户端过滤器到新创建的日志行
    applyClientFilter();
    
    // 滚动到底部
    scrollToBottom();
}

// 应用搜索高亮到新添加的日志行
function applySearchToNewLogLine(logLine) {
    if (!searchQuery) {
        // 没有搜索词，不需要处理
        return;
    }

    const textContent = getLogLineTextContent(logLine);
    const searchRegex = new RegExp(escapeRegExp(searchQuery), 'gi');
    const matches = [...textContent.matchAll(searchRegex)];

    if (matches.length > 0) {
        // 有匹配，高亮匹配项（不隐藏任何行）
        highlightMatchesInLine(logLine, searchQuery);

        // 更新搜索匹配数组
        matches.forEach(match => {
            searchMatches.push({
                lineElement: logLine,
                lineIndex: outputElement.children.length - 1,
                matchIndex: match.index
            });
        });
    }
    // 注意：不再隐藏不匹配的行，所有行都保持可见
}

// 处理输入
inputElement.addEventListener('input', (e) => {
    userInputBeforeSuggestion = inputElement.value;
    if (userInputBeforeSuggestion === '') {
        hideSuggestions();
        return;
    }
    requestSuggestions(inputElement.value);
});

inputElement.addEventListener('keydown', (e) => {
    // 自动补全导航
    if (suggestionsElement.style.display === 'block') {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            navigateSuggestions(e.key === 'ArrowUp' ? -1 : 1);
            return;
        }

        if (e.key === 'Tab') {
            e.preventDefault();
            navigateSuggestions(1);
            inputElement.value = suggestions[selectedSuggestionIndex];
        }
        else if (e.key === 'Enter') {
            if (selectedSuggestionIndex >= 0) {
                e.preventDefault();
                inputElement.value = suggestions[selectedSuggestionIndex];
                hideSuggestions();
                setTimeout(() => {
                    submitInput();
                }, 0);
                return;
            }
        }

        if (e.key === 'Escape') {
            e.preventDefault();
            hideSuggestions();
            inputElement.value = userInputBeforeSuggestion;
            return;
        }
    }

    // 命令历史导航
    if (e.key === 'ArrowUp' && historyCursor < commandHistory.length - 1) {
        historyCursor++;
        inputElement.value = commandHistory[commandHistory.length - 1 - historyCursor];
        e.preventDefault();
    } else if (e.key === 'ArrowDown' && historyCursor >= 0) {
        historyCursor--;
        if (historyCursor >= 0) {
            inputElement.value = commandHistory[commandHistory.length - 1 - historyCursor];
        } else {
            inputElement.value = '';
        }
        e.preventDefault();
    } else if (e.key === 'Enter' && inputElement.value.trim() !== '') {
        submitInput();
    }
});

// 提交输入
function submitInput() {
    const input = inputElement.value.trim();
    if (input) {
        vscode.postMessage({
            type: 'input',
            value: input
        });
        inputElement.value = '';
        hideSuggestions();
        historyCursor = -1;
    }
}

// 自动聚焦输入框
inputElement.focus();

let isSelecting = false;
document.addEventListener('mousedown', () => {
    isSelecting = true;
});

document.addEventListener('mouseup', () => {
    setTimeout(() => {
        isSelecting = false;
    }, 0);
});
document.addEventListener('click', (e) => {
    if (isSelecting || window.getSelection().toString()) {
        return;
    }
    // 如果不是点击链接或建议项，则聚焦输入框
    if (!e.target.classList.contains('file-link') &&
        !e.target.classList.contains('suggestion-item')) {
        inputElement.focus();
        // 如果点击在外面，隐藏建议
        if (!suggestionsElement.contains(e.target)) {
            hideSuggestions();
        }
    }
});

// 通知扩展WebView已就绪
setTimeout(() => {
    vscode.postMessage({ type: 'ready' });
}, 50);

// 接收服务器消息
window.addEventListener('message', (event) => {
    const message = event.data;

    switch (message.type) {
        case 'batchOutput':
            batchCreateLogLine(message.entries || []);
            break;

        case 'output':
            createLogLine(
                outputElement,
                message.content,
                message.time,
                message.level,
                message.metadata
            );
            scrollToBottom();
            break;

        case 'clear':
            outputElement.innerHTML = '';
            break;

        case 'provideSuggestions':
            showSuggestions(message.suggestions);
            break;

        case 'updateHistory':
            commandHistory = message.history;
            historyCursor = -1;
            break;

        case 'restoreHistory':
            // 恢复历史记录状态
            commandHistory = message.commandHistory || [];
            restoreLogHistory(message.logHistory || []);
            break;

        case 'panelVisible':
            // 面板变为可见时，重新聚焦输入框
            inputElement.focus();
            break;

        case 'showLogFilterElement':
            showLogFilterElement(message.isShow);
            break;
        case 'updatePlatformTypes':
            renderCommandPlatformSelect(message.platformTypes, message.selectPlatform);
            break;
            
        case 'updateMessageFilters':
            updateFilterOptions(message.messageFilters);
            break;
            
        case 'updateClientFilter':
            updateClientFilter(message.selectedClientId);
            break;
    }
});

// 焦点监听
window.addEventListener('focus', () => {
    vscode.postMessage({ type: 'focusChanged', focused: true });
});

window.addEventListener('blur', () => {
    vscode.postMessage({ type: 'focusChanged', focused: false });
});

// 自动滚动相关事件监听器
autoScrollButton.addEventListener('click', toggleAutoScroll);
outputElement.addEventListener('scroll', onUserScroll);

// 初始化自动滚动按钮状态
updateAutoScrollButtonState();

// 搜索功能实现
function performSearch() {
    // 清除之前的搜索结果
    clearSearchHighlight();

    if (!searchQuery) {
        // 空搜索，清除所有高亮
        searchMatches = [];
        currentMatchIndex = -1;
        return;
    }

    searchMatches = [];
    const logLines = outputElement.querySelectorAll('.log-line');
    const searchRegex = new RegExp(escapeRegExp(searchQuery), 'gi');

    logLines.forEach((line, lineIndex) => {
        // 检查行是否被过滤器隐藏
        const computedStyle = window.getComputedStyle(line);
        if (computedStyle.display === 'none') {
            return; // 跳过被隐藏的行
        }

        const textContent = getLogLineTextContent(line);
        const matches = [...textContent.matchAll(searchRegex)];

        if (matches.length > 0) {
            // 有匹配，高亮匹配项（不隐藏任何行）
            highlightMatchesInLine(line, searchQuery);

            // 记录匹配项位置
            matches.forEach(match => {
                searchMatches.push({
                    lineElement: line,
                    lineIndex: lineIndex,
                    matchIndex: match.index
                });
            });
        }
        // 注意：不再隐藏不匹配的行，所有行都保持可见
    });

    // 如果有匹配项，跳转到第一个
    if (searchMatches.length > 0) {
        currentMatchIndex = 0;
        scrollToCurrentMatch();
    }
    
    // 更新导航区域
    updateSearchNavigation();
}

function clearSearch() {
    searchInput.value = '';
    searchQuery = '';
    clearSearchHighlight();

    // 清除搜索状态
    searchMatches = [];
    currentMatchIndex = -1;
    
    // 更新导航区域
    updateSearchNavigation();
}

function clearSearchHighlight() {
    // 清除所有高亮
    const highlighted = outputElement.querySelectorAll('.search-match, .search-current-match');
    highlighted.forEach(element => {
        const parent = element.parentNode;
        parent.replaceChild(document.createTextNode(element.textContent), element);
        parent.normalize(); // 合并相邻的文本节点
    });
}

function highlightMatchesInLine(lineElement, query) {
    const searchRegex = new RegExp('(' + escapeRegExp(query) + ')', 'gi');

    // 只在日志内容部分进行高亮，不在时间和级别标识部分高亮
    const contentElements = lineElement.querySelectorAll('.log-content');

    contentElements.forEach(contentElement => {
        // 遍历内容元素中的文本节点并高亮匹配项
        const walker = document.createTreeWalker(
            contentElement,
            NodeFilter.SHOW_TEXT,
            null,
            false
        );

        const textNodes = [];
        let node;
        while (node = walker.nextNode()) {
            if (node.textContent.trim()) {
                textNodes.push(node);
            }
        }

        textNodes.forEach(textNode => {
            const text = textNode.textContent;
            const matches = text.match(searchRegex);

            if (matches) {
                const fragment = document.createDocumentFragment();
                let lastIndex = 0;

                text.replace(searchRegex, (match, p1, offset) => {
                    // 添加匹配前的文本
                    if (offset > lastIndex) {
                        fragment.appendChild(document.createTextNode(text.substring(lastIndex, offset)));
                    }

                    // 创建高亮元素
                    const span = document.createElement('span');
                    span.className = 'search-match';
                    span.textContent = match;
                    fragment.appendChild(span);

                    lastIndex = offset + match.length;
                });

                // 添加剩余文本
                if (lastIndex < text.length) {
                    fragment.appendChild(document.createTextNode(text.substring(lastIndex)));
                }

                textNode.parentNode.replaceChild(fragment, textNode);
            }
        });
    });
}

function navigateToNextMatch() {
    if (searchMatches.length === 0) return;

    currentMatchIndex = (currentMatchIndex + 1) % searchMatches.length;
    scrollToCurrentMatch();
    updateSearchNavigation();
}

function navigateToPrevMatch() {
    if (searchMatches.length === 0) return;

    currentMatchIndex = currentMatchIndex <= 0 ? searchMatches.length - 1 : currentMatchIndex - 1;
    scrollToCurrentMatch();
    updateSearchNavigation();
}

function scrollToCurrentMatch() {
    if (currentMatchIndex < 0 || currentMatchIndex >= searchMatches.length) return;

    // 清除所有当前匹配项的样式
    const allMatches = outputElement.querySelectorAll('.search-current-match');
    allMatches.forEach(match => {
        match.className = 'search-match';
    });

    const currentMatch = searchMatches[currentMatchIndex];
    const lineElement = currentMatch.lineElement;

    // 找到这一行中的所有匹配项
    const matches = lineElement.querySelectorAll('.search-match');
    
    // 计算在当前行中这是第几个匹配项
    let matchIndexInLine = 0;
    for (let i = 0; i < currentMatchIndex; i++) {
        if (searchMatches[i].lineElement === lineElement) {
            matchIndexInLine++;
        }
    }

    // 高亮当前行中对应的匹配项
    if (matches.length > matchIndexInLine) {
        matches[matchIndexInLine].className = 'search-current-match';
    }

    // 滚动到当前匹配项
    lineElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function getLogLineTextContent(lineElement) {
    // 获取日志行的纯文本内容，排除时间和级别标识
    const contentElements = lineElement.querySelectorAll('.log-content');
    if (contentElements.length > 0) {
        return Array.from(contentElements).map(el => el.textContent).join(' ');
    }

    // 备用方案：获取整行文本
    return lineElement.textContent;
}

function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 搜索导航相关函数
function updateSearchNavigation() {
    if (!searchNavigation || !searchCount) return;
    
    const hasSearch = searchQuery && searchQuery.trim().length > 0;
    
    if (hasSearch) {
        searchNavigation.style.display = 'flex';
        
        // 更新计数显示
        if (searchMatches.length > 0) {
            searchCount.textContent = `${currentMatchIndex + 1}/${searchMatches.length}`;
        } else {
            searchCount.textContent = '0/0';
        }
        
        // 更新按钮状态
        if (searchPrevButton && searchNextButton) {
            const hasMatches = searchMatches.length > 0;
            searchPrevButton.disabled = !hasMatches;
            searchNextButton.disabled = !hasMatches;
        }
    } else {
        searchNavigation.style.display = 'none';
    }
}

// 自动滚动相关函数
function scrollToBottom() {
    if (autoScrollEnabled && !isUserScrolling) {
        outputElement.scrollTop = outputElement.scrollHeight;
    }
}

function toggleAutoScroll() {
    autoScrollEnabled = !autoScrollEnabled;
    updateAutoScrollButtonState();
    
    if (autoScrollEnabled) {
        // 重新启用自动滚动时，立即滚动到底部
        scrollToBottom();
    }
}

function updateAutoScrollButtonState() {
    if (autoScrollEnabled) {
        autoScrollButton.classList.add('auto-scroll-enabled');
        autoScrollButton.title = '自动滚动到底部 (已启用)\n向上滚动时自动禁用，滚动到底部时重新启用';
    } else {
        autoScrollButton.classList.remove('auto-scroll-enabled');
        autoScrollButton.title = '自动滚动到底部 (已禁用)\n滚动到底部或点击按钮重新启用';
    }
}

function checkScrollPosition() {
    // 检查用户当前的滚动位置
    const threshold = 50; // 50px 的误差范围
    const isAtBottom = outputElement.scrollTop + outputElement.clientHeight >= outputElement.scrollHeight - threshold;
    
    if (isAtBottom && !autoScrollEnabled) {
        // 用户滚动到底部了，自动启用自动滚动
        autoScrollEnabled = true;
        updateAutoScrollButtonState();
    } else if (!isAtBottom && autoScrollEnabled) {
        // 用户向上滚动了，自动禁用自动滚动
        autoScrollEnabled = false;
        updateAutoScrollButtonState();
    }
}

function onUserScroll() {
    isUserScrolling = true;
    
    // 清除之前的定时器
    if (scrollTimeout) {
        clearTimeout(scrollTimeout);
    }
    
    // 检查滚动位置并相应调整自动滚动状态
    checkScrollPosition();
    
    // 设置一个延时，表示用户停止滚动
    scrollTimeout = setTimeout(() => {
        isUserScrolling = false;
    }, 150);
}

// 初始状态报告
document.addEventListener('DOMContentLoaded', () => {
    vscode.postMessage({ type: 'focusChanged', focused: document.hasFocus() });
});
