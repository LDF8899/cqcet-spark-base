(function (G) {
  window["components_Chat_Index"]({
    "component": true,
    "usingComponents": {
    },
    "Web": {
      "usingComponents": {
      }
    }
  }, {
    template: '#TEMPLATE_components_Chat_Index',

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
        placeholderText: '试着输入您想了解的问题吧...\n输入enter是换行，Shift+enter或者ctrl+enter是发送哦~',
        historyList: [], // 历史对话列表
        currentChat: [], // 当前对话内容
        inputMessage: '', // 输入框内容
        conversation_id: '', // 会话id
        md: window.markdownit(), // 新增markdown解析器
        agent_index: 0,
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
      getCourseId() {
        const course = JSON.parse(sessionStorage.getItem('course') || '{}');
        return course?.id || '';
      },
      getChatId() {
        return this.getCourseId() || this.chat_id;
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
            ret.sp_course_id = this.getChatId()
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
        if (this.canInput) {
          if (event.shiftKey || event.ctrlKey) {
            // shift+enter 或 ctrl+enter 发送消息
            this.sendMessage();
            return;
          }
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
          chat_id: this.getChatId(),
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
          "chat_id": this.getChatId(),
          "conversation_id": this.conversation_id,
          "response_mode": this.response_mode,
          "courseId": this.getCourseId(),
          "user": this.user
        };
        const ret = await G.post(`{PYTHONURL}${this.agents[this.agent_index].chat || '/v1/chat-messages'}`, requestData)
        this.conversation_id = ret.conversation_id
        return ret.answer
      },
      toNewChat(index) {
        if (this.canInput) {
          this.agent_index = index || 0
          this.conversation_id = ""
          this.$refs.chatInput.focus(); // 自动获取光标
          this.currentChat = []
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
        let sp_course_knowlege = await G.get('/api/model/sp_course_knowlege', { sp_course_id: this.getChatId() })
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
            chat_id: this.getChatId(),
            query: query,
            common: this.uploadFile1,
            doc_ids: doc_ids,
            user: this.user,
            courseId: this.getCourseId(),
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
                api: this.agents[this.agent_index].chat || '/v1/chat-messages',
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
        this.agents.sort((a, b) => a.index - b.index);
        console.log('返回的数组内容:', this.agents);
      },
    },
    async mounted() {
      // 从sessionStorage安全获取userInfo并确定用户类型
      const userInfo = JSON.parse(sessionStorage.getItem('user') || '{}');
      const student_id = userInfo?.stu?.student_id;
      const teacher_id = userInfo?.teacher?.id;
      const type = student_id ? 'student' : teacher_id ? 'teacher' : null;

      await this.getAgent('/v1/agents?type=' + type)
      this.toNewChat()
    }
  })
})(Y)
