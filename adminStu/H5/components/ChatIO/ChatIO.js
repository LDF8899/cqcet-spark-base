(function (G) {
    window["components_ChatIO_ChatIO"]({
        "component": true,
        "usingComponents": {
            "chat-input": "/components/ChatInput/ChatInput",
            "chat-stream-handler": "/components/ChatStreamHandler/ChatStreamHandler"
        }
    }, {
        template: '#TEMPLATE_components_ChatIO_ChatIO',

        props: {
            // 输入框的值（由父级控制）
            inputValue: {
                type: String,
                default: ''
            },
            // 输入框占位提示
            placeholder: {
                type: String,
                default: '输入您的问题，按 Enter 发送...'
            },
            // 是否禁用输入
            disabled: {
                type: Boolean,
                default: false
            },
            // 展示附件按钮
            showAttachment: {
                type: Boolean,
                default: true
            },
            // 展示知识库开关
            showKnowledgeBase: {
                type: Boolean,
                default: true
            },
            // 知识库使用状态（受控）
            useKnowledgeBase: {
                type: Boolean,
                default: false
            },
            // 流式处理配置
            streamHandlerConfig: {
                type: Object,
                default: null
            },
            // 强制重建流组件的 key
            streamHandlerKey: {
                type: [Number, String],
                default: 0
            },
            // 消息列表（用于流组件增量更新）
            messages: {
                type: Array,
                default: () => []
            }
        },

        methods: {
            // 透传输入事件
            emitInput(val) {
                this.$emit('input', val);
            },

            // 透传发送事件
            emitSend(val) {
                this.$emit('send', val);
            },

            // 透传附件点击
            emitAttachmentClick() {
                this.$emit('attachment-click');
            },

            // 透传知识库切换
            emitKnowledgeBaseToggle(val) {
                this.$emit('knowledge-base-toggle', val);
            },

            // 将流式事件透传给父级
            forwardEvent(eventName, payload) {
                this.$emit(eventName, payload);
            },

            // 获取内部的流式处理组件实例
            getStreamHandlerRef() {
                return (this.$refs && this.$refs.streamHandler) ? this.$refs.streamHandler : null;
            },

            // 对外暴露 markdown 解析能力，保持与原使用方式兼容
            parseMarkdown(text, options = {}) {
                const handler = this.getStreamHandlerRef();
                if (handler && typeof handler.parseMarkdown === 'function') {
                    return handler.parseMarkdown(text, options);
                }
                const raw = text || '';
                const safe = options.fixIncomplete ? raw.replace(/\n{4,}/g, '\n\n\n') : raw;
                return this.escapeHtml(safe).replace(/\n/g, '<br>');
            },

            // HTML 转义（兜底）
            escapeHtml(str) {
                const handler = this.getStreamHandlerRef();
                if (handler && typeof handler.escapeHtml === 'function') {
                    return handler.escapeHtml(str);
                }
                if (!str) return '';
                return String(str).replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;')
                    .replace(/'/g, '&#039;');
            },

            // 未闭合 MD 兜底修复
            fixIncompleteMd(md) {
                const handler = this.getStreamHandlerRef();
                if (handler && typeof handler.fixIncompleteMd === 'function') {
                    return handler.fixIncompleteMd(md);
                }
                if (!md) return '';
                let fixed = md.replace(/\n{4,}/g, '\n\n\n');
                fixed = fixed.replace(/[ \t]{3,}/g, '  ');
                fixed = fixed.replace(/([^\n])(####\s+)/g, '$1\n$2');
                fixed = fixed.replace(/([^\n])(###\s+)/g, '$1\n$2');
                fixed = fixed.replace(/([^\n])(##\s+)/g, '$1\n$2');
                fixed = fixed.replace(/([^\n])(#\s+)/g, '$1\n$2');
                fixed = fixed.replace(/([^\n])(\d+\.\s+)/g, '$1\n$2');
                fixed = fixed.replace(/([^\n])([ \t]*[-*]\s+)/g, '$1\n$2');
                return fixed;
            },

            // 对外暴露取消方法
            cancel() {
                const handler = this.getStreamHandlerRef();
                if (handler && typeof handler.cancel === 'function') {
                    handler.cancel();
                }
            }
        }
    });
})(Y);

