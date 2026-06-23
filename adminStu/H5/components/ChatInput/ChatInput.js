(function (G) {
    window["components_ChatInput_ChatInput"]({
        "component": true,
        "usingComponents": {}
    }, {
        template: '#TEMPLATE_components_ChatInput_ChatInput',
        
        props: {
            // 输入框的值（v-model）
            value: {
                type: String,
                default: ''
            },
            // 占位符文本
            placeholder: {
                type: String,
                default: '输入您的问题，按 Enter 发送...'
            },
            // 是否禁用
            disabled: {
                type: Boolean,
                default: false
            },
            // 是否显示附件按钮
            showAttachment: {
                type: Boolean,
                default: true
            },
            // 是否显示知识库按钮
            showKnowledgeBase: {
                type: Boolean,
                default: true
            },
            // 知识库是否启用（受控）
            useKnowledgeBase: {
                type: Boolean,
                default: false
            }
        },
        
        methods: {
            // 处理输入事件
            handleInput(e) {
                this.$emit('input', e.target.value);
            },
            
            // 处理发送事件
            handleSend() {
                if (!this.value || !this.value.trim() || this.disabled) {
                    return;
                }
                this.$emit('send', this.value.trim());
            },
            
            // 处理附件点击
            handleAttachmentClick() {
                this.$emit('attachment-click');
            },
            
            // 处理知识库切换
            handleKnowledgeBaseToggle() {
                this.$emit('knowledge-base-toggle', !this.useKnowledgeBase);
            }
        }
    });
})(Y);

