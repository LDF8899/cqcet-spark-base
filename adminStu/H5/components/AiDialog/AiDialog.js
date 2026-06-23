(function (G) {
  window["components_AiDialog_AiDialog"]({
    name: 'AiDialog',
    "component": true,
    "usingComponents": {}
  }, {
    template: '#TEMPLATE_components_AiDialog_AiDialog',

    options: {
      multipleSlots: true
    },

    props: {
      visible: {
        type: Boolean,
        default: true
      },
      initialQuestion: {
        type: String,
        default: ''
      }
    },
    data () {
      return {
        // 悬浮AI助理相关
        aiVisible: false, // 默认不显示AI弹窗，点击按钮后才显示
        aiPos: { left: 0, top: 0 }, // 初始位置设为0，在mounted中计算正确位置
        aiDragging: false,
        aiDragOffset: { x: 0, y: 0 },
        aiUser: '',
        aiChatId: '',
        aiAgentInfo: '',
        // AI助理欢迎页内容
        aiQuestions: [
          'AI 助理能为我做什么？',
          '如何高效进行自主学习？',
          '学习遇到困难怎么办？'
        ],
        aiInput: '',
        aiMode: 'float', // 'float' | 'drawer' | 'fullscreen'
        chatHistory: [],
        conversation_id: '',
        isTyping: false,
        canInput: true,
        aiToken: '',
        resizeTimeout: null, // 用于防抖
        skillMenuVisible: false, // 技能菜单显示状态
        // 智慧引导相关状态
        wisdomActive: false,
        wisdomLoading: false,
        wisdomError: '',
        abilityStudent: [],
        abilityCourse: [],
        wisdomIndicators: [],
        unfinishedChapters: [],
        radarChartInstance: null,
        radarChartInstances: {},
        embeddedFrames: {},
        // 资料/视频预览弹窗
        viewerVisible: false,
        viewerTitle: '',
        viewerUrl: '',
        viewerFullscreen: false,
        currentMaterialInfo: null, // 记录当前预览的材料信息
        // 练习查询错误状态
        practiceQueryError: false,
        practiceQueryErrorMessage: '',
        shouldAutoScroll: false,
        // 学习流程控制相关状态
        learningFlowState: null, // 当前学习流程状态
        currentChapter: null, // 当前选中的章节
        chapterCompletionState: {}, // 章节完成度状态
        // 学习流程状态枚举
        LearningFlowState: {
          MATERIAL_LEARNING: 'material_learning',
          HOMEWORK: 'homework',
          SELF_PRACTICE: 'self_practice',
          COMPLETED: 'completed'
        },
        // 章节完成度状态枚举
        ChapterCompletionState: {
          MATERIALS: 'materials',
          HOMEWORK: 'homework',
          SELF_PRACTICE: 'self_practice'
        },
        showScrollToBottomButton: false,
        // 防止重复显示继续学习提示的标志
        isShowingContinueLearningPrompt: false,
        // 添加一个更严格的防重复标志
        isCheckingOverallProgress: false,
      }
    },
    watch: {
      // 监听visible prop的变化
      visible: {
        handler(newVal, oldVal) {
          console.log('=== AiDialog visible prop changed ===');
          console.log('组件实例:', this);
          console.log('oldVal:', oldVal);
          console.log('newVal:', newVal);
          console.log('当前aiVisible状态:', this.aiVisible);
          
          // 确保aiVisible与visible prop保持同步
          if (this.aiVisible !== newVal) {
            this.aiVisible = newVal;
            console.log('设置aiVisible为:', this.aiVisible);
            
            // 强制更新视图
            this.$forceUpdate();
          }
          
          // 如果visible变为true，且有initialQuestion，则设置问题
          if (newVal && this.initialQuestion) {
            console.log('visible变为true且有initialQuestion，准备设置问题');
            this.$nextTick(() => {
              this.setInitialQuestion(this.initialQuestion);
            });
          }
        },
        immediate: true
      },
      // 监听initialQuestion prop的变化
      initialQuestion(newVal, oldVal) {
        console.log('=== AiDialog initialQuestion prop changed ===');
        console.log('oldVal:', oldVal);
        console.log('newVal:', newVal);
        console.log('当前aiVisible状态:', this.aiVisible);
        if (newVal && this.aiVisible) {
          console.log('initialQuestion有值且aiVisible为true，调用setInitialQuestion');
          this.setInitialQuestion(newVal);
        }
      },
      // 监听aiInput的变化，自动调整编辑器高度
      aiInput(newVal, oldVal) {
        if (newVal !== oldVal) {
          this.$nextTick(() => {
            this.autoResizeEditor();
          });
        }
      },
      // 监听学习流程状态变化
      learningFlowState: {
        handler(newVal, oldVal) {
          console.log('学习流程状态变化:', oldVal, '->', newVal);
          // 可以在这里添加状态变化时的逻辑
        },
        deep: true
      },
      // 监听当前章节变化
      currentChapter: {
        handler(newVal, oldVal) {
          console.log('当前章节变化:', oldVal, '->', newVal);
          if (newVal && newVal.id) {
            // 章节变化时，可以自动检查完成状态
            this.checkChapterCompletionStatus(newVal.id);
          }
        },
        deep: true
      }
    },
    methods: {
      // 重试练习查询
      async retryPracticeQuery() {
        console.log('重试练习查询...');
        this.practiceQueryError = false;
        this.practiceQueryErrorMessage = '';
        
        // 重新执行作业检查
        await this.checkHomework();
      },
      
      aiQuestionClick(q) {
        if (!this.canInput) return;
        this.appendUserMessage(q);
        this.canInput = false;
        this.isTyping = true;
        this.sendRequest(q).then(() => {
          this.canInput = true;
          this.isTyping = false;
        });
      },
      newChat() {
        // 新建会话，清空聊天历史
        // 释放所有雷达图实例
        try {
          Object.values(this.radarChartInstances || {}).forEach(inst => {
            try { inst.dispose(); } catch (e) {}
          });
        } catch (e) {}
        this.radarChartInstances = {};
        // 清理内嵌iframe记录
        this.embeddedFrames = {};
        this.chatHistory = [];
        this.conversation_id = '';
        this.aiInput = '';
        this.canInput = true;
        this.isTyping = false;
        
        // 滚动到顶部
        this.$nextTick(() => {
          const chatContent = this.$el.querySelector('.ai-chat-content');
          if (chatContent) {
            chatContent.scrollTop = 0;
          }
          // 重置滚动状态
          this.shouldAutoScroll = true;
          this.showScrollToBottomButton = false;
        });
      },
      onButtonMouseDown(e) {
        console.log('=== AI按钮鼠标按下事件触发 ===');
        console.log('事件对象:', e);
        console.log('点击位置:', e.clientX, e.clientY);
        console.log('目标元素:', e.target);
      },
      onButtonMouseUp(e) {
        console.log('=== AI按钮鼠标释放事件触发 ===');
        console.log('事件对象:', e);
      },
      openAI() {
        console.log('=== AiDialog openAI方法被调用 ===');
        console.log('当前visible状态:', this.visible);
        console.log('当前initialQuestion:', this.initialQuestion);
        
        // 直接调用showAI方法显示弹窗
        this.showAI();
        
        console.log('=== AiDialog openAI方法执行完成 ===');
      },
      showAI() {
        console.log('=== AiDialog showAI方法被调用 ===');
        console.log('当前aiMode:', this.aiMode);
        console.log('调用前的aiVisible:', this.aiVisible);
        console.log('调用前的visible prop:', this.visible);
        
        this.aiMode = 'float';
        // 使用统一的位置计算方法
        this.calculateInitialPosition();
        
        // 直接设置aiVisible为true
        this.aiVisible = true;
        console.log('设置aiVisible为true后的状态:', this.aiVisible);
        
        // 强制更新组件以确保DOM更新
        this.$forceUpdate();
        
        // 通过emit事件通知父组件显示AI弹窗
        this.$emit('update:visible', true);
        
        // 如果有初始问题，设置它
        if (this.initialQuestion) {
          console.log('有initialQuestion，准备设置:', this.initialQuestion);
          this.$nextTick(() => {
            this.setInitialQuestion(this.initialQuestion);
          });
        } else {
          console.log('没有initialQuestion');
        }
        
        // 再次检查AI窗口元素
        this.$nextTick(() => {
          const aiWindow = this.$el.querySelector('.ai-float-window');
          console.log('showAI后AI窗口元素:', aiWindow);
          if (aiWindow) {
            console.log('showAI后AI窗口可见性:', window.getComputedStyle(aiWindow).display);
            console.log('showAI后AI窗口位置:', aiWindow.getBoundingClientRect());
          } else {
            console.log('showAI后未找到AI窗口元素');
          }
        });
        
        console.log('=== AiDialog showAI方法执行完成 ===');
      },
      setInitialQuestion(question) {
        console.log('=== setInitialQuestion方法被调用 ===');
        console.log('question参数:', question);
        console.log('设置前的aiInput:', this.aiInput);
        console.log('设置前的canInput:', this.canInput);
        
        this.aiInput = question;
        // 确保canInput为true，以便可以发送消息
        this.canInput = true;
        
        // 设置contenteditable div的内容
        this.$nextTick(() => {
          let editor = this.$refs.aiTextarea;
          if (Array.isArray(editor)) editor = editor[0];
          if (editor) {
            editor.innerText = question;
            this.autoResizeEditor();
          }
        });
        
        console.log('设置后的aiInput:', this.aiInput);
        console.log('设置后的canInput:', this.canInput);
        
        // 自动发送问题
        console.log('准备调用sendMessage方法');
        this.sendMessage();
        console.log('sendMessage方法调用完成');
      },
      setAIMode(mode) {
        this.aiMode = mode;
      },
      toggleDrawer() {
        if (this.aiMode === 'drawer') {
          this.aiMode = 'float';
        } else {
          this.aiMode = 'drawer';
        }
      },
      toggleFullscreen() {
        if (this.aiMode === 'fullscreen') {
          this.aiMode = 'float';
        } else {
          this.aiMode = 'fullscreen';
        }
      },
      closeAI() {
        console.log('AI弹窗关闭');
        // 直接设置aiVisible为false
        this.aiVisible = false;
        // 通过emit事件通知父组件关闭AI弹窗
        this.$emit('update:visible', false);
      },
      onAIMouseDown(e) {
        if (this.aiMode !== 'float') return;
        
        // 检查是否点击的是按钮元素，如果是则不启动拖拽
        if (e.target.closest('.ai-float-header-btns') || e.target.closest('button') || e.target.closest('i')) {
          console.log('点击的是按钮元素，不启动拖拽');
          return;
        }
        
        console.log('AI弹窗头部鼠标按下', e.clientX, e.clientY);
        this.aiDragging = true;
        this.aiDragOffset.x = e.clientX - this.aiPos.left;
        this.aiDragOffset.y = e.clientY - this.aiPos.top;
        document.addEventListener('mousemove', this.onAIMouseMove);
        document.addEventListener('mouseup', this.onAIMouseUp);
      },
      onAIMouseMove(e) {
        if (!this.aiDragging) return;
        const boxW = 460;
        const boxH = Math.min(720, window.innerHeight * 0.9);
        let left = e.clientX - this.aiDragOffset.x;
        let top = e.clientY - this.aiDragOffset.y;
        left = Math.max(0, Math.min(left, window.innerWidth - boxW));
        top = Math.max(0, Math.min(top, window.innerHeight - boxH));
        this.aiPos.left = left;
        this.aiPos.top = top;
      },
      onAIMouseUp() {
        console.log('AI弹窗头部鼠标松开');
        this.aiDragging = false;
        document.removeEventListener('mousemove', this.onAIMouseMove);
        document.removeEventListener('mouseup', this.onAIMouseUp);
      },
      handleAIResize() {
        this.aiPos.left = Math.min(this.aiPos.left, window.innerWidth - 400);
        this.aiPos.top = Math.min(this.aiPos.top, window.innerHeight - 600);
        // 窗口大小改变时重新计算编辑器高度
        this.$nextTick(() => {
          this.autoResizeEditor();
        });
      },
      // 处理contenteditable div的输入事件
      handleInput(e) {
        const content = e.target.innerText || '';
        this.aiInput = content;
        this.autoResizeEditor();
      },
      
      // 处理粘贴事件，只保留纯文本
      handlePaste(e) {
        e.preventDefault();
        const text = e.clipboardData.getData('text/plain');
        document.execCommand('insertText', false, text);
      },
      
      // 处理焦点事件
      handleFocus(e) {
        e.target.classList.add('ai-input-focused');
      },
      
      // 处理失焦事件
      handleBlur(e) {
        e.target.classList.remove('ai-input-focused');
      },
      
      autoResizeEditor() {
        // 清除之前的定时器
        if (this.resizeTimeout) {
          clearTimeout(this.resizeTimeout);
        }
        
        // 设置防抖定时器
        this.resizeTimeout = setTimeout(() => {
          this.$nextTick(() => {
            let editor = this.$refs.aiTextarea;
            if (Array.isArray(editor)) editor = editor[0];
            if (!editor) {
              console.log('autoResizeEditor - 未找到编辑器元素');
              return;
            }
            
            // console.log('autoResizeEditor - 开始计算高度');
            // console.log('autoResizeEditor - 当前内容:', editor.innerText);
            // console.log('autoResizeEditor - 当前高度:', editor.style.height);
            
            // 获取当前内容
            const content = editor.innerText || '';
            
            // 创建一个隐藏的div来计算实际内容高度
            const hiddenDiv = document.createElement('div');
            const computedStyle = window.getComputedStyle(editor);
            
            hiddenDiv.style.cssText = `
              position: absolute;
              top: -9999px;
              left: -9999px;
              width: ${editor.offsetWidth}px;
              font-size: ${computedStyle.fontSize};
              line-height: ${computedStyle.lineHeight};
              word-wrap: break-word;
              white-space: pre-wrap;
              font-family: ${computedStyle.fontFamily};
              padding: ${computedStyle.padding};
              margin: 0;
              border: none;
              outline: none;
              overflow: hidden;
              box-sizing: border-box;
            `;
            
            hiddenDiv.textContent = content;
            document.body.appendChild(hiddenDiv);
            
            // 计算内容高度
            const contentHeight = hiddenDiv.scrollHeight;
            document.body.removeChild(hiddenDiv);
            
            // console.log('autoResizeEditor - 隐藏div内容:', content);
            // console.log('autoResizeEditor - 计算高度:', contentHeight);
            // console.log('autoResizeEditor - 编辑器宽度:', editor.offsetWidth);
            
            // 设置编辑器高度，最小24px，最大168px
            const newHeight = Math.max(24, Math.min(contentHeight, 168));
            
            // 设置高度
            editor.style.height = newHeight + 'px';
            editor.style.minHeight = '24px';
            editor.style.maxHeight = '168px';
            
            // console.log('autoResizeEditor - 设置高度:', newHeight);
            
            // 如果内容超出最大高度，显示滚动条
            if (contentHeight > 168) {
              editor.style.overflowY = 'auto';
              // console.log('autoResizeEditor - 显示滚动条');
            } else {
              editor.style.overflowY = 'hidden';
              // console.log('autoResizeEditor - 隐藏滚动条');
            }
            
            // 动态调整聊天内容区域的底部padding
            this.adjustChatContentPadding(newHeight);
            
            // 验证设置是否生效
            setTimeout(() => {
              // console.log('autoResizeEditor - 验证后高度:', editor.style.height);
              // console.log('autoResizeEditor - 验证后scrollHeight:', editor.scrollHeight);
              // console.log('autoResizeEditor - 验证后clientHeight:', editor.clientHeight);
              // console.log('autoResizeEditor - 验证后offsetHeight:', editor.offsetHeight);
            }, 50);
          });
        }, 10); // 10ms防抖延迟
      },
      initChatParams() {
        const course = JSON.parse(sessionStorage.getItem('course') || '{}');
        const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
        const userId = userInfo?.stu?.student_id || userInfo?.teacher?.id || '';
        const token = (G.Storage.get('ajaxHeader') || []).find(item => item.key === 'token')?.value || '';
        this.aiChatId = course.id || '';
        this.aiUser = userId;
        this.aiAgentInfo = {
          user: userInfo,
          course: course
        };
        this.aiToken = token;
      },
      appendUserMessage(content) {
        this.chatHistory.push({ sender: 'user', content });
        this.$nextTick(() => {
          this.shouldAutoScroll = true; // 用户发送消息后，允许自动滚动
          this.scrollToBottom();
        });
      },
      appendBotMessage(content) {
        this.chatHistory.push({ sender: 'bot', content });
        this.$nextTick(() => {
          this.shouldAutoScroll = true; // 机器人回复后，允许自动滚动
          this.scrollToBottom();
        });
      },
      scrollToBottom() {
        const el = this.$el.querySelector('.ai-chat-content');
        if (el) {
          // 只有当用户没有主动滚动时，才自动滚动到底部
          if (this.shouldAutoScroll) {
            el.scrollTop = el.scrollHeight;
          }
        }
      },
      
      // 检查是否应该自动滚动
      checkShouldAutoScroll() {
        const el = this.$el.querySelector('.ai-chat-content');
        if (!el) return;
        
        // 如果用户滚动到接近底部（距离底部50px以内），则允许自动滚动
        const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50;
        this.shouldAutoScroll = isNearBottom;
        
        // 如果用户主动向上滚动，暂停自动滚动
        if (!isNearBottom) {
          this.showScrollToBottomButton = true;
        } else {
          this.showScrollToBottomButton = false;
        }
      },
      
      // 手动滚动到底部
      manualScrollToBottom() {
        const el = this.$el.querySelector('.ai-chat-content');
        if (el) {
          el.scrollTop = el.scrollHeight;
          this.shouldAutoScroll = true;
          this.showScrollToBottomButton = false;
        }
      },

      async sendMessage() {
        console.log('=== sendMessage方法被调用 ===');
        console.log('canInput状态:', this.canInput);
        console.log('aiInput内容:', this.aiInput);
        console.log('aiInput.trim():', this.aiInput.trim());
        
        if (!this.canInput || !this.aiInput.trim()) {
          console.log('sendMessage提前返回 - canInput:', this.canInput, 'aiInput.trim():', this.aiInput.trim());
          return;
        }
        
        const content = this.aiInput.trim();
        console.log('准备发送的内容:', content);
        
        this.appendUserMessage(content);
        this.aiInput = '';
        
        // 清空contenteditable div的内容
        this.$nextTick(() => {
          let editor = this.$refs.aiTextarea;
          if (Array.isArray(editor)) editor = editor[0];
          if (editor) {
            editor.innerText = '';
            this.autoResizeEditor();
          }
        });
        
        this.canInput = false;
        this.isTyping = true;
        
        // 发送消息后重置编辑器高度和聊天内容区域padding
        this.$nextTick(() => {
          this.autoResizeEditor();
          // 重置聊天内容区域的padding
          this.adjustChatContentPadding(24);
        });
        
        // 拦截"智慧引导"关键字，触发智慧引导流程而不是发送给AI
        if (content.replace(/\s+/g, '') === '智慧引导') {
          await this.triggerWisdomFlow();
        } else if (content.replace(/\s+/g, '') === '继续学习') {
          // 拦截"继续学习"关键字，触发继续学习流程
          await this.handleContinueLearningFromInput();
        } else {
        console.log('准备调用sendRequest');
        await this.sendRequest(content);
        console.log('sendRequest调用完成');
        }
        
        this.canInput = true;
        this.isTyping = false;
        console.log('=== sendMessage方法执行完成 ===');
      },
      copyAIMsg(content, e) {
        e.stopPropagation();
        // 纯文本复制
        const temp = document.createElement('textarea');
        temp.value = content;
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
        if (this.$message) {
          this.$message({
            message: '复制成功！',
            type: 'success'
          });
        }
      },
      
      handleKeydown(e) {
        // 处理Enter发送消息
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.sendMessage();
          return;
        }
        
        // 处理Shift+Enter换行
        if (e.key === 'Enter' && e.shiftKey) {
          e.preventDefault();
          // 在光标位置插入换行符
          document.execCommand('insertLineBreak', false, null);
          
          // 手动触发高度重新计算
          this.$nextTick(() => {
            this.autoResizeEditor();
          });
          
          console.log('Shift+Enter换行');
        }
      },
      
      // 动态调整聊天内容区域的底部padding
      adjustChatContentPadding(editorHeight) {
        this.$nextTick(() => {
          // 找到所有聊天内容区域
          const chatContents = this.$el.querySelectorAll('.ai-chat-content');
          
          chatContents.forEach(chatContent => {
            if (!chatContent) return;
            
            // 计算需要的底部padding
            // 基础padding: 200px (为输入框、控制区域、边距预留空间)
            // 额外padding: 根据编辑器高度动态调整
            const basePadding = 200;
            const extraPadding = Math.max(0, editorHeight - 24); // 24px是编辑器的最小高度
            const totalPadding = basePadding + extraPadding;
            
            // console.log('adjustChatContentPadding - 编辑器高度:', editorHeight);
            // console.log('adjustChatContentPadding - 基础padding:', basePadding);
            // console.log('adjustChatContentPadding - 额外padding:', extraPadding);
            // console.log('adjustChatContentPadding - 总padding:', totalPadding);
            
            // 设置底部padding
            chatContent.style.paddingBottom = totalPadding + 'px';
            
            // 滚动到底部以显示最新内容
            this.scrollToBottom();
          });
        });
      },
      
      // 测试方法：手动设置多行文本
      testMultiLine() {
        console.log('=== 测试多行文本 ===');
        this.aiInput = '第一行\n第二行\n第三行\n第四行\n第五行';
        console.log('设置aiInput为:', this.aiInput);
        
        this.$nextTick(() => {
          // 设置contenteditable div的内容
          let editor = this.$refs.aiTextarea;
          if (Array.isArray(editor)) editor = editor[0];
          if (editor) {
            editor.innerText = this.aiInput;
          }
          
          console.log('nextTick后调用autoResizeEditor');
          this.autoResizeEditor();
          
          // 再次检查编辑器的实际状态
          setTimeout(() => {
            let editor = this.$refs.aiTextarea;
            if (Array.isArray(editor)) editor = editor[0];
            if (editor) {
              console.log('=== 最终验证 ===');
              console.log('editor.innerText:', editor.innerText);
              console.log('editor.style.height:', editor.style.height);
              console.log('editor.scrollHeight:', editor.scrollHeight);
              console.log('editor.clientHeight:', editor.clientHeight);
              console.log('editor.offsetHeight:', editor.offsetHeight);
              console.log('editor.style.overflowY:', editor.style.overflowY);
              
              // 检查是否有其他样式影响
              const computedStyle = window.getComputedStyle(editor);
              console.log('computed height:', computedStyle.height);
              console.log('computed maxHeight:', computedStyle.maxHeight);
              console.log('computed minHeight:', computedStyle.minHeight);
            }
          }, 200);
        });
      },
      
      // 调试方法：在控制台调用
      debugTextarea() {
        let editor = this.$refs.aiTextarea;
        if (Array.isArray(editor)) editor = editor[0];
        if (!editor) {
          console.log('未找到编辑器元素');
          return;
        }
        
        // console.log('=== 调试编辑器 ===');
        // console.log('编辑器元素:', editor);
        // console.log('当前高度:', editor.style.height);
        // console.log('当前内容:', editor.innerText);
        // console.log('scrollHeight:', editor.scrollHeight);
        // console.log('clientHeight:', editor.clientHeight);
        // console.log('offsetHeight:', editor.offsetHeight);
        // console.log('computed height:', window.getComputedStyle(editor).height);
        
        // 强制重新计算
        this.autoResizeEditor();
        
        // 直接测试高度设置
        setTimeout(() => {
          // console.log('=== 直接测试高度设置 ===');
          // editor.style.height = '100px';
          // console.log('设置高度为100px后:', editor.style.height);
          // console.log('scrollHeight:', editor.scrollHeight);
          // console.log('clientHeight:', editor.clientHeight);
          // console.log('offsetHeight:', editor.offsetHeight);
        }, 100);
      },
      
      // 附件功能
      attachFile() {
        console.log('附件功能被点击');
        // 创建文件输入元素
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '*/*';
        fileInput.style.display = 'none';
        
        fileInput.onchange = (e) => {
          const file = e.target.files[0];
          if (file) {
            console.log('选择的文件:', file.name);
            // 这里可以添加文件处理逻辑
            // 比如上传文件或添加到消息中
          }
        };
        
        document.body.appendChild(fileInput);
        fileInput.click();
        document.body.removeChild(fileInput);
      },
      
      // 深度思考功能
      deepThinking() {
        console.log('深度思考功能被点击');
        // 这里可以添加深度思考的逻辑
        // 比如切换到深度思考模式或显示相关选项
      },
      
      // 切换技能菜单显示状态
      toggleSkillMenu() {
        this.skillMenuVisible = !this.skillMenuVisible;
        console.log('技能菜单显示状态:', this.skillMenuVisible);
      },
      
      // 选择技能
      selectSkill(skillType) {
        console.log('选择技能:', skillType);
        this.skillMenuVisible = false;
        
        switch(skillType) {
          case 'wisdom':
            console.log('激活智慧引导模式');
            // 像用户输入一样回显"智慧引导"，并触发流程
            this.appendUserMessage('智慧引导');
            this.triggerWisdomFlow();
            break;
          case 'learning':
            console.log('激活学习模式');
            // 这里可以添加学习模式的具体逻辑
            break;
          default:
            console.log('未知技能类型:', skillType);
        }
      },
      
      // 处理文档点击事件，用于关闭技能菜单
      handleDocumentClick(event) {
        // 检查点击是否在技能下拉菜单区域外
        const skillDropdown = this.$el.querySelector('.ai-skill-dropdown');
        if (skillDropdown && !skillDropdown.contains(event.target)) {
          this.skillMenuVisible = false;
        }
      },
      
      // 剪切功能
      cutText() {
        console.log('剪切功能被点击');
        let editor = this.$refs.aiTextarea;
        if (Array.isArray(editor)) editor = editor[0];
        if (editor && window.getSelection) {
          const selection = window.getSelection();
          if (selection.toString()) {
            // 复制选中的文本到剪贴板
            navigator.clipboard.writeText(selection.toString()).then(() => {
              // 删除选中的文本
              document.execCommand('delete', false, null);
              this.autoResizeEditor();
            });
          }
        }
      },
      
      // 语音输入功能
      voiceInput() {
        console.log('语音输入功能被点击');
        // 这里可以添加语音输入的逻辑
        // 比如启动语音识别或显示语音输入界面
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
          const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
          const recognition = new SpeechRecognition();
          
          recognition.lang = 'zh-CN';
          recognition.continuous = false;
          recognition.interimResults = false;
          
          recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            console.log('语音识别结果:', transcript);
            
            // 将识别结果添加到输入框
            let editor = this.$refs.aiTextarea;
            if (Array.isArray(editor)) editor = editor[0];
            if (editor) {
              editor.innerText += transcript;
              this.aiInput = editor.innerText;
              this.autoResizeEditor();
            }
          };
          
          recognition.onerror = (event) => {
            console.error('语音识别错误:', event.error);
          };
          
          recognition.start();
        } else {
          console.log('浏览器不支持语音识别');
        }
      },
      async sendRequest(query) {
        console.log('sendRequest1111',query);
        
        // 流式 AI 对话，参数严格参考 Chat 组件
        let botMsg = { sender: 'bot', content: '' };
        this.chatHistory.push(botMsg);
        this.$nextTick(this.scrollToBottom);
        
        let PYTHONURL = G.Storage.get('PYTHONURL') || '';
        let api = this.agents && this.agents[0] && this.agents[0].chat ? this.agents[0].chat : '/v1/chat-messages';
        let url = PYTHONURL + api;
        // 获取courseId
        const course = JSON.parse(sessionStorage.getItem('course') || '{}');
        const courseId = course.id || course.sp_course_id || sessionStorage.getItem('courseId') || '';
        
        if (!courseId) {
          console.warn('警告: courseId为空，可能会导致API调用失败');
          console.log('course对象:', course);
          console.log('sessionStorage中的courseId:', sessionStorage.getItem('courseId'));
        }
        
        let requestBody = {
          conversation_id: this.conversation_id,
          agent_info: this.aiAgentInfo,
          chat_id: this.aiChatId,
          query: query,
          user: this.aiUser,
          courseId: courseId,
          response_mode: 'streaming'
        };
        console.log('requestBody (包含courseId):', requestBody);
        
        const ajaxHeader = G.Storage.get('ajaxHeader') || [];
        const token = ajaxHeader.find(item => item.key === 'token')?.value || '';
        
        try {
        await G.FetchReader({
          url,
          headers: { 'token': token },
          body: requestBody,
          read: (chunk) => {
            let data;
            if (typeof chunk === 'string') {
              try { data = JSON.parse(chunk); } catch { return; }
            } else if (typeof chunk === 'object') {
              data = chunk;
            } else {
              return;
            }
            if (data.answer) {
              botMsg.content += data.answer;
            }
            if (data.conversation_id) {
              this.conversation_id = data.conversation_id;
            }
            this.$forceUpdate();
              // 使用智能滚动，检查是否应该自动滚动
              this.$nextTick(() => {
                this.checkShouldAutoScroll();
                this.scrollToBottom();
              });
          },
          done: (cont) => {
            // 最终补全
            const lastJson = cont.split('\n').filter(line => line.trim()).pop();
            let lastData;
            try { lastData = JSON.parse(lastJson); } catch { return; }
            if (lastData.answer) {
              botMsg.content = lastData.answer;
            }
            this.$forceUpdate();
            this.$nextTick(this.scrollToBottom);
          }
        });
        } catch (error) {
          console.error('AI接口调用失败:', error);
          
          // 检查是否是500错误
          if (error.status === 500 || error.message?.includes('500')) {
            // 移除失败的bot消息
            const failedIndex = this.chatHistory.findIndex(msg => msg === botMsg);
            if (failedIndex !== -1) {
              this.chatHistory.splice(failedIndex, 1);
            }
            
            // 显示错误消息
            this.appendBotMessage('AI服务暂时不可用，请稍后重试。如果问题持续存在，请联系管理员。');
            
            // 可以在这里添加重试逻辑
            this.showRetryButton(query);
          } else {
            // 其他错误类型
            botMsg.content = '抱歉，AI助手遇到了问题，请稍后重试。';
            this.$forceUpdate();
            this.$nextTick(this.scrollToBottom);
          }
        }
      },
      
      // 显示重试按钮
      showRetryButton(originalQuery) {
        const retryMsg = {
          sender: 'bot',
          type: 'retry',
          content: 'AI服务暂时不可用，请稍后重试。',
          originalQuery: originalQuery,
          timestamp: Date.now()
        };
        
        this.chatHistory.push(retryMsg);
        this.$forceUpdate();
        this.$nextTick(this.scrollToBottom);
      },
      
      // 重试AI请求
      async retryRequest(originalQuery) {
        // 移除重试消息
        const retryIndex = this.chatHistory.findIndex(msg => msg.type === 'retry');
        if (retryIndex !== -1) {
          this.chatHistory.splice(retryIndex, 1);
        }
        
        // 重新发送请求
        await this.sendRequest(originalQuery);
      },
      
      // 添加机器人消息
      appendBotMessage(content) {
        const botMsg = { sender: 'bot', content: content };
        this.chatHistory.push(botMsg);
        this.$forceUpdate();
        this.$nextTick(this.scrollToBottom);
      },
      
      // 触发智慧引导流程：显示loading气泡，加载完成后替换为智慧引导卡片
      async triggerWisdomFlow() {
        try {
          // 添加加载消息气泡
          const loadingMsg = { sender: 'bot', type: 'loading', content: '正在生成智慧引导' };
          this.chatHistory.push(loadingMsg);
          this.$nextTick(this.scrollToBottom);
          
          await this.activateWisdomGuide();
          
          // 移除首个loading类型消息
          const idx = this.chatHistory.findIndex(m => m.type === 'loading');
          if (idx !== -1) {
            this.chatHistory.splice(idx, 1);
          }
        } catch (e) {
          // 失败时也移除loading并提示错误
          const idx = this.chatHistory.findIndex(m => m.type === 'loading');
          if (idx !== -1) {
            this.chatHistory.splice(idx, 1);
          }
          this.appendBotMessage('智慧引导加载失败，请稍后重试。');
        }
      },
      // —— 智慧引导：入口 ——
      async activateWisdomGuide() {
        try {
          // 以消息形式展示而非顶层视图
          this.wisdomActive = false;
          this.wisdomLoading = true;
          this.wisdomError = '';

          // 获取学生与课程信息
          const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
          const studentId = userInfo?.stu?.student_id || userInfo?.teacher?.id;
          const course = JSON.parse(sessionStorage.getItem('course') || '{}');
          const sp_course_id = course?.sp_course_id;
          if (!studentId || !sp_course_id) {
            throw new Error('缺少学生或课程信息');
          }

          // 并行请求：能力数据 + 章节进度
          const [datasetResp, progressResp] = await Promise.all([
            G.get('/v1/dataset', { id: '1914966684226162688' }),
            G.get('/v1/chapter/student/progress', { sp_students_id: studentId, sp_course_id })
          ]);

          // 处理能力数据（学生）
          const abilityRows = Array.isArray(datasetResp?.data) ? datasetResp.data : (datasetResp?.rows || []);
          let validAbility = Array.isArray(abilityRows) && abilityRows.length > 0;
          const studentAbilities = (validAbility ? abilityRows : [
            { ability_name: '编程基础', grade_percentage: 85.0 },
            { ability_name: '前端开发', grade_percentage: 88.0 },
            { ability_name: '调试与优化', grade_percentage: 82.0 },
            { ability_name: '框架应用', grade_percentage: 80.0 },
          ]).map(row => ({
            name: row.ability_name || row.name || '-',
            value: Number(row.grade_percentage || row.value || 0)
          })).filter(item => item.name && !isNaN(item.value));
          if (!validAbility) {
            // console.warn('学生能力图谱接口数据异常，使用假数据展示');
          }

          // 生成课程能力数据（90-100随机）并保持维度一致
          const courseAbilities = studentAbilities.map(item => ({
            name: item.name,
            value: Math.round(90 + Math.random() * 10)
          }));

          this.abilityStudent = studentAbilities.map(a => a.value);
          this.abilityCourse = courseAbilities.map(a => a.value);
          this.wisdomIndicators = studentAbilities.map(a => ({ name: a.name, max: 100 }));

          // 处理未完成章节
          const list = Array.isArray(progressResp?.data?.chapterProgressList) ? progressResp.data.chapterProgressList : [];
          this.unfinishedChapters = list.filter(ch => (Number(ch.chapterProgress) || 0) < 100);

          // 以机器人消息形式插入智慧引导卡片
          const wisdomMsg = {
            sender: 'bot',
            type: 'wisdom',
            id: String(Date.now()),
            courseTitle: course?.course_name || course?.name || '课程',
            unfinishedCount: this.unfinishedChapters.length,
            // 移除雷达图相关数据
            // indicators: this.wisdomIndicators.slice(),
            // student: this.abilityStudent.slice(),
            // course: this.abilityCourse.slice(),
            unfinishedChapters: this.unfinishedChapters.slice(),
            showContinueLearning: true, // 标记为继续学习模式
          };
          this.chatHistory.push(wisdomMsg);
          this.$nextTick(() => {
            // 不再渲染雷达图
            // this.renderWisdomRadarForMessage(wisdomMsg);
            this.scrollToBottom();
          });
        } catch (e) {
          console.error('智慧引导初始化失败:', e);
          this.wisdomError = e?.message || '智慧引导数据加载失败';
        } finally {
          this.wisdomLoading = false;
        }
      },
      // 按消息渲染雷达图
      renderWisdomRadarForMessage(msg) {
        try {
          const elId = `wisdomRadar_${msg.id}`;
          const el = document.getElementById(elId);
          if (!el || !window.echarts) return;
          // 已存在则销毁重建
          if (this.radarChartInstances[elId]) {
            try { this.radarChartInstances[elId].dispose(); } catch (e) {}
            this.radarChartInstances[elId] = null;
          }
          const chart = window.echarts.init(el);
          const option = {
            tooltip: { trigger: 'item' },
            legend: { data: ['学生能力', '课程要求'], top: 0 },
            radar: {
              indicator: msg.indicators,
              splitArea: { areaStyle: { color: ['rgba(0,0,0,0.02)'] } },
              axisLine: { lineStyle: { color: '#e2e8f0' } },
              splitLine: { lineStyle: { color: '#e2e8f0' } }
            },
            series: [{
              type: 'radar',
              data: [
                { value: msg.student, name: '学生能力', lineStyle: { color: '#38a169' }, itemStyle: { color: '#38a169' }, areaStyle: { color: 'rgba(56,161,105,0.2)' } },
                { value: msg.course, name: '课程要求', lineStyle: { color: '#3182ce' }, itemStyle: { color: '#3182ce' }, areaStyle: { color: 'rgba(49,130,206,0.2)' } }
              ]
            }]
          };
          chart.setOption(option);
          this.radarChartInstances[elId] = chart;
          // 全局resize
          window.addEventListener('resize', this.resizeRadarAll, { passive: true });
        } catch (e) {
          console.error('雷达图渲染失败:', e);
        }
      },
      resizeRadarAll() {
        try {
          Object.values(this.radarChartInstances || {}).forEach(inst => {
            if (!inst) return;
            try { inst.resize(); } catch (e) {}
          });
        } catch (e) {}
      },
           // 点击未完成章节卡片
     openChapterDetail(chapter) {
       console.log('=== openChapterDetail 被调用 ===');
       console.log('传入的章节参数:', chapter);
       
       const focusId = chapter.chapterId || chapter.id;
       const chapterTitle = chapter.chapterTitle || chapter.title || '章节';
       
       console.log('提取的章节ID:', focusId);
       console.log('提取的章节标题:', chapterTitle);
       
       // 用户消息回显章节名称
       this.appendUserMessage(`查看章节：${chapterTitle}`);
       this.$nextTick(this.scrollToBottom);
       
       // 关闭第一个章节列表（智慧引导消息）
       this.closeWisdomMessage();
       
       // 添加错误处理
       try {
         console.log('准备调用 loadChapterSubChapters...');
         this.loadChapterSubChapters(focusId, chapterTitle);
       } catch (error) {
         console.error('调用 loadChapterSubChapters 失败:', error);
         this.appendBotMessage('加载章节信息失败，请稍后重试。');
       }
     },
     
     // 继续学习其他章节
     continueLearningOtherChapters() {
       // 触发智慧引导流程，显示未完成章节列表
       this.triggerWisdomFlow();
     },
      // 预览弹窗：切换全屏
      toggleViewerFullscreen() {
        this.viewerFullscreen = !this.viewerFullscreen;
      },
      // 生成学生端 SPA 路由地址，例如 /stu/#/pages/xxx
      buildStuUrl(pathWithQuery) {
        // 确保以 / 开头
        const path = pathWithQuery.startsWith('/') ? pathWithQuery : ('/' + pathWithQuery);
        const origin = window.location.protocol + '//' + window.location.host;
        // 追加嵌入标记参数，指示被内嵌页面隐藏母版与AI按钮
        const joiner = path.includes('?') ? '&' : '?';
        const withFlags = `${path}${joiner}embed=1&hideMaster=1&hideAI=1&hideBack=1`;
        return `${origin}/stu/#${withFlags}`;
      },
      // 拉取章节资料与视频并作为消息插入
      async loadChapterMaterialsAsMessage(chapterId, chapterTitle) {
        console.log('=== loadChapterMaterialsAsMessage 开始执行 ===');
        console.log('章节ID:', chapterId);
        console.log('章节标题:', chapterTitle);
        
        try {
          // 基于现有页面逻辑：章节 -> 关系 -> 资料，并依据学生学习记录判定完成
          const course = JSON.parse(sessionStorage.getItem('course') || '{}');
          const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
          const sp_course_id = course?.sp_course_id;
          const sp_students_id = userInfo?.stu?.student_id;

          console.log('课程信息:', course);
          console.log('用户信息:', userInfo);
          console.log('课程ID:', sp_course_id);
          console.log('学生ID:', sp_students_id);

          if (!sp_course_id) {
            console.error('缺少课程ID');
            this.appendBotMessage('无法获取课程信息，请重新进入课程页面。');
            return;
          }

          if (!sp_students_id) {
            console.error('缺少学生ID');
            this.appendBotMessage('无法获取学生信息，请重新登录。');
            return;
          }

          // 1. 拉取课程下所有章节
          console.log('开始拉取章节信息...');
          const chaptersRes = await G.get('/api/model/sp_chapter', { sp_course_id });
          console.log('章节响应:', chaptersRes);
          
          const chapters = Array.isArray(chaptersRes?.rows) ? chaptersRes.rows : (Array.isArray(chaptersRes) ? chaptersRes : []);
          console.log('章节列表:', chapters);
          
          // 2. 找到当前章节并确定其类型
          const currentChapter = chapters.find(item => item.id === chapterId);
          if (!currentChapter) {
            console.error('未找到指定章节:', chapterId);
            this.appendBotMessage('未找到指定章节信息。');
            return;
          }
          
          console.log('当前章节信息:', currentChapter);
          console.log('章节类型:', currentChapter.type);
          
          // 3. 根据章节类型确定要查询的章节ID列表
          let allChapterIds = [chapterId];
          
          if (currentChapter.type === '2') {
            // 二级章节：需要包含其所有子章节
            const childChapters = chapters.filter(item => item.parent_id === chapterId);
            console.log('子章节列表:', childChapters);
            allChapterIds = [chapterId, ...childChapters.map(item => item.id)];
          } else if (currentChapter.type === '3') {
            // 三级章节：只查询当前章节
            allChapterIds = [chapterId];
          }
          
          console.log('所有相关章节ID:', allChapterIds);

          // 4. 章节与资料关联关系
          console.log('开始拉取章节资料关联关系...');
          const relationRes = await G.get('/api/model/sp_chapter_material_relation', { sp_course_id });
          console.log('关联关系响应:', relationRes);
          
          const relations = Array.isArray(relationRes) ? relationRes : [];
          const materialIds = relations
            .filter(rel => allChapterIds.includes(rel.sp_chapter_id))
            .map(rel => rel.sp_chapter_material_id);
          console.log('材料ID列表:', materialIds);

          // 5. 资料清单
          console.log('开始拉取资料清单...');
          const materialsRes = await G.get('/api/model/sp_chapter_material', { sp_course_id });
          console.log('资料响应:', materialsRes);
          
          const allMaterials = Array.isArray(materialsRes) ? materialsRes : [];
          const matchedMaterials = allMaterials.filter(m => materialIds.includes(m.id));
          console.log('匹配的材料:', matchedMaterials);

          // 6. 学生资料学习记录，用于完成判定
          console.log('开始拉取学生学习记录...');
          const recordsRes = await G.get('/api/model/sp_students_material_record', { sp_students_id });
          console.log('学习记录响应:', recordsRes);
          
          const records = Array.isArray(recordsRes) ? recordsRes : (recordsRes?.rows || []);
          const materialIdToRecord = new Map();
          records.forEach(r => { materialIdToRecord.set(r.sp_chapter_material_id, r); });

          // 7. 按类型拆分
          const videoTypes = new Set(['mov','mp4','avi','wmv','mkv','flv','mpeg','mpg','3gp','webm']);
          const videos = [];
          const docs = [];
          matchedMaterials.forEach(item => {
            const typeLower = String(item.type || '').toLowerCase();
            const rec = materialIdToRecord.get(item.id);
            const completed = rec ? Number(rec.learning_status) === 2 : false;
            const learnCount = rec ? Number(rec.learn_count || 0) : 0;
            const progress = rec ? Number(rec.progress || 0) : 0; // 0-100
            if (videoTypes.has(typeLower)) {
              videos.push({
                id: item.id,
                title: item.name || '视频',
                type: 'video',
                url: this.buildStuUrl(`/pages/chapter/data/video?chapter_id=${chapterId}`),
                completed,
                learnCount,
                progress,
                chapterId, // 添加章节ID
                chapterTitle // 添加章节标题
              });
            } else {
              docs.push({
                materialId: item.id,
                materialName: item.name || '资料',
                materialType: item.type,
                previewUrl: this.buildStuUrl(`/pages/chapter/data/document?chapter_id=${chapterId}`),
                completed,
                learnCount,
                progress,
                chapterId, // 添加章节ID
                chapterTitle // 添加章节标题
              });
            }
          });

          console.log('视频列表:', videos);
          console.log('资料列表:', docs);

          // 检查是否有实际的资料内容
          if (videos.length === 0 && docs.length === 0) {
            console.log('没有找到任何资料，自动进入课程作业检查流程');
            this.appendBotMessage(`「${chapterTitle}」章节暂无学习资料，正在检查课程作业...`);
            this.$nextTick(this.scrollToBottom);
            
            // 自动进入课程作业检查流程
            await this.checkChapterHomework(chapterId, chapterTitle, currentChapter.type);
            console.log('=== loadChapterMaterialsAsMessage 执行完成 ===');
            return;
          }

          const materialsMsg = {
            sender: 'bot',
            type: 'materials',
            id: `materials_${Date.now()}`,
            chapterId,
            chapterTitle,
            videos,
            materials: docs,
            // 本消息内操作开关
            actions: {
              canMarkLearned: true,
              canSimulateHomework: true,
            },
          };
          
          console.log('准备添加材料消息到聊天历史:', materialsMsg);
          this.chatHistory.push(materialsMsg);
          this.$nextTick(this.scrollToBottom);
          
          console.log('=== loadChapterMaterialsAsMessage 执行完成 ===');
        } catch (e) {
          console.error('加载章节资料失败:', e);
          this.appendBotMessage('加载章节资料失败，请稍后重试。');
        }
      },
      // 打开弹窗预览（视频/资料）
      openMaterialPreview(item, kind) {
        try {
          let title = '', url = '';
          if (kind === 'video') {
            title = item.title || '视频学习';
            url = item.url || this.buildStuUrl(`/pages/chapter/data/video?video_id=${item.id || ''}`);
            
            // 添加用户操作气泡
            this.appendUserMessage(`观看视频：${item.title || '视频'}`);
            this.$nextTick(this.scrollToBottom);
            
            // 记录当前打开的视频信息，用于关闭弹窗时判断
            this.currentMaterialInfo = {
              type: 'video',
              id: item.id,
              title: item.title,
              chapterId: item.chapterId,
              chapterTitle: item.chapterTitle
            };
          } else {
            title = item.materialName || '课程资料';
            // 优先预览地址，否则兜底至 document.html
            url = item.previewUrl || this.buildStuUrl(`/pages/chapter/data/document?material_id=${item.materialId || ''}`);
            
            // 添加用户操作气泡
            this.appendUserMessage(`查看资料：${item.materialName || '资料'}`);
            this.$nextTick(this.scrollToBottom);
            
            // 记录当前打开的资料信息，用于关闭弹窗时判断
            this.currentMaterialInfo = {
              type: 'material',
              id: item.materialId,
              title: item.materialName,
              chapterId: item.chapterId,
              chapterTitle: item.chapterTitle
            };
          }
          this.viewerTitle = title;
          this.viewerUrl = url;
          this.viewerVisible = true;
        } catch (e) {
          console.error('打开预览失败:', e);
        }
      },
      closeViewer() {
        // 只关闭弹窗，不显示完成提示
        // 完成提示将在真正完成时通过其他方式触发
        this.viewerVisible = false;
        this.viewerTitle = '';
        this.viewerUrl = '';
        
        // 清空当前材料信息
        this.currentMaterialInfo = null;
      },
     // 在材料学习完成后，检查是否有课程作业；如无则检查自主练习
     async handleMaterialsLearned(chapterId, chapterTitle) {
       try {
         // 添加用户操作气泡
         this.appendUserMessage(`标记已学完：${chapterTitle}`);
         this.$nextTick(this.scrollToBottom);
         
         // 关闭学习资料气泡
         this.closeMaterialsMessage();
         
         // 先提示确认
         this.appendBotMessage(`已记录：你已完成「${chapterTitle}」的资料学习。正在检查该章节的作业/练习...`);
         this.$nextTick(this.scrollToBottom);
         
         const course = JSON.parse(sessionStorage.getItem('course') || '{}');
         // 根据表结构，sp_course_id 是课程ID字段
         const courseId = course.sp_course_id || course.id || course.course_id;
         const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
         const studentId = userInfo?.stu?.student_id || userInfo?.teacher?.id;
         if (!studentId) return;
         
         if (!courseId) {
           console.error('未找到课程ID');
           this.appendBotMessage('抱歉，无法获取课程信息，请重新进入课程页面。');
           return;
         }

         // 1) 课程作业：通过题目表获取，这是正确的课程作业数据源
         // 首先获取章节下的所有题目
         const courseTopics = await G.get(`/api/model/sp_topic`, { sp_chapter_id: chapterId }) || [];
         
         // 获取所有有效的练习（排除特定类型和状态）
         // 注意：练习是按课程查询的，不是按章节查询
         console.log('=== 练习查询调试 ===');
         console.log('查询参数:', { sp_course_id: courseId });
         console.log('课程对象:', course);
         console.log('提取的课程ID:', courseId);
         
         const allPractices = await G.get(`/api/model/sp_practice`, { sp_course_id: courseId }) || [];
         console.log('=== 练习数据检查 ===');
         console.log('章节ID:', chapterId);
         console.log('课程ID:', courseId);
         console.log('所有练习:', allPractices);
         console.log('练习类型分布:', allPractices.map(p => ({ id: p.id, type: p.type, status: p.status, name: p.name })));
         
         // 如果按课程查询没有结果，尝试按章节查询
         let chapterPractices = [];
         if (allPractices.length === 0) {
           console.log('按课程查询无结果，尝试按章节查询...');
           chapterPractices = await G.get(`/api/model/sp_practice`, { sp_chapter_id: chapterId }) || [];
           console.log('按章节查询结果:', chapterPractices);
         }
         
         // 合并两种查询结果
         const allPracticesCombined = [...allPractices, ...chapterPractices];
         console.log('合并后的练习总数:', allPracticesCombined.length);
         
         // 根据表结构，type字段含义：
         // 0课后练习 1单元测试 2期中测试 3期末测试 4错题再练 6自主练习
         // 我们排除错题再练(4)和自主练习(6)，但保留其他类型
         const validPractices = allPracticesCombined.filter(practice => {
           const type = String(practice.type);
           const status = practice.status;
           console.log(`练习${practice.id}过滤检查:`, { 
             type, 
             status, 
             name: practice.name,
             isExcludedType: ['4', '6'].includes(type),
             isExcludedStatus: status === 2
           });
           return !['4', '6'].includes(type) && status !== 2;
         });
         console.log('有效练习:', validPractices);
         console.log('有效练习类型分布:', validPractices.map(p => ({ id: p.id, type: p.type, status: p.status, name: p.name })));
         
         const validPracticeIds = validPractices.map(practice => practice.id);
         
         // 通过practice_topic表获取题目和练习的关联关系
         const practiceTopicResponse = await G.get(`/api/model/practice_topic`, {
           sp_practice_id: { $in: validPracticeIds }
         }) || [];
         
         // 构建作业-题目映射
         const practiceTopicMap = new Map();
         practiceTopicResponse.forEach(item => {
           if (item.sp_topic_id && item.sp_practice_id) {
             practiceTopicMap.set(item.sp_topic_id, {
               sp_practice_id: item.sp_practice_id
             });
           }
         });
         
         // 关联作业ID到题目，并过滤掉无效关联
         const courseTopicsWithPractice = courseTopics
           .map(topic => ({
             ...topic,
             sp_practice_id: practiceTopicMap.get(topic.id)?.sp_practice_id
           }))
           .filter(topic => topic.sp_practice_id !== undefined);
         
         // 提取有效的练习ID
         const coursePracticeIds = new Set(courseTopicsWithPractice.map(t => String(t.sp_practice_id)));
         
         // 获取课程作业详情
         const courseHomeworks = [];
         if (coursePracticeIds.size > 0) {
           const practiceIds = Array.from(coursePracticeIds);
           console.log('准备查询练习详情，练习ID列表:', practiceIds);
           
           // 使用正确的MongoDB查询语法：$in操作符
           const query = { id: { $in: practiceIds } };
           console.log('查询参数:', query);
           
           try {
             // 添加超时机制
             const timeoutPromise = new Promise((_, reject) => {
               setTimeout(() => reject(new Error('请求超时')), 10000); // 10秒超时
             });
             
             const fetchPromise = G.get(`/api/model/sp_practice`, query);
             const practiceDetails = await Promise.race([fetchPromise, timeoutPromise]) || [];
             
             console.log('练习详情查询结果:', practiceDetails);
             console.log('练习详情数量:', practiceDetails.length);
             
             courseHomeworks.push(...practiceDetails);
           } catch (error) {
             console.error('练习详情查询失败:', error);
             // 设置错误状态，显示重试按钮
             this.practiceQueryError = true;
             this.practiceQueryErrorMessage = error.message || '请求失败';
             return; // 提前返回，不继续执行
           }
         }

                 // 自主练习：通常由学生创建，create_by = studentId
        const selfPracticeList = await G.get(`/api/model/sp_practice`, { sp_chapter_id: chapterId, create_by: studentId }) || [];

        // 学生记录
        const recordList = await G.get(`/api/model/sp_practice_record`, { sp_students_id: studentId }) || [];
        const recordMapByPractice = new Map();
        recordList.forEach(r => { recordMapByPractice.set(String(r.sp_practice_id), r); });

         // 添加调试日志
         console.log('=== 作业检查调试信息 ===');
         console.log('章节ID:', chapterId);
         console.log('课程题目列表:', courseTopics);
         
         // 详细检查题目数据结构
         console.log('=== 题目数据详细分析 ===');
         console.log('原始题目数量:', courseTopics.length);
         console.log('有效练习数量:', validPractices.length);
         console.log('练习-题目关联数量:', practiceTopicResponse.length);
         console.log('关联后的题目数量:', courseTopicsWithPractice.length);
         
         courseTopicsWithPractice.forEach((topic, index) => {
           console.log(`关联题目${index + 1}:`, {
             id: topic.id,
             question: topic.question?.substring(0, 50) + '...',
             sp_practice_id: topic.sp_practice_id,
             sp_practice_id_type: typeof topic.sp_practice_id
           });
         });
         
         console.log('课程作业ID集合:', coursePracticeIds);
         console.log('课程作业详情:', courseHomeworks);
         console.log('自主练习列表:', selfPracticeList);
         console.log('学生ID:', studentId);
         console.log('学生记录:', recordList);
         console.log('记录映射:', recordMapByPractice);

         // 课程作业状态
         const courseHomeworkWithStatus = courseHomeworks.map(p => {
           const rec = recordMapByPractice.get(String(p.id));
           return { id: p.id, name: p.name || '课程作业', completed: !!rec, recordId: rec?.id || null };
         });

         console.log('课程作业状态:', courseHomeworkWithStatus);

         const hasCourseHomework = courseHomeworkWithStatus.length > 0;
         const hasUnfinishedHomework = courseHomeworkWithStatus.some(hw => !hw.completed);

         console.log('是否有课程作业:', hasCourseHomework);
         console.log('是否有未完成作业:', hasUnfinishedHomework);
         console.log('=== 作业检查调试信息结束 ===');

         if (hasCourseHomework && hasUnfinishedHomework) {
           // 有未完成的课程作业，推送作业提示消息
           const hwMsg = {
             sender: 'bot',
             type: 'homeworkPrompt',
             id: `hw_${Date.now()}`,
             chapterId,
             chapterTitle,
             homeworks: courseHomeworkWithStatus,
           };
           this.chatHistory.push(hwMsg);
           this.$nextTick(this.scrollToBottom);
           return;
         } else if (hasCourseHomework && !hasUnfinishedHomework) {
           // 有课程作业但都已完成，显示完成提示
           this.appendBotMessage(`很好！你已完成「${chapterTitle}」的所有课程作业。`);
           this.$nextTick(this.scrollToBottom);
         }

         // 2) 没有课程作业，直接显示自主练习列表
         const selfPracticeIds = (Array.isArray(selfPracticeList) ? selfPracticeList : []).map(p => p.id);
         const validSelfRecords = (Array.isArray(recordList) ? recordList : []).filter(r => selfPracticeIds.includes(r.sp_practice_id) && Number(r.grade) > 0);
         const completedCount = validSelfRecords.length;
         const requiredCount = 3;

         // 直接显示自主练习列表，而不是提示
         if (selfPracticeList.length > 0) {
           const practiceListMsg = {
             sender: 'bot',
             type: 'selfPracticeList',
             id: `spl_${Date.now()}`,
             chapterId,
             chapterTitle,
             practices: selfPracticeList.map(practice => ({
               id: practice.id,
               name: practice.name || '自主练习',
               createTime: practice.createTime || practice.create_time
             })),
             completedCount,
             requiredCount
           };
           this.chatHistory.push(practiceListMsg);
           this.$nextTick(this.scrollToBottom);
         } else {
           // 没有自主练习，提示生成
           const spMsg = {
             sender: 'bot',
             type: 'selfPracticePrompt',
             id: `spp_${Date.now()}`,
             chapterId,
             chapterTitle,
             completedCount,
             requiredCount,
           };
           this.chatHistory.push(spMsg);
           this.$nextTick(this.scrollToBottom);
         }
       } catch (e) {
         console.error('材料完成后检查失败:', e);
         this.appendBotMessage('检查作业/练习时发生错误，请稍后重试。');
       }
     },
     // 在对话中点击：开始课程作业
     startHomeworkFromPrompt(practiceId, chapterId = null, chapterTitle = null) {
       if (!practiceId) return;
       
       // 添加用户操作气泡
       this.appendUserMessage('开始作业');
       this.$nextTick(this.scrollToBottom);
       
       // 设置当前章节和学习流程状态
       if (chapterId) {
         this.setCurrentChapter({ id: chapterId, title: chapterTitle });
         this.setLearningFlowState(this.LearningFlowState.HOMEWORK);
       }
       
       const url = this.buildStuUrl(`/pages/practice/practice/index?practiceId=${practiceId}`);
       this.viewerTitle = '课程作业';
       this.viewerUrl = url;
       this.viewerVisible = true;
       
       // 记录当前打开的作业信息
       this.currentMaterialInfo = {
         type: 'homework',
         id: practiceId,
         title: '课程作业',
         chapterId: chapterId,
         chapterTitle: chapterTitle || '该章节'
       };
     },
     // 在对话中点击：查看作业记录
     viewHomeworkRecord(recordId) {
       if (!recordId) return;
       
       // 添加用户操作气泡
       this.appendUserMessage('查看记录');
       this.$nextTick(this.scrollToBottom);
       
       const url = this.buildStuUrl(`/pages/practice/practice/index?recordId=${recordId}`);
       this.viewerTitle = '作业记录';
       this.viewerUrl = url;
       this.viewerVisible = true;
     },
     // 生成自主练习并打开
     async generateSelfPracticeAndOpen(chapterId) {
       try {
         const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
         const studentId = userInfo?.stu?.student_id;
         if (!studentId) {
           this.appendBotMessage('无法获取学生信息，无法生成自主练习。');
           return;
         }

         // 添加用户操作气泡
         this.appendUserMessage('生成自主练习');
         this.$nextTick(this.scrollToBottom);

         // 先检查是否有未完成的自主练习
         const existingPractices = await G.get('/api/model/sp_practice', {
           sp_chapter_id: chapterId,
           create_by: studentId
         }) || [];

         // 检查学生答题记录
         const studentRecords = await G.get('/api/model/sp_practice_record', {
           sp_students_id: studentId
         }) || [];

         // 构建答题记录Map
         const recordMap = new Map();
         studentRecords.forEach(record => {
           const practiceIdString = String(record.sp_practice_id);
           recordMap.set(practiceIdString, record);
         });

         // 过滤出未完成的自主练习
         const unfinishedPractices = existingPractices.filter(practice => {
           const practiceIdString = String(practice.id);
           const record = recordMap.get(practiceIdString);
           return !record || record.grade <= 0;
         });

         if (unfinishedPractices.length > 0) {
           // 有未完成的练习，显示选择列表
           const practiceListMsg = {
             sender: 'bot',
             type: 'selfPracticeList',
             id: `spl_${Date.now()}`,
             chapterId,
             chapterTitle: '该章节', // 这里可以传入实际的章节标题
             practices: unfinishedPractices.map(practice => ({
               id: practice.id,
               name: practice.name || '自主练习',
               createTime: practice.createTime || practice.create_time
             }))
           };
           this.chatHistory.push(practiceListMsg);
           this.$nextTick(this.scrollToBottom);
           return;
         }

         // 没有未完成的练习，生成新的
         this.appendBotMessage('正在生成新的自主练习...');
         
         // 使用气泡loading提示
         const loadingMsg = this.$message({ 
           message: '正在生成自主练习...', 
           type: 'info', 
           duration: 0, 
           showClose: false, 
           iconClass: 'el-icon-loading' 
         });

         const res = await G.post('/v1/practice/auto_generate', { chapterId, studentId });
         
         // 关闭loading
         if (loadingMsg && typeof loadingMsg.close === 'function') {
           loadingMsg.close();
         }

         if (res && res.status === 'success' && res.practiceId) {
           // 显示生成的自主练习气泡
           const generatedPracticeMsg = {
             sender: 'bot',
             type: 'generatedSelfPractice',
             id: `gsp_${Date.now()}`,
             practiceId: res.practiceId,
             practiceName: res.practiceName || '自主练习',
             generateTime: new Date().toLocaleString()
           };
           this.chatHistory.push(generatedPracticeMsg);
           this.$nextTick(this.scrollToBottom);
           
           // 跳转到practice页面而不是entry页面
           const url = this.buildStuUrl(`/pages/practice/practice/index?practiceId=${res.practiceId}`);
           this.viewerTitle = '自主练习';
           this.viewerUrl = url;
           this.viewerVisible = true;
           
           // 记录当前打开的练习信息
           this.currentMaterialInfo = {
             type: 'selfPractice',
             id: res.practiceId,
             title: '自主练习',
             chapterId: chapterId,
             chapterTitle: '该章节'
           };
         } else {
           this.appendBotMessage('生成自主练习失败，请稍后再试。');
         }
       } catch (e) {
         console.error('生成自主练习失败:', e);
         this.appendBotMessage('生成自主练习失败，请稍后再试。');
       }
     },
     // 打开已有的自主练习
     openSelfPractice(practiceId, chapterId = null, chapterTitle = null) {
       if (!practiceId) return;
       
       // 添加用户操作气泡
       this.appendUserMessage('开始练习');
       this.$nextTick(this.scrollToBottom);
       
       // 设置当前章节和学习流程状态
       if (chapterId) {
         this.setCurrentChapter({ id: chapterId, title: chapterTitle });
         this.setLearningFlowState(this.LearningFlowState.SELF_PRACTICE);
       }
       
       // 跳转到practice页面
       const url = this.buildStuUrl(`/pages/practice/practice/index?practiceId=${practiceId}`);
       this.viewerTitle = '自主练习';
       this.viewerUrl = url;
       this.viewerVisible = true;
       
       // 记录当前打开的练习信息
       this.currentMaterialInfo = {
         type: 'selfPractice',
         id: practiceId,
         title: '自主练习',
         chapterId: chapterId,
         chapterTitle: chapterTitle || '该章节'
       };
     },
     // 生成新的自主练习
     async generateNewSelfPractice(chapterId) {
       try {
         const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
         const studentId = userInfo?.stu?.student_id;
         if (!studentId) {
           this.appendBotMessage('无法获取学生信息，无法生成自主练习。');
           return;
         }

         // 添加用户操作气泡
         this.appendUserMessage('生成新练习');
         this.$nextTick(this.scrollToBottom);

         this.appendBotMessage('正在生成新的自主练习...');
         
         // 使用气泡loading提示
         const loadingMsg = this.$message({ 
           message: '正在生成自主练习...', 
           type: 'info', 
           duration: 0, 
           showClose: false, 
           iconClass: 'el-icon-loading' 
         });

         const res = await G.post('/v1/practice/auto_generate', { chapterId, studentId });
         
         // 关闭loading
         if (loadingMsg && typeof loadingMsg.close === 'function') {
           loadingMsg.close();
         }

         if (res && res.status === 'success' && res.practiceId) {
           // 显示生成的自主练习气泡
           const generatedPracticeMsg = {
             sender: 'bot',
             type: 'generatedSelfPractice',
             id: `gsp_${Date.now()}`,
             practiceId: res.practiceId,
             practiceName: res.practiceName || '自主练习',
             generateTime: new Date().toLocaleString()
           };
           this.chatHistory.push(generatedPracticeMsg);
           this.$nextTick(this.scrollToBottom);
           
           // 跳转到practice页面
           const url = this.buildStuUrl(`/pages/practice/practice/index?practiceId=${res.practiceId}`);
           this.viewerTitle = '自主练习';
           this.viewerUrl = url;
           this.viewerVisible = true;
           
           // 记录当前打开的练习信息
           this.currentMaterialInfo = {
             type: 'selfPractice',
             id: res.practiceId,
             title: '自主练习',
             chapterId: chapterId,
             chapterTitle: '该章节'
           };
         } else {
           this.appendBotMessage('生成自主练习失败，请稍后再试。');
         }
       } catch (e) {
         console.error('生成自主练习失败:', e);
         this.appendBotMessage('生成自主练习失败，请稍后再试。');
       }
     },
     // 修改模拟作业完成方法
     simulateHomeworkComplete(chapterId, chapterTitle) {
       // 添加用户操作气泡
       this.appendUserMessage(`模拟完成作业：${chapterTitle}`);
       this.$nextTick(this.scrollToBottom);
       
       // 使用真正的完成处理方法
       this.handleRealCompletion('homework', '课程作业', chapterId, chapterTitle, {
         isSimulated: true,
         simulatedAt: Date.now()
       });
     },
     // 修改模拟自主练习完成方法
     simulateSelfPracticeComplete(chapterId, chapterTitle) {
       console.log('=== simulateSelfPracticeComplete 开始执行 ===');
       console.log('章节ID:', chapterId);
       console.log('章节标题:', chapterTitle);
       
       // 添加用户操作气泡
       this.appendUserMessage(`模拟完成自主练习：${chapterTitle}`);
       this.$nextTick(this.scrollToBottom);
       
       // 使用真正的完成处理方法
       this.handleRealCompletion('selfPractice', '自主练习', chapterId, chapterTitle, {
         isSimulated: true,
         simulatedAt: Date.now()
       });
       
       // 移除自主练习列表消息
       this.chatHistory = this.chatHistory.filter(msg => msg.type !== 'selfPracticeList');
       console.log('已移除自主练习列表消息，当前聊天历史长度:', this.chatHistory.length);
       
       // 检查整体课程章节完成度
       console.log('准备调用 checkOverallChapterProgress...');
       this.$nextTick(() => {
         console.log('nextTick 执行，调用 checkOverallChapterProgress');
         this.checkOverallChapterProgress();
       });
       
       console.log('=== simulateSelfPracticeComplete 执行完成 ===');
     },
     // 修改模拟材料完成方法
     simulateMaterialComplete() {
       if (!this.currentMaterialInfo) return;
       
       const { type, title, chapterId, chapterTitle } = this.currentMaterialInfo;
       
       // 添加用户操作气泡
       const typeText = type === 'video' ? '视频' : '资料';
       this.appendUserMessage(`模拟完成${typeText}学习：${title}`);
       this.$nextTick(this.scrollToBottom);
       
       // 使用真正的完成处理方法
       this.handleRealCompletion(type, title, chapterId, chapterTitle, {
         isSimulated: true,
         simulatedAt: Date.now()
       });
       
       // 关闭弹窗
       this.closeViewer();
     },
     // 修改模拟练习完成方法
     simulatePracticeComplete() {
       if (!this.currentMaterialInfo) {
         // 如果没有材料信息，使用viewerTitle
         const title = this.viewerTitle;
         
         // 添加用户操作气泡
         this.appendUserMessage(`模拟完成：${title}`);
         this.$nextTick(this.scrollToBottom);
         
         // 提示已完成
         this.appendBotMessage(`已模拟完成「${title}」。`);
         this.$nextTick(this.scrollToBottom);
         
         // 关闭弹窗
         this.closeViewer();
         return;
       }
       
       const { type, title, chapterId, chapterTitle } = this.currentMaterialInfo;
       
       // 添加用户操作气泡
       this.appendUserMessage(`模拟完成：${title}`);
       this.$nextTick(this.scrollToBottom);
       
       // 使用真正的完成处理方法
       this.handleRealCompletion(type, title, chapterId, chapterTitle, {
         isSimulated: true,
         simulatedAt: Date.now()
       });
       
       // 关闭弹窗
       this.closeViewer();
     },
     // 修改真正的完成处理方法，添加模拟标识
     handleRealCompletion(type, title, chapterId, chapterTitle, additionalData = {}) {
       console.log('处理真正的学习完成事件:', { type, title, chapterId, chapterTitle, additionalData });
       
       // 显示完成提示
       const typeText = type === 'video' ? '视频' : 
                       type === 'material' ? '资料' : 
                       type === 'homework' ? '作业' : 
                       type === 'selfPractice' ? '练习' : '内容';
       
       // 根据是否为模拟添加不同的前缀
       const prefix = additionalData.isSimulated ? '已模拟完成' : '你已完成';
       this.appendBotMessage(`${prefix}「${title}」的${typeText}${type === 'video' || type === 'material' ? '学习' : ''}。`);
       this.$nextTick(this.scrollToBottom);
       
       // 关闭学习资料气泡
       this.closeMaterialsMessage();
       
       // 标记材料学习完成
       if (chapterId) {
         if (type === 'video' || type === 'material') {
           this.markChapterStageCompleted(chapterId, this.ChapterCompletionState.MATERIALS);
         } else if (type === 'homework') {
           this.markChapterStageCompleted(chapterId, this.ChapterCompletionState.HOMEWORK);
         } else if (type === 'selfPractice') {
           this.markChapterStageCompleted(chapterId, this.ChapterCompletionState.SELF_PRACTICE);
         }
         this.checkRemainingContent(chapterId, chapterTitle);
       }
     },
     
     // 检查章节剩余学习内容
     async checkRemainingContent(chapterId, chapterTitle) {
       try {
         const course = JSON.parse(sessionStorage.getItem('course') || '{}');
         const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
         const studentId = userInfo?.stu?.student_id || userInfo?.teacher?.id;
         if (!studentId) return;

         // 1. 检查剩余的视频和资料
         const remainingMaterials = await this.getRemainingMaterials(chapterId, studentId);
         
         // 2. 检查课程作业状态
         const remainingHomework = await this.getRemainingHomework(chapterId, studentId);
         
         // 3. 检查自主练习状态
         const remainingSelfPractice = await this.getRemainingSelfPractice(chapterId, studentId);
         
         // 4. 如果有剩余内容，显示提示
         if (remainingMaterials.length > 0 || remainingHomework.length > 0 || remainingSelfPractice.length > 0) {
           this.showRemainingContentPrompt(chapterId, chapterTitle, remainingMaterials, remainingHomework, remainingSelfPractice);
         } else {
           // 当前章节全部完成，显示祝贺消息
           this.appendBotMessage(`恭喜！你已完成「${chapterTitle}」的所有学习内容！`);
           this.$nextTick(this.scrollToBottom);
           
           // 5. 检查整体课程章节完成度
           await this.checkOverallChapterProgress();
         }
       } catch (e) {
         console.error('检查剩余内容失败:', e);
       }
     },
     
     // 获取剩余的视频和资料
     async getRemainingMaterials(chapterId, studentId) {
       try {
         const course = JSON.parse(sessionStorage.getItem('course') || '{}');
         // 获取章节下的所有材料
         const relationRes = await G.get('/api/model/sp_chapter_material_relation', { sp_course_id: course?.sp_course_id });
         const relations = Array.isArray(relationRes) ? relationRes : [];
         const materialIds = relations
           .filter(rel => rel.sp_chapter_id === chapterId)
           .map(rel => rel.sp_chapter_material_id);

         // 获取材料详情
         const materialsRes = await G.get('/api/model/sp_chapter_material', { sp_course_id: course?.sp_course_id });
         const allMaterials = Array.isArray(materialsRes) ? materialsRes : [];
         const chapterMaterials = allMaterials.filter(m => materialIds.includes(m.id));

         // 获取学习记录
         const recordsRes = await G.get('/api/model/sp_students_material_record', { sp_students_id: studentId });
         const records = Array.isArray(recordsRes) ? recordsRes : (recordsRes?.rows || []);
         const materialIdToRecord = new Map();
         records.forEach(r => { materialIdToRecord.set(r.sp_chapter_material_id, r); });

         // 过滤出未完成的材料
         const videoTypes = new Set(['mov','mp4','avi','wmv','mkv','flv','mpeg','mpg','3gp','webm']);
         const remaining = [];
         
         chapterMaterials.forEach(item => {
           const rec = materialIdToRecord.get(item.id);
           const completed = rec ? Number(rec.learning_status) === 2 : false;
           
           if (!completed) {
             const typeLower = String(item.type || '').toLowerCase();
             if (videoTypes.has(typeLower)) {
               remaining.push({
                 type: 'video',
                 id: item.id,
                 title: item.name || '视频',
                 chapterId,
                 chapterTitle: '该章节'
               });
             } else {
               remaining.push({
                 type: 'material',
                 materialId: item.id,
                 materialName: item.name || '资料',
                 chapterId,
                 chapterTitle: '该章节'
               });
             }
           }
         });
         
         return remaining;
       } catch (e) {
         console.error('获取剩余材料失败:', e);
         return [];
       }
     },
     
     // 获取剩余的课程作业
     async getRemainingHomework(chapterId, studentId) {
       try {
         const practiceList = await G.get(`/api/model/sp_practice`, { sp_chapter_id: chapterId }) || [];
         const recordList = await G.get(`/api/model/sp_practice_record`, { sp_students_id: studentId }) || [];
         const recordMapByPractice = new Map();
         recordList.forEach(r => { recordMapByPractice.set(String(r.sp_practice_id), r); });

         // 课程作业（排除学生自建）
         const courseHomeworks = (Array.isArray(practiceList) ? practiceList : []).filter(p => String(p.create_by || '') !== String(studentId));
         
         // 过滤出未完成的作业
         const remaining = courseHomeworks.filter(p => {
           const rec = recordMapByPractice.get(String(p.id));
           return !rec; // 没有记录表示未完成
         }).map(p => ({
           id: p.id,
           name: p.name || '课程作业',
           type: 'homework'
         }));
         
         return remaining;
       } catch (e) {
         console.error('获取剩余作业失败:', e);
         return [];
       }
     },
     
     // 获取剩余的自主练习
     async getRemainingSelfPractice(chapterId, studentId) {
       try {
         const selfPracticeList = await G.get(`/api/model/sp_practice`, { sp_chapter_id: chapterId, create_by: studentId }) || [];
         const recordList = await G.get(`/api/model/sp_practice_record`, { sp_students_id: studentId }) || [];
         const recordMapByPractice = new Map();
         recordList.forEach(r => { recordMapByPractice.set(String(r.sp_practice_id), r); });

         // 过滤出未完成的自主练习
         const remaining = selfPracticeList.filter(p => {
           const rec = recordMapByPractice.get(String(p.id));
           return !rec || Number(rec.grade || 0) <= 0; // 没有记录或成绩<=0表示未完成
         }).map(p => ({
           id: p.id,
           name: p.name || '自主练习',
           type: 'selfPractice',
           createTime: p.createTime || p.create_time
         }));
         
         return remaining;
       } catch (e) {
         console.error('获取剩余自主练习失败:', e);
         return [];
       }
     },
     
     // 显示剩余内容提示
     showRemainingContentPrompt(chapterId, chapterTitle, remainingMaterials, remainingHomework, remainingSelfPractice) {
       const totalRemaining = remainingMaterials.length + remainingHomework.length + remainingSelfPractice.length;
       
       if (totalRemaining === 0) return;
       
       const remainingMsg = {
         sender: 'bot',
         type: 'remainingContent',
         id: `rc_${Date.now()}`,
         chapterId,
         chapterTitle,
         remainingMaterials,
         remainingHomework,
         remainingSelfPractice,
         totalRemaining
       };
       
       this.chatHistory.push(remainingMsg);
       this.$nextTick(this.scrollToBottom);
     },
     
     // 处理剩余内容：继续学习材料
     continueLearningMaterial(item) {
       if (item.type === 'video') {
         this.openMaterialPreview(item, 'video');
       } else {
         this.openMaterialPreview(item, 'material');
       }
     },
     
     // 处理剩余内容：继续作业
     continueHomework(homework, chapterId = null, chapterTitle = null) {
       this.startHomeworkFromPrompt(homework.id, chapterId, chapterTitle);
     },
     
     // 处理剩余内容：继续自主练习
     continueSelfPractice(practice, chapterId = null, chapterTitle = null) {
       this.openSelfPractice(practice.id, chapterId, chapterTitle);
     },
     
     // 检查整体课程章节完成度
     async checkOverallChapterProgress() {
       try {
         console.log('=== checkOverallChapterProgress 开始执行 ===');
         
         // 如果正在检查进度或已经在显示继续学习提示，直接返回
         if (this.isCheckingOverallProgress || this.isShowingContinueLearningPrompt) {
           console.log('正在检查进度或已显示继续学习提示，跳过重复执行');
           return;
         }
         
         // 设置检查标志
         this.isCheckingOverallProgress = true;
         console.log('设置 isCheckingOverallProgress 为 true');
         
         const course = JSON.parse(sessionStorage.getItem('course') || '{}');
         const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
         const studentId = userInfo?.stu?.student_id || userInfo?.teacher?.id;
         const sp_course_id = course?.sp_course_id;
         
         console.log('course:', course);
         console.log('userInfo:', userInfo);
         console.log('studentId:', studentId);
         console.log('sp_course_id:', sp_course_id);
         
         if (!studentId || !sp_course_id) {
           console.log('缺少必要参数，退出方法');
           this.isCheckingOverallProgress = false; // 重置标志
           return;
         }

         // 获取所有章节进度
         console.log('开始请求章节进度...');
         const progressResp = await G.get('/v1/chapter/student/progress', { sp_students_id: studentId, sp_course_id });
         console.log('章节进度响应:', progressResp);
         
         const allChapters = Array.isArray(progressResp?.data?.chapterProgressList) ? progressResp.data.chapterProgressList : [];
         console.log('所有章节:', allChapters);
         
         // 过滤出未完成的章节
         const unfinishedChapters = allChapters.filter(ch => (Number(ch.chapterProgress) || 0) < 100);
         console.log('未完成章节:', unfinishedChapters);
         console.log('未完成章节数量:', unfinishedChapters.length);
         
         if (unfinishedChapters.length > 0) {
           // 还有未完成的章节，显示继续学习提示
           console.log('显示继续学习提示');
           this.showContinueLearningPrompt(unfinishedChapters);
         } else {
           // 所有章节都完成了，显示最终祝贺
           console.log('所有章节完成，显示祝贺');
           this.appendBotMessage('🎉 太棒了！恭喜你已完成整个课程的所有学习内容！');
           this.$nextTick(this.scrollToBottom);
         }
         
         console.log('=== checkOverallChapterProgress 执行完成 ===');
       } catch (e) {
         console.error('检查整体章节进度失败:', e);
         console.log('错误详情:', e);
       } finally {
         // 无论成功还是失败，都要重置检查标志
         this.isCheckingOverallProgress = false;
         console.log('重置 isCheckingOverallProgress 为 false');
       }
     },
     
     // 显示继续学习提示
     showContinueLearningPrompt(unfinishedChapters) {
       console.log('=== showContinueLearningPrompt 开始执行 ===');
       console.log('未完成章节参数:', unfinishedChapters);
       console.log('添加前的聊天历史长度:', this.chatHistory.length);
       
       // 设置标志，防止重复显示
       this.isShowingContinueLearningPrompt = true;
       
       // 添加带按钮的继续学习提示
       const continueLearningMsg = {
         sender: 'bot',
         type: 'continueLearningPrompt',
         content: ` 当前章节已完成！检测到还有 ${unfinishedChapters.length} 个章节未完成，是否继续学习？`,
         unfinishedChapters: unfinishedChapters
       };
       
       this.chatHistory.push(continueLearningMsg);
       console.log('添加后的聊天历史长度:', this.chatHistory.length);
       console.log('添加的消息:', continueLearningMsg);
       
       // 强制更新视图
       this.$forceUpdate();
       this.$nextTick(() => {
         this.scrollToBottom();
         console.log('=== showContinueLearningPrompt 执行完成 ===');
       });
     },
     
     // 处理继续学习按钮点击
     handleContinueLearning(unfinishedChapters) {
       console.log('=== handleContinueLearning 开始执行 ===');
       console.log('未完成章节参数:', unfinishedChapters);
       
       // 重置标志
       this.isShowingContinueLearningPrompt = false;
       
       // 移除继续学习提示消息
       this.chatHistory = this.chatHistory.filter(msg => msg.type !== 'continueLearningPrompt');
       console.log('已移除继续学习提示消息，当前聊天历史长度:', this.chatHistory.length);
       
       // 添加用户操作气泡
       this.appendUserMessage('继续学习');
       
       // 触发智慧引导流程
       this.triggerWisdomFlow();
     },
     
     // 处理稍后再说按钮点击
     handleLaterLearning(unfinishedChapters) {
       console.log('=== handleLaterLearning 开始执行 ===');
       console.log('未完成章节参数:', unfinishedChapters);
       
       // 重置标志
       this.isShowingContinueLearningPrompt = false;
       
       // 移除继续学习提示消息
       this.chatHistory = this.chatHistory.filter(msg => msg.type !== 'continueLearningPrompt');
       console.log('已移除继续学习提示消息，当前聊天历史长度:', this.chatHistory.length);
       
       // 添加用户操作气泡
       this.appendUserMessage('稍后再说');
       
       // 显示稍后提示消息
       this.chatHistory.push({
         sender: 'bot',
         content: `好的，如有需要您可在技能里的智慧引导继续学习。`
       });
       
       this.$nextTick(this.scrollToBottom);
       console.log('=== handleLaterLearning 执行完成 ===');
     },
     
     // 处理用户输入"继续学习"
     async handleContinueLearningFromInput() {
       console.log('=== handleContinueLearningFromInput 开始执行 ===');
       
       // 添加用户操作气泡
       this.appendUserMessage('继续学习');
       
       // 触发智慧引导流程
       await this.triggerWisdomFlow();
     },
     
     // 模拟完成所有内容
     simulateAllContentComplete(chapterId, chapterTitle) {
       console.log('=== simulateAllContentComplete 开始执行 ===');
       console.log('章节ID:', chapterId);
       console.log('章节标题:', chapterTitle);
       
       this.appendUserMessage(`模拟完成所有内容：${chapterTitle}`);
       this.$nextTick(this.scrollToBottom);
       
       this.appendBotMessage(`已模拟完成「${chapterTitle}」的所有学习内容！`);
       this.$nextTick(this.scrollToBottom);
       
       // 移除剩余内容提示消息
       this.chatHistory = this.chatHistory.filter(msg => msg.type !== 'remainingContent');
       console.log('已移除剩余内容提示消息，当前聊天历史长度:', this.chatHistory.length);
       
       // 检查整体章节完成度
       console.log('准备调用 checkOverallChapterProgress...');
       this.$nextTick(() => {
         console.log('nextTick 执行，调用 checkOverallChapterProgress');
         this.checkOverallChapterProgress();
       });
       
       console.log('=== simulateAllContentComplete 执行完成 ===');
     },
     
     // 新增方法：关闭学习资料消息
     closeMaterialsMessage() {
       console.log('=== closeMaterialsMessage 被调用 ===');
       console.log('关闭前的聊天历史长度:', this.chatHistory.length);
       
       // 移除学习资料类型的消息
       this.chatHistory = this.chatHistory.filter(msg => msg.type !== 'materials');
       
       console.log('关闭后的聊天历史长度:', this.chatHistory.length);
       this.$nextTick(this.scrollToBottom);
     },
     
      // 计算初始位置的方法
      calculateInitialPosition() {
        const winW = window.innerWidth;
        const winH = window.innerHeight;
        const boxW = 580;
        const boxH = Math.min(720, winH * 0.9);
        
        // 使用与showAI相同的计算逻辑
        let left = winW - boxW - 40; // 距离右边缘40px
        let top = winH - boxH - 40; // 距离底部40px
        
        // 边界检查：确保弹窗不会超出屏幕
        if (left < 20) left = 20; // 最小左边距20px
        if (top < 20) top = 20;   // 最小上边距20px
        if (left + boxW > winW - 20) left = winW - boxW - 20; // 确保不超出右边界
        if (top + boxH > winH - 20) top = winH - boxH - 20;   // 确保不超出下边界
        
        this.aiPos.left = left;
        this.aiPos.top = top;
        
        // console.log('计算初始位置 - left:', left, 'top:', top);
        // console.log('窗口尺寸 - winW:', winW, 'winH:', winH);
        // console.log('弹窗尺寸 - boxW:', boxW, 'boxH:', boxH);
        // console.log('实际距离底部:', winH - (top + boxH), 'px');
        // console.log('实际距离右边缘:', winW - (left + boxW), 'px');
      },
      // 学习流程控制方法
      setLearningFlowState(state) {
        console.log('设置学习流程状态:', state);
        this.learningFlowState = state;
        this.$forceUpdate();
      },

      getLearningFlowState() {
        return this.learningFlowState;
      },

      setCurrentChapter(chapter) {
        console.log('设置当前章节:', chapter);
        this.currentChapter = chapter;
        this.$forceUpdate();
      },

      getCurrentChapter() {
        return this.currentChapter;
      },

      updateChapterCompletionState(chapterId, state) {
        console.log('更新章节完成度状态:', chapterId, state);
        this.$set(this.chapterCompletionState, chapterId, state);
        this.$forceUpdate();
      },

      getChapterCompletionState(chapterId) {
        return this.chapterCompletionState[chapterId] || null;
      },

      // 检查章节是否完成某个阶段
      isChapterStageCompleted(chapterId, stage) {
        const state = this.getChapterCompletionState(chapterId);
        return state && state[stage] === true;
      },

      // 获取章节完成进度
      getChapterProgress(chapterId) {
        const state = this.getChapterCompletionState(chapterId);
        if (!state) return 0;
        
        let completed = 0;
        let total = 3; // materials, homework, self_practice
        
        if (state.materials) completed++;
        if (state.homework) completed++;
        if (state.self_practice) completed++;
        
        return Math.round((completed / total) * 100);
      },

      // 获取下一个应该进行的阶段
      getNextStage(chapterId) {
        const state = this.getChapterCompletionState(chapterId);
        if (!state) return this.ChapterCompletionState.MATERIALS;
        
        if (!state.materials) return this.ChapterCompletionState.MATERIALS;
        if (!state.homework) return this.ChapterCompletionState.HOMEWORK;
        if (!state.self_practice) return this.ChapterCompletionState.SELF_PRACTICE;
        
        return null; // 所有阶段都完成了
      },

      // 标记章节阶段完成
      markChapterStageCompleted(chapterId, stage) {
        const currentState = this.getChapterCompletionState(chapterId) || {};
        const newState = {
          ...currentState,
          [stage]: true
        };
        this.updateChapterCompletionState(chapterId, newState);
        
        // 检查是否所有阶段都完成了
        const nextStage = this.getNextStage(chapterId);
        if (!nextStage) {
          console.log('章节所有阶段已完成:', chapterId);
          // 可以在这里触发完成事件或更新UI
        }
      },

      // 重置章节完成状态
      resetChapterCompletionState(chapterId) {
        this.updateChapterCompletionState(chapterId, {
          materials: false,
          homework: false,
          self_practice: false
        });
      },

      // 获取所有章节的完成状态概览
      getAllChaptersCompletionOverview() {
        const overview = {};
        Object.keys(this.chapterCompletionState).forEach(chapterId => {
          overview[chapterId] = {
            progress: this.getChapterProgress(chapterId),
            nextStage: this.getNextStage(chapterId),
            isCompleted: this.getNextStage(chapterId) === null
          };
        });
        return overview;
      },

      // 检查章节完成状态
      async checkChapterCompletionStatus(chapterId) {
        try {
          console.log('检查章节完成状态:', chapterId);
          
          // 这里可以调用API检查章节的实际完成状态
          // 暂时使用模拟数据
          const mockCompletionData = {
            materials: Math.random() > 0.5, // 随机模拟
            homework: Math.random() > 0.5,
            self_practice: Math.random() > 0.5
          };
          
          this.updateChapterCompletionState(chapterId, mockCompletionData);
          
          return mockCompletionData;
        } catch (error) {
          console.error('检查章节完成状态失败:', error);
          return null;
        }
      },
      // 新增方法：加载章节的章节列表（包含自身和子章节）
      async loadChapterSubChapters(chapterId, chapterTitle) {
        console.log('=== loadChapterSubChapters 开始执行 ===');
        console.log('章节ID:', chapterId);
        console.log('章节标题:', chapterTitle);
        
        try {
          const course = JSON.parse(sessionStorage.getItem('course') || '{}');
          const sp_course_id = course?.sp_course_id;
          
          if (!sp_course_id) {
            console.error('缺少课程ID');
            this.appendBotMessage('无法获取课程信息，请重新进入课程页面。');
            return;
          }

          // 1. 拉取课程下所有章节
          console.log('开始拉取章节信息...');
          const chaptersRes = await G.get('/api/model/sp_chapter', { sp_course_id });
          console.log('章节响应:', chaptersRes);
          
          const chapters = Array.isArray(chaptersRes?.rows) ? chaptersRes.rows : (Array.isArray(chaptersRes) ? chaptersRes : []);
          console.log('章节列表:', chapters);
          
          // 2. 找到当前章节并确定其类型
          const currentChapter = chapters.find(item => item.id === chapterId);
          if (!currentChapter) {
            console.error('未找到指定章节:', chapterId);
            this.appendBotMessage('未找到指定章节信息。');
            return;
          }
          
          console.log('当前章节信息:', currentChapter);
          console.log('章节类型:', currentChapter.type);
          
          // 3. 根据章节类型决定显示内容
          if (currentChapter.type === '2') {
            // 二级章节：显示包含自身和子章节的列表
            const childChapters = chapters.filter(item => item.parent_id === chapterId);
            console.log('子章节列表:', childChapters);
            
            // 构建包含父章节和子章节的完整列表
            const allChapters = [
              {
                id: currentChapter.id,
                title: currentChapter.name,
                type: currentChapter.type,
                parentId: currentChapter.parent_id,
                isParent: true // 标记这是父章节
              },
              ...childChapters.map(ch => ({
                id: ch.id,
                title: ch.name,
                type: ch.type,
                parentId: ch.parent_id,
                isParent: false // 标记这是子章节
              }))
            ];
            
            if (allChapters.length > 0) {
              // 显示章节列表（包含父章节和子章节）
              const chaptersMsg = {
                sender: 'bot',
                type: 'subChapters', // 保持类型不变，避免影响现有逻辑
                id: `subChapters_${Date.now()}`,
                chapterId,
                chapterTitle,
                subChapters: allChapters
              };
              
              console.log('准备添加章节消息到聊天历史:', chaptersMsg);
              this.chatHistory.push(chaptersMsg);
              this.$nextTick(this.scrollToBottom);
            } else {
              // 没有子章节，直接显示资料
              this.appendBotMessage(`「${chapterTitle}」没有子章节，正在加载学习资料...`);
              this.$nextTick(this.scrollToBottom);
              this.loadChapterMaterialsAsMessage(chapterId, chapterTitle);
            }
          } else if (currentChapter.type === '3') {
            // 三级章节：直接显示资料
            this.appendBotMessage(`正在加载「${chapterTitle}」的学习资料...`);
            this.$nextTick(this.scrollToBottom);
            this.loadChapterMaterialsAsMessage(chapterId, chapterTitle);
          } else {
            // 其他类型：直接显示资料
            this.appendBotMessage(`正在加载「${chapterTitle}」的学习资料...`);
            this.$nextTick(this.scrollToBottom);
            this.loadChapterMaterialsAsMessage(chapterId, chapterTitle);
          }
          
          console.log('=== loadChapterSubChapters 执行完成 ===');
        } catch (e) {
          console.error('加载章节子章节失败:', e);
          this.appendBotMessage('加载章节信息失败，请稍后重试。');
        }
      },
      // 新增方法：点击子章节
      openSubChapter(subChapter) {
        console.log('=== openSubChapter 被调用 ===');
        console.log('传入的子章节参数:', subChapter);
        
        const chapterId = subChapter.id;
        const chapterTitle = subChapter.title;
        
        console.log('子章节ID:', chapterId);
        console.log('子章节标题:', chapterTitle);
        
        // 用户消息回显子章节名称
        this.appendUserMessage(`查看子章节：${chapterTitle}`);
        this.$nextTick(this.scrollToBottom);
        
        // 关闭子章节列表消息
        this.closeSubChaptersMessage();
        
        // 直接加载该子章节的资料
        this.loadChapterMaterialsAsMessage(chapterId, chapterTitle);
      },
      // 新增方法：关闭智慧引导消息
      closeWisdomMessage() {
        console.log('=== closeWisdomMessage 被调用 ===');
        console.log('关闭前的聊天历史长度:', this.chatHistory.length);
        
        // 移除智慧引导类型的消息
        this.chatHistory = this.chatHistory.filter(msg => msg.type !== 'wisdom');
        
        console.log('关闭后的聊天历史长度:', this.chatHistory.length);
        this.$nextTick(this.scrollToBottom);
      },
      // 新增方法：关闭子章节列表消息
      closeSubChaptersMessage() {
        console.log('=== closeSubChaptersMessage 被调用 ===');
        console.log('关闭前的聊天历史长度:', this.chatHistory.length);
        
        // 移除子章节列表类型的消息
        this.chatHistory = this.chatHistory.filter(msg => msg.type !== 'subChapters');
        
        console.log('关闭后的聊天历史长度:', this.chatHistory.length);
        this.$nextTick(this.scrollToBottom);
      },
      // 检查章节课程作业（从资料学习完成后或无资料时调用）
      async checkChapterHomework(chapterId, chapterTitle, chapterType) {
        try {
          console.log('=== checkChapterHomework 开始执行 ===');
          console.log('章节ID:', chapterId);
          console.log('章节标题:', chapterTitle);
          console.log('章节类型:', chapterType);
          
          const course = JSON.parse(sessionStorage.getItem('course') || '{}');
          const courseId = course.sp_course_id || course.id || course.course_id;
          const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
          const studentId = userInfo?.stu?.student_id || userInfo?.teacher?.id;
          
          if (!studentId) {
            console.error('缺少学生ID');
            this.appendBotMessage('无法获取学生信息，请重新登录。');
            return;
          }
          
          if (!courseId) {
            console.error('未找到课程ID');
            this.appendBotMessage('抱歉，无法获取课程信息，请重新进入课程页面。');
            return;
          }

          // 1) 课程作业：通过题目表获取
          const courseTopics = await G.get(`/api/model/sp_topic`, { sp_chapter_id: chapterId }) || [];
          
          // 获取所有有效的练习
          const allPractices = await G.get(`/api/model/sp_practice`, { sp_course_id: courseId }) || [];
          
          // 如果按课程查询没有结果，尝试按章节查询
          let chapterPractices = [];
          if (allPractices.length === 0) {
            chapterPractices = await G.get(`/api/model/sp_practice`, { sp_chapter_id: chapterId }) || [];
          }
          
          // 合并两种查询结果
          const allPracticesCombined = [...allPractices, ...chapterPractices];
          
          // 过滤有效练习（排除错题再练和自主练习）
          const validPractices = allPracticesCombined.filter(practice => {
            const type = String(practice.type);
            const status = practice.status;
            return !['4', '6'].includes(type) && status !== 2;
          });
          
          const validPracticeIds = validPractices.map(practice => practice.id);
          
          // 通过practice_topic表获取题目和练习的关联关系
          const practiceTopicResponse = await G.get(`/api/model/practice_topic`, {
            sp_practice_id: { $in: validPracticeIds }
          }) || [];
          
          // 构建作业-题目映射
          const practiceTopicMap = new Map();
          practiceTopicResponse.forEach(item => {
            if (item.sp_topic_id && item.sp_practice_id) {
              practiceTopicMap.set(item.sp_topic_id, {
                sp_practice_id: item.sp_practice_id
              });
            }
          });
          
          // 关联作业ID到题目，并过滤掉无效关联
          const courseTopicsWithPractice = courseTopics
            .map(topic => ({
              ...topic,
              sp_practice_id: practiceTopicMap.get(topic.id)?.sp_practice_id
            }))
            .filter(topic => topic.sp_practice_id !== undefined);
          
          // 提取有效的练习ID
          const coursePracticeIds = new Set(courseTopicsWithPractice.map(t => String(t.sp_practice_id)));
          
          // 获取课程作业详情
          const courseHomeworks = [];
          if (coursePracticeIds.size > 0) {
            const practiceIds = Array.from(coursePracticeIds);
            const query = { id: { $in: practiceIds } };
            
            try {
              const practiceDetails = await G.get(`/api/model/sp_practice`, query) || [];
              courseHomeworks.push(...practiceDetails);
            } catch (error) {
              console.error('练习详情查询失败:', error);
              this.appendBotMessage('查询课程作业失败，请稍后重试。');
              return;
            }
          }

          // 获取学生记录
          const recordList = await G.get(`/api/model/sp_practice_record`, { sp_students_id: studentId }) || [];
          const recordMapByPractice = new Map();
          recordList.forEach(r => { recordMapByPractice.set(String(r.sp_practice_id), r); });

          // 课程作业状态
          const courseHomeworkWithStatus = courseHomeworks.map(p => {
            const rec = recordMapByPractice.get(String(p.id));
            return { id: p.id, name: p.name || '课程作业', completed: !!rec, recordId: rec?.id || null };
          });

          const hasCourseHomework = courseHomeworkWithStatus.length > 0;
          const hasUnfinishedHomework = courseHomeworkWithStatus.some(hw => !hw.completed);

          console.log('课程作业检查结果:', {
            hasCourseHomework,
            hasUnfinishedHomework,
            courseHomeworkWithStatus
          });

          if (hasCourseHomework && hasUnfinishedHomework) {
            // 有未完成的课程作业，推送作业提示消息
            const hwMsg = {
              sender: 'bot',
              type: 'homeworkPrompt',
              id: `hw_${Date.now()}`,
              chapterId,
              chapterTitle,
              homeworks: courseHomeworkWithStatus,
            };
            this.chatHistory.push(hwMsg);
            this.$nextTick(this.scrollToBottom);
            return;
          } else if (hasCourseHomework && !hasUnfinishedHomework) {
            // 有课程作业但都已完成，显示完成提示
            this.appendBotMessage(`很好！你已完成「${chapterTitle}」的所有课程作业。`);
            this.$nextTick(this.scrollToBottom);
          }

          // 2) 没有课程作业或已完成，检查自主练习
          await this.checkChapterSelfPractice(chapterId, chapterTitle, studentId, chapterType);
          
          console.log('=== checkChapterHomework 执行完成 ===');
        } catch (e) {
          console.error('检查课程作业失败:', e);
          this.appendBotMessage('检查课程作业时发生错误，请稍后重试。');
        }
      },
      // 检查章节自主练习
      async checkChapterSelfPractice(chapterId, chapterTitle, studentId, chapterType) {
        try {
          console.log('=== checkChapterSelfPractice 开始执行 ===');
          
          // 获取自主练习列表
          const selfPracticeList = await G.get(`/api/model/sp_practice`, { sp_chapter_id: chapterId, create_by: studentId }) || [];
          
          // 获取学生记录
          const recordList = await G.get(`/api/model/sp_practice_record`, { sp_students_id: studentId }) || [];
          const selfPracticeIds = selfPracticeList.map(p => p.id);
          const validSelfRecords = recordList.filter(r => selfPracticeIds.includes(r.sp_practice_id) && Number(r.grade) > 0);
          const completedCount = validSelfRecords.length;
          
          // 根据章节类型确定需要的完成次数
          const requiredCount = chapterType === '3' ? 1 : 3; // type=3需要1次，type=2需要3次

          console.log('自主练习检查结果:', {
            selfPracticeList: selfPracticeList.length,
            completedCount,
            requiredCount,
            chapterType
          });

          if (selfPracticeList.length > 0) {
            // 有自主练习，显示列表
            const practiceListMsg = {
              sender: 'bot',
              type: 'selfPracticeList',
              id: `spl_${Date.now()}`,
              chapterId,
              chapterTitle,
              practices: selfPracticeList.map(practice => ({
                id: practice.id,
                name: practice.name || '自主练习',
                createTime: practice.createTime || practice.create_time
              })),
              completedCount,
              requiredCount
            };
            this.chatHistory.push(practiceListMsg);
            this.$nextTick(this.scrollToBottom);
          } else {
            // 没有自主练习，提示生成
            const spMsg = {
              sender: 'bot',
              type: 'selfPracticePrompt',
              id: `spp_${Date.now()}`,
              chapterId,
              chapterTitle,
              completedCount,
              requiredCount,
            };
            this.chatHistory.push(spMsg);
            this.$nextTick(this.scrollToBottom);
          }
          
          console.log('=== checkChapterSelfPractice 执行完成 ===');
        } catch (e) {
          console.error('检查自主练习失败:', e);
          this.appendBotMessage('检查自主练习时发生错误，请稍后重试。');
        }
      },
      // 新增方法：关闭继续学习提示消息
      closeContinueLearningPrompt() {
        console.log('=== closeContinueLearningPrompt 被调用 ===');
        console.log('关闭前的聊天历史长度:', this.chatHistory.length);
        
        // 移除继续学习提示类型的消息
        this.chatHistory = this.chatHistory.filter(msg => msg.type !== 'continueLearningPrompt');
        
        console.log('关闭后的聊天历史长度:', this.chatHistory.length);
        this.$nextTick(this.scrollToBottom);
      },
      // 修改handleEmbeddedMessage方法，添加文档完成监听
      async handleEmbeddedMessage(event) {
        try {
          const data = event?.data || {};
          if (!data || !data.type) return;
          
          // 处理视频完成消息
          if (data.type === 'videoComplete') {
            const videoData = data.data || {};
            console.log('收到视频完成消息:', videoData);
            
            this.handleRealCompletion(
              'video',
              videoData.videoName || '视频',
              videoData.chapterId,
              videoData.chapterTitle,
              videoData
            );
            return;
          }
          
          // 处理文档/资料完成消息
          if (data.type === 'materialComplete') {
            const materialData = data.data || {};
            console.log('收到文档完成消息:', materialData);
            
            this.handleRealCompletion(
              'material',
              materialData.materialName || '资料',
              materialData.chapterId,
              materialData.chapterTitle,
              materialData
            );
            return;
          }
          
          // 处理练习完成消息
          if (data.type === 'practiceComplete') {
            const practiceData = data.data || {};
            console.log('收到练习完成消息:', practiceData);
            
            // 根据练习类型显示完成提示
            const practiceType = practiceData.practiceType || 'homework';
            const type = practiceType === 'selfPractice' ? 'selfPractice' : 'homework';
            
            this.handleRealCompletion(
              type,
              practiceData.practiceName || '练习',
              practiceData.chapterId,
              practiceData.chapterTitle,
              practiceData
            );
            return;
          }
          
          // 处理材料进度更新
          if (data.type === 'materialProgressUpdate') {
            const payload = data.data || {};
            const course = JSON.parse(sessionStorage.getItem('course') || '{}');
            const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
            const sp_course_id = course?.sp_course_id;
            const studentId = userInfo?.stu?.student_id || userInfo?.teacher?.id;
            if (!studentId || !sp_course_id) return;
            // 重新拉取章节进度
            const progressResp = await G.get('/v1/chapter/student/progress', { sp_students_id: studentId, sp_course_id });
            const list = Array.isArray(progressResp?.data?.chapterProgressList) ? progressResp.data.chapterProgressList : [];
            const unfinished = list.filter(ch => (Number(ch.chapterProgress) || 0) < 100);
            // 更新现有智慧消息里的未完成列表
            this.chatHistory = this.chatHistory.map(m => {
              if (m.type === 'wisdom') {
                return { ...m, unfinishedChapters: unfinished.slice(), unfinishedCount: unfinished.length };
              }
              return m;
            });
            this.$nextTick(this.scrollToBottom);
          }
        } catch (e) {
          console.error('处理内嵌消息失败:', e);
        }
      }
    },
    mounted () {
      // 初始化 markdown 解析器，添加错误处理
      try {
        if (window.markdownit && typeof window.markdownit === 'function') {
          this.md = window.markdownit();
        } else {
          console.warn('markdownit 未加载，使用简单的文本渲染');
          // 创建一个简单的备用渲染器
          this.md = {
            render: function(text) {
              // 简单的文本渲染，将换行符转换为 <br>
              return text.replace(/\n/g, '<br>');
            }
          };
        }
      } catch (error) {
        console.error('初始化 markdownit 失败:', error);
        // 使用备用渲染器
        this.md = {
          render: function(text) {
            return text.replace(/\n/g, '<br>');
          }
        };
      }
      
      // 直接使用visible prop的值
      this.aiVisible = this.visible;
      
      // 计算初始位置，确保与showAI方法逻辑一致
      this.calculateInitialPosition();
      
      window.addEventListener('resize', this.handleAIResize);
      // 监听点击事件，用于关闭技能菜单
      document.addEventListener('click', this.handleDocumentClick);
      // 监听内嵌页postMessage
      window.addEventListener('message', this.handleEmbeddedMessage);
      // 自动获取用户和课程信息
      try {
        const course = JSON.parse(sessionStorage.getItem('course') || '{}');
        const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
        this.aiChatId = course.id || '';
        this.aiUser = userInfo?.stu?.student_id || userInfo?.teacher?.id || '';
        this.aiAgentInfo = {
          user: userInfo,
          course: course
        };
      } catch (e) {}
      // 不再需要全局方法绑定，通过props控制
      this.initChatParams();
      this.$nextTick(() => {
        this.autoResizeEditor();
        // 确保初始化时设置最小高度
        let editor = this.$refs.aiTextarea;
        if (Array.isArray(editor)) editor = editor[0];
        if (editor) {
          editor.style.height = '24px';
          editor.style.minHeight = '24px';
          editor.style.maxHeight = '168px';
        }
        
        // 初始化聊天内容区域的padding
        this.adjustChatContentPadding(24);
      });
      
      // 如果初始化时visible为true且有initialQuestion，则设置问题
      if (this.visible && this.initialQuestion) {
        console.log('初始化时visible为true且有initialQuestion，准备设置问题');
        this.$nextTick(() => {
          this.setInitialQuestion(this.initialQuestion);
        });
      }
      
      // 如果从外部以智慧引导模式打开，可在此处根据入参触发（预留）
      // 如需：this.activateWisdomGuide();
      
      // 初始化智能滚动
      this.shouldAutoScroll = true;
      
      // 添加聊天内容区域的滚动事件监听
      this.$nextTick(() => {
        const chatContent = this.$el.querySelector('.ai-chat-content');
        if (chatContent) {
          chatContent.addEventListener('scroll', this.checkShouldAutoScroll);
        }
      });
    },
    
    beforeDestroy() {
      // 清理定时器
      if (this.resizeTimeout) {
        clearTimeout(this.resizeTimeout);
      }
      // 移除窗口大小监听器
      window.removeEventListener('resize', this.handleAIResize);
      // 移除文档点击事件监听器
      document.removeEventListener('click', this.handleDocumentClick);
      // 移除内嵌页postMessage监听
      window.removeEventListener('message', this.handleEmbeddedMessage);
      // 移除滚动事件监听
      const chatContent = this.$el?.querySelector('.ai-chat-content');
      if (chatContent) {
        chatContent.removeEventListener('scroll', this.checkShouldAutoScroll);
      }
      // 释放所有雷达图实例与resize监听
      try {
        Object.values(this.radarChartInstances || {}).forEach(inst => {
          try { inst.dispose(); } catch (e) {}
        });
      } catch (e) {}
      this.radarChartInstances = {};
      if (this.radarChartInstance) { // 兼容旧字段
        try { this.radarChartInstance.dispose(); } catch (e) {}
        this.radarChartInstance = null;
      }
      window.removeEventListener('resize', this.resizeRadarAll);
    }
  });
})(Y);
