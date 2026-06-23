// 防抖函数
function debounce(func, wait) {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      func.apply(this, args);
    }, wait);
  };
}

(function (G) {
  const ALLOWED_INTERVIEW_TEACHER_IDS = ['1907634849028640768', '1907634849028640768', '137804807044993024'];
  var webMaster;
  window["components_Master_Master"]({
    "component": true,
    "usingComponents": {
      "drawer": "/components/Drawer/Drawer",
      "AiEditor": "/components/AiEditor/AiEditor",
      "PrivateMessageDialog": "/components/PrivateMessageDialog/PrivateMessageDialog"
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
      showTop: {
        type: Boolean,
        default: true
      },
      webMaster: {
        type: Boolean,
        default: false
      },
      name: {
        type: String,
        default: ''
      },
      activePath: {
        type: String,
        default: '',
        observer: function (newVal) {
          // 当activePath变化时自动更新菜单
          if (newVal) {
            this.updateActiveMenu(newVal);
          }
        }
      }


    },
    data: function () {
      return {
        tree: [],
        courseName: sessionStorage.getItem('courseName'),
        TeacherName: '',
        historyStack: [], // 存储普通页面访问路径历史
        currentIndex: -1, // 当前路径在历史栈中的位置
        specialWindowHistoryStack: [], // 存储特殊窗口访问历史
        specialWindowHistoryIndex: -1, // 当前特殊窗口历史索引
        show: G.Storage.get('menushow') == undefined ? true : G.Storage.get('menushow'), // 默认显示侧边栏
        userShow: false,
        userInfo: {},
        drawerStyle: 'left:0px;top:62px;right:auto;width:240px;border-right: 1px solid #e6e6e6;', // 固定样式
        userDrawerStyle: 'left:auto;right:8px;top:56px;bottom:auto;min-width:120px;', // 固定样式
        groupId: '',
        checkedId: '',
        timer: 0,
        activeItem: null, // 当前选中的菜单项
        isExternalLink: false, // 是否是外部链接
        currentUrl: '', // 当前 iframe 的 URL
        isRainClassOpen: false, // 是否打开了雨课堂页面
        rainClassUrl: "https://www.yuketang.cn/", // 雨课堂的 URL
        rainClassWindow: null, // 保存雨课堂页面的窗口对象
        isSparkModelOpen: false, // 是否打开了讯飞星火认知大模型页面
        sparkModelUrl: "https://xinghuo.xfyun.cn/desk", // 讯飞星火认知大模型的 URL
        sparkModelWindow: null, // 保存讯飞星火认知大模型页面的窗口对象
        isIflysseModelOpen: false, // 是否打开了博思智慧教学平台页面
        iflysseModelUrl: "http://ims.rencaiya.vip/", // 博思智慧教学平台 URL
        iflysseModelWindow: null, // 保存博思智慧教学平台页面的窗口对象
        isXunfeiModelOpen: false, // 是否打开了讯飞虚拟人页面
        xunfeiModelUrl: "https://virtual-man.xfyun.cn/console/projects", // 讯飞虚拟人 URL
        xunfeiModelWindow: null, // 保存讯飞虚拟人页面的窗口对象
        isDropdownOpen: false, // 控制下拉菜单的显示状态
        clickLock: false, // 点击锁定状态
        isMessageMenu: false, // 控制私信菜单的显示状态
        messageUnreadTotal: 0,
        messageUnreadTimer: null,
        messageHubListenerKey: '',
        unreadReady: false,
        _unreadDebounceTimer: null,
        unreadBootstrapTimer: null,
        messageDialogVisible: false,
        menuItems: [
          {
            name: "知识管理",
            icon: "el-icon-folder",
            isOpen: false, // 新增展开状态
            children: [
              /* {
                 name: "知识图谱",
                 icon: "el-icon-share",
                 url: `/pages/netatlas?SpCourseId=${sessionStorage.getItem('courseId') || ''}`
               },*/
              {
                name: "AI 助手",
                icon: "el-icon-reading",
                url: "/pages/workspace/index"
              },
              // {
              //   name: "项目上传",
              //   icon: "el-icon-upload",
              //   url: "/pages/workspace/uploadPro"
              // },
              {
                name: "章节管理",
                icon: "el-icon-reading",
                url: "/pages/chapter/datalist"
              },
              // {
              //   name: "课程能力",
              //   icon: "el-icon-reading",
              //   url: "/pages/course/ability"
              // },
              {
                name: "课程资料",
                icon: "el-icon-reading",
                url: "/pages/workspace/list"
              },
              {
                name: "能力管理",
                icon: "el-icon-share",
                url: `/pages/workspace/index2`
              },
            ]
          },
          {
            name: "教学管理",
            icon: "el-icon-s-management",
            isOpen: false,
            children: [
              {
                name: "学生管理",
                icon: "el-icon-s-custom",
                url: "/pages/students/list"
              },
              {
                name: "作业管理",
                icon: "el-icon-document",
                url: "/pages/practice/list"
              },
              {
                name: "实验&项目",
                icon: "el-icon-edit",
                url: "/pages/project/list"
              },
              {
                name: "题库管理",
                icon: "el-icon-edit",
                url: "/pages/questionBank/list1"
              },
              {
                name: "自主练习管理",
                icon: "el-icon-setting",
                url: "/pages/selfpractice/index"
              }
            ]
          },
          {
            name: "课堂抢答",
            icon: "el-icon-time",
            isOpen: false,
            children: [
              {
                name: "抢答首页",
                icon: "el-icon-s-home",
                url: "/pages/quiz/index"
              },
              {
                name: "发布抢答",
                icon: "el-icon-plus",
                url: "/pages/quiz/teacher-publish"
              },
              {
                name: "抢答直播",
                icon: "el-icon-video-play",
                url: "/pages/quiz/teacher-live"
              },
              {
                name: "抢答记录",
                icon: "el-icon-document-copy",
                url: "/pages/quiz/student-answer"
              },
              {
                name: "成绩榜单",
                icon: "el-icon-trophy",
                url: "/pages/quiz/score-board"
              }
            ]
          },


// ... existing code ...

          {
            name: "数据大屏",
            icon: "el-icon-data-analysis",
            url: "/pages/bigData/list1"
            // isOpen: false,
            // children: [
            //   {
            //     name: "期末统计",
            //     icon: "el-icon-pie-chart",
            //     url: "/pages/totalScore/list1"
            //   },
            //   {
            //     name: "数据大屏",
            //     icon: "el-icon-data-line",
            //     url: "/pages/bigData/list1"
            //   }
            // ]
          },
          {
            name: "AI 面试官助手",
            icon: "el-icon-news",
            isOpen: false,
            children: [
              {
                name: "面试记录",
                icon: "el-icon-monitor",
                url: "/pages/interviewer/interviewList"
              },
            ]
          }
        ]
      }
    },

    methods: {
      // 判断是否是私信菜单项
      isMessageMenu(item) {
        return item.name === '私信问答';
      },
      getMessageUnreadText() {
        const count = Number(this.messageUnreadTotal || 0);
        if (count <= 0) return '';
        return count > 99 ? '99+' : String(count);
      },
      getMessageHub() {
        return window.__messageWsHub || window.MessageWsHub || null;
      },
      isMessageWsOpen() {
        const hub = this.getMessageHub();
        return !!(hub && typeof hub.isOpen === 'function' && hub.isOpen());
      },

      getMessageHubListenerKey() {
        if (!this.messageHubListenerKey) {
          this.messageHubListenerKey = `teacher_master_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        }
        return this.messageHubListenerKey;
      },
      onMessageHubPayload(payload) {
        const event = payload && payload.event;
        // 只在以下事件触发未读刷新：
        // - receive_message: 收到新消息，未读+1
        // - message_recalled: 对方撤回消息，未读可能-1
        // 注意：connected 事件不再触发 HTTP 请求，因为 WS 重连后 sync 机制会推送 unread_total 事件
        // conversation_patch 只更新会话摘要，不影响未读数，不触发刷新
        if (event === 'receive_message' || event === 'message_recalled') {
          // 防抖：300ms内多个事件只触发一次刷新
          if (this._unreadDebounceTimer) clearTimeout(this._unreadDebounceTimer);
          this._unreadDebounceTimer = setTimeout(() => {
            this._unreadDebounceTimer = null;
            this.refreshMessageUnread();
          }, 300);
        }
        // 如果后端直接推送了 unread_total 事件，直接更新本地值，不发 HTTP 请求
        if (event === 'unread_total') {
          this.messageUnreadTotal = (typeof payload.total === 'number') ? payload.total : 0;
        }
        if (event === 'ws_closed') {
          this.startMessageUnreadPolling();
        }
      },
      startMessageUnreadPolling() {
        if (this.messageUnreadTimer) return;
        this.initMessageUnreadWs();
        const hub = this.getMessageHub();
        if (hub && typeof hub.isOpen === 'function' && hub.isOpen()) return;
        this.messageUnreadTimer = setInterval(() => {
          const hub = this.getMessageHub();
          if (hub && typeof hub.isOpen === 'function' && hub.isOpen()) return;
          this.refreshMessageUnread();
        }, 15000);
      },
      stopMessageUnreadPolling() {
        if (!this.messageUnreadTimer) return;
        clearInterval(this.messageUnreadTimer);
        this.messageUnreadTimer = null;
      },

      initMessageUnreadWs() {
        const hub = this.getMessageHub();
        if (!hub) return;
        hub.subscribe(this.getMessageHubListenerKey(), this.onMessageHubPayload.bind(this));
        hub.ensureConnection();
      },
      closeMessageUnreadWs() {
        const hub = this.getMessageHub();
        if (hub) {
          hub.unsubscribe(this.getMessageHubListenerKey());
        }
      },
      closeMessageHubConnection() {
        const hub = this.getMessageHub();
        if (hub && typeof hub.close === 'function') {
          hub.close();
        }
      },
      ensureAjaxHeader() {
        try {
          let headers = G.Storage.get('ajaxHeader') || [];
          let tokenInHeader = '';
          if (Array.isArray(headers)) {
            let hit = headers.find((h) => h && h.key === 'token' && h.value);
            tokenInHeader = hit ? String(hit.value || '') : '';
          }
          const userInfo = G.Storage.get('userInfo') || {};
          let sessionUser = {};
          try {
            sessionUser = JSON.parse(sessionStorage.getItem('user') || '{}');
          } catch (e) {}
          const token = tokenInHeader ||
              userInfo.token ||
              sessionStorage.getItem('token') ||
              sessionUser.token ||
              '';
          if (!token) return false;
          G.Storage.set('ajaxHeader', [{ key: 'token', value: token }], { type: 2 });
          return true;
        } catch (e) {
          return false;
        }
      },
      refreshMessageUnread() {
        // in-flight 去重：防止并发重复请求
        if (this._unreadInFlight) return;
        if (!this.ensureAjaxHeader()) {
          this.messageUnreadTotal = 0;
          return;
        }
        this._unreadInFlight = true;
        G.get('/api/message/unread-total').then((res) => {
          if (res && !res.errorMsg && !res.errormsg && res.data !== undefined) {
            let total = res.data && typeof res.data === 'object' ? res.data.unread_total : res.data;
            this.messageUnreadTotal = (typeof total === 'number') ? total : Number(total || 0);
          }
        }).catch(() => {
          const hub = this.getMessageHub();
          if (!(hub && typeof hub.isOpen === 'function' && hub.isOpen())) {
            this.initMessageUnreadWs();
          }
        }).finally(() => {
          this._unreadInFlight = false;
        });
      },

      handleVisibilityChange() {
        if (!document.hidden) {
          // 页面变为可见时
          const hub = this.getMessageHub();
          const wsConnected = hub && typeof hub.isOpen === 'function' && hub.isOpen();
          
          if (wsConnected) {
            // WS 已连接：不需要做任何操作，WS 会实时推送 unread_total 事件
            return;
          }
          
          // WS 未连接：只调用一次 refreshMessageUnread，不启动新轮询
          // 因为 startMessageUnreadPolling 可能已经在运行（它的 interval 会继续执行）
          this.refreshMessageUnread();
        }
      },
      markMessageOffline() {
        return G.post('/api/message/offline').catch(() => {});
      },
      getCurrentTeacherId(userInfo) {
        let normalizedUserInfo = userInfo;
        if (!normalizedUserInfo) {
          const sessionUserInfo = sessionStorage.getItem('userInfo');
          if (sessionUserInfo) {
            try {
              normalizedUserInfo = JSON.parse(sessionUserInfo);
            } catch (err) { }
          }
        } else if (typeof normalizedUserInfo === 'string') {
          try {
            normalizedUserInfo = JSON.parse(normalizedUserInfo);
          } catch (err) { }
        }
        if (!normalizedUserInfo || typeof normalizedUserInfo !== 'object') return '';
        return String(
            (normalizedUserInfo.teacher && normalizedUserInfo.teacher.id) ||
            normalizedUserInfo.teacherId ||
            normalizedUserInfo.userId ||
            normalizedUserInfo.id ||
            ''
        ).trim();
      },
      isAllowedInterviewTeacher(teacherId) {
        if (!teacherId) return false;
        return ALLOWED_INTERVIEW_TEACHER_IDS.indexOf(String(teacherId).trim()) !== -1;
      },
      applyInterviewMenuPermission(userInfo) {
        const teacherId = this.getCurrentTeacherId(userInfo);
        if (!teacherId) {
          return;
        }
        if (this.isAllowedInterviewTeacher(teacherId)) {
          return;
        }
        this.menuItems = this.menuItems.filter(item => item.name !== 'AI 面试官助手');
      },
      showArrow(item) {
        if (item.children) {
          item.showArrow = true
        }
      },
      hideArrow(item) {
        if (item.children && !item.isOpen) {
          item.showArrow = false
        }
      },
      // 切换菜单展开状态
      toggleMenu(item) {
        if (item.children) {
          item.isOpen = !item.isOpen
          this.$set(item, 'showArrow', item.isOpen) // 保持展开时箭头可见
          // 保存展开状态
          this.saveMenuState()
        } else {
          this.navigateTo(item)
        }
      },

      // 判断激活状态
      isActive(item) {
        if (item.children) {
          return item.children.some(child => this.activeItem === child.name)
        }
        return this.activeItem === item.name
      },

      // 保存菜单状态
      saveMenuState() {
        const state = {
          activeItem: this.activeItem,
          openMenus: this.menuItems
              .filter(menu => menu.isOpen)
              .map(menu => menu.name),
          timestamp: Date.now() // 添加时间戳确保每次保存都是唯一的
        }
        G.Storage.set('menuState', JSON.stringify(state))
        // 强制组件更新
        this.$nextTick(() => {
          this.$forceUpdate()
          // console.log('菜单状态保存并强制更新完成')
        })
      },
      // 初始化菜单状态
      initMenuState() {
        // 防止循环的标志
        if (this._initializingMenuState) return
        this._initializingMenuState = true

        const savedState = G.Storage.get('menuState')
        if (savedState) {
          // try {
          const { activeItem, openMenus } = JSON.parse(savedState)
          this.activeItem = activeItem
          this.menuItems.forEach(menu => {
            this.$set(menu, 'isOpen', openMenus.includes(menu.name))
          })
          // console.log('菜单状态初始化完成:', this.activeItem, openMenus)

          // 仅更新 DOM 不触发路径检查
          this.$nextTick(() => {
            this.updateMenuClasses()
            // console.log('DOM 样式更新完成')
          })
          // } catch (e) {
          //   console.error('菜单状态解析失败:', e)
          // }
        }
        this._initializingMenuState = false
      },


      // 仅更新菜单类不检查路径
      updateMenuClasses() {
        // console.log('开始更新菜单类，当前activeItem:', this.activeItem)

        // 重置所有active状态
        this.menuItems.forEach(menu => {
          this.$set(menu, 'active', false)
          if (menu.children) {
            menu.children.forEach(child => {
              this.$set(child, 'active', false)
            })
          }
        })

        // 设置当前active状态
        this.menuItems.forEach(menu => {
          if (menu.children) {
            menu.children.forEach(child => {
              if (child.name === this.activeItem) {
                this.$set(child, 'active', true)
                this.$set(menu, 'active', true)
                this.$set(menu, 'isOpen', true)
                // console.log('设置active:', child.name, '在菜单:', menu.name,
                //   'child.active:', child.active,
                //   'menu.active:', menu.active,
                //   'menu.isOpen:', menu.isOpen)
              }
            })
          }
        })

        // 强制视图更新
        this.$nextTick(() => {
          // console.log('强制视图更新')
          this.$forceUpdate()

          // 额外检查确保DOM更新
          // setTimeout(() => {
          //   const activeEls = document.querySelectorAll('.active')
          //   // console.log('当前DOM中active元素数量:', activeEls.length)
          //   activeEls.forEach(el => {
          //     // console.log('Active元素:', el, '类名:', el.className)
          //   })

          //   // 检查菜单项DOM状态
          //   const menuItems = document.querySelectorAll('.menu-item')
          //   menuItems.forEach(item => {
          //     console.log('菜单项:', item.textContent.trim(),
          //       'active:', item.classList.contains('active'),
          //       'open:', item.classList.contains('open'))
          //   })
          // }, 100)
        })
      },
      // showNotImplementedAlert() {
      //   alert('功能尚未开发，敬请期待');
      // },
      showNotImplementedAlert() {
        this.$message({
          message: '功能尚未开发，敬请期待',
          type: 'info', // 提示类型（可选：success/warning/info/error）
          duration: 3000, // 显示时长（毫秒）
        });
      },
      // 切换下拉菜单
      toggleDropdown: function () {
        this.isDropdownOpen = !this.isDropdownOpen;
      },
      // 处理点击页面其他区域
      handleClickOutside: function (event) {
        const dropdownMenu = this.$refs.dropdownMenu; // 获取下拉菜单的 DOM 元素
        const dropdownButton = event.target.closest('.dropdown-button'); // 获取点击的目标元素

        // 如果点击的目标不在下拉菜单范围内，且不是下拉按钮，则关闭下拉菜单
        if (dropdownMenu && !dropdownMenu.contains(event.target) && !dropdownButton) {
          this.isDropdownOpen = false;
        }
      },
      // 处理下拉菜单项点击
      handleDropdownItem: function (item) {
        switch (item) {
          case '切换课程':
            G.$go('/pages/courseSelection/list');
            this.destroyMaster();
            break;
          case '语言设置':
            // G.$go('/pages/settings/language');
            this.toggleTheme();
            break;
          case '通知设置':
            // G.$go('/pages/settings/notifications');
            this.toggleTheme();
            break;
          case '快捷导航':
            this.openQuickLinks();
            break;
          case '系统帮助':
            // G.$go('/pages/help');
            this.toggleTheme();
            break;
          case '反馈与建议':
            // G.$go('/pages/feedback');
            this.toggleTheme();
            break;
          case '关于系统':
            // this.showAboutDialog();
            window.electronAPI.openLogoutDialog()
            break;
          case '退出登录':
            this.logout();
            break;
          default:
            console.log("未知选项:", item);
        }
        this.isDropdownOpen = false; // 关闭下拉菜单
      },
      // 切换主题
      toggleTheme() {
        this.showNotImplementedAlert(); // 提示功能未开发
      },

      // 打开快捷导航
      openQuickLinks() {
        this.showNotImplementedAlert(); // 提示功能未开发
      },

      // 显示关于系统的对话框
      showAboutDialog() {
        this.showNotImplementedAlert(); // 提示功能未开发
      },
      destroyOpenedWindows() {
        // 关闭所有窗口
        if (this.rainClassWindow) {
          this.rainClassWindow.close();
          this.rainClassWindow = null;
          this.isRainClassOpen = false;
        }
        if (this.sparkModelWindow) {
          this.sparkModelWindow.close();
          this.sparkModelWindow = null;
          this.isSparkModelOpen = false;
        }
        if (this.iflysseModelWindow) {
          this.iflysseModelWindow.close();
          this.iflysseModelWindow = null;
          this.isIflysseModelOpen = false;
        }
        if (this.xunfeiModelWindow) {
          this.xunfeiModelWindow.close();
          this.xunfeiModelWindow = null;
          this.isXunfeiModelOpen = false;
        }
      },


      // 切换雨课堂
      toggleRainClass() {
        // 销毁其他窗口和当前页面内容
        this.destroyOpenedWindows();
        this.destroyCurrentPageContent();

        // 更新选中状态
        this.activeItem = '雨课堂';
        this.saveMenuState();

        // 移除其他按钮的active类
        document.querySelector('.spark-model-button')?.classList.remove('active');
        document.querySelector('.iflysse-model-button')?.classList.remove('active');
        // 添加当前按钮的active类
        document.querySelector('.rain-class-button')?.classList.add('active');

        // 如果窗口已存在且未关闭，则聚焦
        if (this.rainClassWindow && this.rainClassWindow !== null && !this.rainClassWindow.closed) {
          this.rainClassWindow.focus();
          return;
        }

        // 更新特殊窗口历史栈
        if (this.specialWindowHistoryStack.length === 0 ||
            this.specialWindowHistoryStack[this.specialWindowHistoryIndex] !== this.rainClassUrl) {
          // 移除当前索引之后的所有记录
          this.specialWindowHistoryStack = this.specialWindowHistoryStack.slice(0, this.specialWindowHistoryIndex + 1);
          // 添加新记录
          this.specialWindowHistoryStack.push(this.rainClassUrl);
          this.specialWindowHistoryIndex = this.specialWindowHistoryStack.length - 1;
        }

        // 创建新窗口
        this.rainClassWindow = window.open(this.rainClassUrl, '_blank');
        this.isRainClassOpen = true;

        // 添加窗口关闭监听
        const checkWindowClosed = setInterval(() => {
          if (this.rainClassWindow && this.rainClassWindow.closed) {
            clearInterval(checkWindowClosed);
            this.isRainClassOpen = false;
            this.rainClassWindow = null;
            this.activeItem = null;
            this.saveMenuState();
            // 移除按钮的active类
            document.querySelector('.rain-class-button')?.classList.remove('active');
          }
        }, 1000);
      },

      toggleSparkModel() {
        // 销毁其他窗口和当前页面内容
        this.destroyOpenedWindows();
        this.destroyCurrentPageContent();

        // 更新选中状态
        this.activeItem = '讯飞星火认知大模型';
        this.saveMenuState();

        // 移除其他按钮的active类
        document.querySelector('.rain-class-button')?.classList.remove('active');
        document.querySelector('.iflysse-model-button')?.classList.remove('active');
        // 添加当前按钮的active类
        document.querySelector('.spark-model-button')?.classList.add('active');

        // 如果窗口已存在且未关闭，则聚焦
        if (this.sparkModelWindow && !this.sparkModelWindow.closed) {
          this.sparkModelWindow.focus();
          return;
        }

        // 更新特殊窗口历史栈
        if (this.specialWindowHistoryStack.length === 0 ||
            this.specialWindowHistoryStack[this.specialWindowHistoryIndex] !== this.sparkModelUrl) {
          // 移除当前索引之后的所有记录
          this.specialWindowHistoryStack = this.specialWindowHistoryStack.slice(0, this.specialWindowHistoryIndex + 1);
          // 添加新记录
          this.specialWindowHistoryStack.push(this.sparkModelUrl);
          this.specialWindowHistoryIndex = this.specialWindowHistoryStack.length - 1;
        }

        // 创建新窗口
        this.sparkModelWindow = window.open(this.sparkModelUrl, '_blank');
        if (!this.sparkModelWindow) {
          console.error("无法打开讯飞星火认知大模型窗口，请检查浏览器设置");
          return;
        }
        this.isSparkModelOpen = true;

        // 添加窗口关闭监听
        const checkWindowClosed = setInterval(() => {
          if (this.sparkModelWindow.closed) {
            clearInterval(checkWindowClosed);
            this.isSparkModelOpen = false;
            this.sparkModelWindow = null;
            this.activeItem = null;
            this.saveMenuState();
            // 移除按钮的active类
            document.querySelector('.spark-model-button')?.classList.remove('active');
          }
        }, 1000);
      },

      toggleIflysseModel() {
        // 销毁其他窗口和当前页面内容
        this.destroyOpenedWindows();
        this.destroyCurrentPageContent();

        // 更新选中状态
        this.activeItem = '博思智慧教学平台';
        this.saveMenuState();

        // 移除其他按钮的active类
        document.querySelector('.rain-class-button')?.classList.remove('active');
        document.querySelector('.spark-model-button')?.classList.remove('active');
        // 添加当前按钮的active类
        document.querySelector('.iflysse-model-button')?.classList.add('active');

        // 如果窗口已存在且未关闭，则聚焦
        if (this.iflysseModelWindow && !this.iflysseModelWindow.closed) {
          this.iflysseModelWindow.focus();
          return;
        }

        // 创建新窗口
        this.iflysseModelWindow = window.open(this.iflysseModelUrl, '_blank');
        if (!this.iflysseModelWindow) {
          console.error("无法打开博思智慧教学平台窗口，请检查浏览器设置");
          return;
        }
        this.isIflysseModelOpen = true;

        // 添加窗口关闭监听
        const checkWindowClosed = setInterval(() => {
          if (this.iflysseModelWindow.closed) {
            clearInterval(checkWindowClosed);
            this.isIflysseModelOpen = false;
            this.iflysseModelWindow = null;
            this.activeItem = null;
            this.saveMenuState();
            // 移除按钮的active类
            document.querySelector('.iflysse-model-button')?.classList.remove('active');
          }
        }, 1000);
      },
      toggleXunfeiModel() {
        // 销毁其他窗口和当前页面内容
        this.destroyOpenedWindows();
        this.destroyCurrentPageContent();

        // 更新选中状态
        this.activeItem = '讯飞虚拟人';
        this.saveMenuState();

        // 移除其他按钮的active类
        document.querySelector('.rain-class-button')?.classList.remove('active');
        document.querySelector('.spark-model-button')?.classList.remove('active');
        // 添加当前按钮的active类
        document.querySelector('.xunfei-model-button')?.classList.add('active');

        // 如果窗口已存在且未关闭，则聚焦
        if (this.xunfeiModelWindow && !this.xunfeiModelWindow.closed) {
          this.xunfeiModelWindow.focus();
          return;
        }

        // 创建新窗口
        this.xunfeiModelWindow = window.open(this.xunfeiModelUrl, '_blank');
        if (!this.xunfeiModelWindow) {
          console.error("无法打开讯飞虚拟人窗口，请检查浏览器设置");
          return;
        }
        this.isXunfeiModelOpen = true;

        // 添加窗口关闭监听
        const checkWindowClosed = setInterval(() => {
          if (this.iflysseModelWindow.closed) {
            clearInterval(checkWindowClosed);
            this.isXunfeiModelOpen = false;
            this.xunfeiModelWindow = null;
            this.activeItem = null;
            this.saveMenuState();
            // 移除按钮的active类
            document.querySelector('.xunfei-model-button')?.classList.remove('active');
          }
        }, 1000);
      },
      // 打开私信弹窗
      openMessageDialog() {
        this.messageDialogVisible = true;
      },
      // 关闭私信弹窗
      closeMessageDialog() {
        this.messageDialogVisible = false;
        this.refreshMessageUnread();  // 关闭弹窗后刷新未读数
      },
      
      // 导航到其他菜单项
      // 销毁Master组件
      destroyMaster: function () {
        if (webMaster) {
          const masterElement = document.getElementById('webMaster');
          if (masterElement) {
            masterElement.remove();
            webMaster = null;
          }
        }
      },

      // 在 navigateTo 方法中，添加页面销毁逻辑
      navigateTo: function (item) {
        // 私信问答特殊处理：打开弹窗而不是跳转页面
        if (item.name === '私信问答' || item.url === '/pages/message/index') {
          this.openMessageDialog();
          return;
        }
      
        // 点击锁定机制 - 防止重复点击
        if (this.clickLock) return;
        this.clickLock = true;
      
        // 关闭所有已打开的外部窗口
        this.destroyOpenedWindows();
        this.destroyCustomWindows();
        this.destroyCurrentPageContent();

        // 清除所有激活状态
        this.menuItems.forEach(menu => {
          menu.active = false;
          if (menu.children) {
            menu.children.forEach(c => c.active = false)
          }
        });

        // 更新当前选中的菜单项
        this.activeItem = item.name;
        this.saveMenuState();

        if (item.url) {
          const noMasterUrls = [
            '/pages/bigData/list1',
            '/pages/courseSelection/list',
            '/pages/login/loginx'
          ];

          if (noMasterUrls.includes(item.url)) {
            this.destroyMaster();
          }

          const currentPath = window.location.pathname;
          if (this.historyStack.length === 0 ||
              this.historyStack[this.currentIndex] !== currentPath) {
            this.historyStack = this.historyStack.slice(0, this.currentIndex + 1);
            this.historyStack.push(currentPath);
            this.currentIndex = this.historyStack.length - 1;
          }

          // 页面跳转并确保导航状态更新后解锁
          const unlock = () => {
            this.$nextTick(() => {
              this.clickLock = false;
            });
          };

          // 执行跳转并确保导航状态更新
          G.$go(item.url);
          this.updateActiveMenu(item.url);
          this.updateMenuClasses();

          // 稍后解锁以确保导航完成
          setTimeout(unlock, 300);
        }
      },
      // 添加销毁当前页面内容的方法
      destroyCurrentPageContent: function () {
        // 这里可以添加具体的逻辑来销毁当前页面的组件或资源
        // 例如，移除页面上的自定义 DOM 元素或清理相关的状态
        const currentPageElements = document.querySelectorAll('.current-page-element');
        currentPageElements.forEach(element => {
          element.remove();
        });
      },
      destroyCustomWindows: function () {
        const customWindows = ['yuketang', 'iflysse', 'spark']; // 定义需要销毁的窗口名称
        customWindows.forEach((windowName) => {
          if (this[windowName]) {
            console.log(`销毁窗口: ${windowName}`);
            this[windowName].remove(); // 调用窗口实例的 `remove` 方法销毁
            this[windowName] = null; // 清空引用，防止内存泄漏
          }
        });
      },


      // 跳转到设置页面
      goToSettings: function () {
        this.showNotImplementedAlert(); // 提示功能未开发
        // G.$go('/pages/settings'); // 跳转到设置页面
      },
      logout: function () {
        let ajaxHeader = G.Storage.get('ajaxHeader') || [];

        const performLogout = () => {
          this.markMessageOffline().finally(() => {
            this.closeMessageUnreadWs();
            this.closeMessageHubConnection();
            G.ajax('/logout', function (ret) {
              if (!ret.errorMsg) {
                G.Storage.set('ajaxHeader', ajaxHeader);
                sessionStorage.clear();
                G.Storage.remove('course');
                G.Storage.remove('user');
                G.Storage.remove('userInfo');
                G.reEnter('/pages/login/loginx');
              }
            });
            this.destroyMaster();
          });
        };

        if (window.electronAPI) {
          window.electronAPI.openLogoutDialog()
              .then((response) => {
                if (response === 0) { // 主进程返回 0 表示用户点击“确定”
                  performLogout();
                }
              })
              .catch((err) => {
                console.error('对话框调用失败:', err);
              });
        } else {
          this.$confirm('确定要退出登录吗？', '提示', {
            confirmButtonText: '确定',
            cancelButtonText: '取消',
            type: 'warning'
          }).then(() => {
            performLogout();
          }).catch(() => {
            return;
          });
        }
      },
      changePassWord: function () {
        G.$go('/pages/user/passWord/passWord?userName=' + this.getData('userInfo').userName)
      },
      changeGroup: function (event) {
        var groupId = event.currentTarget.dataset.id, activeGroupId = this.getData('groupId');
        if (activeGroupId != groupId) {
          G.Storage.set('groupId', groupId);
          G.Storage.get('autoLogin')(function () {
            G.reEnter('/pages/index/index');
          })
        }
      },
      openMenus: function (event) {
        var _this = this, tree = this.getData('tree'), show = this.getData('show');
        if (tree.length) {
          G.Storage.set('menushow', !show);
          G.setStore('masters', { show: !show });
        } else {
          G.alertx('无可用菜单');
        }
      },
      openUser: function () {
        var userShow = this.getData('userShow');
        this.setData({ userShow: !userShow });
      },
      refreshPage: function () {
        console.log("Refresh button clicked");
        if (window.electronAPI) {
          const type = this.isRainClassOpen ? 'special' :
              this.isSparkModelOpen ? 'special' :
                  this.isIflysseModelOpen ? 'special' : 'normal';
          electronAPI.send('refresh', {
            type: type,
            data: 'location.reload()'
          });
          return;
        }
        console.log("History length:", history.length);
        window.location.reload();
      },
      getCurrentPath: function () {
        // 优先使用hash路由部分，如果没有则使用pathname
        if (window.location.hash && window.location.hash.startsWith('#/')) {
          return window.location.hash.substring(1); // 去掉#号
        }
        return window.location.pathname;
      },
      goBack: function () {
        console.log("Back button clicked");
        if (window.electronAPI) {
          const type = this.isRainClassOpen ? 'special' :
              this.isSparkModelOpen ? 'special' :
                  this.isIflysseModelOpen ? 'special' : 'normal';
          electronAPI.send('back', {
            type: type,
            data: history.length
          });
          // electronAPI.send('refresh', {
          //   type: type,
          //   data: 'location.reload()'
          // });
          // 添加状态更新
          this.$nextTick(() => {
            this.updateActiveMenu();
            this.updateMenuClasses();
          });
          return;
        }

        // 特殊窗口处理
        if (this.isRainClassOpen || this.isSparkModelOpen || this.isIflysseModelOpen) {
          if (this.specialWindowHistoryIndex > 0) {
            this.specialWindowHistoryIndex--;
            const prevUrl = this.specialWindowHistoryStack[this.specialWindowHistoryIndex];
            console.log("Going back in special window to:", prevUrl);
            this.openSpecialWindow(prevUrl);
            return;
          }
          console.warn("Already at the beginning of special window history");
          return;
        }

        // 普通页面处理
        if (history.length > 1) {
          history.back();
          // 添加状态更新
          setTimeout(() => {
            this.updateActiveMenu(window.location.pathname);
            this.updateMenuClasses();
          }, 100);
          return;
        }

        // 自定义历史栈实现
        if (this.currentIndex > 0) {
          this.currentIndex--;
          const prevPath = this.historyStack[this.currentIndex];
          console.log("Going back to:", prevPath);

          // 保存当前路径
          const currentPath = window.location.pathname;
          this.historyStack[this.currentIndex + 1] = currentPath;

          // 直接使用location跳转
          window.location.href = prevPath;

          // 添加状态更新
          setTimeout(() => {
            this.updateActiveMenu(window.location.pathname);
            this.updateMenuClasses();
          }, 100);
        } else {
          console.warn("Already at the beginning of history");
        }
      },
      goForward: function () {
        console.log("Forward button clicked");
        if (window.electronAPI) {
          const type = this.isRainClassOpen ? 'special' :
              this.isSparkModelOpen ? 'special' :
                  this.isIflysseModelOpen ? 'special' : 'normal';
          electronAPI.send('forward', {
            type: type,
            data: 'history.go(1)'
          });
          // electronAPI.send('refresh', {
          //   type: type,
          //   data: 'location.reload()'
          // });
          // 添加状态更新
          this.$nextTick(() => {
            this.updateActiveMenu(window.location.pathname);
            this.updateMenuClasses();
          });
          return;
        }

        // 特殊窗口处理
        if (this.isRainClassOpen || this.isSparkModelOpen || this.isIflysseModelOpen) {
          if (this.specialWindowHistoryIndex < this.specialWindowHistoryStack.length - 1) {
            this.specialWindowHistoryIndex++;
            const nextUrl = this.specialWindowHistoryStack[this.specialWindowHistoryIndex];
            console.log("Going forward in special window to:", nextUrl);
            this.openSpecialWindow(nextUrl);
            return;
          }
          console.warn("Already at the end of special window history");
          return;
        }

        // 普通页面处理
        if (history.length > 1) {
          history.forward();
          // 添加状态更新
          setTimeout(() => {
            this.updateActiveMenu(window.location.pathname);
            this.updateMenuClasses();
          }, 100);
          return;
        }

        // 自定义历史栈实现
        if (this.currentIndex < this.historyStack.length - 1) {
          this.currentIndex++;
          const nextPath = this.historyStack[this.currentIndex];
          console.log("Going forward to:", nextPath);

          // 保存当前路径
          const currentPath = window.location.pathname;
          this.historyStack[this.currentIndex - 1] = currentPath;

          // 直接使用location跳转
          window.location.href = nextPath;

          // 添加状态更新
          setTimeout(() => {
            this.updateActiveMenu(window.location.pathname);
            this.updateMenuClasses();
          }, 100);
        } else {
          console.warn("Already at the end of history");
        }
      },

      // 打开特殊窗口的统一方法
      openSpecialWindow: function (url) {
        if (this.isRainClassOpen) {
          this.rainClassUrl = url;
          this.toggleRainClass();
        } else if (this.isSparkModelOpen) {
          this.sparkModelUrl = url;
          this.toggleSparkModel();
        } else if (this.isIflysseModelOpen) {
          this.iflysseModelUrl = url;
          this.toggleIflysseModel();
        }
      },
      openSettings: function () {
        alert("打开设置面板");
      },

      // 更新激活菜单项
      updateActiveMenu() {
        if (this._initializingMenuState) return;

        // 使用getCurrentPath获取当前路径
        const currentPath = this.getCurrentPath();
        // 标准化路径：移除查询参数
        const normalizedPath = currentPath.split('?')[0];
        // console.log('更新菜单状态，路径:', normalizedPath);

        // 需要销毁Master的特殊页面
        const noMasterPages = [
          '/pages/bigData/list1',
          '/pages/courseSelection/list',
          '/pages/login/loginx',
          '/pages/login/login'
        ];

        // 检查是否需要销毁Master
        if (noMasterPages.some(page => normalizedPath.startsWith(page))) {
          this.destroyMaster();
          return;
        }

        let found = false;

        // 优先尝试精确匹配
        this.menuItems.forEach(menu => {
          if (menu.children) {
            menu.children.forEach(child => {
              if (child.url) {
                const childPath = child.url.split('?')[0].split('#')[0];
                if (normalizedPath === childPath) {
                  this.activeItem = child.name;
                  menu.isOpen = true;
                  found = true;
                  // console.log('精确匹配:', child.name);
                }
              }
            });
          }
        });

        // 如果没有精确匹配，尝试包含匹配
        if (!found) {
          this.menuItems.forEach(menu => {
            if (menu.children) {
              menu.children.forEach(child => {
                if (child.url && !found) {
                  const childPath = child.url.split('?')[0].split('#')[0];
                  if (normalizedPath.startsWith(childPath + '/')) {
                    this.activeItem = child.name;
                    menu.isOpen = true;
                    found = true;
                    // console.log('包含匹配:', child.name);
                  }
                }
              });
            }
          });
        }

        if (found) {
          this.saveMenuState();
          this.updateMenuClasses();
        } else {
          // console.log('未找到匹配菜单项');
          if (normalizedPath !== '/') {
            this.initMenuState();
          }
        }
      }

    },
    computed: {
      messageUnreadText() {
        return this.getMessageUnreadText();
      },
      shouldShowMaster() {
        // 全局配置不需要Master的页面
        const noMasterPages = G.Storage.get('noMasterPages') || [
          '/pages/bigData/list1',
          '/pages/courseSelection/list',
          '/pages/login/loginx',
          '/pages/login/login'
        ];

        // 获取当前路径
        const currentPath = window.location.pathname;
        // console.log('当前路径:', currentPath);

        // 检查当前路径是否在不需要Master的页面列表中
        const isNoMasterPage = noMasterPages.some(page =>
            currentPath.includes(page)
        );

        // 如果当前页面不需要Master，直接返回false
        if (isNoMasterPage) {
          return false;
        }

        // 检查页面元数据是否要求隐藏Master
        if (this.$pageOptions && this.$pageOptions.hideMaster) {
          return false;
        }

        // 默认显示Master
        return true;
      }
    },
    watch: {
      activePath: function (newVal) {
        if (newVal) {
          // console.log('activePath变化:', newVal);
          this.updateActiveMenu(newVal);
        }
      }
    },

    mounted: function () {
      // 确保 DOM 元素已挂载
      if (this.$el && this.$el.hasChildNodes()) {
        // console.log('组件已挂载');
      } else {
        // console.error('组件未正确挂载');
      }
      // 优先使用activePath设置状态
      const initialPath = this.activePath || window.location.pathname;
      // console.log('初始化菜单状态，路径:', initialPath);

      this.updateActiveMenu(initialPath);
      // 监听子页面传递的路径变化
      this._onMasterMessage = this._onMasterMessage || ((event) => {
        if (event.data && event.data.type === 'updateMenuPath') {
          this.updateActiveMenu(event.data.path);
        }
      });
      window.addEventListener('message', this._onMasterMessage);

      // 根据shouldShowMaster计算结果设置页面选项
      if (!this.shouldShowMaster) {
        this.$pageOptions = this.$pageOptions || {};
        this.$pageOptions.hideMaster = true;
      }

      // 恢复上次选中状态
      const activeItem = G.Storage.get('activeItem');
      if (activeItem) {
        this.activeItem = activeItem;
        if (activeItem === '雨课堂') this.toggleRainClass();
        if (activeItem === '讯飞星火认知大模型') this.toggleSparkModel();
        if (activeItem === '博思智慧教学平台') this.toggleIflysseModel();
      }

      // 添加全局点击事件监听
      document.addEventListener('click', this.handleClickOutside);
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      // console.log('页面已加载，按钮事件已绑定');
      // console.log('sparkModelButton:', document.getElementById('sparkModelButton'));
      // console.log('iflysseModelButton:', document.getElementById('iflysseModelButton'));
      // 仅保留当前页面的 master 实例，避免重复创建全局 webMaster 导致私信弹窗出现双实例
      let userInfo = G.Storage.get('userInfo');
      this.applyInterviewMenuPermission(userInfo);
      // console.log('userInfo:', JSON.stringify(userInfo, null, 2)); // 详细打印 userInfo 结构

      // 安全获取 TeacherName
      const TeacherName = userInfo?.teacher?.name || userInfo?.name || '';
      // console.log('TeacherName:', TeacherName);
      this.TeacherName = TeacherName; // 确保赋值给组件数据

      // 添加调试检查
      // setTimeout(() => {
      //   console.log('当前组件数据中的TeacherName:', this.TeacherName);
      //   console.log('DOM中的TeacherName元素:', document.querySelector('.TeacherName'));
      // }, 1000);
      var data = this.getStore('masters', {
        groupId: 1,
        userInfo: 0,
        tree: 'menuTree',
        checkedId: 0,
        show: 'menushow'
      });

      // 优先使用activePath设置状态
      const currentPath = this.activePath || window.location.pathname
      // console.log('当前路径:', currentPath);

      let found = false
      this.menuItems.forEach(menu => {
        if (menu.children) {
          menu.children.forEach(child => {
            if (child.url && (currentPath === child.url || currentPath.includes(child.url))) {
              this.activeItem = child.name
              menu.isOpen = true
              found = true
            }
          })
        }
      })

      // 如果没有匹配到activePath，再尝试恢复保存的状态
      if (!found) {
        this.initMenuState()
      } else {
        this.saveMenuState()
      }

      // 监听路由变化
      if (G.$router) {
        this.unwatch = G.$router.afterEach((to) => {
          this.updateActiveMenu(to.path)
        })
      } else {
        // 如果没有路由实例，使用替代方案
        // console.warn('路由实例未初始化，使用替代方案处理菜单状态')
        this.updateActiveMenu(window.location.pathname)
      }

      // 初始更新菜单状态
      this.updateActiveMenu()
      data.show = true; // 默认显示侧边栏
      data.showTop = true; // 强制设置 showTop 为 true
      this.setData(data);
      this._unreadInFlight = false; // in-flight 去重标志初始化
      this.refreshMessageUnread();
      this.startMessageUnreadPolling();

      // 监听私信弹窗打开事件
      this._onOpenPrivateMessage = () => {
        this.openMessageDialog();
      };
      window.addEventListener('open-private-message', this._onOpenPrivateMessage);

      // 添加浏览器前进后退事件监听
      this._onMasterPopState = this._onMasterPopState || (() => {
        this.updateActiveMenu(window.location.pathname);
      });
      window.addEventListener('popstate', this._onMasterPopState);
    },
    beforeDestroy: function () {
      this.unwatch && this.unwatch();
      this.stopMessageUnreadPolling();
      this.closeMessageUnreadWs();
      // 移除全局点击事件监听
      document.removeEventListener('click', this.handleClickOutside);
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      // 移除popstate事件监听
      if (this._onMasterPopState) {
        window.removeEventListener('popstate', this._onMasterPopState);
      }
      if (this._onMasterMessage) {
        window.removeEventListener('message', this._onMasterMessage);
      }
      if (this._onOpenPrivateMessage) {
        window.removeEventListener('open-private-message', this._onOpenPrivateMessage);
      }
    },
  })
})(Y);
