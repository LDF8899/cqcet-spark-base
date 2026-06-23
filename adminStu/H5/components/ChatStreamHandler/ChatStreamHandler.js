(function (G) {
    window["components_ChatStreamHandler_ChatStreamHandler"]({
        "component": true,
        "usingComponents": {}
    }, {
        template: '#TEMPLATE_components_ChatStreamHandler_ChatStreamHandler',
        
        props: {
            // 流式处理器配置对象（包含 url, token, requestBody）
            streamHandlerConfig: {
                type: Object,
                default: null
            },
            // 当前消息列表（用于查找最后一个assistant消息）
            messages: {
                type: Array,
                default: () => []
            }
        },
        
        data() {
            return {
                md: null, // markdown parser
                messageCache: new Map(), // 按message_id缓存消息内容
                currentReader: null, // 当前流式读取器
                conversationId: '' // 当前会话ID
            };
        },
        
        methods: {
            /**
             * 初始化 Markdown 解析器
             */
            initMarkdown() {
                try {
                    if (window.marked && typeof window.marked.parse === 'function') {
                        const _this = this;

                        // 配置 marked
                        try {
                            window.marked.setOptions({
                                breaks: true,
                                gfm: true,
                                headerIds: false,
                                mangle: false,
                                silent: false
                            });
                        } catch (e) {
                            console.warn('设置 marked 基本选项失败:', e);
                        }

                        // 尝试添加自定义 renderer
                        try {
                            let renderer = null;

                            if (typeof window.marked.Renderer === 'function') {
                                renderer = new window.marked.Renderer();
                            } else if (window.marked.marked && typeof window.marked.marked.Renderer === 'function') {
                                renderer = new window.marked.marked.Renderer();
                            } else if (window.marked.getDefaults) {
                                const defaults = window.marked.getDefaults();
                                if (defaults.renderer) {
                                    renderer = Object.create(defaults.renderer);
                                }
                            }

                            if (renderer && typeof renderer.code === 'function') {
                                const originalCode = renderer.code.bind(renderer);
                                const originalBlockquote = renderer.blockquote ? renderer.blockquote.bind(renderer) : null;
                                const originalHeading = renderer.heading ? renderer.heading.bind(renderer) : null;
                                const originalList = renderer.list ? renderer.list.bind(renderer) : null;
                                const originalListitem = renderer.listitem ? renderer.listitem.bind(renderer) : null;
                                const originalStrong = renderer.strong ? renderer.strong.bind(renderer) : null;

                                renderer.code = function (token) {
                                    const code = token.text || '';
                                    const lang = token.lang || '';
                                    const escaped = _this.escapeHtml(code);
                                    return `<pre class="chat-code"><code class="lang-${lang || 'plain'}">${escaped}</code></pre>`;
                                };

                                if (originalBlockquote) {
                                    renderer.blockquote = function (token) {
                                        const quote = originalBlockquote.call(this, token);
                                        return `<div class="chat-quote">${quote}</div>`;
                                    };
                                }

                                if (originalHeading) {
                                    renderer.heading = function (token) {
                                        if (!token.tokens || token.tokens.length === 0) {
                                            return '';
                                        }
                                        const html = originalHeading.call(this, token);
                                        if (!html || !html.trim() || html.match(/^<h\d+>\s*<\/h\d+>$/i)) {
                                            return '';
                                        }
                                        const level = token.depth || 1;
                                        const className = `chat-heading-${level} chat-h${level}`;
                                        return html.replace(`<h${level}>`, `<h${level} class="${className}">`)
                                            .replace(`<h${level} `, `<h${level} class="${className}" `);
                                    };
                                }

                                if (originalList) {
                                    renderer.list = function (token) {
                                        const html = originalList.call(this, token);
                                        const tag = token.ordered ? 'ol' : 'ul';
                                        const className = 'chat-list';
                                        return html.replace(`<${tag}>`, `<${tag} class="${className}">`)
                                            .replace(`<${tag} `, `<${tag} class="${className}" `);
                                    };
                                }

                                if (originalListitem) {
                                    renderer.listitem = function (token) {
                                        if (!token.tokens || token.tokens.length === 0) {
                                            return '';
                                        }
                                        const html = originalListitem.call(this, token);
                                        if (!html || !html.trim() || html.match(/^<li[^>]*>\s*<\/li>$/i)) {
                                            return '';
                                        }
                                        const className = 'chat-list-item chat-li';
                                        return html.replace('<li>', `<li class="${className}">`)
                                            .replace('<li ', `<li class="${className}" `);
                                    };
                                }

                                if (originalStrong) {
                                    renderer.strong = function (token) {
                                        const html = originalStrong.call(this, token);
                                        return html.replace('<strong>', '<strong class="chat-bold">');
                                    };
                                }

                                window.marked.setOptions({ renderer: renderer });
                            }
                        } catch (rendererError) {
                            console.warn('配置自定义 renderer 失败，使用默认 renderer:', rendererError);
                        }

                        // 预处理 Markdown 文本
                        const preprocessMarkdown = function (text) {
                            if (!text) return '';
                            let processed = text;
                            processed = processed.replace(/\n{4,}/g, '\n\n\n');
                            processed = processed.replace(/[ \t]{3,}/g, '  ');
                            processed = processed.replace(/(\*\*[^*]+\*\*)(####|###|##|#|\d+\.)/g, '$1\n$2');
                            processed = processed.replace(/(###\s+\*\*[^*]+\*\*)(####)/g, '$1\n$2');
                            // ... 其他预处理逻辑（简化版，完整版可参考原文件）
                            return processed;
                        };

                        // 表格解析函数
                        const parseMdTable = function (mdText) {
                            if (!mdText || typeof mdText !== 'string') return mdText;
                            const normalizedText = mdText.replace(/\\n/g, '\n');
                            const tableRegex = /(\|.*\|(\r?\n)+(\|[:\- ]+\|)+(\r?\n)+\|.*\|)+/g;
                            return normalizedText.replace(tableRegex, (tableMd) => {
                                const rows = tableMd.split(/\r?\n/)
                                    .map(row => row.trim())
                                    .filter(row => row && row !== '|');
                                if (rows.length < 2) return tableMd;
                                const headerRow = rows[0];
                                const separatorRow = rows[1];
                                const bodyRows = rows.slice(2);
                                const alignments = separatorRow.split('|')
                                    .map(cell => {
                                        const trimmed = cell.trim();
                                        if (trimmed.startsWith(':') && trimmed.endsWith(':')) return 'center';
                                        if (trimmed.startsWith(':')) return 'left';
                                        if (trimmed.endsWith(':')) return 'right';
                                        return 'left';
                                    })
                                    .filter(cell => cell);
                                let tableHtml = '<div class="chat-table-wrapper">';
                                tableHtml += '<table class="chat-table">';
                                tableHtml += '<thead><tr class="chat-tr">';
                                headerRow.split('|')
                                    .map(cell => cell.trim())
                                    .filter(cell => cell)
                                    .forEach((cell, index) => {
                                        const align = alignments[index] || 'left';
                                        const escapedCell = _this.escapeHtml(cell);
                                        tableHtml += `<th class="chat-th" style="text-align: ${align}">${escapedCell}</th>`;
                                    });
                                tableHtml += '</tr></thead>';
                                tableHtml += '<tbody>';
                                bodyRows.forEach(row => {
                                    tableHtml += '<tr class="chat-tr">';
                                    row.split('|')
                                        .map(cell => cell.trim())
                                        .filter(cell => cell)
                                        .forEach((cell, index) => {
                                            const align = alignments[index] || 'left';
                                            const cellContent = cell || '&nbsp;';
                                            const escapedCell = cellContent === '&nbsp;' ? '&nbsp;' : _this.escapeHtml(cellContent);
                                            tableHtml += `<td class="chat-td" style="text-align: ${align}">${escapedCell}</td>`;
                                        });
                                    tableHtml += '</tr>';
                                });
                                tableHtml += '</tbody></table></div>';
                                return tableHtml;
                            });
                        };

                        // 后处理 HTML
                        const postprocessHtml = function (html) {
                            if (!html || typeof html !== 'string') return html;
                            let cleaned = html;
                            cleaned = cleaned.replace(/<h[1-6][^>]*>[\s\n\r\t]*<\/h[1-6]>/gi, '');
                            cleaned = cleaned.replace(/<li[^>]*>[\s\n\r\t]*<\/li>/gi, '');
                            cleaned = cleaned.replace(/<p[^>]*>[\s\n\r\t]*<\/p>/gi, '');
                            cleaned = cleaned.replace(/<[uo]l[^>]*>[\s\n\r\t]*<\/[uo]l>/gi, '');
                            for (let i = 0; i < 3; i++) {
                                cleaned = cleaned.replace(/(<h[1-6][^>]*>[\s\n\r\t]*<\/h[1-6]>[\s\n\r\t]*){2,}/gi, '');
                                cleaned = cleaned.replace(/(<li[^>]*>[\s\n\r\t]*<\/li>[\s\n\r\t]*){2,}/gi, '');
                            }
                            cleaned = cleaned.replace(/>[\s\n\r\t]+</g, '><');
                            cleaned = cleaned.replace(/[ \t]{2,}/g, ' ');
                            cleaned = cleaned.replace(/(<[^>]+)\s{2,}([^>]*>)/g, '$1 $2');
                            return cleaned;
                        };

                        this.md = {
                            parse: function (text) {
                                try {
                                    if (!text || !text.trim()) {
                                        return '';
                                    }
                                    let textToParse = preprocessMarkdown(text);
                                    textToParse = parseMdTable(textToParse);
                                    const html = window.marked.parse(textToParse);
                                    if (typeof html !== 'string') {
                                        console.warn('Marked 返回了非字符串类型:', typeof html, html);
                                        return String(html || '');
                                    }
                                    const cleanedHtml = postprocessHtml(html);
                                    return cleanedHtml;
                                } catch (e) {
                                    console.warn('Marked 解析失败，使用原始文本:', e);
                                    return _this.escapeHtml(text).replace(/\n/g, '<br>');
                                }
                            }
                        };
                    } else if (window.markdownit && typeof window.markdownit === 'function') {
                        this.md = window.markdownit({
                            html: false,
                            breaks: true,
                            linkify: true,
                            typographer: false,
                        });
                        this.md = {
                            parse: function (text) {
                                return this.md.render(text);
                            }.bind(this)
                        };
                    } else {
                        console.warn('marked 和 markdownit 都未加载，使用简单的文本渲染');
                        this.md = {
                            parse: function (text) {
                                return text.replace(/\n/g, '<br>');
                            }
                        };
                    }
                } catch (error) {
                    console.error('初始化 markdown 解析器失败:', error);
                    this.md = {
                        parse: function (text) {
                            return text.replace(/\n/g, '<br>');
                        }
                    };
                }
            },

            /**
             * HTML转义工具（XSS防护）
             */
            escapeHtml(str) {
                if (!str) return '';
                return str.replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '&#039;');
            },

            /**
             * 未闭合MD语法修复（核心容错逻辑）
             */
            fixIncompleteMd(md) {
                if (!md) return '';
                let fixed = md;
                try {
                    fixed = fixed.replace(/\n{4,}/g, '\n\n\n');
                    fixed = fixed.replace(/[ \t]{3,}/g, '  ');
                    fixed = fixed.replace(/([^\n])(####\s+)/g, '$1\n$2');
                    fixed = fixed.replace(/([^\n])(###\s+)/g, '$1\n$2');
                    fixed = fixed.replace(/([^\n])(##\s+)/g, '$1\n$2');
                    fixed = fixed.replace(/([^\n])(#\s+)/g, '$1\n$2');
                    fixed = fixed.replace(/([^\n])(\d+\.\s+)/g, '$1\n$2');
                    fixed = fixed.replace(/([^\n])([ \t]*[-*]\s+)/g, '$1\n$2');
                    const codeRegex = /```(\w+)?\s*[\s\S]*?(?=```|$)/g;
                    fixed = fixed.replace(codeRegex, (match) => {
                        return match.endsWith('```') ? match : `${match}\`\`\``;
                    });
                    const boldCount = (fixed.match(/\*\*/g) || []).length;
                    if (boldCount % 2 !== 0) {
                        fixed += '**';
                    }
                    const pureMd = fixed.replace(/```[\s\S]*?```/g, '');
                    const italicCount = (pureMd.match(/\*/g) || []).length;
                    if (italicCount % 2 !== 0) {
                        fixed += '*';
                    }
                    const linkRegex = /\[([^\]]+)\]\(([^)]*?)(?=\s|$)/g;
                    fixed = fixed.replace(linkRegex, (match, text, url) => {
                        return `[${text}](${url || ''})`;
                    });
                    fixed = fixed.replace(/^\s*#+\s*$/gm, '');
                    fixed = fixed.replace(/\n{4,}/g, '\n\n\n');
                } catch (e) {
                    console.warn('Error fixing incomplete markdown:', e);
                }
                return fixed;
            },

            /**
             * 对外提供的 Markdown 解析方法，供父组件/页面复用
             * @param {string} text 原始文本
             * @param {{ fixIncomplete?: boolean }} options 解析配置
             */
            parseMarkdown(text, options = {}) {
                const { fixIncomplete = false } = options;
                const raw = text || '';
                const content = fixIncomplete ? this.fixIncompleteMd(raw) : raw;
                if (this.md && typeof this.md.parse === 'function') {
                    return this.md.parse(content);
                }
                return this.escapeHtml(content).replace(/\n/g, '<br>');
            },

            /**
             * 连接流式接口
             */
            async connectStream() {
                console.log('connectStream',this.streamHandlerConfig);
                
                if (!this.streamHandlerConfig || !this.streamHandlerConfig.url || !this.streamHandlerConfig.token) {
                    return;
                }

                try {
                    // 关闭原有连接，避免冲突
                    if (this.currentReader) {
                        try {
                            this.currentReader.cancel();
                        } catch (e) {
                            console.warn('取消上一个连接失败:', e);
                        }
                    }

                    const response = await fetch(this.streamHandlerConfig.url, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'token': this.streamHandlerConfig.token
                        },
                        body: JSON.stringify(this.streamHandlerConfig.requestBody)
                    });
                    console.log('response',response);
                    
                    if (!response.ok) {
                        throw new Error('接口请求失败: ' + response.status);
                    }

                    const reader = response.body.getReader();
                    const decoder = new TextDecoder('utf-8');
                    let buffer = '';

                    this.currentReader = reader;

                    while (true) {
                        const { done, value } = await reader.read();
                        if (done) break;

                        buffer += decoder.decode(value, { stream: true });
                        const lines = buffer.split('\n');
                        buffer = lines.pop() || '';

                        for (const line of lines) {
                            if (line.trim()) {
                                this.handleStreamChunk(line.trim());
                            }
                        }
                    }
                } catch (e) {
                    if (e.name !== 'AbortError') {
                        console.error('流式读取失败:', e);
                        this.$emit('error', '消息解析异常，请刷新重试');
                    }
                } finally {
                    this.$emit('stream-end');
                }
            },

            /**
             * 处理单个流式片段
             */
            handleStreamChunk(chunk) {
                try {
                    const data = JSON.parse(chunk);

                    // 检查错误状态
                    if (data.status !== undefined && data.status < 0) {
                        this.$emit('error', data.error_msg || '消息生成失败，请重试');
                        return;
                    }

                    if (data.error_msg && data.error_msg.trim() && (data.status === undefined || data.status < 0)) {
                        this.$emit('error', data.error_msg);
                        return;
                    }

                    // 获取数据字段
                    const message_id = data.message_id;
                    const is_delta = data.is_delta !== undefined ? data.is_delta : true;
                    const is_end = data.is_end !== undefined ? data.is_end : false;
                    const conversation_id = data.conversation_id;
                    const message_type = data.type;

                    // 兼容不同的 answer 格式
                    let textChunk = '';
                    if (data.answer) {
                        if (typeof data.answer === 'string') {
                            textChunk = data.answer;
                        } else if (data.answer.text) {
                            textChunk = data.answer.text;
                        }
                    } else if (data.text) {
                        textChunk = data.text;
                    }

                    // 还原换行符
                    if (textChunk) {
                        textChunk = textChunk.replace(/\\n/g, '\n');
                        textChunk = textChunk.replace(/[ \t]{3,}/g, '  ');
                    }

                    // 如果没有 message_id，生成一个临时 ID
                    let finalMessageId = message_id;
                    if (!finalMessageId) {
                        const lastBotMsg = this.messages.filter(m => m.role === 'assistant').pop();
                        if (lastBotMsg && lastBotMsg.message_id) {
                            finalMessageId = lastBotMsg.message_id;
                        } else {
                            finalMessageId = 'temp_' + Date.now();
                        }
                    }

                    // 更新会话ID
                    if (conversation_id) {
                        this.conversationId = conversation_id;
                        this.$emit('conversation-updated', conversation_id);
                    }

                    // 处理 thinking 类型的消息
                    if (message_type === 'thinking') {
                        if (!this.messageCache.has(finalMessageId)) {
                            this.messageCache.set(finalMessageId, '');
                            this.$emit('message-create', {
                                message_id: finalMessageId,
                                showLoading: true
                            });
                        }

                        const thinkingText = textChunk || '正在检索本地知识库...';
                        this.$emit('message-update', {
                            message_id: finalMessageId,
                            content: this.escapeHtml(thinkingText).replace(/\n/g, '<br>'),
                            loading: true
                        });
                        return;
                    }

                    // 如果没有文本内容且不是结束标记，跳过处理
                    if (!textChunk && !is_end) {
                        return;
                    }

                    // 初始化消息缓存与聊天气泡（实际回答阶段）
                    if (!this.messageCache.has(finalMessageId)) {
                        this.messageCache.set(finalMessageId, '');
                        this.$emit('message-create', {
                            message_id: finalMessageId,
                            showLoading: false
                        });
                    }

                    // 如果是第一次收到实际回答（不是 thinking），清除之前的 thinking 内容
                    if (this.messageCache.get(finalMessageId) === '') {
                        this.$emit('message-clear-thinking', {
                            message_id: finalMessageId
                        });
                    }

                    // 增量累加文本
                    let fullText = this.messageCache.get(finalMessageId);
                    if (is_delta) {
                        fullText += textChunk;
                    } else {
                        fullText = textChunk;
                    }
                    this.messageCache.set(finalMessageId, fullText);

                    // 解析MD并渲染
                    let html;
                    if (is_end || !is_delta) {
                        html = this.md ? this.md.parse(fullText) : this.escapeHtml(fullText).replace(/\n/g, '<br>');
                    } else {
                        const fixedMd = this.fixIncompleteMd(fullText);
                        html = this.md ? this.md.parse(fixedMd) : this.escapeHtml(fullText).replace(/\n/g, '<br>');
                    }

                    this.$emit('message-update', {
                        message_id: finalMessageId,
                        content: html,
                        loading: false
                    });

                    // 生成结束后修正最终内容并清理缓存
                    if (is_end) {
                        const finalText = fullText.replace(/\\n/g, '\n');
                        const finalHtml = this.md ? this.md.parse(finalText) : this.escapeHtml(finalText).replace(/\n/g, '<br>');
                        this.$emit('message-update', {
                            message_id: finalMessageId,
                            content: finalHtml,
                            loading: false,
                            isEnd: true
                        });

                        // 延迟清理缓存（5分钟后）
                        setTimeout(() => {
                            this.messageCache.delete(finalMessageId);
                        }, 5 * 60 * 1000);
                    }
                } catch (e) {
                    console.error('片段解析失败：', e, chunk);
                    this.$emit('error', '消息解析异常，请刷新重试');
                }
            },

            /**
             * 取消当前流式请求
             */
            cancel() {
                if (this.currentReader) {
                    try {
                        this.currentReader.cancel();
                        this.currentReader = null;
                    } catch (e) {
                        console.warn('取消流式请求失败:', e);
                    }
                }
            }
        },

        watch: {
            // 监听配置变化，自动开始连接
            streamHandlerConfig: {
                handler(newVal, oldVal) {
                    console.log('streamHandlerConfig changed', newVal, oldVal);
                    
                    // 只有当配置从无到有，或者配置对象发生变化时才连接
                    if (newVal && newVal.url && newVal.token && newVal.requestBody) {
                        // 如果是从 null 变为有值，或者配置确实变化了，才连接
                        if (!oldVal || JSON.stringify(newVal) !== JSON.stringify(oldVal)) {
                            this.$nextTick(() => {
                                this.connectStream();
                            });
                        }
                    }
                },
                immediate: false,
                deep: true
            }
        },

        mounted() {
            this.initMarkdown();
            // 如果组件挂载时已经有配置，立即连接
            if (this.streamHandlerConfig && this.streamHandlerConfig.url && this.streamHandlerConfig.token && this.streamHandlerConfig.requestBody) {
                console.log('mounted with config, connecting...');
                this.$nextTick(() => {
                    this.connectStream();
                });
            }
        },

        beforeDestroy() {
            this.cancel();
        }
    });
})(Y);
