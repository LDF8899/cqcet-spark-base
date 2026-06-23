//require('./utils/index.js');
//require('./config.js');
(function(G) {
  if (!window.__messageWsHub) {
    const messageSyncManager = {
      ws: null,
      manualClose: false,
      heartbeatTimer: null,
      reconnectTimer: null,
      reconnectAttempts: 0,
      maxReconnectAttempts: 10,
      lastSyncTime: null,
      listeners: {},
      onlineUserMap: {},
      unreadTotal: 0,
      fallbackTimer: null,
      subscribe(key, fn) {
        if (!key || typeof fn !== 'function') return;
        this.listeners[key] = fn;
      },
      unsubscribe(key) {
        if (!key) return;
        delete this.listeners[key];
      },
      emit(payload) {
        Object.keys(this.listeners).forEach((k) => {
          try { this.listeners[k](payload || {}); } catch (e) {}
        });
      },
      getToken() {
        try {
          const user = JSON.parse(sessionStorage.getItem('user') || '{}');
          return user.token || sessionStorage.getItem('token') || (G.Storage.get('token')) || '';
        } catch (e) {
          return sessionStorage.getItem('token') || (G.Storage.get('token')) || '';
        }
      },
      isOpen() {
        return !!(this.ws && this.ws.readyState === WebSocket.OPEN);
      },
      startHeartbeat() {
        this.stopHeartbeat();
        this.heartbeatTimer = setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            try {
              this.ws.send(JSON.stringify({ event: 'heartbeat', data: {} }));
            } catch (e) {}
          }
        }, 30000);
      },
      stopHeartbeat() {
        if (this.heartbeatTimer) {
          clearInterval(this.heartbeatTimer);
          this.heartbeatTimer = null;
        }
      },
      startFallback() {
        if (this.fallbackTimer) return;
        this.fallbackTimer = setInterval(() => {
          // 仅保留 conversations 轮询，unread-total 由 Navbar 统一轮询管理
          fetch('/api/message/conversations').catch(() => {});
        }, 30000);
      },
      stopFallback() {
        if (this.fallbackTimer) {
          clearInterval(this.fallbackTimer);
          this.fallbackTimer = null;
        }
      },
      ensureConnection() {
        if (typeof WebSocket === 'undefined') return;
        const token = this.getToken();
        if (!token) return;
        if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return;
        this.manualClose = false;
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${location.host}/ws/message?token=${encodeURIComponent(token)}&platform=H5`;
        this.ws = new WebSocket(wsUrl);
        this.ws.onopen = () => {
          this.reconnectAttempts = 0;
          this.stopFallback();
          if (this.lastSyncTime) {
            try {
              this.ws.send(JSON.stringify({ event: 'sync', last_sync_time: this.lastSyncTime }));
            } catch (e) {}
          }
          this.lastSyncTime = Date.now();
          this.startHeartbeat();
          this.emit({ event: 'connected' });
        };
        this.ws.onmessage = (e) => {
          try {
            const payload = JSON.parse(e.data || '{}');
            this.lastSyncTime = Date.now();
            if (payload.event === 'init_online_status') {
              this.onlineUserMap = {};
              (payload.online_users || payload.users || []).forEach(function(u) {
                if (!u) return;
                var key = u.key || (u.user_type + '_' + u.user_id);
                this.onlineUserMap[key] = true;
              }.bind(this));
            } else if (payload.event === 'online_status') {
              var key = payload.user_key || (payload.user_type + '_' + payload.user_id);
              if (key) {
                this.onlineUserMap[key] = payload.is_online !== undefined ? payload.is_online : !!payload.online;
              }
            } else if (payload.event === 'unread_total') {
              this.unreadTotal = payload.total || 0;
            }
            this.emit(payload);
          } catch (err) {}
        };
        this.ws.onclose = () => {
          this.stopHeartbeat();
          this.lastSyncTime = Date.now();
          this.ws = null;
          this.emit({ event: 'ws_closed' });
          if (this.manualClose) return;
          this.reconnectAttempts++;
          if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectTimer = setTimeout(() => {
              this.ensureConnection();
            }, 5000);
          } else {
            this.startFallback();
          }
        };
        this.ws.onerror = () => {};
      },
      close() {
        this.manualClose = true;
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.stopHeartbeat();
        this.stopFallback();
        if (this.ws) {
          try { this.ws.close(); } catch (e) {}
          this.ws = null;
        }
      }
    };
    window.__messageWsHub = messageSyncManager;
    window.MessageWsHub = messageSyncManager;
  }
  G.App({
  "pages": [
    "pages/index/index",
    "pages/message/index",
    "pages/login/login",
    "pages/err/err",
    "components/Master/Master",
    "components/Drawer/Drawer",
    "components/Input/Checkbox/Checkbox",
    "components/Input/Number/Number",
    "components/Input/Mixinput/Mixinput",
    "components/Input/OnlySelect/OnlySelect",
    "components/Input/AnySelect/AnySelect",
    "components/Input/Editor/Editor",
    "components/Input/Region/Region",
    "components/List/Status/Status",
    "components/List/Page/Page",
    "components/Form/Items/Items",
    "components/Modal/Modal",
    "pages/configuration/list/list",
    "pages/menu/list/list",
    "pages/model/list/list",
    "pages/model/edit/edit",
    "pages/user/list/list",
    "pages/user/group/group",
    "pages/group/list/list",
    "pages/group/menu/menu",
    "pages/unit/list/list",
    "pages/unit/user/user",
    "pages/user/passWord/passWord",
    "pages/alumni/list/list",
    "pages/alumni/member/list",
    "pages/map/map",
    "pages/map/mapss"
  ],
  "window": {
    "backgroundTextStyle": "light",
    "navigationBarBackgroundColor": "#fff",
    "navigationBarTitleText": "学生端",
    "navigationBarTextStyle": "black"
  },
  "sitemapLocation": "sitemap.json",
  "Web": {
    "defaultPage": "pages/menu/list/list"
  }
},{
    onError: function(error) {
      //G.reEnter('/pages/err/err?msg=系统错误,请退出微信重试!\r\n' + error);
    },
    onLogin: '/pages/login/student',
    autoLogin: function(success, fail) {
      try {
        // 防止无限循环：检查是否在短时间内重复调用
        const now = Date.now();
        const lastAutoLoginTime = window._lastAutoLoginTime || 0;
        const autoLoginCount = window._autoLoginCount || 0;
        
        if (now - lastAutoLoginTime < 5000) { // 5秒内
          window._autoLoginCount = autoLoginCount + 1;
          if (window._autoLoginCount > 3) {
            console.error('检测到autoLogin无限循环，强制跳转到登录页');
            // 清理所有数据
            sessionStorage.clear();
            G.Storage.remove('user', 1);
            G.Storage.remove('logined', 2);
            window.location.href = '/pages/login/index.html';
            return false;
          }
        } else {
          window._autoLoginCount = 1;
        }
        window._lastAutoLoginTime = now;
        
        var expectedRole = 'student';
        var currentRole = sessionStorage.getItem('appRole');
        if (currentRole && currentRole !== expectedRole) {
          alert('跨端访问已禁止，请重新登录');
          sessionStorage.clear();
          G.Storage.remove('user', 1);
          G.$go('/pages/login/student','redirectTo');
          return false;
        }
        
        // 首先尝试从sessionStorage获取用户信息
        let user = null;
        const sessionUserInfo = sessionStorage.getItem('user');
        if (sessionUserInfo) {
          try {
            user = JSON.parse(sessionUserInfo);
            console.log('从sessionStorage获取用户信息成功');
          } catch (e) {
            console.log('解析sessionUserInfo失败:', e);
          }
        }
        
        // 如果sessionStorage中没有有效用户信息，再从G.Storage获取
        if (!user || typeof user !== 'object') {
          let rawUser = G.Storage.get('user', 1);
          if (!rawUser) {
            console.log('未找到用户信息，需要重新登录');
            // 不要立即调用fail，先尝试清除可能损坏的会话数据
            try {
              sessionStorage.removeItem('userInfo');
            } catch (err) {}
            fail();
            return false;
          }
          
          // 安全地解析用户数据
          try {
            user = typeof rawUser === 'string' ? JSON.parse(rawUser) : rawUser;
            if (typeof user !== 'object' || user === null) {
              console.error('用户信息格式无效');
              G.Storage.remove('user', 1);
              sessionStorage.removeItem('userInfo');
              fail('用户信息格式错误');
              return false;
            }
            console.log('从G.Storage获取用户信息成功');
          } catch (e) {
            console.error('解析用户信息失败:', e);
            G.Storage.remove('user', 1);
            sessionStorage.removeItem('userInfo');
            fail('用户信息解析失败');
            return false;
          }
        }
        
        // 确保用户有标识字段
        user.userId = user.userId || user.id;
        if (!user.userId && !user.stu?.id && !user.student?.id) {
          console.error('用户信息缺少必要的标识字段');
          fail('用户信息不完整');
          return false;
        }
        
        // 处理courseUnitId
        let courseUnitId = '';
        try {
          courseUnitId = sessionStorage.getItem('course') ? 
                        JSON.parse(sessionStorage.getItem('course')).unitId : 
                        null;
        } catch (e) {
          console.log('获取courseUnitId失败:', e);
        }
        console.log('courseUnitId:', courseUnitId || '未设置');
        
        // 设置请求头
        try {
          G.Storage.set('ajaxHeader', [{
              key: 'token',
              value: user.token || ''
            },
            {
              key: 'unitId',
              value: courseUnitId || user.unitId || ''
            }
          ], {
            type: 2
          });
        } catch (e) {
          console.error('设置请求头失败:', e);
          // 即使请求头设置失败，也继续登录流程，因为用户信息是有效的
        }
        
        // 标记登录成功
        G.Storage.set('logined', true, 2);
        console.log('自动登录成功');
        success();
      } catch (e) {
        console.error('自动登录过程发生异常:', e);
        // 不要在catch块中直接调用fail，避免重复触发跳转
        try {
          // 清理可能损坏的会话数据
          sessionStorage.removeItem('userInfo');
          G.Storage.set('logined', false, 2);
        } catch (err) {}
        fail(e.message || '自动登录失败');
      }
    },
    Interceptor: function(data, next) {
      var _this = this;
      switch (data.code) {
        case 400:
          if (!window.__stuRetrying400) {
            window.__stuRetrying400 = true;
            G.Storage.get('autoLogin')(function() {
              window.__stuRetrying400 = false;
              _this.action();
            }, function() {
              window.__stuRetrying400 = false;
              try {
                G.Storage.remove('user', 1);
                G.Storage.remove('logined', 2);
                sessionStorage.removeItem('userInfo');
                sessionStorage.removeItem('token');
                G.Storage.set('ajaxHeader', [], { type: 2 });
              } catch (e) {}
              G.$go('/pages/login/student', 'redirectTo');
            });
            return;
          }
          // 更智能地处理400错误，只有特定的认证相关错误才跳转到登录
          // 检查是否是认证错误（token无效、过期等）
          const isAuthError = data.errorMsg && 
                            (data.errorMsg.includes('token') || 
                             data.errorMsg.includes('认证') || 
                             data.errorMsg.includes('未登录') ||
                             data.errorMsg.includes('invalid') ||
                             data.errorMsg.includes('expired'));
          
          if (isAuthError) {
            console.log('检测到认证错误，清理认证数据并跳转到登录页');
            
            // 清理所有认证相关数据，防止无限循环
            try {
              G.Storage.remove('user', 1);
              G.Storage.remove('logined', 2);
              sessionStorage.removeItem('userInfo');
              sessionStorage.removeItem('token');
              // 清除请求头中的token
              G.Storage.set('ajaxHeader', [], { type: 2 });
            } catch (e) {
              console.error('清理认证数据失败:', e);
            }
            
            // 直接跳转到登录页，不要重新调用autoLogin
            console.log('即将跳转到登录页');
            setTimeout(() => {
              G.Storage.set('loginRedirectTo', '/pages/netatlas')
            }, 100);
            
            return; // 阻止继续执行
          } else {
            // 其他类型的400错误继续处理，不跳转到登录页
            console.log('非认证类400错误，继续处理:', data.errorMsg || data.errMsg);
            if (data.errMsg) data.errorMsg = data.errMsg;
            next(data);
          }
          break;
        default:
          if (data.errMsg) data.errorMsg = data.errMsg;
          next(data);
          break;
      }
    }
  })
})(Y)
