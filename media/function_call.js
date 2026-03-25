const vscode = acquireVsCodeApi();

const functionNameInput = document.getElementById('function-name');
const functionParamsInput = document.getElementById('function-params');
const callButton = document.getElementById('call-button');
const cancelButton = document.getElementById('cancel-button');
const resultContent = document.getElementById('result-content');
const copyButton = document.getElementById('copy-result');
const exportButton = document.getElementById('export-result');

let lastCallResult = '';

function getParamType() {
    const radios = document.querySelectorAll('input[name="param-type"]');
    for (const radio of radios) {
        if (radio.checked) {
            return radio.value;
        }
    }
    return 'json';
}

function formatJson(jsonStr) {
    try {
        const obj = JSON.parse(jsonStr);
        return JSON.stringify(obj, null, 2);
    } catch {
        return jsonStr;
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function detectLuaTable(text) {
    const trimmed = text.trim();
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) {
        return false;
    }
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
    return braceCount === 0 && !inString;
}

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
        return null;
    }
}

function parseLuaTableContent(content) {
    const result = {};
    let arrayIndex = 1;
    let i = 0;
    while (i < content.length) {
        while (i < content.length && (/\s|,/.test(content[i]))) {
            i++;
        }
        if (i >= content.length) break;
        let key = null;
        let value = null;
        if (content[i] === '[') {
            const bracketMatch = content.substr(i).match(/^\[([^\]]+)\]\s*=\s*/);
            if (bracketMatch) {
                let bracketKey = bracketMatch[1].trim();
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
        } else {
            const keyMatch = content.substr(i).match(/^([^\s=,{}]+)\s*=\s*/);
            if (keyMatch) {
                let keyName = keyMatch[1].trim();
                if ((keyName.startsWith('"') && keyName.endsWith('"')) || 
                    (keyName.startsWith("'") && keyName.endsWith("'"))) {
                    keyName = keyName.slice(1, -1);
                }
                key = keyName;
                i += keyMatch[0].length;
            } else {
                key = arrayIndex++;
            }
        }
        while (i < content.length && /\s/.test(content[i])) {
            i++;
        }
        const valueResult = parseValue(content, i);
        if (valueResult) {
            value = valueResult.value;
            i = valueResult.nextIndex;
        } else {
            break;
        }
        result[key] = value;
        while (i < content.length && (/\s|,/.test(content[i]))) {
            i++;
        }
    }
    return result;
}

function parseValue(content, startIndex) {
    let i = startIndex;
    while (i < content.length && /\s/.test(content[i])) {
        i++;
    }
    if (i >= content.length) return null;
    const char = content[i];
    if (char === '"' || char === "'") {
        return parseStringValue(content, i, char);
    }
    if (char === '{') {
        return parseNestedTable(content, i);
    }
    return parseLiteralValue(content, i);
}

function parseStringValue(content, startIndex, quote) {
    let i = startIndex + 1;
    let value = '';
    while (i < content.length) {
        if (content[i] === quote) {
            return { value: value, nextIndex: i + 1 };
        } else if (content[i] === '\\' && i + 1 < content.length) {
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
    return null;
}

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
        return null;
    }
    const nestedTable = parseLuaTable(tableContent);
    return { value: nestedTable, nextIndex: i };
}

function parseLiteralValue(content, startIndex) {
    let i = startIndex;
    let value = '';
    let parenCount = 0;
    let inString = false;
    let stringChar = '';
    const functionMatch = content.substr(startIndex).match(/^function:\s*[0-9A-Fa-f]+/i);
    if (functionMatch) {
        return { value: functionMatch[0], nextIndex: startIndex + functionMatch[0].length };
    }
    while (i < content.length) {
        const char = content[i];
        if (!inString && (char === '"' || char === "'")) {
            inString = true;
            stringChar = char;
        } else if (inString && char === stringChar) {
            inString = false;
            stringChar = '';
        }
        if (inString) {
            value += char;
            i++;
            continue;
        }
        if (char === '(') {
            parenCount++;
        } else if (char === ')') {
            parenCount--;
        }
        if (parenCount === 0 && /[,}]/.test(char)) {
            break;
        }
        if (parenCount === 0 && /\s/.test(char)) {
            let nextIndex = i + 1;
            while (nextIndex < content.length && /\s/.test(content[nextIndex])) {
                nextIndex++;
            }
            if (nextIndex >= content.length || /[,}]/.test(content[nextIndex])) {
                break;
            }
        }
        value += char;
        i++;
    }
    value = value.trim();
    if (value === 'true') {
        return { value: true, nextIndex: i };
    } else if (value === 'false') {
        return { value: false, nextIndex: i };
    } else if (value === 'nil') {
        return { value: null, nextIndex: i };
    } else if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(value)) {
        return { value: parseFloat(value), nextIndex: i };
    } else if (value.match(/^function\s*\(/) || value.match(/^function:\s*[0-9A-Fa-f]+$/i)) {
        return { value: value, nextIndex: i };
    } else {
        return { value: value, nextIndex: i };
    }
}

function createLuaTableView(tableData) {
    const container = document.createElement('div');
    container.className = 'lua-table-container';
    if (typeof tableData !== 'object' || tableData === null) {
        container.textContent = String(tableData);
        return container;
    }
    const keys = Object.keys(tableData);
    if (keys.length === 0) {
        const emptyTable = document.createElement('span');
        emptyTable.textContent = '{}';
        emptyTable.className = 'empty-table root-empty';
        container.appendChild(emptyTable);
        return container;
    }
    const numericKeys = keys.filter(key => {
        const keyStr = key.toString();
        return /^\d+$/.test(keyStr);
    }).map(key => parseInt(key.toString()));
    const isArray = numericKeys.length === keys.length &&
        numericKeys.length > 0 &&
        numericKeys.sort((a, b) => a - b).every((key, index) => key === index + 1);
    const header = document.createElement('span');
    header.className = 'table-header';
    const toggle = document.createElement('span');
    toggle.className = 'table-toggle';
    const preview = document.createElement('span');
    preview.className = 'table-preview';
    preview.textContent = '{...}';
    header.appendChild(toggle);
    header.appendChild(preview);
    const detailsContainer = document.createElement('span');
    detailsContainer.className = 'table-details';
    const openBrace = document.createElement('span');
    openBrace.textContent = '{';
    openBrace.className = 'table-brace inline';
    detailsContainer.appendChild(openBrace);
    const itemsContainer = document.createElement('div');
    itemsContainer.className = 'table-items';
    keys.forEach((key) => {
        const value = tableData[key];
        const itemElement = createTableItem(key, value, isArray, true);
        itemsContainer.appendChild(itemElement);
    });
    detailsContainer.appendChild(itemsContainer);
    const closeBrace = document.createElement('span');
    closeBrace.textContent = '}';
    closeBrace.className = 'table-brace end-brace';
    itemsContainer.appendChild(closeBrace);
    header.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleRootTable(toggle, detailsContainer, preview);
    });
    container.appendChild(header);
    container.appendChild(detailsContainer);
    return container;
}

function createTableItem(key, value, isArrayKey, isChild) {
    const itemElement = document.createElement('div');
    itemElement.className = isChild ? 'table-item' : 'table-item root';
    const keyElement = document.createElement('span');
    keyElement.className = 'table-key';
    keyElement.textContent = isArrayKey ? '[' + key + ']' : key;
    const valueElement = document.createElement('span');
    valueElement.className = 'table-value';
    const equalSign = document.createElement('span');
    equalSign.textContent = ' = ';
    equalSign.className = 'equal-sign';
    if (typeof value === 'object' && value !== null) {
        const childKeys = Object.keys(value);
        if (childKeys.length === 0) {
            const emptyTable = document.createElement('span');
            emptyTable.textContent = '{}';
            emptyTable.className = 'empty-table';
            valueElement.appendChild(emptyTable);
        } else {
            const childNumericKeys = childKeys.filter(key => {
                const keyStr = key.toString();
                return /^\d+$/.test(keyStr);
            }).map(key => parseInt(key.toString()));
            const isChildArray = childNumericKeys.length === childKeys.length &&
                childNumericKeys.length > 0 &&
                childNumericKeys.sort((a, b) => a - b).every((key, index) => key === index + 1);
            const inlineContainer = document.createElement('span');
            inlineContainer.className = 'inline-table-container';
            const toggle = document.createElement('span');
            toggle.className = 'table-toggle inline-toggle';
            const preview = document.createElement('span');
            preview.className = 'inline-preview';
            preview.textContent = '{...}';
            const expandedContent = document.createElement('span');
            expandedContent.className = 'inline-expanded-content';
            const openBrace = document.createElement('span');
            openBrace.textContent = '{';
            openBrace.className = 'inline-brace inline';
            const childItemsContainer = document.createElement('div');
            childItemsContainer.className = 'inline-child-items';
            childKeys.forEach(childKey => {
                const childValue = value[childKey];
                const childItem = createTableItem(childKey, childValue, isChildArray, true);
                childItemsContainer.appendChild(childItem);
            });
            const closeBrace = document.createElement('span');
            closeBrace.textContent = '}';
            closeBrace.className = 'inline-brace end-brace';
            childItemsContainer.appendChild(closeBrace);
            inlineContainer.appendChild(toggle);
            const inlineRow = document.createElement('span');
            inlineRow.className = 'inline-row';
            inlineRow.appendChild(preview);
            const inlineExpandedRow = document.createElement('span');
            inlineExpandedRow.className = 'inline-expanded-row';
            inlineExpandedRow.appendChild(openBrace);
            const childrenBlock = document.createElement('div');
            childrenBlock.className = 'inline-children-block';
            childrenBlock.appendChild(childItemsContainer);
            inlineExpandedRow.appendChild(childrenBlock);
            inlineContainer.appendChild(inlineRow);
            inlineContainer.appendChild(inlineExpandedRow);
            inlineExpandedRow.style.display = 'none';
            toggle.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleInlineTable(toggle, inlineRow, inlineExpandedRow);
            });
            valueElement.appendChild(inlineContainer);
        }
    } else {
        const simpleValue = document.createElement('span');
        simpleValue.textContent = formatValue(value);
        simpleValue.className = getValueType(value);
        valueElement.appendChild(simpleValue);
    }
    itemElement.appendChild(keyElement);
    itemElement.appendChild(equalSign);
    itemElement.appendChild(valueElement);
    return itemElement;
}

function toggleRootTable(toggleElement, detailsContainer, previewElement) {
    const isExpanded = toggleElement.classList.contains('expanded');
    if (isExpanded) {
        toggleElement.classList.remove('expanded');
        detailsContainer.classList.remove('expanded');
        previewElement.style.display = 'inline';
    } else {
        toggleElement.classList.add('expanded');
        detailsContainer.classList.add('expanded');
        previewElement.style.display = 'none';
    }
}

function toggleInlineTable(toggleElement, previewRow, expandedRow) {
    const isExpanded = toggleElement.classList.contains('expanded');
    if (isExpanded) {
        toggleElement.classList.remove('expanded');
        previewRow.style.display = 'inline';
        expandedRow.style.display = 'none';
    } else {
        toggleElement.classList.add('expanded');
        previewRow.style.display = 'none';
        expandedRow.style.display = 'inline';
    }
}

function formatValue(value) {
    if (typeof value === 'string') {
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

function getValueType(value) {
    if (typeof value === 'string') {
        if (value.match(/^function\s*\(/) || value.match(/^function:\s*[0-9A-Fa-f]+$/i)) {
            return 'function';
        }
        return 'string';
    }
    if (typeof value === 'number') return 'number';
    if (typeof value === 'boolean') return 'boolean';
    if (value === null) return 'null';
    if (typeof value === 'function') return 'function';
    return '';
}

function displayResult(result) {
    resultContent.innerHTML = '';
    if (result === undefined || result === null) {
        const text = document.createElement('span');
        text.textContent = result === null ? 'null' : 'nil';
        text.className = 'json-null';
        resultContent.appendChild(text);
        return;
    }
    const resultStr = typeof result === 'object' ? JSON.stringify(result) : String(result);
    if (detectLuaTable(resultStr)) {
        const tableData = parseLuaTable(resultStr);
        if (tableData !== null) {
            const tableView = createLuaTableView(tableData);
            resultContent.appendChild(tableView);
            return;
        }
    }
    if (typeof result === 'object') {
        try {
            const pre = document.createElement('pre');
            pre.innerHTML = syntaxHighlightJson(JSON.stringify(result, null, 2));
            resultContent.appendChild(pre);
        } catch {
            const text = document.createElement('span');
            text.textContent = String(result);
            resultContent.appendChild(text);
        }
    } else {
        const text = document.createElement('span');
        text.textContent = String(result);
        resultContent.appendChild(text);
    }
}

function syntaxHighlightJson(json) {
    json = escapeHtml(json);
    json = json.replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g, function (match) {
        let cls = 'json-number';
        if (/^"/.test(match)) {
            if (/:$/.test(match)) {
                cls = 'json-key';
            } else {
                cls = 'json-string';
            }
        } else if (/true|false/.test(match)) {
            cls = 'json-boolean';
        } else if (/null/.test(match)) {
            cls = 'json-null';
        }
        return '<span class="' + cls + '">' + match + '</span>';
    });
    return json;
}

function showError(message) {
    resultContent.innerHTML = '';
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-text';
    errorDiv.textContent = '错误: ' + message;
    resultContent.appendChild(errorDiv);
}

callButton.addEventListener('click', () => {
    const functionName = functionNameInput.value.trim();
    const params = functionParamsInput.value;
    const isJsonPath = getParamType() === 'path';
    callButton.disabled = true;
    callButton.querySelector('.button-text').style.display = 'none';
    callButton.querySelector('.button-loading').style.display = 'inline';
    cancelButton.style.display = 'inline';
    vscode.postMessage({
        type: 'callFunction',
        functionName: functionName,
        params: params,
        isJsonPath: isJsonPath
    });
});

cancelButton.addEventListener('click', () => {
    vscode.postMessage({
        type: 'cancelCall'
    });
    resetButtonState();
});

function resetButtonState() {
    callButton.disabled = false;
    callButton.querySelector('.button-text').style.display = 'inline';
    callButton.querySelector('.button-loading').style.display = 'none';
    cancelButton.style.display = 'none';
}

copyButton.addEventListener('click', () => {
    if (lastCallResult) {
        navigator.clipboard.writeText(lastCallResult).then(() => {
            vscode.postMessage({ type: 'showNotification', message: '已复制到剪贴板' });
        }).catch(err => {
            console.error('复制失败:', err);
        });
    }
});

exportButton.addEventListener('click', () => {
    if (lastCallResult) {
        vscode.postMessage({
            type: 'exportResult',
            content: lastCallResult,
            fileName: 'function_result.json'
        });
    }
});

functionNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        functionParamsInput.focus();
    }
});

functionParamsInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) {
        callButton.click();
    }
});

window.addEventListener('message', (event) => {
    const message = event.data;
    if (message.type === 'callResult') {
        resetButtonState();
        if (message.success) {
            lastCallResult = typeof message.result === 'object' 
                ? JSON.stringify(message.result, null, 2) 
                : String(message.result);
            displayResult(message.result);
        } else {
            showError(message.error);
            lastCallResult = '';
        }
    } else if (message.type === 'showNotification') {
        console.log(message.message);
    }
});

functionNameInput.focus();
