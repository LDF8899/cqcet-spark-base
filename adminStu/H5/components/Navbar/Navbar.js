(function (G) {
  window["components_Navbar_Navbar"]({
    "component": true,
    "usingComponents": {
      "AiDialog": "/components/AiDialog/AiDialog",
      "PrivateMessageDialog": "/components/PrivateMessageDialog/PrivateMessageDialog"
    }
  }, {
    template: '#TEMPLATE_components_Navbar_Navbar',

    props: {
      // 控制悬浮AI按钮的显示，默认为 true（显示）
      showFloatAIButton: {
        type: Boolean,
        default: true
      },
      // 外部控制当前激活的导航项（使用索引 0-4）
      activeNavKey: {
        type: [Number, String],
        default: null
      }
    },

    data: function () {
      return {
        // 导航栏配置
        backgroundColor: '#FFFFFF',
        height: '96px',
        textColor: '#001529',
        brandName: '学职桥',
        // 导航链接数组
        navItems: [
          { text: '首页', url: '#' },
          { text: '真实项目', url: '/pages/StudyCareerBridge/list' },
          { text: 'AI助手', url: '/pages/StudyCareerBridge/ai-assistant/index' },
          { text: '职业认证', url: '/pages/StudyCareerBridge/Certification/certification' },
          { text: '项目竞赛', url: '#' },
          { text: '个人中心', url: '/pages/StudyCareerBridge/Profile/index' }
        ],
        // 当前激活的导航项索引（null表示没有选中项）
        currentActive: null,
        // 用户操作按钮数组
        userActions: [
          { text: '登录', type: 'login', url: '#' },
          { text: '注册', type: 'register', url: '#' }
        ],
        // 用户登录状态
        isLogined: false,
        // 用户名
        userName: '',
        // 用户邮箱
        userEmail: '',

        // AI对话框控制
        aiVisible: false,
        aiInitialQuestion: '',
        hideAIFlag: false,
        isEmbedded: false,
        messageDialogVisible: false,
        messageUnreadTotal: 0,
        messageUnreadTimer: null,
        currentRoute: '',
        messageHubListenerKey: '',
        _unreadDebounceTimer: null
      };
    },

    watch: {
      activeNavKey: {
        immediate: true,
        handler(value) {
          // console.log('[Navbar] activeNavKey watch triggered, value:', value, 'type:', typeof value);
          this.syncActiveNav(value);
        }
      }
    },

    computed: {
      navbarStyle() {
        return `background-color: ${this.backgroundColor}; height: ${this.height}; color: ${this.textColor};`;
      },
      // 计算是否应该显示AI按钮和组件
      shouldShowMessageEntry() {
        try {
          const route = String(this.currentRoute || '');
          const target = '/pages/StudyCareerBridge/CourseSelection/index';
          return !route.includes(target);
        } catch (e) {
          return true;
        }
      },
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
      },
      messageUnreadText() {
        const count = Number(this.messageUnreadTotal || 0);
        if (count <= 0) return '';
        return count > 99 ? '99+' : String(count);
      }
    },

    created: function () {
      // Vue 组件生命周期：初始化时检查并监听登录状态
      try { console.log('[Navbar] created: initial login status check'); } catch (e) { }
      // 只在初始化时检查一次登录状态，避免轮询导致的问题
      this.checkUserLoginStatus();
      // 监听页面可见性变化，只在页面可见时检查登录状态
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      // 计算嵌入模式标志
      this.computeEmbedFlags();
      this.syncCurrentRoute();
      window.addEventListener('hashchange', this.syncCurrentRoute);
      window.addEventListener('popstate', this.syncCurrentRoute);
      // 记录接收到的props
      // console.log('[Navbar] created: activeNavKey prop =', this.activeNavKey, 'type:', typeof this.activeNavKey);
    },


    beforeDestroy: function () {
      // Vue 组件生命周期：销毁前清理事件监听
      try { console.log('[Navbar] beforeDestroy: clear event listeners'); } catch (e) { }
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      window.removeEventListener('hashchange', this.syncCurrentRoute);
      window.removeEventListener('popstate', this.syncCurrentRoute);
      this.stopMessageUnreadPolling();
      this.closeMessageUnreadWs();
      this.setBodyScrollLock(false);
    },

    mounted: function () {
      // 初始化 in-flight 标志，防止 refreshMessageUnread 重复调用
      this._unreadInFlight = false;
      // 调用初始化方法
      this.initComponent();

      // 如果是嵌入模式，隐藏浮动AI按钮
      if (this.isEmbedded || this.hideAIFlag) {
        const floatBtn = document.querySelector('.float-ai-btn');
        if (floatBtn) floatBtn.style.display = 'none';
      }

      // mounted时再次同步activeNavKey，确保视图更新
      // console.log('[Navbar] mounted: activeNavKey prop =', this.activeNavKey, 'currentActive =', this.currentActive);
      if (this.activeNavKey !== null && this.activeNavKey !== undefined) {
        this.syncActiveNav(this.activeNavKey);
      }
    },

    methods: {
      // 根据父级传入的activeNavKey同步当前激活的导航项
      syncActiveNav(value) {
        // console.log('[Navbar] syncActiveNav called with value:', value, 'currentActive:', this.currentActive);
        const resolvedIndex = this.resolveActiveIndex(value);
        // console.log('[Navbar] resolvedIndex:', resolvedIndex);
        if (resolvedIndex !== null && resolvedIndex !== this.currentActive) {
          // console.log('[Navbar] updating currentActive from', this.currentActive, 'to', resolvedIndex);
          this.currentActive = resolvedIndex;
          if (typeof this.setData === 'function') {
            this.setData({ currentActive: resolvedIndex });
          }
          // 强制更新视图
          this.$forceUpdate();
        } else {
          // console.log('[Navbar] no update needed, resolvedIndex:', resolvedIndex, 'currentActive:', this.currentActive);
        }
      },

      // 根据索引解析激活项（支持传入数字或可解析为数字的字符串）
      resolveActiveIndex(value) {
        // console.log('[Navbar] resolveActiveIndex called with value:', value, 'type:', typeof value);
        if (value === null || value === undefined || value === '') {
          // console.log('[Navbar] resolveActiveIndex: value is null/undefined/empty');
          return null;
        }

        const index = typeof value === 'number' ? value : Number(value);
        // console.log('[Navbar] resolveActiveIndex: converted index =', index, 'isNaN:', Number.isNaN(index));
        if (Number.isNaN(index)) {
          // console.log('[Navbar] resolveActiveIndex: index is NaN, returning null');
          return null;
        }

        const result = this.navItems[index] ? index : null;
        // console.log('[Navbar] resolveActiveIndex: result =', result, 'navItems[' + index + '] =', this.navItems[index]);
        return result;
      },

      // 处理页面可见性变化
      syncCurrentRoute() {
        try {
          const href = String(window.location.href || '');
          const hash = String(window.location.hash || '');
          this.currentRoute = `${href} ${hash}`;
        } catch (e) {
          this.currentRoute = '';
        }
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
          if (this.isLogined) {
            this.refreshMessageUnread();
          }
        }
      },
      // 处理品牌点击事件
      handleBrandClick() {
        // 点击品牌可以跳转到首页
        // if (this.navItems[0] && this.navItems[0].url) {
        //   window.location.href = this.navItems[0].url;
        // }
      },

      // 处理导航链接点击事件
      handleNavClick(item, index) {
        // 若未实现的入口（url为空或为'#'），直接不响应
        if (!item.url || item.url === '#') return;

        this.currentActive = index;
        if (item.url) {
          // 使用框架的跳转方法，支持相对路径
          if (item.url.startsWith('/pages/')) {
            G.$go(item.url);
          } else {
            window.location.href = item.url;
          }
        }
      },

      // 处理用户操作按钮点击事件
      handleActionClick(action, index) {
        if (action.type === 'login') {
          // 跳转到登录页面
          window.location.href = '/pages/login/student';
        } else if (action.type === 'register') {
          // 跳转到注册页面
          window.location.href = '/pages/register/student';
        } else if (action.url) {
          window.location.href = action.url;
        }
      },

      // 获取操作按钮样式
      getActionButtonStyle(action) {
        let style = '';
        if (action.type === 'login') {
          style = 'background-color: transparent; color: #6C40C3; border: 1px solid #6C40C3;';
        } else if (action.type === 'register') {
          style = 'background: linear-gradient(180deg, #4A61E1 0%, #522FEE 100%); color: #FFFFFF;';
        }
        return style;
      },

      // 检查用户登录状态
      checkUserLoginStatus() {
        try {
          // 首先检查是否已经通过全局autoLogin标记为已登录
          const isGloballyLogined = G.Storage.get('logined');
          // console.log('全局登录状态:', isGloballyLogined);

          // 从G.Storage和sessionStorage解析用户信息
          let user = null;

          // 优先从sessionStorage获取，因为app.js中autoLogin会设置这里
          const sessionUserInfo = sessionStorage.getItem('user');
          // console.log('sessionUserInfo', sessionUserInfo);

          if (sessionUserInfo) {
            try {
              user = JSON.parse(sessionUserInfo);
            } catch (e) {
              console.log('解析sessionUserInfo失败:', e);
            }
          }

          // 如果sessionStorage中没有，再尝试从G.Storage获取
          if (!user) {
            let rawUser = G.Storage.get('user', 1); // 使用持久化存储
            console.log('rawUser from G.Storage:', rawUser);

            if (rawUser) {
              try {
                user = typeof rawUser === 'string' ? JSON.parse(rawUser) : rawUser;
              } catch (e) {
                console.log('解析rawUser失败:', e);
              }
            }
          }

          // 优化用户信息判断逻辑
          let isActuallyLogined = false;
          let name = '';
          let email = '';

          // 如果全局已标记登录或者用户信息有效，都视为已登录
          if ((isGloballyLogined || (user && typeof user === 'object'))) {
            // 验证用户对象是否有效（包含必要的标识字段）
            const hasValidId = user && (user.userId || user.id || user.stu?.id || user.student?.id);
            if (hasValidId || isGloballyLogined) {
              isActuallyLogined = true;

              if (user && typeof user === 'object') {
                // 兼容不同结构：直接字段或嵌套在 stu/teacher 等对象内
                const profile =
                  user.stu || user.student || user.teacher || user.user || user;
                name =
                  profile.name ||
                  profile.userName ||
                  profile.username ||
                  user.name ||
                  user.userName ||
                  user.username ||
                  '用户';
                email =
                  profile.email || user.email || profile.userEmail || user.userEmail || '';
              } else {
                name = '用户';
              }
            }
          }

          // 只有当登录状态真正改变时才更新UI，减少不必要的重渲染
          if (this.isLogined !== isActuallyLogined ||
            this.userName !== name ||
            this.userEmail !== email) {

            this.isLogined = isActuallyLogined;
            this.userName = name;
            this.userEmail = email;

            try {
              console.log('用户登录状态更新:', { isLogined: isActuallyLogined, userName: name });
            } catch (e) { }

            // 手动设置登录状态以确保UI更新
            this.setData({
              isLogined: isActuallyLogined,
              userName: name,
              userEmail: email
            });
          }
          if (isActuallyLogined) {
            this.refreshMessageUnread();
            this.startMessageUnreadPolling();
            this.initMessageUnreadWs();
          } else {
            this.stopMessageUnreadPolling();
            this.closeMessageUnreadWs();
            this.messageUnreadTotal = 0;
          }
        } catch (e) {
          try {
            console.error('检查登录状态失败:', e);
          } catch (err) { }

          // 出错时不要直接设置为未登录，避免干扰全局登录状态
          // 只在确认用户信息无效时才更新为未登录
          try {
            const user = sessionStorage.getItem('user');
            const globalLogined = G.Storage.get('logined');
            if (!user && !globalLogined) {
              this.setData({
                isLogined: false,
                userName: '',
                userEmail: ''
              });
            }
          } catch (err) { }
        }
      },

      // 获取用户首字母
      getUserInitial() {
        if (!this.userName) return '用';
        return this.userName.charAt(0).toUpperCase();
      },



      // 显示AI对话框
      showAI(question = '') {
        console.log('=== Navbar showAI方法被调用 ===');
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
        console.log('Navbar testClick方法被调用');
        this.showAI('测试问题');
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

      // 计算嵌入模式标志
      computeEmbedFlags() {
        try {
          const isIframe = window.self !== window.top;
          const url = new URL(window.location.href);
          const qp = url.searchParams;
          const hash = url.hash || '';
          const hashQuery = (hash.split('?')[1] || '');

          // 设置嵌入模式标志
          this.isEmbedded = isIframe || qp.has('embedded') || hashQuery.includes('embedded');

          // 设置是否隐藏AI标志
          this.hideAIFlag = qp.has('hideAI') || hashQuery.includes('hideAI');
        } catch (e) {
          console.error('Error computing embed flags:', e);
          this.isEmbedded = false;
          this.hideAIFlag = false;
        }
      },  // 点击其他地方关闭下拉菜单



      // 退出登录
      logout() {
        let ajaxHeader = G.Storage.get('ajaxHeader') || [];
        this.$confirm('确定要退出登录吗？', '提示', {
          confirmButtonText: '确定',
          cancelButtonText: '取消',
          type: 'warning'
        }).then(() => {
          this.closeMessageUnreadWs();
          this.closeMessageHubConnection();
          G.post('/api/message/offline').catch(() => {}).finally(() => {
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
          });
        }).catch(() => {
          return;
        });
      },

      // 跳转到私信页面
      goToMessage() {
        this.refreshMessageUnread();
        this.setBodyScrollLock(true);
        this.messageDialogVisible = true;
      },

      closeMessageDialog() {
        this.setBodyScrollLock(false);
        this.messageDialogVisible = false;
        this.refreshMessageUnread();
      },

      setBodyScrollLock(locked) {
        try {
          document.body.style.overflow = locked ? 'hidden' : '';
        } catch (e) {}
      },

      getMessageHub() {
        return window.__messageWsHub || window.MessageWsHub || null;
      },

      getMessageHubListenerKey() {
        if (!this.messageHubListenerKey) {
          this.messageHubListenerKey = `stu_navbar_${Date.now()}_${Math.random().toString(36).slice(2)}`;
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
        if (!this.isLogined) return;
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
          let ajaxHeader = G.Storage.get('ajaxHeader') || [];
          if (ajaxHeader && ajaxHeader.length) return true;
          const token =
            sessionStorage.getItem('token') ||
            G.Storage.get('token') ||
            (this.user && this.user.token) ||
            '';
          if (!token) return false;
          G.Storage.set('ajaxHeader', [{ key: 'token', value: token }]);
          return true;
        } catch (e) {
          return false;
        }
      },


      refreshMessageUnread() {
        // in-flight 去重：防止并发重复请求
        if (this._unreadInFlight) return;
        if (!this.isLogined) {
          this.messageUnreadTotal = 0;
          return;
        }
        if (!this.ensureAjaxHeader()) return;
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
      }
    }
  });
})(Y);

