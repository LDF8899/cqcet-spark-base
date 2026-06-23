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
          // 仅保留 conversations 轮询，unread-total 由 Master 统一轮询管理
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
    "pages/login/loginx",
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
    "navigationBarTextStyle": "black"
  },
  "sitemapLocation": "sitemap.json",
  "Web": {
    "defaultPage": "pages/login/loginx"
  }
},{
    onError: function(error) {
      //G.reEnter('/pages/err/err?msg=系统错误,请退出微信重试!\r\n' + error);
    },
    onLogin: '/pages/login/loginx',
    autoLogin: function(success, fail) {
      try {
        var expectedRole = 'teacher';
        var currentRole = sessionStorage.getItem('appRole');
        if (currentRole && currentRole !== expectedRole) {
          alert('跨端访问已禁止，请重新登录');
          sessionStorage.clear();
          G.Storage.remove('user', 1);
          G.$go('/pages/login/loginx','redirectTo');
          return false;
        }
        // console.log(sessionStorage.getItem('user'))
        var user = sessionStorage.getItem('user')
        // console.log('缓存中获取的登录用户:', user)
        G.Storage.set('loginRedirectTo', '/pages/netatlas')
        if (!user) {
          fail();
          return false;
        }
        user = JSON.parse(user);
        user.userId = user.userId || user.id;
        // const tokenGet = sessionStorage.getItem('teacherInfo')
        // var tokenGet = G.Storage.get('token')
        G.Storage.set('userInfo', user);
        let courseUnitId = sessionStorage.getItem('course')?JSON.parse(sessionStorage.getItem('course')).unitId:null;
        G.Storage.set('ajaxHeader', [{
            key: 'token',
            value: user.token
          },
          {
            key: 'unitId',
            value: courseUnitId || user.unitId
          }
        ], {
          type: 2
        })
        // 将 token 发送给主进程
        if (window.electronAPI) {
          window.electronAPI.sendToken([{
            key: 'token',
            value: user.token
          }]); // 使用预加载脚本暴露的 API
          console.log('token sent to main process');
        } else {
          // console.error('electronAPI is not available');
        }

        success()
      } catch (e) {
        fail(e);
      }
    },
    Interceptor: function(data, next) {
      var _this = this,userInfo = G.Storage.get('userInfo');
      switch (data.code) {
        case 400:
          if (window.__teacherRetrying400) {
            G.Storage.remove('user', 1);
            G.$go('/pages/login/loginx', 'redirectTo');
            return;
          }
          window.__teacherRetrying400 = true;
          G.Storage.get('autoLogin')(function() {
            window.__teacherRetrying400 = false;
            _this.action();
          }, function() {
            window.__teacherRetrying400 = false;
            G.Storage.remove('user', 1);
            G.$go('/pages/login/loginx', 'redirectTo');
          });
          break
        default:
          if (data.errMsg) data.errorMsg = data.errMsg;
          next(data);
          break
      }
    }
  })
})(Y)
