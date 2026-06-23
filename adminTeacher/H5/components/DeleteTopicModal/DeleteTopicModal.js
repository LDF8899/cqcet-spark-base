(function (G) {
  window["components_DeleteTopicModal_DeleteTopicModal"]({
    "component": true,
    "usingComponents": {}
  }, {
    template: '#TEMPLATE_components_DeleteTopicModal_DeleteTopicModal',

    props: {
      visible: {
        type: Boolean,
        default: false
      },
      associations: {
        type: Object,
        default: function () {
          return {
            practices: [],
            totalGradeCount: 0,
            totalRecordCount: 0,
            totalPracticeTopicCount: 0,
            hasSelfStudyProgressWarning: false
          };
        }
      }
    },

    data: function () {
      return {
        loading: false,
        submitting: false,
        deleteOptions: {
          deleteGrades: true, // 删除学生答题记录（sp_practice_grade + sp_practice_record）
          deletePracticeTopics: true, // 删除作业-题目关联
          deletePractices: false, // 删除作业（默认不删除）
          deleteTopic: true // 删除题目（必须选中）
        }
      }
    },

    computed: {
      showModal: function () {
        return this.visible;
      },
      hasAssociations: function () {
        return this.associations.practices && this.associations.practices.length > 0;
      },
      summaryText: function () {
        const assoc = this.associations;
        return `该题目关联了 ${assoc.practices ? assoc.practices.length : 0} 个作业，共 ${assoc.totalGradeCount || 0} 条学生答题记录。`;
      }
    },

    watch: {
      visible: function (newVal) {
        if (!newVal) {
          this.resetData();
        }
      }
    },

    methods: {
      resetData: function () {
        this.loading = false;
        this.submitting = false;
        // 重置删除选项到默认值
        this.deleteOptions = {
          deleteGrades: true,
          deletePracticeTopics: true,
          deletePractices: false,
          deleteTopic: true
        };
      },

      handleCancel: function () {
        this.triggerEvent('cancel');
      },

      handleConfirm: async function () {
        if (this.submitting) return;

        // 验证至少选择了删除题目
        if (!this.deleteOptions.deleteTopic) {
          this.$message.warning('必须选择删除题目');
          return;
        }

        // 使用 Element UI MessageBox 显示确认对话框
        const h = this.$createElement;
        const messageContent = this.buildConfirmMessageVNode(h);

        this.$msgbox({
          title: '删除确认',
          message: messageContent,
          showCancelButton: true,
          confirmButtonText: '确认删除',
          cancelButtonText: '取消',
          type: 'warning',
          customClass: 'delete-confirm-msgbox',
          beforeClose: (action, instance, done) => {
            if (action === 'confirm') {
              console.log('user confirmed delete');
              instance.confirmButtonLoading = true;
              instance.confirmButtonText = '删除中...';
              // 执行删除操作
              this.performDelete().then(() => {
                done();
                setTimeout(() => {
                  instance.confirmButtonLoading = false;
                }, 300);
              }).catch(() => {
                done();
                setTimeout(() => {
                  instance.confirmButtonLoading = false;
                }, 300);
              });
            } else {
              console.log('user cancelled delete');
              done();
            }
          }
        }).then(action => {
          console.log('MessageBox action:', action);
        }).catch(() => {
          console.log('MessageBox cancelled');
        });
      },

      buildConfirmMessageVNode: function (h) {
        const options = this.deleteOptions;
        const items = [];

        // 添加删除操作列表
        const operations = [];
        if (options.deleteGrades) {
          operations.push(h('li', null, `删除 ${this.associations.totalGradeCount || 0} 条学生答题记录`));
        }
        if (options.deletePracticeTopics) {
          operations.push(h('li', null, `删除 ${this.associations.totalPracticeTopicCount || 0} 个作业-题目关联`));
        }
        if (options.deletePractices) {
          operations.push(h('li', null, `删除 ${this.associations.practices ? this.associations.practices.length : 0} 个作业`));
        }
        if (options.deleteTopic) {
          operations.push(h('li', null, '删除该题目'));
        }

        // 构建主要内容
        const mainContent = [
          h('div', { style: 'margin-bottom: 16px; font-weight: bold; color: #e6a23c; display: flex; align-items: center;' }, [
            h('i', { class: 'el-icon-warning', style: 'margin-right: 8px; color: #e6a23c;' }),
            '确定要执行以下删除操作吗？'
          ]),
          h('ul', { style: 'margin: 0 0 16px 0; padding-left: 20px; color: #606266;' }, operations),
          h('div', { style: 'color: #f56c6c; font-weight: bold;' }, '⚠️ 此操作不可恢复！')
        ];

        // 如果有自主练习进度警告，添加额外提醒
        if (this.associations.hasSelfStudyProgressWarning) {
          mainContent.push(
            h('div', {
              style: 'margin-top: 16px; padding: 12px; background: #fee; border: 1px solid #fcc; border-radius: 4px; color: #c33;'
            }, [
              h('div', { style: 'font-weight: bold; margin-bottom: 8px;' }, '🚨 自主练习进度警告：'),
              h('div', null, '该题目包含学生的已完成的自主练习数据。删除后学生需要重新完成相应闯关内容！')
            ])
          );
        }

        return h('div', null, mainContent);
      },

      performDelete: function () {
        console.log('performDelete called');
        this.submitting = true;

        return new Promise((resolve, reject) => {
          // 调用后端删除接口
          const deleteData = {
            topicId: this.associations.topicId,
            ...this.deleteOptions
          };

          console.log('deleteData:', deleteData);

          G.post('/api/topic/delete-with-relations', deleteData).then(response => {
            console.log('post response:', response);
            this.submitting = false;

            if (response.errorMsg) {
              this.$message.error('删除失败：' + response.errorMsg);
              reject(new Error(response.errorMsg));
              return;
            }

            // 成功提示
            this.$message.success('删除成功');
            this.triggerEvent('success');
            resolve();
          }).catch(error => {
            console.error('post error:', error);
            this.submitting = false;
            this.$message.error('删除失败：网络错误');
            reject(error);
          });
        });
      }
    }
  });
})(Y)
