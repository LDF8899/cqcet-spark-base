(function (G) {
  // SQL字符串转义函数 - 防止SQL注入和语法错误
  // 注意：SQLHelper.js会根据是否包含双引号来选择包裹方式：
  // - 如果包含双引号，用单引号包裹
  // - 如果不包含双引号，用双引号包裹
  // 因此：
  // - 如果字符串包含双引号，我们需要转义单引号（因为会用单引号包裹）
  // - 如果字符串不包含双引号，单引号不需要转义（因为会用双引号包裹）
  function escapeSQLString(str) {
    if (!str) return '';
    if (typeof str !== 'string') {
      str = String(str);
    }

    // 检查是否包含双引号
    if (/"/.test(str)) {
      // 包含双引号 -> SQLHelper会用单引号包裹 -> 需要转义单引号
      return str
        .replace(/\\/g, '\\\\')   // 反斜杠 \ -> \\
        .replace(/'/g, "\\'");    // 单引号 ' -> \'
    } else {
      // 不包含双引号 -> SQLHelper会用双引号包裹 -> 单引号不需要转义
      // 但反斜杠仍需转义
      return str.replace(/\\/g, '\\\\');
    }
  }

  window["components_TopicDialog_TopicDialog"]({
    "component": true,
    "usingComponents": {
      "drawer": "/components/Drawer/Drawer"
    }
  }, {
    template: '#TEMPLATE_components_TopicDialog_TopicDialog',
    props: {
      visible: {
        type: Boolean,
        default: false
      },
      title: {
        type: String,
        default: '知识点出题'
      },
      courseId: {  // 接收父组件传递的 courseId
        type: String,
        required: true
      },
      chapter: {  // 接收父组件传递的 checkedNodesdata
        type: Object,
        required: true
      },
      Nodesdata: {  // 接收父组件传递的 TreeNode
        type: Array,
        required: true
      },
    },
    data: function () {
      return {
        loading: false,
        questions: [],
        answerTag: [],
        knowledgePoints: "", // 用户输入内容绑定
        selectedType: 1,     // 默认为单选题
        questionCount: 1,
        minQuestionCount: 1,
        maxQuestionCount: 10,
        selectedDifficulty: 1,  // 默认为简单
        selectedScenario: 0,    // 默认为结合场景
        editDialogVisible: false,
        isEditMode: false,
        originalEditData: null, // 保存编辑前的原始数据
        courseName: sessionStorage.getItem('courseName'),
        editForm: {
          id: '',
          question: '',
          type: null,
          optionsLev: [],
          answer: '',
          analysis: '',
          lev: '',
          optionCount: 0
        },
        formRules: {
          question: [
            { required: true, message: '题干不能为空', trigger: 'blur' }
          ],
          type: [
            { required: true, message: '请选择题目类型', trigger: 'change' }
          ],
          answer: [
            { required: true, message: '答案不能为空', trigger: 'blur' }
          ],
          lev: [
            { required: true, message: '难度等级不能为空', trigger: 'change' }
          ]
        },
        questionTypes: [
          { label: '单项选择题', value: 1 },
          { label: '判断题', value: 2 },
          { label: '多项选择题', value: 3 },
          { label: '填空题', value: 4 },
          { label: '简答题', value: 5 },
          { label: '编程题', value: 6 }
        ],
        difficultyLevels: [
          { label: '简单', value: 1 },
          { label: '中等', value: 2 },
          { label: '困难', value: 3 }
        ],
        difficultyScenario: [
          { label: '普通题目', value: 0 },
          { label: '结合场景', value: 1 },
        ],
        promptText: '', // 存储提示语文本
      }
    },
    computed: {
      placeholderContent: {
        get() {
          console.log('[TopicDialog] placeholderContent.get -> promptText:', this.promptText);
          return this.promptText;
        },
        set(newValue) {
          console.log('[TopicDialog] placeholderContent.set -> newValue:', newValue);
          this.promptText = newValue;
          this.parseAndUpdateSettings(newValue);
        }
      },

      canGenerate() {
        return Boolean(this.selectedType)
          && Number.isInteger(this.questionCount)
          && this.questionCount >= this.minQuestionCount
          && this.questionCount <= this.maxQuestionCount
          && !this.loading;
      },
    },
    methods: {
      normalizeProgrammingAnswer(value) {
        let answer = value;

        if (typeof answer === 'string') {
          try {
            answer = JSON.parse(answer);
          } catch (e) {
            answer = {
              code: answer,
              language: 'Python',
              explanation: ''
            };
          }
        }

        if (!answer || typeof answer !== 'object') {
          answer = {
            code: '',
            language: 'Python',
            explanation: ''
          };
        }

        return {
          code: answer.code != null ? String(answer.code) : '',
          language: answer.language || 'Python',
          explanation: answer.explanation != null ? String(answer.explanation) : ''
        };
      },

      // 编程题答案验证器
      programmingAnswerValidator(rule, value, callback) {
        const normalized = this.normalizeProgrammingAnswer(value);

        if (!normalized.code.trim()) {
          callback(new Error('代码实现不能为空'));
          return;
        }

        callback();
      },
      handleAnswerClick(index) {
        // console.log('index:', index);
      },
      handleClose() {
        this.setData({
          selectedType: 1,
          questionCount: this.minQuestionCount,
          selectedDifficulty: 1,
          selectedScenario: 0,
          knowledgePoints: "",
          questions: []
        });
        this.triggerEvent('close');
      },

      editQuestion(question, index) {
        this.isEditMode = true;
        this.currentEditIndex = index;

        // 根据题目类型调用对应的解析方法
        const questionType = this.getQuestionTypeText(question.type);
        const parsedData = this.parseQuestionByType(question, questionType);

        this.editForm = {
          sp_chapter_id: question.sp_chapter_id,
          sp_course_id: question.sp_course_id,
          id: question.id,
          question: question.question,
          type: questionType,
          optionsLev: parsedData.options,
          answer: parsedData.answer,
          optionArr: question.optionArr,
          analysis: question.analysis,
          lev: this.getDifficultyText(question.lev),
          optionCount: parsedData.options.length,
          scoring: this.getScoring(question.type)
        };

        // 保存原始编辑数据，用于检测是否有变动
        this.originalEditData = JSON.parse(JSON.stringify(this.editForm));

        // 根据题目类型动态设置验证规则
        this.$nextTick(() => {
          if (questionType === '编程题') {
            // 编程题使用自定义验证器
            this.formRules.answer = [
              { validator: this.programmingAnswerValidator, trigger: 'blur' }
            ];
          } else {
            // 其他题目使用原来的验证规则
            this.formRules.answer = [
              { required: true, message: '答案不能为空', trigger: 'blur' }
            ];
          }
          // 清除之前的验证状态
          if (this.$refs.editForm) {
            this.$refs.editForm.clearValidate();
          }
        });

        // console.log('this.editForm:', this.editForm);
        this.editDialogVisible = true;
      },

      cancelEdit() {
        // 检测表单是否有变动
        const hasChanges = this.originalEditData && JSON.stringify(this.editForm) !== JSON.stringify(this.originalEditData);

        if (hasChanges) {
          this.$confirm('放弃修改？', '提示', {
            confirmButtonText: '确定',
            cancelButtonText: '取消',
            type: 'warning'
          }).then(() => {
            this.doCancelEdit();
          }).catch(() => {
            // 用户点击取消，不做任何操作
          });
        } else {
          this.doCancelEdit();
        }
      },

      doCancelEdit() {
        // 清除验证状态
        if (this.$refs.editForm) {
          this.$refs.editForm.clearValidate();
        }
        this.editDialogVisible = false;
        // 根据当前编辑的题目类型重置表单
        if (this.editForm.type === '编程题') {
          this.editForm = this.getEmptyProgrammingEditForm();
        } else {
          this.editForm = this.getEmptyEditForm();
        }
        // 重置验证规则为默认规则
        this.formRules.answer = [
          { required: true, message: '答案不能为空', trigger: 'blur' }
        ];
        this.isEditMode = false;
        this.originalEditData = null; // 清空原始数据
      },

      async saveEdit() {
        try {
          await this.$refs.editForm.validate();
          // console.log('this.editForm.type:', this.editForm.type);

          // 根据题目类型调用对应的保存方法
          const updatedQuestion = this.formatQuestionForSave(this.editForm);

          const questions = this.getData('questions');
          questions[this.currentEditIndex] = updatedQuestion;
          this.setData({ questions: questions });

          this.$message({
            message: '修改成功',
            type: 'success'
          });

          // 清除验证状态
          if (this.$refs.editForm) {
            this.$refs.editForm.clearValidate();
          }
          // 重置验证规则为默认规则
          this.formRules.answer = [
            { required: true, message: '答案不能为空', trigger: 'blur' }
          ];

          this.editDialogVisible = false;
        } catch (error) {
          // 验证失败，不执行保存
          console.error('表单验证失败:', error);
        }
      },

      processEditedOptions(editForm) {
        if (!editForm.optionsLev || editForm.optionsLev.length === 0) {
          return [];
        }

        if (editForm.type === 1 || editForm.type === 3) {
          return editForm.optionsLev.map((text, index) => {
            const letter = String.fromCharCode(65 + index);
            const isCorrect = editForm.type === 1
              ? editForm.answer === letter
              : editForm.answer.split(';').includes(letter);

            return {
              text: text,
              isCorrect: isCorrect,
              letter: letter
            };
          });
        }

        return [];
      },

      handleOptionCountChange(value) {
        const currentLength = this.editForm.optionsLev.length;
        if (currentLength < value) {
          for (let i = currentLength; i < value; i++) {
            this.editForm.optionsLev.push('');
          }
        } else if (currentLength > value) {
          this.editForm.optionsLev = this.editForm.optionsLev.slice(0, value);
        }
      },

      addOption() {
        this.editForm.optionsLev.push('');
        this.editForm.optionCount = this.editForm.optionsLev.length;
      },

      removeOption(index) {
        this.editForm.optionsLev.splice(index, 1);
        this.editForm.optionCount = this.editForm.optionsLev.length;

        // If the removed option was the answer, reset answer
        const letter = String.fromCharCode(65 + index);
        if (this.editForm.type === '单项选择题' && this.editForm.answer === letter) {
          this.editForm.answer = '';
        }
      },

      deleteQuestion(index) {
        this.$confirm('确认删除该题目吗？', '提示', {
          confirmButtonText: '确定',
          cancelButtonText: '取消',
          type: 'warning'
        }).then(() => {
          const questions = this.getData('questions');
          questions.splice(index, 1);
          this.setData({ questions: questions });
          this.$message({
            type: 'success',
            message: '删除成功!'
          });
        }).catch(() => {
          // Cancelled
        });
      },

      getEmptyEditForm() {
        return {
          id: '',
          question: '',
          type: null,
          optionsLev: [],
          answer: '',
          analysis: '',
          lev: '',
          optionCount: 0
        };
      },

      // 获取编程题的空编辑表单
      getEmptyProgrammingEditForm() {
        return {
          id: '',
          question: '',
          type: '编程题',
          optionsLev: [],
          answer: {
            code: '',
            language: 'Python',
            explanation: ''
          },
          analysis: '',
          lev: '简单',
          optionCount: 0
        };
      },

      parseOptions(options) {
        if (!options) return [];
        return options.map(opt => opt.text);
      },

      formatAnswerDisplay(answer) {
        if (typeof answer === 'string' && answer.length <= 5) {
          return answer;
        }

        if (typeof answer === 'string') {
          try {
            const parsedAnswer = JSON.parse(answer);
            return this.formatAnswerDisplay(parsedAnswer);
          } catch (e) {
            return answer;
          }
        }

        if (Array.isArray(answer)) {
          return answer.join(';');
        }

        if (typeof answer === 'object' && answer !== null) {
          const formattedFunctions = (answer.functions || [])
            .map(func => `${func.name}: ${func.description} (${func.parameters.join(', ')})`)
            .join('；');

          return `分数: ${answer.score || 0}；功能描述: ${formattedFunctions}`;
        }

        return answer || '';
      },

      // 格式化编程题答案显示
      formatProgrammingAnswer(answer) {
        try {
          // 尝试解析JSON格式的编程题答案
          if (typeof answer === 'string') {
            try {
              const parsedAnswer = JSON.parse(answer);
              return this.formatProgrammingAnswer(parsedAnswer);
            } catch (e) {
              // 如果不是JSON格式，直接返回原字符串
              return answer || '';
            }
          }

          if (typeof answer === 'object' && answer !== null) {
            let formattedAnswer = '';

            // 添加代码实现
            if (answer.code) {
              formattedAnswer += answer.code;
            }

            // 添加实现思路说明（可选）
            if (answer.explanation) {
              formattedAnswer += `\n\n// 说明: ${answer.explanation}`;
            }

            return formattedAnswer;
          }

          // 如果不是对象格式，直接返回原答案
          return answer || '';
        } catch (e) {
          // 如果解析失败，直接返回原答案
          return answer || '';
        }
      },

      getTagType(difficultyTag) {
        switch (difficultyTag.toString()) {
          case "1":
            return "success";
          case "2":
            return "warning";
          case "3":
            return "danger";
          default:
            return "info";
        }
      },

      getScoring(type) {
        const scoringRules = {
          "1": "答对得2分，答错不得分",
          "2": "答对得2分，答错不得分",
          "3": "答对得5分，答错或答少不得分",
          "4": "答对一个空3分，答错不得分",
          "5": "1. 答对一个点得2分\n2. 答错不得分",
          "6": "1. 代码正确性：40分\n2. 代码规范性：20分\n3. 算法效率：20分\n4. 注释完整性：10分\n5. 边界处理：10分"
        };
        return scoringRules[type] || "答对得5分，答错不得分";
      },

      // 生成编程题判题得分点（保留作为备用）
      generateProgrammingScoringPoints(code, language) {
        const languageName = language || 'Python';
        const codeLines = code ? code.split('\n').length : 0;

        let scoringPoints = `编程题判题得分点（${languageName}）：\n\n`;

        // 基础得分点
        scoringPoints += `1. 代码正确性（40分）：\n`;
        scoringPoints += `   - 代码能够正确运行并产生预期结果\n`;
        scoringPoints += `   - 语法正确，无编译错误\n`;
        scoringPoints += `   - 逻辑正确，符合题目要求\n\n`;

        scoringPoints += `2. 代码规范性（20分）：\n`;
        scoringPoints += `   - 变量命名规范，有意义的命名\n`;
        scoringPoints += `   - 代码缩进正确，格式规范\n`;
        scoringPoints += `   - 代码结构清晰，易于理解\n\n`;

        scoringPoints += `3. 算法效率（20分）：\n`;
        scoringPoints += `   - 算法选择合理，时间复杂度适中\n`;
        scoringPoints += `   - 避免不必要的循环和计算\n`;
        scoringPoints += `   - 内存使用合理\n\n`;

        scoringPoints += `4. 注释完整性（10分）：\n`;
        scoringPoints += `   - 关键代码有注释说明\n`;
        scoringPoints += `   - 函数/方法有文档字符串\n`;
        scoringPoints += `   - 复杂逻辑有解释说明\n\n`;

        scoringPoints += `5. 边界处理（10分）：\n`;
        scoringPoints += `   - 考虑输入边界情况\n`;
        scoringPoints += `   - 异常处理得当\n`;
        scoringPoints += `   - 输出格式符合要求\n\n`;

        // 根据编程语言添加特定要求
        if (languageName.toLowerCase() === 'python') {
          scoringPoints += `Python特定要求：\n`;
          scoringPoints += `- 遵循PEP 8编码规范\n`;
          scoringPoints += `- 使用Pythonic的写法\n`;
          scoringPoints += `- 合理使用内置函数和标准库\n`;
        } else if (languageName.toLowerCase() === 'javascript') {
          scoringPoints += `JavaScript特定要求：\n`;
          scoringPoints += `- 使用ES6+语法特性\n`;
          scoringPoints += `- 避免全局变量污染\n`;
          scoringPoints += `- 合理使用箭头函数和模板字符串\n`;
        } else if (languageName.toLowerCase() === 'java') {
          scoringPoints += `Java特定要求：\n`;
          scoringPoints += `- 遵循Java命名规范\n`;
          scoringPoints += `- 合理使用面向对象特性\n`;
          scoringPoints += `- 异常处理规范\n`;
        } else if (languageName.toLowerCase() === 'css') {
          scoringPoints += `CSS特定要求：\n`;
          scoringPoints += `- 选择器使用合理\n`;
          scoringPoints += `- 样式属性正确\n`;
          scoringPoints += `- 布局效果符合要求\n`;
        }

        return scoringPoints;
      },

      // 🚀 异步出题API：轮询任务状态
      async pollTopicStatus(taskId) {
        const maxWaitTime = 600000; // 10分钟最大等待时间（后端可能有不同配置，设置较长超时）
        const pollInterval = 3000; // 3秒轮询一次
        const startTime = Date.now();

        console.log(`开始轮询出题任务状态: ${taskId} (最长等待${Math.round(maxWaitTime/1000)}秒)`);

        return new Promise((resolve, reject) => {
          const poll = async () => {
            try {
              const statusResponse = await G.get(`{PYTHONURL}/v1/topic/${taskId}/status`, null, { loading: false });

              // G.get 和 G.post 一样，直接返回 API 响应体
              const statusResponseBody = statusResponse;
              const statusCode = Number(statusResponseBody?.code);

              if (statusResponseBody && statusCode === 200) {
                const { status, progress, result, error } = statusResponseBody.data;

                if (!status) {
                  console.warn(`任务状态为空，跳过本次查询`);
                  setTimeout(poll, pollInterval);
                  return;
                }

                console.log(`任务状态更新 [${taskId}]: ${status}, 进度: ${progress || 0}%`);

                if (status === 'completed') {
                  console.log(`✅ 出题任务完成 [${taskId}]: 获取到 ${result?.data?.length || 0} 道题目`);
                  resolve({ status, progress: progress || 100, result, error: null });
                } else if (status === 'error' || status === 'timeout') {
                  console.error(`❌ 出题任务失败 [${taskId}]: ${error || '未知错误'}`);
                  reject(new Error(error || '出题任务失败'));
                } else {
                  // 继续轮询 queued/processing 状态
                  // 检查是否超过最大等待时间
                  if (Date.now() - startTime > maxWaitTime) {
                    const elapsedMinutes = Math.round((Date.now() - startTime) / 60000);
                    reject(new Error(`轮询超时 (${elapsedMinutes}分钟)`));
                    return;
                  }
                  setTimeout(poll, pollInterval);
                }
              } else {
                console.warn(`服务器返回异常响应 [${taskId}]:`, statusResponseBody);
                setTimeout(poll, pollInterval);
              }
            } catch (error) {
              console.error(`轮询请求失败 [${taskId}]:`, error);
              // 检查是否超过最大等待时间
              if (Date.now() - startTime > maxWaitTime) {
                const elapsedMinutes = Math.round((Date.now() - startTime) / 60000);
                reject(new Error(`轮询超时 (${elapsedMinutes}分钟)`));
                return;
              }
              setTimeout(poll, pollInterval);
            }
          };

          // 开始轮询
          poll();
        });
      },

      async generateQuestions() {
        if (this.loading) {
          return;
        }

        if (!this.chapter || !this.chapter.id) {
          this.$message.warning('请先选择章节');
          return;
        }

        if (!this.canGenerate) {
          this.$message.warning(`题目数量需为 ${this.minQuestionCount}-${this.maxQuestionCount} 的整数`);
          return;
        }

        // 检测提示语是否为空
        if (!this.promptText || this.promptText.trim() === '') {
          this.$message.warning('提示语不能为空');
          return;
        }

        // 如果已有题目，弹出确认提示
        if (this.questions && this.questions.length > 0) {
          try {
            await this.$confirm('将覆盖当前题目，是否继续？', '提示', {
              confirmButtonText: '确定',
              cancelButtonText: '取消',
              type: 'warning'
            });
          } catch {
            return;
          }
        }

        const labels = this.chapter.label;
        const labelsIds = this.chapter.id;

        try {
          this.setData({ loading: true });

          let sp_course_knowlege = await G.get('/api/model/sp_course_knowlege', { sp_course_id: JSON.parse(sessionStorage.getItem('course')).id });
          let doc_ids_list = sp_course_knowlege.map(item => item.doclist);
          let doc_ids = doc_ids_list.join(',');

          // 🚀 使用异步出题API：第一步 - 提交异步任务
          const submitResponse = await G.post('{PYTHONURL}/v1/createTopicAsync', {
            type: this.getData('selectedType'),
            topicNum: this.getData('questionCount'),
            spCourseId: this.courseId,
            spChapterId: this.chapter.id,
            level: this.getData('selectedDifficulty'),
            scenario: this.getData('selectedScenario'),
            knowledgePoints: this.chapter.label,
            treeNode: labels,
            doc_ids: doc_ids,
            treeNodeIds: labelsIds,
            promptText: this.promptText,
            spCourseName: sessionStorage.getItem('courseName'),
            user: JSON.parse(sessionStorage.getItem('user')).userId,
          }, null, { loading: false });

          console.log('异步出题API响应:', submitResponse);

          // 直接使用submitResponse作为响应体
          const responseBody = submitResponse;

          // 验证响应格式
          if (!responseBody || typeof responseBody !== 'object' || !responseBody.code) {
            console.error('响应格式异常:', responseBody);
            throw new Error('响应格式异常');
          }

          // 确保code是数字类型进行比较
          const responseCode = Number(responseBody.code);

          if (responseCode !== 200) {
            console.error('API返回错误码:', responseCode, '消息:', responseBody.message);
            throw new Error(responseBody.message || '提交异步出题任务失败');
          }

          const { task_id } = responseBody.data;
          if (!task_id) {
            throw new Error('未获取到任务ID');
          }

          console.log(`异步出题任务已提交，task_id: ${task_id}`);

          // 🚀 使用异步出题API：第二步 - 轮询任务状态
          const pollResult = await this.pollTopicStatus(task_id);

          if (pollResult.status !== 'completed' || !pollResult.result) {
            throw new Error(pollResult.error || '出题任务失败');
          }

          let responseData = pollResult.result.data;

          if (Array.isArray(responseData)) {
            if (responseData[0] === "```json") {
              try {
                const jsonString = responseData.join('');
                const cleanedString = jsonString.replace(/```json|```/g, '');
                responseData = JSON.parse(cleanedString);
              } catch (e) {
                console.error('JSON解析失败:', e);
                throw new Error('响应数据格式错误');
              }
            }
          } else if (typeof responseData === 'string') {
            try {
              const cleanedString = responseData.replace(/```json|```/g, '');
              responseData = JSON.parse(cleanedString);
            } catch (e) {
              console.error('JSON解析失败:', e);
              throw new Error('响应数据格式错误');
            }
          } else {
            console.error('未知的响应数据格式:', responseData);
            throw new Error('未知的响应数据格式');
          }

          if (Array.isArray(responseData)) {
            responseData = responseData.map(question => {
              if (question.type === 6 || question.type === '6') {
                if (!question.answer_code || !question.answer_language) {
                  console.warn('编程题数据不完整，使用默认值:', question);
                  const defaultLanguage = this.selectedType === 6 ? 'CSS' : 'Python';
                  const defaultCode = question.answer || '// 请在此处编写代码';

                  const formattedAnswer = {
                    code: defaultCode,
                    language: defaultLanguage,
                    explanation: question.answer_explanation || '请根据题目要求编写代码'
                  };

                  return {
                    question: question.question,
                    answer: defaultCode,
                    options_lev: defaultLanguage,
                    answer_comment: JSON.stringify(formattedAnswer),
                    analysis: question.analysis || '请根据题目要求完成编程任务',
                    type: 6,
                    sp_course_id: this.courseId,
                    sp_chapter_id: this.chapter.id,
                    knowledge_points: this.chapter.label,
                    lev: this.selectedDifficulty.toString()
                  };
                }

                const formattedAnswer = {
                  code: question.answer_code || '',
                  language: question.answer_language || '',
                  explanation: question.answer_explanation || ''
                };

                return {
                  question: question.question,
                  answer: formattedAnswer.code,
                  options_lev: question.answer_language || 'Python',
                  answer_comment: JSON.stringify(formattedAnswer),
                  analysis: question.analysis || '请根据题目要求完成编程任务',
                  type: 6,
                  sp_course_id: this.courseId,
                  sp_chapter_id: this.chapter.id,
                  knowledge_points: this.chapter.label,
                  lev: this.selectedDifficulty.toString()
                };
              }

              let correctOptions = [];

              let optionsToProcess = [];
              console.log('question:', question);

              if (question.optionArr === undefined || question.optionArr === null) {
                console.log('如果是undefined或null，设置为空数组');

                optionsToProcess = [];
              } else if (typeof question.optionArr === 'string') {
                console.log('如果是字符串，尝试转换格式');

                try {
                  console.log('尝试解析为JSON数组');

                  optionsToProcess = JSON.parse(question.optionArr);
                  console.log('确保解析结果是数组', optionsToProcess);

                  if (!Array.isArray(optionsToProcess)) {
                    optionsToProcess = [];
                  }
                } catch (e) {
                  console.log('解析失败，设置为空数组:', question.optionArr);
                  optionsToProcess = [];
                }
              } else if (Array.isArray(question.optionArr)) {
                console.log('如果已经是数组，直接使用');

                optionsToProcess = question.optionArr;
              } else {
                console.log('其他情况，设置为空数组');

                console.warn('optionArr类型不支持:', typeof question.optionArr);
                optionsToProcess = [];
              }

              optionsToProcess.forEach((option, index) => {
                const letter = String.fromCharCode(65 + index);
                if (this.editForm.answer.split(';').includes(letter)) {
                  correctOptions.push(option);
                }
              });
              console.log('correctOptions1:', correctOptions);

              question.optionArr = optionsToProcess;

              let optionsLevString = '';
              let answerComment = '';

              if (this.selectedType === 4) {
                optionsLevString = '';
                answerComment = question.answer_comment || '';
              } else {
                let optionsData = question.options_lev || question.optionArr || [];

                if (Array.isArray(optionsData)) {
                  optionsLevString = JSON.stringify(optionsData);
                } else if (typeof optionsData === 'string') {
                  try {
                    JSON.parse(optionsData);
                    optionsLevString = optionsData;
                  } catch (e) {
                    optionsLevString = JSON.stringify([optionsData]);
                  }
                } else {
                  optionsLevString = JSON.stringify([]);
                }

                let correctOptions = [];
                if (question.optionArr) {
                  question.optionArr.forEach((option, index) => {
                    const letter = String.fromCharCode(65 + index);
                    if (question.answer && question.answer.split(';').includes(letter)) {
                      correctOptions.push(option);
                    }
                  });
                }
                answerComment = correctOptions.join('; ');
              }
              let questionData = {
                question: question.question,
                options_lev: optionsLevString,
                answer: question.answer,
                answer_comment: answerComment,
                analysis: question.analysis,
                type: this.selectedType,
                sp_course_id: this.courseId,
                sp_chapter_id: this.chapter.id,
                knowledge_points: this.chapter.label,
                lev: this.selectedDifficulty.toString()
              };
              console.log('questionData:', questionData);


              return questionData;
            });
          }

          this.setData({ questions: responseData });
        } catch (error) {
          console.error('生成题目失败:', error);
          this.$message.error('生成题目失败，请稍后重试');
        } finally {
          this.setData({ loading: false });
        }
      },

      getQuestionType(type) {
        const types = {
          "1": "单项选择题",
          "2": "判断题",
          "3": "多项选择题",
          "4": "填空题",
          "5": "简答题",
          "6": "编程题"
        };
        return types[type] || "单项选择题";
      },

      getQuestionTypeInt(type) {
        const types = {
          "单项选择题": "1",
          "判断题": "2",
          "多项选择题": "3",
          "填空题": "4",
          "简答题": "5",
          "编程题": "6"
        };
        return types[type] || type;
      },

      getQuestionLevel(lev) {
        const levels = {
          "1": "简单",
          "2": "中等",
          "3": "困难"
        };
        return levels[lev] || "1";
      },

      getQuestionLevelValue(levelText) {
        const levelMap = {
          "简单": 1,
          "中等": 2,
          "困难": 3
        };
        return levelMap[levelText] || 1;
      },

      saveDraft() {
        this.triggerEvent('saveDraft', this.getData('questions'));
      },

      getUnitId() {
        let ajaxHeader = G.Storage.get('ajaxHeader') || []
        ajaxHeader = ajaxHeader.filter(header => header.key == "unitId")
        return ajaxHeader[0].value
      },

      async confirmPublish() {
        if (!this.getData('questions') || this.getData('questions').length === 0) {
          this.$message({
            message: '请先生成题目',
            type: 'warning'
          });
          return;
        }

        const questions = this.getData('questions');
        // console.log('this.chapter.id:', this.chapter.id);
        // console.log('this.courseId:', this.courseId);
        // console.log('questions:', questions);

        const promises = questions.map(question => {
          // 只保存表结构中存在的字段
          const topicData = {
            question: escapeSQLString(question.question),
            options_lev: escapeSQLString(this.normalizeOptionsLev(question)),
            answer: escapeSQLString(question.answer),
            answer_comment: escapeSQLString(question.answer_comment || ''),
            analysis: escapeSQLString(question.analysis || ''),
            type: question.type,
            sp_course_id: this.courseId,
            sp_chapter_id: this.chapter.id,
            knowledge_points: escapeSQLString(this.chapter.label),
            lev: question.lev || this.selectedDifficulty.toString(),
            unitId: JSON.parse(sessionStorage.getItem('course'))?.unitId
          };

          return G.post('/api/model/sp_topic', topicData);
        });

        await Promise.all(promises);
        this.$message({
          message: '发布成功',
          type: 'success'
        });
        this.handleClose();
        this.triggerEvent('publishSuccess');
      },

      /**
       * 规范化并序列化选项，确保后端存储为 JSON 数组字符串
       * 规则：
       * - 编程题(type=6)：返回空字符串（语言存储在 options_lev 已在其它流程处理）
       * - 判断题(type=2)：固定为 ["正确","错误"]
       * - 单选/多选：确保为形如 ["A、xxx","B、yyy", ...] 的 JSON 字符串
       * - 其它/空：返回 "[]"
       */
      normalizeOptionsLev(question) {
        const typeValue = typeof question.type === 'number' ? question.type : parseInt(question.type, 10);
        if (typeValue === 6) {
          // 编程题：这里 options_lev 用于语言，在生成/编辑流程里已按字符串处理
          return typeof question.options_lev === 'string' ? question.options_lev : (question.options_lev || '');
        }
        if (typeValue === 2) {
          return JSON.stringify(["正确", "错误"]);
        }

        let options = [];
        // 常见来源：已是 JSON 字符串 / 数组 / optionArr
        if (Array.isArray(question.options_lev)) {
          options = question.options_lev;
        } else if (typeof question.options_lev === 'string' && question.options_lev.trim()) {
          try {
            const parsed = JSON.parse(question.options_lev);
            if (Array.isArray(parsed)) options = parsed;
          } catch (e) {
            // 非 JSON 字符串，尝试用分号或逗号拆分
            options = question.options_lev.split(/[;,]\s*/).filter(Boolean);
          }
        } else if (Array.isArray(question.optionArr)) {
          options = question.optionArr;
        }

        // 统一转成 ["A、xxx","B、yyy", ...]
        if (options.length > 0) {
          const normalized = options.map((opt, idx) => {
            const letter = String.fromCharCode(65 + idx);
            const text = typeof opt === 'string' ? opt : (opt?.text || '');
            // 若已经包含前缀如 "A、" 则避免重复
            if (text.startsWith(`${letter}、`) || text.startsWith(`${letter}.`) || text.startsWith(`${letter} `)) {
              return text.replace(/^([A-Z])[、\.\s]/, `${letter}、`);
            }
            return `${letter}、${text}`;
          });
          return JSON.stringify(normalized);
        }

        return JSON.stringify([]);
      },

      getQuestionTypeValue(typeText) {
        const typeMap = {
          "单项选择题": 1,
          "判断题": 2,
          "多项选择题": 3,
          "填空题": 4,
          "简答题": 5,
          "编程题": 6,
        };
        return typeMap[typeText] || 1;
      },

      getQuestionTypeText(typeValue) {
        const typeMap = {
          '1': '单项选择题',
          '2': '判断题',
          '3': '多项选择题',
          '4': '填空题',
          '5': '简答题',
          '6': '编程题'
        };
        return typeMap[typeValue] || '单项选择题';
      },

      getDifficultyText(difficultyValue) {
        const difficultyMap = {
          '1': '简单',
          '2': '中等',
          '3': '困难'
        };
        return difficultyMap[difficultyValue] || '简单';
      },

      // 解析选项数据的通用方法
      parseOptionsData(question) {
        let optionsData = [];
        if (question.options_lev) {
          try {
            if (typeof question.options_lev === 'string') {
              optionsData = JSON.parse(question.options_lev);
            } else if (Array.isArray(question.options_lev)) {
              optionsData = question.options_lev;
            }
          } catch (e) {
            console.warn('解析 options_lev 失败，使用 optionArr:', e);
            optionsData = question.optionArr || [];
          }
        } else {
          optionsData = question.optionArr || [];
        }

        // 提取选项内容（去掉字母前缀）
        return optionsData.map(option => {
          if (!option) return '';
          const match = option.match(/^[A-Z][、.]\s*(.+)$/);
          return match ? match[1].trim() : option.trim();
        });
      },

      // 根据题目类型解析题目数据
      parseQuestionByType(question, questionType) {
        switch (questionType) {
          case '单项选择题':
            return this.parseSingleChoiceQuestion(question);
          case '判断题':
            return this.parseTrueFalseQuestion(question);
          case '多项选择题':
            return this.parseMultipleChoiceQuestion(question);
          case '填空题':
            return this.parseFillBlankQuestion(question);
          case '简答题':
            return this.parseShortAnswerQuestion(question);
          case '编程题':
            return this.parseProgrammingQuestion(question);
          default:
            return this.parseSingleChoiceQuestion(question);
        }
      },

      // 解析单选题
      parseSingleChoiceQuestion(question) {
        const options = this.parseOptionsData(question);
        let answer = question.answer;

        // 处理答案格式
        if (answer && typeof answer === 'string') {
          // 如果是 "A、内容" 格式，提取字母
          const match = answer.match(/^([A-Z])[、.]/);
          if (match) {
            answer = match[1];
          }
        }

        return { options, answer };
      },

      // 解析判断题
      parseTrueFalseQuestion(question) {
        const options = ['正确', '错误'];
        let answer = question.answer;

        // 处理答案格式
        if (answer && typeof answer === 'string') {
          if (answer.includes('正确') || answer.includes('对') || answer.includes('是')) {
            answer = '正确';
          } else if (answer.includes('错误') || answer.includes('错') || answer.includes('否')) {
            answer = '错误';
          }
        }

        return { options, answer };
      },

      // 解析多选题
      parseMultipleChoiceQuestion(question) {
        const options = this.parseOptionsData(question);
        let answer = question.answer;

        // 处理答案格式
        if (answer && typeof answer === 'string') {
          // 如果是多个答案，按分号分割
          if (answer.includes(';')) {
            answer = answer.split(';').map(ans => {
              const match = ans.match(/^([A-Z])[、.]/);
              return match ? match[1] : ans.trim();
            });
          } else {
            // 单个答案
            const match = answer.match(/^([A-Z])[、.]/);
            answer = match ? [match[1]] : [answer.trim()];
          }
        } else if (Array.isArray(answer)) {
          answer = answer.map(ans => {
            const match = ans.match(/^([A-Z])[、.]/);
            return match ? match[1] : ans.trim();
          });
        }

        return { options, answer };
      },

      // 解析填空题
      parseFillBlankQuestion(question) {
        const options = [];
        let answer = question.answer;

        // 处理答案格式
        if (answer && typeof answer === 'string') {
          if (answer.includes(';')) {
            answer = answer.split(';');
          } else {
            answer = [answer];
          }
        } else if (!Array.isArray(answer)) {
          answer = [answer || ''];
        }

        return { options, answer };
      },

      // 解析简答题
      parseShortAnswerQuestion(question) {
        const options = [];
        const answer = question.answer || '';

        return { options, answer };
      },

      // 解析编程题
      parseProgrammingQuestion(question) {
        const options = [];
        let answer = question.answer_comment;

        // 尝试解析answer_comment对象
        if (typeof question.answer_comment === 'string') {
          try {
            answer = JSON.parse(question.answer_comment);
          } catch (e) {
            // 如果解析失败，创建默认的answer对象
            answer = {
              code: question.answer || '',
              language: question.options_lev || 'Python',
              explanation: ''
            };
          }
        }

        // 确保answerValue是对象格式
        if (typeof answer !== 'object' || answer === null) {
          answer = {
            code: question.answer || '',
            language: question.options_lev || 'Python',
            explanation: ''
          };
        }

        return { options, answer };
      },

      // 格式化题目数据用于保存
      formatQuestionForSave(editForm) {
        const baseData = {
          question: editForm.question,
          analysis: editForm.analysis,
          sp_course_id: this.courseId,
          sp_chapter_id: this.chapter.id,
          knowledge_points: this.chapter.label,
          lev: this.getDifficultyValue(editForm.lev)
        };

        switch (editForm.type) {
          case '单项选择题':
            return this.formatSingleChoiceForSave(editForm, baseData);
          case '判断题':
            return this.formatTrueFalseForSave(editForm, baseData);
          case '多项选择题':
            return this.formatMultipleChoiceForSave(editForm, baseData);
          case '填空题':
            return this.formatFillBlankForSave(editForm, baseData);
          case '简答题':
            return this.formatShortAnswerForSave(editForm, baseData);
          case '编程题':
            return this.formatProgrammingForSave(editForm, baseData);
          default:
            return this.formatSingleChoiceForSave(editForm, baseData);
        }
      },

      getDifficultyValue(difficultyText) {
        const difficultyMap = {
          '简单': '1',
          '中等': '2',
          '困难': '3'
        };
        return difficultyMap[difficultyText] || '1';
      },

      // 格式化单选题用于保存
      formatSingleChoiceForSave(editForm, baseData) {
        const optionsLevString = this.formatOptionsForSave(editForm.optionsLev);
        const correctOptions = this.getCorrectOptions(editForm.optionsLev, [editForm.answer]);

        return {
          ...baseData,
          options_lev: optionsLevString,
          answer: editForm.answer,
          answer_comment: correctOptions.join('; '),
          type: 1
        };
      },

      // 格式化判断题用于保存
      formatTrueFalseForSave(editForm, baseData) {
        return {
          ...baseData,
          options_lev: JSON.stringify(['正确', '错误']),
          answer: editForm.answer,
          answer_comment: editForm.answer,
          type: 2
        };
      },

      // 格式化多选题用于保存
      formatMultipleChoiceForSave(editForm, baseData) {
        const optionsLevString = this.formatOptionsForSave(editForm.optionsLev);
        const answers = Array.isArray(editForm.answer) ? editForm.answer : [editForm.answer];
        const correctOptions = this.getCorrectOptions(editForm.optionsLev, answers);

        return {
          ...baseData,
          options_lev: optionsLevString,
          answer: answers.join(';'),
          answer_comment: correctOptions.join('; '),
          type: 3
        };
      },

      // 格式化填空题用于保存
      formatFillBlankForSave(editForm, baseData) {
        const answers = Array.isArray(editForm.answer) ? editForm.answer : [editForm.answer];

        return {
          ...baseData,
          options_lev: JSON.stringify([]),
          answer: answers.join(';'),
          answer_comment: answers.join('; '),
          type: 4
        };
      },

      // 格式化简答题用于保存
      formatShortAnswerForSave(editForm, baseData) {
        return {
          ...baseData,
          options_lev: JSON.stringify([]),
          answer: editForm.answer,
          answer_comment: editForm.answer,
          type: 5
        };
      },

      // 格式化编程题用于保存
      formatProgrammingForSave(editForm, baseData) {
        const scoringPoints = this.generateProgrammingScoringPoints(
          editForm.answer.code,
          editForm.answer.language
        );

        return {
          ...baseData,
          options_lev: editForm.answer.language || 'Python',
          answer: editForm.answer.code || '',
          answer_comment: JSON.stringify(editForm.answer),
          analysis: scoringPoints,
          type: 6
        };
      },

      // 格式化选项用于保存
      formatOptionsForSave(options) {
        if (!options || options.length === 0) {
          return JSON.stringify([]);
        }

        const formattedOptions = options.map((option, index) => {
          const letter = String.fromCharCode(65 + index);
          return `${letter}、${option}`;
        });

        return JSON.stringify(formattedOptions);
      },

      // 获取正确答案选项
      getCorrectOptions(options, answers) {
        const correctOptions = [];
        options.forEach((option, index) => {
          const letter = String.fromCharCode(65 + index);
          if (answers.includes(letter)) {
            correctOptions.push(option);
          }
        });
        return correctOptions;
      },

      formatOptionsForBackend(options) {
        const type = typeof options.type === 'number' ? options.type.toString() : options.type;
        // console.log('type', type);

        if (type === '6' || type === '编程题') {
          return ''; // 编程题不需要选项
        }

        if (type === '单项选择题' || type === '多项选择题') {
          if (!options.optionArr || options.optionArr.length === 0) return '';
          const result = '[' + options.optionArr.map(opt => {
            return opt.text;
          }).join(',') + ']';
          return result.replace(/\\/g, '');
        } else {
          const result = '[' + options.optionArr.map(opt => '"' + opt.text + '"').join(',') + ']';
          return result.replace(/\\/g, '');
        }
      },

      formatAnswerForBackend(question) {
        if (!question.optionArr || question.optionArr.length === 0) {
          return question.answer;
        }

        const type = typeof question.type === 'number' ? question.type.toString() : question.type;

        if (type === '6' || type === '编程题') {
          return question.answer; // 编程题直接返回答案
        }

        if (type === '4' || type === '填空题') {
          return Array.isArray(question.answer)
            ? question.answer.join(';')
            : question.answer;
        }

        const correctOptions = Array.isArray(question.answer)
          ? question.answer.map(ans => ans.split('.')[0]).join(';')
          : question.answer.split('.')[0];

        return correctOptions || question.answer;
      },

      generateDefaultPrompt() {
        var selectedTypeLabel = this.questionTypes.find((type) => type.value === this.selectedType)?.label || '未选择';
        const selectedDifficultyLabel = this.difficultyLevels.find((level) => level.value === this.selectedDifficulty)?.label || '未选择';
        const chapterLabel = this.chapter?.label || '请选择章节';

        selectedTypeLabel = this.selectedScenario === 1
          ? selectedTypeLabel + "(请结合情景)"
          : selectedTypeLabel;
        // console.log('this.chapter', this.chapter);
        // console.log('this.Nodesdata', this.Nodesdata);
        var lista = this.Nodesdata.halfCheckedNodes.map(node => node.label);
        const labels = this.chapter.label;

        var resText = ''
        const scenarioLabel = this.selectedScenario === 1 ? '需要结合场景案例' : '不结合场景案例';

        resText = `你是一个资深的《${this.courseName}》课程专家，请按照以下要求帮我出题：

一、题目要求：
1. 题型：${selectedTypeLabel}
2. 知识点归属：${lista}，具体知识点：${labels}
3. 难易度：${selectedDifficultyLabel}
4. 场景要求：${scenarioLabel}
5. 题目数量：${this.questionCount}道

二、输出要求：
1. 输出内容必须包括：题目、参考答案、解析
2. 题目数量必须严格等于${this.questionCount}道
3. 以JSON格式输出
4. 题目内容必须与考察知识点紧密相关
5. 题目难度必须符合${selectedDifficultyLabel}的要求`;

        if (this.selectedType == '1') { // 单选题
          resText += `
6. 输出格式示例：
[
  {
    "question": "题干信息",
    "optionArr": ["A、选项A内容", "B、选项B内容", "C、选项C内容", "D、选项D内容"],
    "answer": "A",
    "answer_comment": "选项A内容",
    "analysis": "解析内容",
    "type": "1"
  }
]
7. 每个题目必须有且仅有4个选项
8. 答案必须是选项字母（如A、B等）加上正确选项`;
        } else if (this.selectedType == '2') { // 判断题
          resText += `
6. 输出格式示例：
[
  {
    "question": "题干信息",
    "optionArr": ["正确", "错误"],
    "answer": "正确/错误",
    "analysis": "解析内容",
    "type": "2"
  }
]
7. 答案必须是"正确"或"错误"`;
        } else if (this.selectedType == '3') { // 多选题
          resText += `
6. 其他要求：
1. 请为我生成 ${this.questionCount} 道多项选择题
2. 每道题需包含至少 4 个选项，且正确答案数量大于 1 项
3. 输出内容请采用 JSON 格式，包含题目、参考答案、解析和题型标识（固定为 "3" 代表多选题）
4. 格式示例如下：
[
{
"question": "题干信息",
"optionArr": ["A、选项 1", "B、选项 2", "C、选项 3", "D、选项 4"],
"answer": "A;B",
"answer_comment": "选项 1;选项 2",
"analysis": "解析内容",
"type": "3"
}
]`;
        } else if (this.selectedType == '4') { // 填空题
          resText += `
6. 输出格式示例（answer如果有多个，用英文的分号隔开）：
[
  {
    "question": "题干信息",
    "answer": ["正确答案"],
    "answer_comment": "顺序/乱序",
    "analysis": "解析内容",
    "type": "4"
  }
]
7. 填空的位置用_______代替`;
        } else if (this.selectedType == '6') { // 编程题
          resText += `
6. 输出格式示例：
[
  {
    "question": "请使用CSS为HTML中的h1标题设置红色字体颜色和居中对齐",
    "answer_code": "<style>\\n  h1 {\\n    color: red;\\n    text-align: center;\\n  }\\n</style>",
    "answer_language": "CSS",
    "answer_explanation": "通过color属性设置字体颜色为红色，通过text-align属性设置文本居中对齐",
    "analysis": "编程题判题得分点：\\n\\n1. 代码正确性（40分）：\\n   - 正确使用CSS选择器h1\\n   - color属性设置为red\\n   - text-align属性设置为center\\n\\n2. 代码规范性（20分）：\\n   - CSS语法格式正确\\n   - 属性值使用标准写法\\n\\n3. 实现效果（20分）：\\n   - 标题文字显示为红色\\n   - 标题居中对齐\\n\\n4. 代码结构（10分）：\\n   - 代码结构清晰\\n   - 缩进格式正确\\n\\n5. 兼容性考虑（10分）：\\n   - 使用标准CSS属性\\n   - 兼容主流浏览器",
    "type": "6"
  }
]
7. 编程题必须包含以下字段：
   - question: 题目描述
   - answer_code: 代码实现（必须提供完整的代码）
   - answer_language: 编程语言（必须明确指定：Python、JavaScript、Java、C++、HTML、CSS等）
   - answer_explanation: 代码说明（解释代码的作用和实现思路）
   - analysis: 编程题判题得分点（根据具体题目内容制定相应的评分标准，包含具体的得分要求和评分细则）
8. 请确保代码简洁明了，包含必要的注释
9. 根据题目难度选择合适的编程语言和实现方式
10. 所有字段都不能为空，特别是answer_code和answer_language字段
11. analysis字段必须根据题目具体要求制定个性化的得分点，不能使用统一的评分标准`;
        } else { // 其他题型
          resText += `
6. 输出格式示例：
[
  {
    "question": "题干信息",
    "answer": "参考答案",
    "analysis": "解析内容",
    "type": "${this.selectedType}"
  }
]`;
        }

        return resText;
      },

      parseAndUpdateSettings(text) {
        console.log('[TopicDialog] parseAndUpdateSettings text:', text);
        // 从提示词中解析题目数量（保持与老版本兼容）
        const countMatch = text.match(/题目数量[:：]?\s*(\d+)\s*道/);
        if (countMatch && countMatch[1]) {
          const parsedCount = parseInt(countMatch[1], 10);
          if (!Number.isNaN(parsedCount)) {
            console.log('[TopicDialog] parseAndUpdateSettings -> set questionCount from text:', parsedCount);
            this.questionCount = parsedCount;
          }
        }

        const typeMatch = text.match(/类型是(.*?)，/);
        if (typeMatch && typeMatch[1]) {
          const matchedType = this.questionTypes.find(type => type.label === typeMatch[1]);
          if (matchedType) {
            this.selectedType = matchedType.value;
          }
        }

        const difficultyMatch = text.match(/难度是(.*?)。/);
        if (difficultyMatch && difficultyMatch[1]) {
          const matchedDifficulty = this.difficultyLevels.find(level => level.label === difficultyMatch[1]);
          if (matchedDifficulty) {
            this.selectedDifficulty = matchedDifficulty.value;
          }
        }

        if (text.includes("需要结合场景案例")) {
          this.selectedScenario = 1;
        } else if (text.includes("不结合场景案例")) {
          this.selectedScenario = 0;
        }

        const knowledgeMatch = text.match(/5\.请输入知识点:\s*(.*?)$/m);
        if (knowledgeMatch && knowledgeMatch[1]) {
          this.knowledgePoints = knowledgeMatch[1].trim();
        }
      },

      handleTextChange(newValue) {
        this.promptText = newValue;
        this.parseAndUpdateSettings(newValue);
      },

      handleSettingChange() {
        console.log('[TopicDialog] handleSettingChange, current questionCount:', this.questionCount);
        this.$nextTick(() => {
          console.log('[TopicDialog] generateDefaultPrompt before, questionCount:', this.questionCount);
          this.promptText = this.generateDefaultPrompt();
          console.log('[TopicDialog] generateDefaultPrompt after, promptText:', this.promptText);
        });
      },

      handleTypeClick(value) {
        this.selectedType = value;
        this.handleSettingChange();
      },

      handleDifficultyClick(value) {
        this.selectedDifficulty = value;
        this.handleSettingChange();
      },

      handleScenarioClick(value) {
        this.selectedScenario = value;
        this.handleSettingChange();
      },

      normalizeQuestionCount(value) {
        const min = this.minQuestionCount || 1;
        const max = this.maxQuestionCount || 10;
        let parsed = Number(value);
        if (!Number.isFinite(parsed)) {
          parsed = min;
        }
        parsed = Math.floor(parsed);
        if (parsed < min) parsed = min;
        if (parsed > max) parsed = max;
        return parsed;
      },

      handleCountChange(value) {
        console.log('[TopicDialog] handleCountChange value:', value);
        this.questionCount = value;
        this.handleSettingChange();
      },

      handleDialogOpen() {
        this.$nextTick(() => {
          this.setData({
            selectedType: 1,
            questionCount: this.minQuestionCount,
            selectedDifficulty: 1,
            selectedScenario: 0,
            knowledgePoints: "",
            questions: []
          });

          this.promptText = this.generateDefaultPrompt();

          // 计算文本域高度
          this.calculateTextareaHeight();
        });
      },

      parseOptions(optionsData) {
        if (!optionsData) return [];

        try {
          // 如果是字符串，尝试解析为JSON
          if (typeof optionsData === 'string') {
            return JSON.parse(optionsData);
          }
          // 如果已经是数组，直接返回
          if (Array.isArray(optionsData)) {
            return optionsData;
          }
          // 其他情况返回空数组
          return [];
        } catch (e) {
          console.error('解析选项数据失败:', e);
          return [];
        }
      },

      isCorrectAnswer(option, correctAnswer, type) {
        const optionKey = option.split('、')[0].trim();
        if (type == 3 || type === '3') {
          if (!correctAnswer) return false;
          if (Array.isArray(correctAnswer)) {
            return correctAnswer.includes(optionKey);
          }
          return correctAnswer.split(/[;,，]/).map(s => s.trim()).includes(optionKey);
        }
        if (!correctAnswer) return false;
        return option.indexOf('、') > -1 ? option.startsWith(correctAnswer + '、') : option === correctAnswer;
      },

      calculateTextareaHeight() {
        // 获取弹窗元素
        const dialog = document.querySelector('.components_TopicDialog_TopicDialog .el-dialog');
        if (!dialog) {
          console.warn('未找到弹窗元素');
          return;
        }

        // 获取弹窗的实际高度
        const dialogHeight = dialog.offsetHeight;
        // console.log('弹窗高度:', dialogHeight);

        // 根据弹窗高度计算文本域高度
        // 如果弹窗高度约为720px，文本域高度约为180px
        // 使用比例计算：180/720 = 0.25
        const textareaHeightRatio = 0.25;
        const calculatedHeight = Math.max(120, Math.min(300, dialogHeight * textareaHeightRatio));

        // console.log('计算得出的文本域高度:', calculatedHeight);

        // 获取文本域元素并设置高度
        const textarea = document.querySelector('.components_TopicDialog_TopicDialog .el-textarea__inner');
        if (textarea) {
          textarea.style.height = calculatedHeight + 'px';
          textarea.style.minHeight = calculatedHeight + 'px';
          // console.log('已设置文本域高度为:', calculatedHeight + 'px');
        } else {
          console.warn('未找到文本域元素');
        }
      },
    },
    created() {
      // 初始化提示语
    },
    mounted() {
      // 监听弹窗显示状态变化，动态计算文本域高度
      this.$watch('visible', (newVal) => {
        if (newVal) {
          this.$nextTick(() => {
            this.calculateTextareaHeight();
          });
        }
      });
    },
    watch: {
      selectedType: {
        handler() {
          this.handleSettingChange();
        },
        immediate: true
      },
      questionCount: {
        handler(newVal, oldVal) {
          console.log('[TopicDialog] watcher questionCount changed:', oldVal, '->', newVal);
          // 数量变化时，整体重新生成提示词
          this.handleSettingChange();
        },
        immediate: true
      },
      selectedDifficulty: {
        handler() {
          this.handleSettingChange();
        },
        immediate: true
      },
      selectedScenario: {
        handler() {
          this.handleSettingChange();
        },
        immediate: true
      },
      knowledgePoints: {
        handler() {
          this.handleSettingChange();
        },
        immediate: true
      },
      editDialogVisible: {
        handler(newVal) {
          if (newVal) {
            this.$nextTick(() => {
              if (this.$refs.editForm) {
                this.$refs.editForm.clearValidate();
              }
            });
          }
        }
      },
      chapter: {
        handler(newVal) {
          // console.log('TopicDialog received new chapter:', newVal);
          if (newVal && newVal.label) {
            this.$nextTick(() => {
              this.promptText = this.generateDefaultPrompt();
            });
          }
        },
        immediate: true,
        deep: true
      }
    }
  })
})(Y)
