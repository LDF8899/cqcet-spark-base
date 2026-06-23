(function (G) {
  window["components_ResumeChat_Index"]({
    "component": true,
    "usingComponents": {
      "drawer": "/components/Drawer/Drawer",
      "mixinput": "/components/Input/Mixinput/Mixinput",
      "liststatus": "/components/List/Status/Status"
    },
    "Web": {
      "usingComponents": {
        "listtable": "/components/List/Table/Table"
      }
    }
  }, {
    template: '#TEMPLATE_components_ResumeChat_Index',

    options: {
      multipleSlots: true
    },
    props: {
    },
    data: function () {
      return {
        // 聊天消息列表
        messages: [],
        // 输入框内容
        inputContent: '',
        // 是否正在请求 AI
        loading: false,
        // 当前使用的 agent 配置
        agent: {},
        // markdown 渲染器
        md: window.markdownit(),
        // 请求头
        headers: {},
        // 请求体公共参数
        body: {},
        // 当前会话 ID
        conversation_id: '',
        // 便捷发送
        quickActions: [],
      }
    },
    methods: {
      // 安全渲染 markdown，异常时回退原文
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
      getResumeChatId() {
        return this.getCourseId();
      },
      // 展开/收起 AI 思考过程
      toggleReasoning(message) {
        message.showReasoning = !message.showReasoning;
      },
      // 将后端返回的题目数据统一解析为 questions 数组
      normalizeQuestionsData(rawData) {
        let questionsData = [];
        let parsedFromContent = false;

        // 1. 优先使用标准 questions 字段
        if (rawData && rawData.questions != null) {
          questionsData = rawData.questions;
          if (typeof questionsData === 'string') {
            try {
              questionsData = JSON.parse(questionsData);
            } catch (e) {
              console.error('questions 解析失败:', e);
              questionsData = [];
            }
          }
        } else {
          // 2. 兼容 content 直接返回 JSON 字符串的场景
          const content = rawData && rawData.content != null ? String(rawData.content).trim() : '';
          if (content && (content.startsWith('{') || content.startsWith('['))) {
            try {
              const parsed = JSON.parse(content);
              if (Array.isArray(parsed)) {
                questionsData = parsed;
                parsedFromContent = true;
              } else if (parsed && Array.isArray(parsed.questions)) {
                questionsData = parsed.questions;
                parsedFromContent = true;
              }
            } catch (e) {
              // 流式过程中可能是半包 JSON，忽略即可
              questionsData = [];
            }
          }
        }

        if (!Array.isArray(questionsData)) {
          questionsData = [];
        }

        // 3. 兜底：单题对象转为兼容结构
        if (questionsData.length > 0) {
          const first = questionsData[0];
          const isQuestionItem =
            first && typeof first === 'object' && (first.question || first.answer);
          const isQuestionTypeGroup =
            first && typeof first === 'object' && Array.isArray(first.questions);
          if (isQuestionItem && !isQuestionTypeGroup) {
            questionsData = [{
              question_type: '面试题',
              questions: questionsData
            }];
          }
        }

        return {
          questionsData,
          parsedFromContent
        };
      },
      isJsonLikeContent(content) {
        if (content == null) {
          return false;
        }
        const text = String(content).trim();
        return !!text && (text.startsWith('[') || text.startsWith('{'));
      },
      decodeJsonString(value) {
        if (value == null) {
          return '';
        }
        try {
          return JSON.parse(`"${String(value)
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"')
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')}"`);
        } catch (error) {
          return String(value)
            .replace(/\\"/g, '"')
            .replace(/\\n/g, '\n')
            .replace(/\\r/g, '')
            .replace(/\\\\/g, '\\');
        }
      },
      // 流式 JSON 未闭合时，尽量提取已完整的题目做预览，避免直接展示原始 JSON
      buildStreamingQuestionsPreview(content) {
        if (!this.isJsonLikeContent(content)) {
          return '';
        }
        const text = String(content);
        const typeMatches = [...text.matchAll(/"question_type"\s*:\s*"((?:\\.|[^"])*)"/g)];
        const questionMatches = [...text.matchAll(/{\s*"id"\s*:\s*"((?:\\.|[^"])*)"\s*,\s*"question"\s*:\s*"((?:\\.|[^"])*)"\s*,\s*"difficulty"\s*:\s*"((?:\\.|[^"])*)"\s*,\s*"answer"\s*:\s*"((?:\\.|[^"])*)"\s*}/g)];
        const typeNames = typeMatches.map(match => this.decodeJsonString(match[1])).filter(Boolean);
        const rows = questionMatches.map((match, index) => ({
          id: this.decodeJsonString(match[1]) || `preview-${index + 1}`,
          question: this.decodeJsonString(match[2]) || '-',
          difficulty: this.decodeJsonString(match[3]) || '-',
          answer: this.decodeJsonString(match[4]) || '-'
        }));

        if (typeNames.length === 0 && rows.length === 0) {
          return '正在生成面试题，请稍候...';
        }

        const lines = [
          '### 正在生成面试题',
          '',
          `- 已识别题型：${typeNames.length > 0 ? typeNames.join('、') : '识别中'}`,
          `- 已生成题目数：${rows.length}`
        ];

        if (rows.length > 0) {
          lines.push(
            '',
            '| 编号 | 难度 | 题目 | 参考答案 |',
            '| --- | --- | --- | --- |'
          );
          rows.forEach((item) => {
            lines.push(
              `| ${String(item.id).replace(/\|/g, '\\|')} | ${String(item.difficulty).replace(/\|/g, '\\|')} | ${String(item.question).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')} | ${String(item.answer).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')} |`
            );
          });
        }

        return lines.join('\n');
      },
      // 将题目数据转为 markdown 表格，便于在聊天区完整展示
      questionsToMarkdown(questionsData) {
        if (!Array.isArray(questionsData) || questionsData.length === 0) {
          return '';
        }
        const escapeMd = (value) => {
          const text = value == null ? '' : String(value);
          return text
            .replace(/\|/g, '\\|')
            .replace(/\r?\n/g, '<br>')
            .trim();
        };

        const sections = questionsData.map((group, groupIndex) => {
          const typeTitle = escapeMd(group?.question_type || `题型 ${groupIndex + 1}`);
          const items = Array.isArray(group?.questions) ? group.questions : [];
          const rows = items.map((item, itemIndex) => {
            const id = escapeMd(item?.id || `${groupIndex + 1}-${itemIndex + 1}`);
            const difficulty = escapeMd(item?.difficulty || '-');
            const question = escapeMd(item?.question || '-');
            const answer = escapeMd(item?.answer || '-');
            return `| ${id} | ${difficulty} | ${question} | ${answer} |`;
          });
          const tableHeader = [
            `### ${typeTitle}`,
            '',
            '| 编号 | 难度 | 题目 | 参考答案 |',
            '| --- | --- | --- | --- |'
          ];
          return tableHeader.concat(rows).join('\n');
        });

        return sections.join('\n\n');
      },
      // 发送用户消息并触发流式回复
      sendMessage() {
        const content = this.inputContent.trim();
        if (!content || this.loading) return;

        // 追加用户消息
        this.messages.push({
          role: 'user',
          content: content,
          reasoning_content: '',
          showReasoning: true
        })
        this.inputContent = ''
        this.loading = true
        this.scrollToBottom()

        // 发起流式请求
        this.simulateStreamReply();
      },
      handleQuickSend(content) {
        if (!content || this.loading) return;
        this.inputContent = content;
        this.sendMessage();
      },
      // 流式请求 AI 并实时刷新消息
      async simulateStreamReply() {
        let message = this.messages[this.messages.length - 1]
        await G.FetchReader({
          url: this.agent.chat,
          headers: this.headers,
          body: {
            ...this.body,
            conversation_id: this.conversation_id || null,
            chat_id: this.getResumeChatId() || null,
            record_type: this.agent.key,
            courseId: this.courseId || this.getCourseId(),
            messages: [message],
            response_mode: 'streaming'
          },
          // 流式分片回调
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
              this.conversation_id = data.conversation_id;
            }
            const normalized = this.normalizeQuestionsData(data);
            const questionsMarkdown = this.questionsToMarkdown(normalized.questionsData);
            const partialPreview = this.buildStreamingQuestionsPreview(data.content || '');
            const answerContent = questionsMarkdown || partialPreview || (data.content || '');
            const reasoningContent = data.reasoning_content || '';
            if (this.messages[this.messages.length - 1].role === 'assistant') {
              // 复用最后一条 assistant 消息
              this.messages[this.messages.length - 1].reasoning_content = reasoningContent;
              this.messages[this.messages.length - 1].content = answerContent;
              if (normalized.questionsData.length > 0) {
                this.messages[this.messages.length - 1].questions = normalized.questionsData;
              }
            } else {
              // 还没有 assistant 消息时新建
              const newMessage = {
                role: 'assistant',
                content: answerContent,
                reasoning_content: reasoningContent,
                showReasoning: true,
                questions: normalized.questionsData
              }
              this.messages.push(newMessage)
            }
            // this.scrollToBottom()
          },
          // 流式结束回调，补齐最终数据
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
              this.conversation_id = data.conversation_id;
            }
            const normalized = this.normalizeQuestionsData(data);
            const questionsMarkdown = this.questionsToMarkdown(normalized.questionsData);
            const answerContent = questionsMarkdown || (data.content || '');
            const reasoningContent = data.reasoning_content || '';
            if (this.messages[this.messages.length - 1].role === 'assistant') {
              // 覆盖最终 assistant 消息内容
              this.messages[this.messages.length - 1].reasoning_content = reasoningContent;
              this.messages[this.messages.length - 1].content = answerContent;
              this.messages[this.messages.length - 1].questions = normalized.questionsData
            } else {
              // 兜底新增 assistant 消息
              const newMessage = {
                role: 'assistant',
                content: answerContent,
                reasoning_content: reasoningContent,
                showReasoning: true,
                questions: normalized.questionsData
              }
              this.messages.push(newMessage)
            }
            this.loading = false
            // this.scrollToBottom()
          }
        })
      },
      // 聊天窗口滚动到底部
      scrollToBottom() {
        this.$nextTick(() => {
          const container = this.$refs.messageContainer;
          container.scrollTop = container.scrollHeight;
        })
      },
      // 外部初始化入口
      init(options) {
        for (let key in options) this[key] = options[key]
        // 初始化欢迎消息
        this.messages = [{
          content: this.agent.welcome,
          role: 'assistant',
          reasoning_content: '',
          showReasoning: true,
          questions: []
        }]
      },
    },
    async mounted() {
      this.quickActions = [
        { label: '生成基础知识题', content: '生成基础知识题' },
        { label: '生成项目经验题', content: '生成项目经验题' },
        { label: '生成技能应用题', content: '生成技能应用题' },
        { label: '生成情景分析题', content: '生成情景分析题' }
      ];
    }
  })
})(Y)
