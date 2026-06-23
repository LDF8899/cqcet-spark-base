(function (G) {
  window["components_AIChatInstall_Index"]({
    "component": true,
    "usingComponents": {
    },
    "Web": {
      "usingComponents": {
        "navbar": "/components/Navbar/Navbar"
      }
    }
  }, {
    template: '#TEMPLATE_components_AIChatInstall_Index',

    options: {
      multipleSlots: true
    },
    props: {
      type: {
        type: String,
        default: ''
      },
      user: {
        type: String,
        default: ''
      },
      chat_id: {
        type: String,
        default: ''
      },
      agent_info: {
        type: String,
        default: ''
      }
    },
    data: function () {
      return {
        practiceItem: {}, // 添加practiceItem对象避免null引用错误
        messages: [],
        commentText: '',
        activeButton: 'guide', // 默认激活"项目指南"按钮
        attachments: [
          { name: '源代码包', icon: 'images/code.png', type: 'source' },
          { name: '操作手册', icon: 'images/apip.png', type: 'doc' },
        ],
        placeholderText: '试着输入您想了解的问题吧...',
        historyList: [], // 历史对话列表
        currentChat: [{
          sender: 'bot',
          content: `您好，我是AI小助手。请问有什么需要帮助的？`,
        }], // 当前对话内容
        inputMessage: '', // 输入框内容
        conversation_id: '', // 会话id
        md: window.markdownit(), // 新增markdown解析器
        agent_index: 1,
        response_mode: "streaming", // streaming blocking
        agents: [
          {
            welcome: 'AI 智能助手',
            chat: '/v1/chat-messages',
            index: 0
          }
        ],
        uploadFile1: null,
        overText: false,
        canInput: true,
      }
    },
    methods: {
      tipsText() {
        $.message({
          message: '请等待回复完成',
          duration: 2222,
          showClose: true,
          type: 'warning'
        });
      },
      focusTextarea() {
        this.$refs.chatInput.focus(); // Focuses the textarea
      },
      handleTipClick(tip) {
        this.inputMessage = '《' + JSON.parse(sessionStorage.getItem('course')).csname + '》，' + String(tip);
        this.sendMessage();
      },
      deleteFile() {
        this.uploadFile1 = null
      },
      showNotAllowedUpload() {
        this.$message({
          type: 'error',
          message: '只能上传一个文件',
          duration: 2000
        });
      },
      getUnitId() {
        let ajaxHeader = G.Storage.get('ajaxHeader') || []
        ajaxHeader = ajaxHeader.filter(header => header.key == "unitId")
        return ajaxHeader[0].value
      },
      uploadFile(file) {
        const formData = new FormData();
        formData.append('file', file);

        // 从sessionStorage安全获取student_id
        const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
        const user_id = userInfo?.stu?.student_id || userInfo?.teacher?.id;
        if (!user_id) throw new Error('无法获取用户ID');
        G.post('{PYTHONURL}/upload/common/' + String(user_id), formData, {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        }).then(async ret => {
          if (!ret.errorMsg) {
            ret.sp_course_id = ret.chat_id
            this.uploadFile1 = ret
            ret.unitId = this.getUnitId()
            res = await G.post('/api/model/sp_course_knowlege', ret)
            if (!res.errorMsg) {
              this.$message({
                type: 'success',
                message: '文件上传成功',
                duration: 2000
              });
            } else {
              this.$message({
                type: 'error',
                message: '上传失败：',
                duration: 2000
              });
            }
          } else {
            this.$message({
              type: 'error',
              message: '上传失败：' + ret.errorMsg,
              duration: 2000
            });
          }
        })
      },
      handleFileUpload(event) {
        console.log('uploadFile');

        const file = event.target.files[0];
        if (file) {
          this.uploadFile(file);
        }
      },
      uploadimg() {
        console.log(this.uploadFile1);

        if (this.uploadFile1 != null) {
          this.showNotAllowedUpload()
        } else {
          this.$refs.uploadInput.click();
        }
      },
      handleInputEnter(event) {
        console.log('@keyup.enter="handleInputEnter"');

        if (this.canInput) {
          if (event.shiftKey || event.ctrlKey) {
            // shift+enter 或 ctrl+enter 发送消息
            this.sendMessage();
            return;
          }
          // 普通enter换行
          event.preventDefault();  // 阻止默认的提交行为


        } else {
          this.$message({
            message: '请等待回复完成',
            duration: 2000,
            type: 'warning'
          });
        }
      },
      async goBtn(btn, msg) {
        this.currentChat.push({
          sender: 'bot',
          content: `正在${btn.name}...`,
        })
        this.overText = true
        let res = await G.post(`{PYTHONURL}${btn.api}`, {
          agent_info: this.agent_info,
          chat_id: this.chat_id,
          query: msg.content,
          user: this.user
        })
        if (res.url) G.downFile(res.url)
        let currents = this.currentChat
        currents.length = currents.length - 1
        this.currentChat.push({
          sender: 'bot',
          content: res.answer ? res.answer : `${btn.name}完成`,
        })
        this.overText = true
      },
      async newChat(content) {
        console.log('111111111---courseId1');


        // 请求的python接口
        const requestData = {
          "query": content,
          "chat_id": this.chat_id,
          "conversation_id": this.conversation_id,
          "response_mode": this.response_mode,
          "courseId": JSON.parse(sessionStorage.getItem('course')).id,
          "user": this.user
        };
        const ret = await G.post(`{PYTHONURL}/v1/aiForChatInstall`, requestData)
        this.conversation_id = ret.conversation_id
        return ret.answer
      },
      toNewChat(index) {
        if (this.canInput) {
          this.agent_index = index || 1
          this.conversation_id = ""
          this.$refs.chatInput.focus(); // 自动获取光标
          this.currentChat = [{
            sender: 'bot',
            content: `您好，我是AI小助手。请问有什么需要帮助的？`,
          }]
        } else {
          this.$message({
            message: '请等待回复完成',
            duration: 2000,
            type: 'warning'
          });
        }
      },
      async sendRequest({ api, query, btn }) {
        this.currentChat.push({
          sender: 'bot',
          content: btn ? `正在${btn.name}...` : '正在处理...',
        });
        this.overText = true

        let botResponse = '';
        let PYTHONURL1 = G.Storage.get('PYTHONURL');
        const ajaxHeader = G.Storage.get('ajaxHeader');
        const token = ajaxHeader?.find(item => item.key === 'token')?.value;
        let sp_course_knowlege = await G.get('/api/model/sp_course_knowlege', { sp_course_id: this.chat_id })
        let doc_ids_list = sp_course_knowlege.map(item => item.doclist)
        let doc_ids = doc_ids_list.join(',')
        console.log('111111111---courseId2');
        await G.FetchReader({
          url: `${PYTHONURL1}${api}`,
          headers: {
            'token': token
          },
          body: {
            conversation_id: this.conversation_id,
            agent_info: this.agent_info,
            chat_id: this.chat_id,
            query: query,
            common: this.uploadFile1,
            doc_ids: doc_ids,
            user: this.user,
            courseId: JSON.parse(sessionStorage.getItem('course')).id,
            response_mode: this.response_mode
          },
          read: (chunk) => {
            let data;
            if (typeof chunk === 'string') {
              try {
                data = JSON.parse(chunk);
              } catch (error) {
                console.error('解析 JSON 失败1:', error);
                return;
              }
            } else if (typeof chunk === 'object') {
              data = chunk;
            } else {
              console.error('无效的 chunk 类型:', typeof chunk);
              return;
            }

            if (data.answer) {
              if (data.type === 'thinking') {
                botResponse = data.answer; // 如果是thinking类型，直接覆盖之前的内容
              } else {
                botResponse += data.answer ? data.answer : `${btn.name}完成`;
              }
            }
            if (data.conversation_id) {
              // 每个chunk都尝试更新会话ID
              this.conversation_id = data.conversation_id;
            }

            if (this.currentChat[this.currentChat.length - 1].sender === 'bot') {
              this.currentChat[this.currentChat.length - 1].content = botResponse;
            } else {
              this.currentChat.push({
                sender: 'bot',
                content: botResponse
              });
              this.overText = true
            }
            this.$forceUpdate();
            this.$nextTick(() => {
              const chatContent = this.$el.querySelector('.chat_content');
              if (chatContent) {
                chatContent.scrollTop = chatContent.scrollHeight;
              }
            });
          },
          done: (cont) => {
            const lastJson = cont.split('\n').filter(line => line.trim()).pop();
            let lastData;
            if (typeof lastJson === 'string') {
              try {
                console.log('lastJson:::', lastJson);

                lastData = JSON.parse(lastJson);
              } catch (error) {
                console.error('解析 JSON 失败2:', error);
                return;
              }
            } else if (typeof lastJson === 'object') {
              lastData = lastJson;
            } else {
              console.error('无效的 lastJson 类型:', typeof lastJson);
              return;
            }

            if (lastData.answer) {
              console.log('lastData.answer', lastData.answer);

              if (this.currentChat[this.currentChat.length - 1].sender === 'bot') {
                this.currentChat[this.currentChat.length - 1].content = lastData.answer;
                this.$forceUpdate();
              }
            }

            this.$nextTick(() => {
              const chatContent = this.$el.querySelector('.chat_content');
              if (chatContent) {
                chatContent.scrollTop = chatContent.scrollHeight;
              }
            });
          }
        });
      },
      async goBtnNew(btn, msg) {
        await this.sendRequest({
          api: btn.api,
          query: msg.content,
          btn: btn
        });
      },
      async sendMessage() {
        if (this.canInput) {
          this.canInput = false
          if (this.inputMessage.trim()) {
            const messageData = {
              sender: 'user',
              content: this.inputMessage,
            };

            // 如果 uploadFile1 不为 null，则添加 uploadFile1 参数
            if (this.uploadFile1 !== null) {
              messageData.uploadFile1 = this.uploadFile1;
            }

            this.currentChat.push(messageData);
            this.overText = true
            let newInput = this.inputMessage;
            this.inputMessage = '';

            // 滚动到底部
            this.$nextTick(() => {
              const chatContent = this.$el.querySelector('.chat_content');
              if (chatContent) {
                chatContent.scrollTop = chatContent.scrollHeight;
              }
            });

            if (this.response_mode === "streaming") {
              await this.sendRequest({
                api: '/v1/aiForChatInstall',
                query: newInput
              });
              // } else {
              //   // 阻塞模式
              //   let res = await this.newChat(newInput);
              //   this.currentChat.push({
              //     sender: 'bot',
              //     content: res
              //   });
              //   this.overText = true
            }

            // 强制更新DOM
            this.$forceUpdate();
            // 滚动到底部
            this.$nextTick(() => {
              const chatContent = this.$el.querySelector('.chat_content');
              if (chatContent) {
                chatContent.scrollTop = chatContent.scrollHeight;
              }
            });
            this.canInput = true
          } else {
            this.$message({
              type: 'warning',
              message: '请输入内容',
              duration: 2000
            });
            this.canInput = true
          }
        } else {
          this.$message({
            message: '请等待回复完成',
            duration: 2000,
            type: 'warning'
          });
        }
      },
      async getAgent(api) {
        let PYTHONURL1 = G.Storage.get('PYTHONURL');

        const response = await fetch(`${PYTHONURL1}${api}`, {
          method: 'GET',
          headers: {
            'token': sessionStorage.getItem('token')
          }
        });
        this.agents = await response.json();
        // 如果this.agents.errorMsg包含了Token验证失败，说明token过期，需要重新登录
        if (this.agents.errorMsg && this.agents.errorMsg.includes('Token验证失败')) {
          G.$go('/pages/login/loginx');
          return false;
        }
        if (this.agents.length > 0) {
          this.agents.sort((a, b) => a.index - b.index);
        }
        console.log('返回的数组内容:', this.agents);
      },

      // 初始化代码块
      initCodeBlocks() {
        // 延迟初始化，确保DOM已渲染
        setTimeout(() => {
          const codeBlocks = document.querySelectorAll('.message-text pre');
          codeBlocks.forEach((block, index) => {
            this.wrapCodeBlock(block, index);
          });
        }, 100);
      },

      // 包装代码块，添加工具栏
      wrapCodeBlock(codeBlock, index) {
        const blockId = `code-block-${index}`;

        // 创建代码块容器
        const container = document.createElement('div');
        container.className = 'code-block-container';
        container.setAttribute('data-id', blockId);

        // 创建工具栏
        const toolbar = document.createElement('div');
        toolbar.className = 'code-block-toolbar';

        // 左侧工具栏
        const toolbarLeft = document.createElement('div');
        toolbarLeft.className = 'toolbar-left';

        // 代码语言标识
        const langLabel = document.createElement('span');
        langLabel.className = 'lang-label';
        langLabel.textContent = 'code';
        toolbarLeft.appendChild(langLabel);

        // 右侧工具栏
        const toolbarRight = document.createElement('div');
        toolbarRight.className = 'toolbar-right';

        // 收起/展开按钮
        const toggleBtn = document.createElement('button');
        toggleBtn.className = 'toolbar-btn';
        toggleBtn.setAttribute('data-action', 'toggle');
        toggleBtn.textContent = '收起';
        toggleBtn.onclick = (e) => this.handleCodeBlockToggle(e, blockId);
        toolbarRight.appendChild(toggleBtn);

        // 复制按钮
        const copyBtn = document.createElement('button');
        copyBtn.className = 'toolbar-btn';
        copyBtn.setAttribute('data-action', 'copy');
        copyBtn.textContent = '复制';
        copyBtn.onclick = (e) => this.handleCodeCopy(e, blockId);
        toolbarRight.appendChild(copyBtn);

        // 引用按钮
        const quoteBtn = document.createElement('button');
        quoteBtn.className = 'toolbar-btn';
        quoteBtn.setAttribute('data-action', 'quote');
        quoteBtn.textContent = '引用';
        quoteBtn.onclick = (e) => this.handleCodeQuote(e, blockId);
        toolbarRight.appendChild(quoteBtn);

        // 暗黑模式按钮
        const darkBtn = document.createElement('button');
        darkBtn.className = 'toolbar-btn';
        darkBtn.setAttribute('data-action', 'dark');
        darkBtn.textContent = '暗黑';
        darkBtn.onclick = (e) => this.handleDarkMode(e, blockId);
        toolbarRight.appendChild(darkBtn);

        // 最大化按钮
        const maximizeBtn = document.createElement('button');
        maximizeBtn.className = 'toolbar-btn';
        maximizeBtn.setAttribute('data-action', 'maximize');
        maximizeBtn.textContent = '最大';
        maximizeBtn.onclick = (e) => this.handleMaximize(e, blockId);
        toolbarRight.appendChild(maximizeBtn);

        // 组装工具栏
        toolbar.appendChild(toolbarLeft);
        toolbar.appendChild(toolbarRight);

        // 创建代码内容容器
        const codeContent = document.createElement('div');
        codeContent.className = 'code-content';

        // 保存原始pre元素的内容
        codeContent.appendChild(codeBlock.cloneNode(true));

        // 组装容器
        container.appendChild(toolbar);
        container.appendChild(codeContent);

        // 替换原始pre元素
        codeBlock.parentNode.replaceChild(container, codeBlock);

        // 初始化状态
        this.$set(this.codeBlockStates, blockId, {
          isCollapsed: false,
          isDark: false,
          isMaximized: false
        });
      },

      // 处理代码块的收起/展开
      handleCodeBlockToggle(event, blockId) {
        event.stopPropagation();
        const container = document.querySelector(`.code-block-container[data-id="${blockId}"]`);
        const codeContent = container.querySelector('.code-content');
        const toggleBtn = container.querySelector('.toolbar-btn[data-action="toggle"]');

        // 切换状态
        const isCollapsed = this.codeBlockStates[blockId].isCollapsed;
        this.codeBlockStates[blockId].isCollapsed = !isCollapsed;

        // 更新UI
        if (!isCollapsed) {
          codeContent.classList.add('collapsed');
          toggleBtn.textContent = '展开';
        } else {
          codeContent.classList.remove('collapsed');
          toggleBtn.textContent = '收起';
        }
      },

      // 处理代码复制功能
      handleCodeCopy(event, blockId) {
        event.stopPropagation();
        const container = document.querySelector(`.code-block-container[data-id="${blockId}"]`);
        const codeElement = container.querySelector('code');
        const copyBtn = container.querySelector('.toolbar-btn[data-action="copy"]');

        if (codeElement) {
          // 降级复制方法
          const fallbackCopy = (element) => {
            const range = document.createRange();
            range.selectNode(element);
            window.getSelection().removeAllRanges();
            window.getSelection().addRange(range);

            try {
              document.execCommand('copy');
              alert('代码已复制到剪贴板');
            } catch (err) {
              console.error('复制失败:', err);
              alert('复制失败，请手动选择复制');
            } finally {
              window.getSelection().removeAllRanges();
            }
          };

          fallbackCopy(codeElement);

          // 提供视觉反馈
          const originalText = copyBtn.textContent;
          copyBtn.textContent = '已复制';
          copyBtn.classList.add('copied');

          setTimeout(() => {
            copyBtn.textContent = originalText;
            copyBtn.classList.remove('copied');
          }, 2000);
        }
      },

      // 处理代码引用功能
      handleCodeQuote(event, blockId) {
        event.stopPropagation();
        const container = document.querySelector(`.code-block-container[data-id="${blockId}"]`);
        const codeElement = container.querySelector('code');
        const quoteBtn = container.querySelector('.toolbar-btn[data-action="quote"]');

        if (codeElement) {
          const codeText = codeElement.textContent;
          // 生成Markdown引用格式的代码
          const quotedCode = `> \`\`\`
> ${codeText.split('\n').join('\n> ')}
> \`\`\`
`;

          // 将引用的代码添加到评论框
          const commentInput = document.querySelector('.comment-input');
          if (commentInput) {
            commentInput.value += quotedCode;
            // 聚焦到评论框
            commentInput.focus();
            // 滚动到评论框位置
            commentInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }

          // 提供视觉反馈
          const originalText = quoteBtn.textContent;
          quoteBtn.textContent = '已引用';
          quoteBtn.classList.add('quoted');

          setTimeout(() => {
            quoteBtn.textContent = originalText;
            quoteBtn.classList.remove('quoted');
          }, 2000);
        }
      },

      // 处理暗黑模式切换
      handleDarkMode(event, blockId) {
        event.stopPropagation();
        const container = document.querySelector(`.code-block-container[data-id="${blockId}"]`);
        const darkBtn = container.querySelector('.toolbar-btn[data-action="dark"]');

        // 切换暗黑模式状态
        const isDark = this.codeBlockStates[blockId].isDark;
        this.codeBlockStates[blockId].isDark = !isDark;

        // 更新UI
        if (!isDark) {
          container.classList.add('dark-mode');
          darkBtn.textContent = '亮色';
          darkBtn.classList.add('active-dark');
        } else {
          container.classList.remove('dark-mode');
          darkBtn.textContent = '暗黑';
          darkBtn.classList.remove('active-dark');
        }
      },

      // 处理最大化/还原功能
      handleMaximize(event, blockId) {
        event.stopPropagation();
        const container = document.querySelector(`.code-block-container[data-id="${blockId}"]`);
        const maximizeBtn = container.querySelector('.toolbar-btn[data-action="maximize"]');

        // 切换最大化状态
        const isMaximized = this.codeBlockStates[blockId].isMaximized;
        this.codeBlockStates[blockId].isMaximized = !isMaximized;

        if (!isMaximized) {
          // 保存当前样式以便还原
          this.codeBlockStates[blockId].originalStyle = {
            position: container.style.position,
            zIndex: container.style.zIndex,
            width: container.style.width,
            height: container.style.height,
            top: container.style.top,
            left: container.style.left
          };

          // 设置为最大化
          container.style.position = 'fixed';
          container.style.zIndex = '9999';
          container.style.width = '100vw';
          container.style.height = '100vh';
          container.style.top = '0';
          container.style.left = '0';
          container.classList.add('maximized');
          maximizeBtn.textContent = '还原';
          maximizeBtn.classList.add('active-maximize');

          // 禁止页面滚动
          document.body.style.overflow = 'hidden';
        } else {
          // 还原原始样式
          const originalStyle = this.codeBlockStates[blockId].originalStyle;
          container.style.position = originalStyle.position;
          container.style.zIndex = originalStyle.zIndex;
          container.style.width = originalStyle.width;
          container.style.height = originalStyle.height;
          container.style.top = originalStyle.top;
          container.style.left = originalStyle.left;
          container.classList.remove('maximized');
          maximizeBtn.textContent = '最大';
          maximizeBtn.classList.remove('active-maximize');

          // 恢复页面滚动
          document.body.style.overflow = '';
        }
      },

      // 带工具栏的Markdown渲染方法
      renderWithToolbars(markdownContent) {
        // 使用markdown-it渲染Markdown
        const htmlContent = this.md.render(markdownContent);

        // 创建临时容器来处理渲染后的HTML
        const tempContainer = document.createElement('div');
        tempContainer.innerHTML = htmlContent;

        // 为渲染后的代码块添加唯一标识，以便后续处理
        const codeBlocks = tempContainer.querySelectorAll('pre');
        codeBlocks.forEach((block, index) => {
          block.setAttribute('data-code-index', index);
        });

        return tempContainer.innerHTML;
      },

      // 处理按钮点击事件，切换active状态并执行对应功能
      handleButtonClick(buttonId, actionFn) {
        this.activeButton = buttonId;
        actionFn.call(this); // 使用call确保this上下文正确
      },

      // 复制链接功能
      copyLink() {
        try {
          // 这里可以添加复制到剪贴板的逻辑
          this.$message({
            message: '项目指南',
            type: 'success'
          })
        } catch (e) {
          console.log('复制失败:', e);
        }
      },

      // 环境配置功能
      setupEnvironment() {
        try {
          alert('正在准备环境配置指南');
        } catch (e) {
          console.log('环境配置失败:', e);
        }
      },

      // 直接安装成功
      directInstall() {
        try {
          let student_id = JSON.parse(sessionStorage.getItem('user')).stu.student_id;
          let course_id = JSON.parse(sessionStorage.getItem('project_upload')).sp_course_id

          G.get('/api/model/stu_study_process', {
            sp_student_id: student_id,
            sp_course_id: course_id,
          }).then(rest => {
            if (!rest.errorMsg) {
              if (rest.length > 0) {
                this.updateStudyProcess(student_id, course_id, rest[0].id);
              } else {
                this.addStudyProcess(student_id, course_id, rest.id);
              }
            } else {
              this.$message({
                message: '获取进度失败',
                type: 'error'
              })
            }
          });

        } catch (e) {
          console.log('检测失败:', e);
        }
      },
      addStudyProcess(student_id, course_id, sp_id) {
        try {
          G.post('/api/model/stu_study_process', {
            sp_student_id: student_id,
            sp_course_id: course_id,
            project_upload_id: JSON.parse(sessionStorage.getItem('project_upload')).id,
            status: 1,
          }).then(res => {
            if (!res.errorMsg) {
              // 获取项目缓存并修改状态后再传递
              let project = JSON.parse(sessionStorage.getItem('project'));
              // 确保practiceItem存在，避免错误
              if (project.practiceItem) {
                project.practiceItem.status = 1;
              } else {
                project.practiceItem = { status: 1 };
              }
              // 更新缓存
              sessionStorage.setItem('project', JSON.stringify(project));
              console.log('新增学习进度成功:', JSON.parse(sessionStorage.getItem('project')));
              G.$go('/pages/StudyCareerBridge/ShiJian/practiceCourseDetail?project=' + JSON.stringify(project))
              this.$message({
                message: '安装已完成',
                type: 'success'
              })
            } else {
              console.error('学习进度新增失败:', res.errorMsg);
            }
          });
        } catch (e) {
          console.log('新增学习进度失败:', e);
        }
      },
      updateStudyProcess(student_id, course_id, sp_id) {
        try {
          G.put('/api/model/stu_study_process',
            {
              id: sp_id,
              sp_student_id: student_id,
              sp_course_id: course_id,
              project_upload_id: JSON.parse(sessionStorage.getItem('project_upload')).id,
              status: 1
            }
          ).then(res => {
            if (!res.errorMsg) {
              // 获取项目缓存并修改状态后再传递
              let project = JSON.parse(sessionStorage.getItem('project'));
              // 确保practiceItem存在，避免错误
              if (project.practiceItem) {
                project.practiceItem.status = 1;
              } else {
                project.practiceItem = { status: 1 };
              }
              // 更新缓存
              sessionStorage.setItem('project', JSON.stringify(project));
              console.log('修改学习进度成功:', JSON.parse(sessionStorage.getItem('project')));
              G.$go('/pages/StudyCareerBridge/ShiJian/practiceCourseDetail?project=' + JSON.stringify(project))
              this.$message({
                message: '安装已完成',
                type: 'success'
              })
            } else {
              console.error('学习进度新增失败:', res.errorMsg);
            }
          });
        } catch (e) {
          console.log('新增学习进度失败:', e);
        }
      },

      // 发送评论
      sendComment() {
        try {
          if (this.commentText && this.commentText.trim()) {
            // 添加新消息并清空输入框
            this.messages.push({
              type: 'user',
              content: this.commentText
            });
            this.commentText = '';

            // 模拟AI回复
            setTimeout(() => {
              this.messages.push({
                type: 'ai',
                content: '感谢您的评论，我会尽快回复您的问题。'
              });
            }, 1000);
          }
        } catch (e) {
          console.log('发送评论失败:', e);
        }
      },

      // 下载附件
      downloadAttachment(type) {
        try {
          const attachment = this.attachments && this.attachments.find(a => a.type === type);
          if (attachment) {
            alert(`开始下载${attachment.name}`);
          } else {
            alert('附件不存在');
          }
        } catch (e) {
          console.log('下载附件失败:', e);
        }
      },

      // 滚动到顶部
      scrollToTop() {
        // 直接设置距离顶部的距离为0
        window.scrollTo(0, 0);
        console.log('滚动到顶部');
      },

      // 滚动到底部
      scrollToBottom() {
        // 直接设置距离顶部的距离为页面最大高度
        const maxHeight = Math.max(
          document.documentElement.scrollHeight,
          document.body.scrollHeight,
          document.documentElement.clientHeight,
          document.body.clientHeight
        );
        window.scrollTo(0, maxHeight);
        console.log('滚动到底部');
      },
      getProjectSteps() {
        let project_upload = JSON.parse(sessionStorage.getItem('project_upload'));
        G.get('/api/model/project_install_steps', {
          sp_course_id: project_upload.sp_course_id,
          project_upload_id: project_upload.id
        }).then(res => {
          if (!res.errorMsg) {
            // 根据createTime进行升序排序，时间越早排前面
            this.steps = (res || []).sort((a, b) => {
              return a.createTime - b.createTime;
            });
          } else {
            this.$message.error('获取项目安装步骤失败：' + (res.errorMsg || '未知错误'));
          }
        }).catch(err => {
          console.error('获取项目安装步骤失败:', err);
          this.$message.error('获取项目安装步骤失败，请稍后重试');
        })
      },


    },
    async mounted() {
      const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
      const student_id = userInfo?.stu?.student_id;
      const teacher_id = userInfo?.teacher?.id;
      const type = student_id ? 'student' : teacher_id ? 'teacher' : null;

      await this.getAgent('/v1/agents?type=' + type)
      this.getProjectSteps()
      this.toNewChat()
    }
  })
})(Y)
