(function (G) {
  var webMaster;
  window["components_Master_Master"]({
    name: 'Master',
    "component": true,
    "usingComponents": {
      "AiDialog": "/components/AiDialog/AiDialog"
    }
  }, {
    template: '#TEMPLATE_components_Master_Master',

    options: {
      multipleSlots: true
    },
    props: {
      title: {
        type: String,
        default: ''
      },
      activenum: {
        type: Number,
        default: 0
      }
    },
    data() {
      return {
        isEmbedded: false,
        hideMaster: false,
        hideAIFlag: false,
        pages: [
          {
            page: '/pages/chapter/list/index',
            img: 'images/zizhu.png',
            img1: 'images/zizhu1.png',
            text: '自主学习',
          },
          // {
          //   page: '/pages/index/index',
          //   img: 'images/ai1.png', // 选中
          //   img1: 'images/ai2.png', // 未选中
          //   text: '智慧伴学',
          // },
          {
            page: '/pages/netatlasWeb',
            img: 'images/kownlege2.png',
            img1: 'images/kownlege1.png',
            text: '能力画像',
          },
          {
            page: '/pages/indexWork/index',
            img: 'images/work2.png',
            img1: 'images/work1.png',
            text: '课程作业',
          },
          {
            page: '/pages/indexErrorWork/index',
            img: 'images/errorWork1.png',
            img1: 'images/errorWork.png',
            text: '错题集',
          },
          {
            page: '/pages/project/list',
            img: 'images/ai1.png',
            img1: 'images/ai2.png',
            text: '项目&实验',
          },
          {
            page: '/pages/StudyCareerBridge/quiz/index',
            img: 'images/ai1.png',
            img1: 'images/ai2.png',
            text: '课堂抢答',
          }

        ],
        showDropdown: false,
        courseName: JSON.parse(sessionStorage.getItem('course')).csname,
        userName: JSON.parse(sessionStorage.getItem('user')).stu.name,
        // AI对话框控制 - 默认关闭
        aiVisible: false, // 默认关闭AI弹窗
        aiInitialQuestion: '' // 不自动发送消息
      }
    },
    computed: {
      // 计算是否应该显示AI按钮和组件
      shouldShowAI() {
        // 如果URL参数指定隐藏AI，则不显示
        if (this.hideAIFlag) {
          return false;
        }
        
        // 如果是嵌入模式，不显示
        if (this.isEmbedded) {
          return false;
        }
        
        // 其他情况都显示AI按钮（但弹窗默认不显示）
        return true;
      }
    },
    methods: {
      computeEmbedFlags() {
        try {
          const isIframe = window.self !== window.top;
          const url = new URL(window.location.href);
          const qp = url.searchParams;
          const hash = url.hash || '';
          const hashQuery = (hash.split('?')[1] || '');
          const hashParams = new URLSearchParams(hashQuery);
          const getFlag = (k) => (qp.get(k) || hashParams.get(k) || '0') === '1';
          this.isEmbedded = isIframe || getFlag('embed');
          this.hideMaster = getFlag('hideMaster');
          this.hideAIFlag = getFlag('hideAI');
        } catch (e) {
          this.isEmbedded = true;
          this.hideMaster = true;
          this.hideAIFlag = true;
        }
      },
      
      // 初始化方法
      initComponent() {
        // 安全检查，确保方法存在
        if (this.testClick && typeof this.testClick.bind === 'function') {
          // 将this绑定到全局方法
          window.testClick = this.testClick.bind(this);
          window.vueInstance = this; // 将Vue实例暴露到全局
        } else {
          console.warn('testClick方法不存在或不可绑定');
        }
      },
      
      handleCommand(command) {
        if (command === 'switchCourse') {
          this.switchCourse();
        } else if (command === 'logout') {
          this.logout();
        }
      },
      switchCourse() {
        // Logic to switch course
        console.log('切换课程 clicked');
        G.$go('/pages/courseList/list');
      },
      changePage(index) {
        console.log('index',index);
        
        this.activenum = index;
        console.log('this.pages',this.pages);
        
        G.$go(this.pages[index].page);
      },
      logout() {
        let ajaxHeader = G.Storage.get('ajaxHeader') || [];
        this.$confirm('确定要退出登录吗？', '提示', {
          confirmButtonText: '确定',
          cancelButtonText: '取消',
          type: 'warning'
        }).then(() => {
          G.ajax('/logout', function (ret) {
            if (!ret.errorMsg) {
              G.Storage.set('ajaxHeader', ajaxHeader);
              sessionStorage.clear();
              G.Storage.remove('course');
              G.Storage.remove('user');
              G.Storage.remove('userInfo');
              G.$go('/pages/login/student');
            }
          })
        }).catch(() => {
          return;
        });
      },
      // 显示AI对话框
      showAI(question = '') {
        console.log('=== showAI方法被调用 ===');
        console.log('传入的question参数:', question);
        
        // 设置初始问题（如果有）
        this.aiInitialQuestion = question;
        this.aiVisible = true;
        
        console.log('设置后的aiVisible:', this.aiVisible);
        console.log('设置后的aiInitialQuestion:', this.aiInitialQuestion);
        
        // 强制更新视图
        this.$forceUpdate();
        
        // 直接调用AiDialog组件的showAI方法
        this.$nextTick(() => {
          console.log('$nextTick执行 - 检查$refs.aiDialog');
          
          if (this.$refs.aiDialog && this.$refs.aiDialog.showAI) {
            console.log('调用AiDialog组件的showAI方法');
            this.$refs.aiDialog.showAI();
          } else {
            console.error('无法找到AiDialog组件或showAI方法');
          }
        });
      },
      // 隐藏AI对话框
      hideAI() {
        this.aiVisible = false;
        this.aiInitialQuestion = '';
      },
      // 测试点击方法
      testClick() {
        console.log('testClick方法被调用');
        this.showAI('测试问题');
      },
    },
    mounted: function () {
      this.computeEmbedFlags();
      if (this.isEmbedded || this.hideMaster) {
        // 不注入全局 Master；同时隐藏浮动AI按钮
        const floatBtn = document.querySelector('.float-ai-btn');
        if (floatBtn) floatBtn.style.display = 'none';
        return;
      }
      // 调用初始化方法
      this.initComponent();
      
      G.body.appendChild(G.creatElement('div', {
        id: 'webMaster',
        className: 'Web',
        innerHTML: '<master :name="name" :title="title" :show-top="showTop" :web-master="webMaster"></master>'
      }));
    }
  })
})(Y)
