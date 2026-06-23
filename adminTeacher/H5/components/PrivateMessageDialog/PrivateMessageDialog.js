(function (G) {
  window["components_PrivateMessageDialog_PrivateMessageDialog"]({
    "component": true,
    "usingComponents": {}
  }, {
    template: '#TEMPLATE_components_PrivateMessageDialog_PrivateMessageDialog',
    props: {
      visible: {
        type: Boolean,
        default: false
      },
      pageMode: {
        type: Boolean,
        default: false
      },
      initialTarget: {
        type: Object,
        default: function () { return null; }
      }
    },
    data: function () {
      return {
        user: null,
        currentUserType: 'teacher',
        conversations: [],
        currentConversation: null,
        messages: [],
        inputContent: '',
        onlineStatusMap: {},
        pendingTarget: null,
        messageHubListenerKey: '',
        conversationReqSeq: 0,
        historyReqSeq: 0,
        historyPageNum: 1,
        historyPageSize: 30,
        historyHasMore: true,
        historyLoading: false,
        _convListDebounceTimer: null,
        readMarkDebounceTimer: null,
        _readInFlightConversationId: ''
      };
    },
    watch: {
      visible: {
        immediate: true,
        handler(v) {
          if (v) this.onOpen();
          else this.onHide();
        }
      },
      initialTarget: {
        immediate: true,
        handler(v) {
          if (!v) return;
          this.pendingTarget = Object.assign({}, v);
          if (this.visible) this.getConversationList(this.pendingTarget);
        }
      }
    },
    mounted() {
      this._convListInFlight = false;
      this.ensureUserContext();
      if (this.visible) this.onOpen();
    },
    beforeDestroy() {
      if (this.readMarkDebounceTimer) {
        clearTimeout(this.readMarkDebounceTimer);
        this.readMarkDebounceTimer = null;
      }
      this.onClose();
    },
    methods: {
      handleClose() {
        this.$emit('close');
      },
      checkSessionTarget() {
        let raw = sessionStorage.getItem('message_temp_target_once');
        if (!raw) return null;
        let flag = null;
        try { flag = JSON.parse(raw); } catch (e) {
          sessionStorage.removeItem('message_temp_target_once');
          return null;
        }
        sessionStorage.removeItem('message_temp_target_once');
        if (!flag || !flag.targetUserId) return null;
        let ts = Number(flag.ts || 0);
        if (ts && Date.now() - ts > 2 * 60 * 1000) return null;
        return flag;
      },
      onOpen() {
        this.ensureUserContext();
        // 优先从 sessionStorage 读取目标信息（来自学生列表点击私信按钒）
        let sessionTarget = this.checkSessionTarget();
        if (sessionTarget) {
          this.pendingTarget = sessionTarget;
        }
        this.getConversationList(this.pendingTarget || undefined);
        this.initWebSocket();
      },
      onClose() {
        this.closeWebSocket();
      },
      onHide() {
        // 显隐切换时，连接由全局 Hub 保持
      },
      getMessageHub() {
        return window.__messageWsHub || window.MessageWsHub || null;
      },
      isWsOpen() {
        let hub = this.getMessageHub();
        return !!(hub && typeof hub.isOpen === 'function' && hub.isOpen());
      },
      getMessageHubListenerKey() {
        if (!this.messageHubListenerKey) {
          this.messageHubListenerKey = `teacher_pm_dialog_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        }
        return this.messageHubListenerKey;
      },
      ensureUserContext() {
        if (this.user && this.user.userId) return;
        let parsed = null;
        try {
          let rawSession = sessionStorage.getItem('user');
          if (rawSession) parsed = JSON.parse(rawSession);
        } catch (e) {}
        if (!parsed) {
          try {
            let rawStore = G.Storage.get('user', 1) || G.Storage.get('user');
            if (rawStore) parsed = typeof rawStore === 'string' ? JSON.parse(rawStore) : rawStore;
          } catch (e) {}
        }
        parsed = parsed || {};
        parsed.userId = parsed.userId || parsed.id || (parsed.teacher && parsed.teacher.id) || '';
        parsed.token = parsed.token || sessionStorage.getItem('token') || '';
        this.user = parsed;
      },
      getOnlineKey(userId, userType) {
        return `${String(userType)}_${String(userId)}`;
      },
      normalizeUserType(userType) {
        let raw = String(userType || '').trim().toLowerCase();
        if (!raw) return '';
        if (raw === 'teacher' || raw === '1' || raw === 't' || raw === 'tea') return 'teacher';
        if (raw === 'student' || raw === '2' || raw === 'stu' || raw === 's') return 'student';
        return raw;
      },
      isSameUserType(a, b) {
        return this.normalizeUserType(a) === this.normalizeUserType(b);
      },
      getCurrentUserIds() {
        let ids = [this.user && this.user.userId, this.user && this.user.id, this.user && this.user.teacher && this.user.teacher.id, this.user && this.user.teacher && this.user.teacher.teacher_id];
        return Array.from(new Set(ids.map((v) => String(v || '')).filter(Boolean)));
      },
      getConversationTarget(item) {
        if (item.isTemp) {
          return { userId: item.target_id, userType: item.target_type, name: item.target_name };
        }
        let aType = this.normalizeUserType(item.user_a_type);
        let bType = this.normalizeUserType(item.user_b_type);
        let meType = this.normalizeUserType(this.currentUserType);
        // 优先按用户类型判断对端，避免当前用户ID口径差异导致识别错误
        if (aType === meType && bType !== meType) {
          return { userId: item.user_b_id, userType: item.user_b_type, name: item.user_b_name || item.target_name };
        }
        if (bType === meType && aType !== meType) {
          return { userId: item.user_a_id, userType: item.user_a_type, name: item.user_a_name || item.target_name };
        }
        let myIds = this.getCurrentUserIds();
        let isUserA = myIds.includes(String(item.user_a_id)) && this.isSameUserType(item.user_a_type, this.currentUserType);
        return isUserA
          ? { userId: item.user_b_id, userType: item.user_b_type, name: item.user_b_name || item.target_name }
          : { userId: item.user_a_id, userType: item.user_a_type, name: item.user_a_name || item.target_name };
      },
      applyConversationOnlineState(item) {
        let target = this.getConversationTarget(item);
        let key = this.getOnlineKey(target.userId, target.userType);
        let hasOnline = Object.prototype.hasOwnProperty.call(this.onlineStatusMap, key);
        let online = hasOnline ? !!this.onlineStatusMap[key] : !!item.is_online;
        this.$set(item, 'isOnline', online);
      },
      syncOnlineStatusFromConversations(list) {
        (list || []).forEach((item) => {
          let target = this.getConversationTarget(item);
          if (!target || !target.userId || !target.userType) return;
          this.$set(this.onlineStatusMap, this.getOnlineKey(target.userId, target.userType), !!item.is_online);
        });
      },
      getConversationList(options) {
        if (this._convListInFlight) return;
        this._convListInFlight = true;
        const reqSeq = ++this.conversationReqSeq;
        G.get('/api/message/conversations').then((res) => {
          if (reqSeq !== this.conversationReqSeq) return;
          let data = (res && !res.errorMsg && !res.errormsg) ? res.data : [];
          if (!Array.isArray(data)) return;
          this.conversations = data;
          this.syncOnlineStatusFromConversations(this.conversations);
          this.conversations.forEach((c) => this.applyConversationOnlineState(c));
          if (this.currentConversation) {
            let keep = this.conversations.find((c) => String(c.id) === String(this.currentConversation.id));
            this.currentConversation = keep || null;
          }
          if (options) this.handleTarget(options);
        }).catch(() => {
          if (reqSeq !== this.conversationReqSeq) return;
          // 保留现有会话，避免网络抖动导致列表闪空
        }).finally(() => {
          this._convListInFlight = false;
        });
      },
      queueConversationRefresh(delay) {
        let wait = typeof delay === 'number' ? delay : 320;
        if (this._convListDebounceTimer) return;
        this._convListDebounceTimer = setTimeout(() => {
          this._convListDebounceTimer = null;
          this.getConversationList();
        }, wait);
      },
      isSameTargetConversation(item, normalizedIds, targetType, targetName) {
        let target = this.getConversationTarget(item);
        let sameType = this.isSameUserType(target.userType, targetType);
        if (!sameType) return false;
        if (normalizedIds && normalizedIds.length && normalizedIds.includes(String(target.userId))) return true;
        if (targetName && String(target.name || '') === String(targetName)) return true;
        return false;
      },
      handleTarget(options) {
        if (!options) return;
        let targetUserId = options.targetUserId;
        let targetUserIds = Array.isArray(options.targetUserIds) ? options.targetUserIds : [];
        let targetType = options.targetType;
        let targetName = options.targetName || '';
        let courseId = options.courseId;
        let courseName = options.courseName || '';
        let normalizedIds = Array.from(new Set([targetUserId].concat(targetUserIds).map((v) => String(v || '')).filter(Boolean)));
        if ((!targetUserId && !normalizedIds.length) || !targetType) return;
        if (!targetUserId && normalizedIds.length) targetUserId = normalizedIds[0];
        let existNode = this.conversations.find((c) => !c.isTemp && this.isSameTargetConversation(c, normalizedIds, targetType, targetName));
        if (existNode) {
          // 命中正式会话后，清理同目标的临时会话，避免“两个窗口（一个定位一个未定位）”
          this.conversations = this.conversations.filter((c) => !(c.isTemp && this.isSameTargetConversation(c, normalizedIds, targetType, targetName)));
          this.selectConversation(existNode);
          this.pendingTarget = null;
          return;
        }
        let existTempNode = this.conversations.find((c) => c.isTemp && this.isSameTargetConversation(c, normalizedIds, targetType, targetName));
        if (existTempNode) {
          this.selectConversation(existTempNode);
          this.pendingTarget = null;
          return;
        }
        let newConv = {
          id: 'temp_' + Date.now(),
          isTemp: true,
          target_id: targetUserId,
          target_type: targetType,
          target_name: targetName || '新联系人',
          origin_course_id: courseId,
          origin_course_name: courseName,
          last_message_content: '',
          isOnline: !!this.onlineStatusMap[this.getOnlineKey(targetUserId, targetType)]
        };
        this.conversations.unshift(newConv);
        this.selectConversation(newConv);
        this.pendingTarget = null;
      },
      selectConversation(item) {
        this.currentConversation = item;
        this.$set(item, 'unread_count', 0);
        this.messages = [];
        this.historyPageNum = 1;
        this.historyHasMore = true;
        this.historyLoading = false;
        if (!item.isTemp) {
          this.getHistoryMessages(item.id, { reset: true });
        }
      },
      getHistoryMessages(conversationId, options) {
        options = options || {};
        if (this.historyLoading) return;
        if (!options.reset && !this.historyHasMore) return;
        const list = this.$refs.messageList;
        const prevScrollHeight = list ? list.scrollHeight : 0;
        const prevScrollTop = list ? list.scrollTop : 0;
        this.historyLoading = true;
        const reqSeq = ++this.historyReqSeq;
        const pageNum = options.reset ? 1 : this.historyPageNum;
        G.get('/api/message/history', { conversation_id: conversationId, pageNum: pageNum, pageSize: this.historyPageSize }).then((res) => {
          if (reqSeq !== this.historyReqSeq) return;
          if (!this.currentConversation || String(this.currentConversation.id) !== String(conversationId)) return;
          let incoming = this.normalizeMessages(Array.isArray(res && res.data) ? res.data : []);
          if (options.reset) {
            this.messages = incoming;
            this.historyPageNum = 2;
            this.historyHasMore = incoming.length >= this.historyPageSize;
            this.scrollToBottom();
            return;
          }
          let currentIds = new Set((this.messages || []).map((m) => String(m && m.id)));
          let prependList = incoming.filter((m) => !currentIds.has(String(m && m.id)));
          this.messages = prependList.concat(this.messages);
          this.historyPageNum = this.historyPageNum + 1;
          this.historyHasMore = incoming.length >= this.historyPageSize;
          this.$nextTick(() => {
            let msgList = this.$refs.messageList;
            if (msgList) {
              msgList.scrollTop = msgList.scrollHeight - prevScrollHeight + prevScrollTop;
            }
          });
        }).catch(() => {}).finally(() => {
          if (reqSeq === this.historyReqSeq) {
            this.historyLoading = false;
          }
        });
      },
      handleMessageScroll() {
        if (!this.currentConversation || this.currentConversation.isTemp) return;
        if (this.historyLoading || !this.historyHasMore) return;
        let list = this.$refs.messageList;
        if (!list) return;
        if (list.scrollTop <= 40) {
          this.getHistoryMessages(this.currentConversation.id, { reset: false });
        }
      },
      normalizeMessages(list) {
        let seen = new Set();
        let result = [];
        // 在归一化阶段预计算 is_self，避免渲染时因 this.user 时序问题导致判断错误
        let ids = this.getCurrentUserIds();
        (list || []).forEach((msg) => {
          let key = msg && msg.id ? String(msg.id) : `tmp_${result.length}`;
          if (seen.has(key)) return;
          seen.add(key);
          // 若后端未返回 is_self 字段且此时 user 已就绪，预先标记
          let normalized = Object.assign({}, msg);
          if (typeof normalized.is_self === 'undefined' && ids.length) {
            normalized.is_self = ids.includes(String(normalized.sender_id)) && this.isSameUserType(normalized.sender_type, this.currentUserType) ? 1 : 0;
          }
          result.push(normalized);
        });
        return result;
      },
      isSelfMessage(msg) {
        // 后端 history 接口已返回正确的 is_self，优先使用
        if (typeof msg.is_self !== 'undefined') return !!msg.is_self;
        // WS 实时推送的新消息没有 is_self 字段，使用本地判断作为兜底
        return this.getCurrentUserIds().includes(String(msg.sender_id)) && this.isSameUserType(msg.sender_type, this.currentUserType);
      },
      sendMessage() {
        if (!this.inputContent.trim() || !this.currentConversation) return;
        this.ensureUserContext();
        let content = this.inputContent.trim();
        let postData = { content: content };
        let tempTargetId = this.currentConversation.target_id;
        let tempTargetType = this.currentConversation.target_type;
        let tempCourseId = this.currentConversation.origin_course_id;
        let tempCourseName = this.currentConversation.origin_course_name;
        if (this.currentConversation.isTemp) {
          postData.receiver_id = tempTargetId;
          postData.receiver_type = tempTargetType;
          postData.origin_course_id = tempCourseId;
          postData.origin_course_name = tempCourseName;
        } else {
          postData.conversation_id = this.currentConversation.id;
        }
        let tempMsg = {
          id: 'msg_temp_' + Date.now(),
          content: content,
          is_self: true,
          sender_id: this.user.userId || this.getCurrentUserIds()[0] || '',
          sender_type: this.currentUserType,
          create_time: Date.now()
        };
        this.messages.push(tempMsg);
        this.inputContent = '';
        this.scrollToBottom();
        G.post('/api/message/send', postData, null, {loading: false}).then((res) => {
          if (res && !res.errorMsg && !res.errormsg) {
            if (res.data && res.data.message) {
              let idx = this.messages.findIndex((m) => m.id === tempMsg.id);
              if (idx >= 0) this.messages.splice(idx, 1, res.data.message);
            }
            // 临时会话发送成功后，用返回的真实 conversation_id 更新本地会话
            if (this.currentConversation.isTemp && res.data && res.data.conversation_id) {
              let realId = res.data.conversation_id;
              let tempId = this.currentConversation.id;
              // 更新当前会话的 ID 和状态
              this.$set(this.currentConversation, 'id', realId);
              this.$set(this.currentConversation, 'isTemp', false);
              // 更新列表中的临时会话项
              let convItem = this.conversations.find((c) => c.id === tempId);
              if (convItem) {
                this.$set(convItem, 'id', realId);
                this.$set(convItem, 'isTemp', false);
              }
              // 如果返回了完整会话数据，合并更新
              if (res.data.conversation) {
                Object.assign(this.currentConversation, res.data.conversation);
                if (convItem) Object.assign(convItem, res.data.conversation);
              }
              // 拉取历史消息
              this.getHistoryMessages(realId);
            }
          } else {
            this.messages = this.messages.filter((m) => m.id !== tempMsg.id);
          }
        }).catch(() => {
          this.messages = this.messages.filter((m) => m.id !== tempMsg.id);
        });
      },
      markAsRead(conversationId, opts) {
        opts = opts || {};
        if (!conversationId) return;
        let conv = this.conversations.find((c) => String(c.id) === String(conversationId));
        if (conv) this.$set(conv, 'unread_count', 0);
        if (!opts.immediate) {
          if (this.readMarkDebounceTimer) clearTimeout(this.readMarkDebounceTimer);
          this.readMarkDebounceTimer = setTimeout(() => {
            this.readMarkDebounceTimer = null;
            this.markAsRead(conversationId, { immediate: true });
          }, 220);
          return;
        }
        if (this._readInFlightConversationId && String(this._readInFlightConversationId) === String(conversationId)) return;
        this._readInFlightConversationId = String(conversationId);
        G.post('/api/message/read', { conversation_id: conversationId }, null, {loading: false}).catch(() => {}).finally(() => {
          if (String(this._readInFlightConversationId) === String(conversationId)) {
            this._readInFlightConversationId = '';
          }
        });
      },
      initWebSocket() {
        let hub = this.getMessageHub();
        if (!hub) {
          return;
        }
        let key = this.getMessageHubListenerKey();
        hub.subscribe(key, this.handleWsMessage.bind(this));
        hub.ensureConnection();
        // onOpen() 已调用 getConversationList()，WS 连接成功后有 sync 补偿机制，此处不再重复调用
      },
      closeWebSocket() {
        let hub = this.getMessageHub();
        if (hub) {
          let key = this.getMessageHubListenerKey();
          hub.unsubscribe(key);
        }
      },
      handleWsMessage(payload) {
        let event = payload.event;
        switch (event) {
          case 'init_online_status':
            this.handleInitOnlineStatus(payload);
            break;
          case 'receive_message':
            this.handleReceiveMessage(payload);
            break;
          case 'message_recalled':
            this.handleMessageRecalled(payload);
            break;
          case 'conversation_patch':
            this.handleConversationPatch(payload);
            break;
          case 'online_status':
            this.handleOnlineStatus(payload);
            break;
          case 'connected':
            // WS 重连后由 sync 机制补偿数据，不需要主动拉取会话列表
            break;
          case 'ws_closed':
            // 不再启动轮询，由 hub 的 fallback 机制处理
            break;
          case 'unread_total':
            // hub 已处理，页面可忽略或同步本地状态
            break;
        }
      },

      handleInitOnlineStatus(payload) {
        this.onlineStatusMap = {};
        (payload.online_users || payload.users || []).forEach((item) => {
          let key = item.key || this.getOnlineKey(item.user_id || item.id, item.user_type || item.type);
          this.$set(this.onlineStatusMap, key, true);
        });
        this.conversations.forEach((c) => this.applyConversationOnlineState(c));
      },

      handleReceiveMessage(payload) {
        let msgData = payload.message || payload.data;
        if (!msgData) return;
        let isViewing = this.visible && this.currentConversation &&
          String(this.currentConversation.id) === String(msgData.conversation_id);
        if (isViewing) {
          if (!this.messages.find((m) => String(m.id) === String(msgData.id))) {
            this.messages.push(msgData);
          }
          this.scrollToBottom();
          this.markAsRead(msgData.conversation_id);
        }
        this.updateConversationListWithMsg(msgData);
      },

      handleMessageRecalled(payload) {
        let recMsg = this.messages.find((m) => String(m.id) === String(payload.message_id));
        if (recMsg) {
          this.$set(recMsg, 'is_recalled', 1);
        }
        if (this.currentConversation && String(this.currentConversation.id) === String(payload.conversation_id)) {
          let lastMsg = this.messages.filter(m => !m.is_recalled).pop();
          if (lastMsg && this.currentConversation) {
            this.currentConversation.last_message_content = lastMsg.content;
          }
        }
      },

      handleConversationPatch(payload) {
        let convId = String(payload.conversation_id);
        let changes = payload.changes || {};
        let conv = this.conversations.find(c => String(c.id) === convId);
        if (conv) {
          if (changes.last_message_content !== undefined) this.$set(conv, 'last_message_content', changes.last_message_content);
          if (changes.last_message_time !== undefined) this.$set(conv, 'last_message_time', changes.last_message_time);
          if (changes.unread_count !== undefined) this.$set(conv, 'unread_count', changes.unread_count);
          let isViewing = this.visible && this.currentConversation && String(this.currentConversation.id) === convId;
          if (isViewing) {
            this.$set(conv, 'unread_count', 0);
          }
          this.conversations.sort((a, b) => {
            let ta = new Date(a.last_message_time || 0).getTime();
            let tb = new Date(b.last_message_time || 0).getTime();
            return tb - ta;
          });
        } else {
          // 防抖：500ms内不重复拉取会话列表
          this.queueConversationRefresh(500);
        }
      },

      handleOnlineStatus(payload) {
        let key = payload.user_key || this.getOnlineKey(payload.user_id || payload.id, payload.user_type || payload.type);
        let isOnline = payload.is_online !== undefined ? payload.is_online : payload.online;
        this.$set(this.onlineStatusMap, key, isOnline);
        this.conversations.forEach((c) => this.applyConversationOnlineState(c));
        if (this.currentConversation) this.applyConversationOnlineState(this.currentConversation);
      },
      updateConversationListWithMsg(msg) {
        let exist = this.conversations.find((c) => String(c.id) === String(msg.conversation_id));
        if (exist) {
          exist.last_message_content = msg.content;
          exist.last_message_time = msg.create_time;
          // 只有对方发的消息才增加未读数，自己发的消息不计入
          let isSelf = this.isSelfMessage(msg);
          let isViewing = this.visible && this.currentConversation && String(this.currentConversation.id) === String(exist.id);
          let shouldAddUnread = !isSelf && !isViewing;
          if (shouldAddUnread) exist.unread_count = Number(exist.unread_count || 0) + 1;
          this.conversations = [exist].concat(this.conversations.filter((c) => String(c.id) !== String(exist.id)));
          return;
        }
        this.queueConversationRefresh(320);
      },
      getTargetName(item) {
        let target = this.getConversationTarget(item);
        return target.name || '联系人';
      },
      getUnreadCount(item) {
        return Number(item && item.unread_count ? item.unread_count : 0) || 0;
      },
      showTimeDivider(currentMsg, prevMsg) {
        if (!prevMsg) return true;
        let t1 = Number(currentMsg.create_time);
        let t2 = Number(prevMsg.create_time);
        t1 = isNaN(t1) ? new Date(currentMsg.create_time).getTime() : t1;
        t2 = isNaN(t2) ? new Date(prevMsg.create_time).getTime() : t2;
        if (isNaN(t1) || isNaN(t2)) return true;
        return (t1 - t2) > 10 * 60 * 1000;
      },
      formatTime(timeStr, isDivider) {
        if (!timeStr) return '';
        let timestamp = Number(timeStr);
        let d = isNaN(timestamp) ? new Date(timeStr) : new Date(timestamp);
        if (isNaN(d.getTime())) return '';
        let now = new Date();
        let pad = (n) => n < 10 ? '0' + n : n;
        if (!isDivider && d.toDateString() === now.toDateString()) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
        return `${d.getMonth() + 1}-${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      },
      scrollToBottom() {
        this.$nextTick(() => {
          let list = this.$refs.messageList;
          if (list) list.scrollTop = list.scrollHeight;
        });
      }
    }
  });
})(Y);
