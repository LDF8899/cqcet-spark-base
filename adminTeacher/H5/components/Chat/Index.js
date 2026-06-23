(function (G) {
  window["components_Chat_Index"]({
    "component": true,
    "usingComponents": {
      "drawer": "/components/Drawer/Drawer",
      "mixinput": "/components/Input/Mixinput/Mixinput",
      "liststatus": "/components/List/Status/Status",
      "inputcheckbox": "/components/Input/Checkbox/Checkbox"
    },
    "Web": {
      "usingComponents": {
        "listtable": "/components/List/Table/Table"
      }
    }
  }, {
    template: '#TEMPLATE_components_Chat_Index',

    options: {
      multipleSlots: true
    },
    props: {
    },
    data: function () {
      return {
        // 消息列表（核心数据）
        messages: [],
        // 输入框内容
        inputContent: '',
        // 加载状态
        loading: false,
        // 流式回复定时器
        streamInterval: null,
        // 已上传附件列表
        uploadedFiles: [],
        // 图片预览地址
        previewImgUrl: '',
        // 功能按钮配置
        agents: [],
        // 选中的功能类型（null表示未选中）
        selectedAgent: 0,
        md: window.markdownit(),
        headers:{},
        body:{},
        conversation_id:''
      }
    },
      methods: {
      /**
       * 安全地渲染 markdown 内容
       * 确保传入 markdown-it 的是字符串类型
       * @param {*} content - 可能为任意类型的内容
       * @returns {string} 渲染后的 HTML 字符串
       */
      safeRender(content) {
        if (content == null) {
          return '';
        }
        const strContent = String(content);
        try {
          return this.md.render(strContent);
        } catch (error) {
          console.error('Markdown render error:', error);
          return strContent;
        }
      },
      getCourseId() {
        const course = JSON.parse(sessionStorage.getItem('course') || '{}');
        return course?.id || '';
      },
      getChatId() {
        return this.getCourseId();
      },

      /**
       * 切换功能选中状态（重复点击取消）
       * @param {string} funcKey - 功能标识
       */
      toggleFunction(idx) {
        // 如果点击的是当前选中的功能，则取消选中
        // if (this.selectedAgent === idx) {
        //   this.selectedAgent = -1
        // } else {
        //   this.selectedAgent = idx
        // }
        this.selectedAgent = idx
        this.messages = [{
          content: this.agents[idx].welcome,
          role:'assistant'
        }]
      },

      /**
       * 获取选中功能的名称
       */
      getselectedAgentName() {
        if (!this.selectedAgent) return '';
        const btn = this.agents.find(btn => btn.key === this.selectedAgent);
        return btn ? btn.name : '';
      },

      /**
       * 处理文件上传
       * @param {Event} e - 文件选择事件
       */
      async handleFileUpload(e) {
        const file = e.target.files[0];
        if (!file) return;

        // 文件大小限制（10MB）
        if (file.size > 10 * 1024 * 1024) {
          alert('文件大小不能超过10MB');
          return;
        }

        // 清空原有附件（仅保留单个附件展示）
        // this.uploadedFiles = [];


        let formData = new FormData()
        formData.append('file', file)
        let fileInfo = await G.post('/upload', formData)
        if(this.fileFormat) this.fileFormat(fileInfo)
        this.uploadedFiles.push(fileInfo);
        e.target.value = '';
      },

      /**
       * 预览图片
       * @param {string} imgUrl - 图片地址
       */
      previewImage(imgUrl) {
        this.previewImgUrl = imgUrl;
      },

      /**
       * 打开非图片文件
       * @param {string} fileUrl - 文件地址
       * @param {string} fileName - 文件名
       */
      openFile(fileUrl, fileName) {
        if (fileUrl.startsWith('file://')) {
          alert(`即将在新页面打开文件：${fileName}\n实际项目中请替换为真实的文件访问地址`);
          window.open('https://example.com/files/' + encodeURIComponent(fileName), '_blank');
        } else {
          window.open(fileUrl, '_blank');
        }
      },

      /**
       * 移除已上传的附件
       * @param {number} index - 附件索引
       */
      removeFile(index) {
        this.uploadedFiles.splice(index, 1);
      },

      /**
       * 切换思考过程显示/隐藏状态
       * @param {Object} message - 消息对象
       */
      toggleReasoning(message) {
        message.showReasoning = !message.showReasoning;
      },

      /**
       * 发送消息
       */
      sendMessage() {
        const content = this.inputContent.trim();
        // 校验：文字/附件至少有一个，且非加载中
        if ((!content && this.uploadedFiles.length === 0) || this.loading) return;

        // 添加用户消息
        this.messages.push({
          role: 'user',
          content: content,
          reasoning_content: '',
          files: Object.assign(this.uploadedFiles),
          showReasoning: true
        })
        // 清空输入
        this.inputContent = ''
        this.uploadedFiles = []
        this.loading = true
        this.scrollToBottom()

        // 添加AI回复占位
        // this.messages.push({ role: 'assistant', content: '', reasoning_content: '', images: [], files: [], showReasoning: true });
        // this.scrollToBottom()

        // 模拟流式回复（根据选中的功能返回对应内容）
        this.simulateStreamReply();
      },

      /**
       * 模拟流式回复（根据选中的功能类型返回对应内容）
       */
      async simulateStreamReply() {
        let message = this.messages[this.messages.length - 1]
        let agent = this.agents[this.selectedAgent]
        await G.FetchReader({
          url: agent.chat,
          headers: this.headers,
          body: {
            ...this.body,
            conversation_id: this.conversation_id || null,
            chat_id: this.getChatId() || null,
            record_type:agent.key,
            // agent_info: this.agent_info,
            // chat_id: this.chat_id,
            // query: query,
            // common: this.uploadFile1,
            // doc_ids: doc_ids,
            // user: this.user,
            courseId: this.courseId || this.getCourseId(),
            messages:[message],
            response_mode: 'streaming'
          },
          read: (chunk) => {
            let data
            if (typeof chunk === 'string') {
              try {
                data = JSON.parse(chunk)
              } catch (error) {
                return
              }
            } else if (typeof chunk === 'object') {
              data = chunk
            } else {
              console.error('无效的 chunk 类型:', typeof chunk)
              return
            }

            if (data.conversation_id) {
              // 每个chunk都尝试更新会话ID
              this.conversation_id = data.conversation_id;
            }
            // 获取回复内容（API返回的是content字段）
            const answerContent = data.content || '';
            const reasoningContent = data.reasoning_content || '';

            if (this.messages[this.messages.length - 1].role === 'assistant') {
              // 流式响应：直接覆盖（API返回的content已经是累积的完整内容）
              this.messages[this.messages.length - 1].reasoning_content = reasoningContent;
              this.messages[this.messages.length - 1].content = answerContent;
            } else {
              // 为新添加的AI回复消息初始化showReasoning属性
              const newMessage = {
                role: 'assistant',
                content: answerContent,
                reasoning_content: reasoningContent,
                showReasoning: true
              }
              this.messages.push(newMessage)
            }
            this.scrollToBottom()
          },
          done: (cont) => {
            const lastJson = cont.split('\n').filter(line => line.trim()).pop();
            let data
            if (typeof lastJson === 'string') {
              try {
                data = JSON.parse(lastJson);
              } catch (error) {
                return
              }
            } else if (typeof lastJson === 'object') {
              data = lastJson
            } else {
              console.error('无效的 lastJson 类型:', typeof lastJson)
              return
            }

            if (data.conversation_id) {
              // 每个chunk都尝试更新会话ID
              this.conversation_id = data.conversation_id;
            }

            // 获取回复内容（API返回的是content字段）
            const answerContent = data.content || '';
            const reasoningContent = data.reasoning_content || '';

            if (this.messages[this.messages.length - 1].role === 'assistant') {
              // 流式响应结束：直接覆盖（确保最终内容完整）
              this.messages[this.messages.length - 1].reasoning_content = reasoningContent;
              this.messages[this.messages.length - 1].content = answerContent;
            } else {
              // 为新添加的AI回复消息初始化showReasoning属性
              const newMessage = {
                role: 'assistant',
                content: answerContent,
                reasoning_content: reasoningContent,
                showReasoning: true
              }
              this.messages.push(newMessage)
            }
            this.loading = false
            this.scrollToBottom()
          }
        })
      },
      /**
       * 滚动到消息底部
       */
      scrollToBottom() {
        this.$nextTick(() => {
          const container = this.$refs.messageContainer;
          container.scrollTop = container.scrollHeight;
        })
      },
      init(options){
        for(let key in options) this[key] = options[key]
      }
    },
    async mounted() {
      
    }
  })
})(Y)
