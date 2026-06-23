/**
 * 私信模块后端路由
 * 数据库表：conversations / messages
 */
module.exports = function (app, models, $, db, nm) {
    // ========== 常量与工具函数 ==========

    const CONVERSATION_TABLE = 'conversations';
    const MESSAGE_TABLE = 'messages';
    const Clients = new Map();
    const ConversationLocks = new Map();
    const HttpOnlineUsers = new Map();
    const HTTP_ONLINE_TTL = 18 * 1000;

    // 用户身份缓存：避免每次请求都查库推断身份
    // key: userId, value: { userType, userIds, timestamp }
    const userIdentityCache = new Map();
    const IDENTITY_CACHE_TTL = 5 * 60 * 1000; // 5分钟过期

    const esc = (val = '') => String(val).replace(/'/g, "''");
    const now = () => Date.now();
    const getUserTypeFromSession = async (session) => {
        if (session && session.stu) return 'student';
        if (session && session.teacher) return 'teacher';
        let userId = session && session.userId ? String(session.userId) : '';
        if (!userId) return 'teacher';
        let stuRows = await db._evalSync(`SELECT id FROM sp_students WHERE id='${esc(userId)}' OR student_id='${esc(userId)}' LIMIT 1`).catch(() => []);
        if (!(stuRows && stuRows.errorMsg) && Array.isArray(stuRows) && stuRows.length > 0) return 'student';
        let teacherRows = await db._evalSync(`SELECT id FROM sp_teacher WHERE id='${esc(userId)}' LIMIT 1`).catch(() => []);
        if (!(teacherRows && teacherRows.errorMsg) && Array.isArray(teacherRows) && teacherRows.length > 0) return 'teacher';
        return 'teacher';
    };
    const getUserKey = (userType, userId) => `${String(userType)}_${String(userId)}`;
    const unique = (arr) => Array.from(new Set((arr || []).map((v) => String(v)).filter(Boolean)));
    const findTeacherByAnyId = async (teacherId) => {
        if (!teacherId) return null;
        let rows = await db._evalSync(`SELECT id, name FROM sp_teacher WHERE id='${esc(teacherId)}' LIMIT 1`);
        if (rows && rows.errorMsg) return null;
        return rows && rows[0] ? rows[0] : null;
    };
    const getUserIdCandidates = async (session, userType) => {
        let ids = [session && session.userId];
        if (String(userType) === 'teacher') {
            if (session && session.teacher) {
                ids.push(session.teacher.id);
            }
            let seed = unique(ids);
            if (seed.length > 0) {
                let row = await findTeacherByAnyId(seed[0]).catch(() => null);
                if (row) {
                    ids.push(row.id);
                }
            }
            return unique(ids);
        }
        if (String(userType) === 'student') {
            if (session && session.stu) {
                ids.push(session.stu.id);
                ids.push(session.stu.student_id);
            }
            let seed = unique(ids);
            if (seed.length > 0) {
                let cond = seed.map((id) => `id='${esc(id)}' OR student_id='${esc(id)}'`).join(' OR ');
                let rows = await db._evalSync(`SELECT id, student_id FROM sp_students WHERE ${cond} LIMIT 1`);
                if (!(rows && rows.errorMsg) && rows && rows[0]) {
                    ids.push(rows[0].id);
                    ids.push(rows[0].student_id);
                }
            }
        }
        return unique(ids);
    };

    async function getIdentityFromSession(session) {
        // 优先从 session 对象直接取
        if (session && session.stu) {
            return {
                userType: 'student',
                userIds: unique([session.stu.id, session.stu.student_id, session.userId].filter(Boolean).map(String)),
                senderId: String(session.stu.id)
            };
        }
        if (session && session.teacher) {
            return {
                userType: 'teacher',
                userIds: unique([session.teacher.id, session.userId].filter(Boolean).map(String)),
                senderId: String(session.teacher.id)
            };
        }
        
        // 从缓存取
        let userId = session && session.userId ? String(session.userId) : '';
        if (!userId) return null;
        
        let cached = userIdentityCache.get(userId);
        if (cached && (Date.now() - cached.timestamp) < IDENTITY_CACHE_TTL) {
            return cached;
        }
        
        // fallback 查库，结果存入缓存
        let userType = await getUserTypeFromSession(session);
        let userIds = await getUserIdCandidates(session, userType);
        if (!userType || !userIds || userIds.length === 0) return null;
        
        let result = { userType, userIds, senderId: userIds[0], timestamp: Date.now() };
        userIdentityCache.set(userId, result);
        return result;
    }

    const normalizePair = (userAId, userAType, userBId, userBType) => {
        let aKey = `${String(userAType)}_${String(userAId)}`;
        let bKey = `${String(userBType)}_${String(userBId)}`;
        if (aKey > bKey) {
            return {
                userAId: userBId,
                userAType: userBType,
                userBId: userAId,
                userBType: userAType
            };
        }
        return { userAId, userAType, userBId, userBType };
    };

    const getConversationType = (userAType, userBType) => {
        return userAType === 'student' && userBType === 'student' ? 'student_student' : 'teacher_student';
    };

    const withConversationLock = async (lockKey, task) => {
        while (ConversationLocks.get(lockKey)) {
            await ConversationLocks.get(lockKey);
        }
        let unlock;
        const lockPromise = new Promise((resolve) => {
            unlock = resolve;
        });
        ConversationLocks.set(lockKey, lockPromise);
        try {
            return await task();
        } finally {
            ConversationLocks.delete(lockKey);
            unlock();
        }
    };

    const getConversationSortTime = (conv) => {
        if (!conv) return 0;
        let t = Number(conv.last_message_time || conv.update_time || conv.create_time || 0);
        return isNaN(t) ? 0 : t;
    };

    const isConversationMember = (conv, userIds, userType) => {
        let idSet = new Set(unique(userIds));
        return (
            (idSet.has(String(conv.user_a_id)) && String(conv.user_a_type) === String(userType)) ||
            (idSet.has(String(conv.user_b_id)) && String(conv.user_b_type) === String(userType))
        );
    };

    const getPeerFromConversation = (conv, userIds, userType) => {
        let idSet = new Set(unique(userIds));
        if (idSet.has(String(conv.user_a_id)) && String(conv.user_a_type) === String(userType)) {
            return {
                userId: conv.user_b_id,
                userType: conv.user_b_type
            };
        }
        return {
            userId: conv.user_a_id,
            userType: conv.user_a_type
        };
    };

    const getCurrentOnlineUsers = () => {
        // TTL 清理 HttpOnlineUsers（由 WS 心跳维护）
        let nowTime = now();
        Array.from(HttpOnlineUsers.entries()).forEach(([key, ts]) => {
            if (!ts || nowTime - Number(ts) > HTTP_ONLINE_TTL) {
                HttpOnlineUsers.delete(key);
            }
        });
        // 只返回 WS 连接的在线用户
        return Array.from(Clients.keys()).map((key) => {
            let [userType, ...rest] = key.split('_');
            return {
                user_type: userType,
                user_id: rest.join('_'),
                key: key
            };
        });
    };

    const markUsersOnline = (userType, userIds) => {
        let ts = now();
        unique(userIds).forEach((id) => {
            HttpOnlineUsers.set(getUserKey(userType, id), ts);
        });
    };

    const isAnyAliasOnline = (userType, aliasIds) => {
        let keySet = new Set(getCurrentOnlineUsers().map((u) => u.key));
        return unique(aliasIds).some((id) => keySet.has(getUserKey(userType, id)));
    };

    const broadcastOnlineStatus = (userType, userId, isOnline) => {
        let key = getUserKey(userType, userId);
        let msgStr = JSON.stringify({
            event: 'online_status',
            user_type: userType,
            user_id: String(userId),
            user_key: key,
            is_online: isOnline
        });
        Clients.forEach((set, clientKey) => {
            if (clientKey !== key) {
                set.forEach((ws) => {
                    if (ws.readyState === 1) ws.send(msgStr);
                });
            }
        });
    };

    const notifyUserIds = (userIds, userType, payload) => {
        let ids = unique(userIds);
        if (!ids.length) return;
        let msgStr = JSON.stringify(payload);
        let wsSet = new Set();
        ids.forEach((id) => {
            let key = getUserKey(userType, id);
            let set = Clients.get(key);
            if (!set) return;
            set.forEach((ws) => wsSet.add(ws));
        });
        wsSet.forEach((ws) => {
            if (ws.readyState === 1) ws.send(msgStr);
        });
    };

    const getUserDisplayName = async (userType, userId) => {
        if (!userType || !userId) return '';
        if (String(userType) === 'teacher') {
            let row = await findTeacherByAnyId(userId).catch(() => null);
            return row ? String(row.name || '') : '';
        }
        let rows = await db._evalSync(`SELECT name FROM sp_students WHERE id='${esc(userId)}' OR student_id='${esc(userId)}' LIMIT 1`);
        if (rows && rows.errorMsg) throw new Error(rows.errorMsg);
        return rows && rows[0] ? String(rows[0].name || '') : '';
    };

    const normalizeUserIdByType = async (userType, userId) => {
        if (!userType || !userId) return String(userId || '');
        if (String(userType) === 'teacher') {
            let row = await findTeacherByAnyId(userId).catch(() => null);
            return String((row && row.id) || userId);
        }
        let rows = await db._evalSync(
            `SELECT id, student_id FROM sp_students WHERE id='${esc(userId)}' OR student_id='${esc(userId)}' LIMIT 1`
        );
        if (rows && rows.errorMsg) throw new Error(rows.errorMsg);
        if (rows && rows[0] && rows[0].id) {
            return String(rows[0].id);
        }
        return String(userId);
    };
    const acquireDbConnection = () => {
        return new Promise((resolve, reject) => {
            db.connect(
                (connection) => resolve(connection),
                (err) => reject(new Error((err && err.errorMsg) || '获取数据库连接失败'))
            );
        });
    };
    const releaseDbConnection = (connection) => {
        if (!connection) return;
        try {
            if (db.pool && typeof db.pool.releaseConnection === 'function') {
                db.pool.releaseConnection(connection);
                return;
            }
            if (typeof connection.release === 'function') {
                connection.release();
            }
        } catch (e) {}
    };

    const getNotifyUserIdsByType = async (userType, userId) => {
        if (!userType || !userId) return [];
        if (String(userType) === 'teacher') {
            let row = await findTeacherByAnyId(userId).catch(() => null);
            if (!row) return [String(userId)];
            return unique([userId, row.id]);
        }
        let rows = await db._evalSync(
            `SELECT id, student_id FROM sp_students WHERE id='${esc(userId)}' OR student_id='${esc(userId)}' LIMIT 1`
        );
        if (rows && rows.errorMsg) {
            return [String(userId)];
        }
        if (rows && rows[0]) {
            return unique([userId, rows[0].id, rows[0].student_id]);
        }
        return [String(userId)];
    };

    
    const isUserExistsByType = async (userType, userId) => {
        if (!userType || !userId) return false;
        if (String(userType) === 'teacher') {
            let row = await findTeacherByAnyId(userId).catch(() => null);
            return !!row;
        }
        let rows = await db._evalSync(`SELECT id FROM sp_students WHERE id='${esc(userId)}' OR student_id='${esc(userId)}' LIMIT 1`);
        return !(rows && rows.errorMsg) && Array.isArray(rows) && rows.length > 0;
    };

    const getOrCreateConversation = async (opts) => {
        let { userAId, userAType, userBId, userBType, courseId, courseName } = opts;
        // 优化：如果传入的 ID 已经是标准格式，跳过 normalize 查询
        // 这里假设 normalizeUserIdByType 主要是处理别名映射，如果 ID 已经是主键则不需要
        // 但为了保持兼容性，仍保留 normalize，但并行执行以减少等待时间
        let [normalizedAId, normalizedBId] = await Promise.all([
            normalizeUserIdByType(userAType, userAId),
            normalizeUserIdByType(userBType, userBId)
        ]);
        userAId = normalizedAId;
        userBId = normalizedBId;
        let normalized = normalizePair(userAId, userAType, userBId, userBType);
        userAId = normalized.userAId;
        userAType = normalized.userAType;
        userBId = normalized.userBId;
        userBType = normalized.userBType;
        let type = getConversationType(userAType, userBType);
        let lockKey = `${type}|${userAType}|${userAId}|${userBType}|${userBId}`;
        return await withConversationLock(lockKey, async () => {
            // 优化：并行查询两个用户的别名信息
            let [aliasA, aliasB] = await Promise.all([
                getNotifyUserIdsByType(userAType, userAId),
                getNotifyUserIdsByType(userBType, userBId)
            ]);
            let aliasAIn = aliasA.map((id) => `'${esc(id)}'`).join(',');
            let aliasBIn = aliasB.map((id) => `'${esc(id)}'`).join(',');
            let selectSql = `SELECT * FROM ${CONVERSATION_TABLE} WHERE type='${esc(type)}' AND user_a_type='${esc(userAType)}' AND user_b_type='${esc(userBType)}' AND user_a_id IN (${aliasAIn || "''"}) AND user_b_id IN (${aliasBIn || "''"}) AND status=1 ORDER BY COALESCE(last_message_time, update_time, create_time) DESC`;
            let rows = await db._evalSync(selectSql);
            if (rows && rows.errorMsg) throw new Error(rows.errorMsg);
            if (rows && rows.length > 0) {
                // 若意外出现多条（不应该发生），仅记录日志，不做修复
                if (rows.length > 1) {
                    console.warn(`[getOrCreateConversation] 发现多条重复会话: type=${type}, userA=${userAType}/${userAId}, userB=${userBType}/${userBId}, count=${rows.length}`);
                }
                // 直接返回第一条会话
                return rows[0];
            }

            let conversationId = $.snowflake();
            let time = now();
            let insertSql = `INSERT INTO ${CONVERSATION_TABLE} (id, type, user_a_type, user_a_id, user_b_type, user_b_id, origin_course_id, origin_course_name, last_message_id, last_message_content, last_message_time, user_a_last_read_message_id, user_b_last_read_message_id, status, create_time, update_time) VALUES ('${esc(conversationId)}','${esc(type)}','${esc(userAType)}','${esc(userAId)}','${esc(userBType)}','${esc(userBId)}',${courseId ? `'${esc(courseId)}'` : 0},'${esc(courseName || '')}',NULL,'',NULL,NULL,NULL,1,'${time}','${time}')`;
            let insertRet = await db._evalSync(insertSql);
            if (insertRet && insertRet.errorMsg) {
                rows = await db._evalSync(`${selectSql} LIMIT 1`);
                if (rows && rows.errorMsg) throw new Error(rows.errorMsg);
                if (rows && rows[0]) return rows[0];
                throw new Error(insertRet.errorMsg);
            }

            rows = await db._evalSync(`${selectSql} LIMIT 1`);
            if (rows && rows.errorMsg) throw new Error(rows.errorMsg);
            return rows && rows[0];
        });
    }
    
    // ========== Presence 区域：连接管理、心跳、在线状态 ==========
    
    if (app.ws) {
        app.ws('/ws/message', async function (ws, req) {

            let token = req.query.token;
            if (!token) {
                return ws.close();
            }

            let session = $.Storage.get('session_' + token);
            if (!session) {
                try {
                    session = await models.session.findSync({ id: token });
                } catch (e) { }
            }
            if (!session || !session.userId) {
                return ws.close();
            }

            let userId = String(session.userId);
            let userType = await getUserTypeFromSession(session);
            let userIds = await getUserIdCandidates(session, userType);
            if (!userIds.length) userIds = [userId];
            let userKeys = userIds.map((id) => getUserKey(userType, id));
            markUsersOnline(userType, userIds);

            ws.userId = userId;
            ws.userType = userType;
            ws.userKeys = userKeys;
            ws.connectedAt = now();

            userKeys.forEach((userKey, idx) => {
                if (!Clients.has(userKey)) {
                    Clients.set(userKey, new Set());
                    broadcastOnlineStatus(userType, userIds[idx], true);
                }
                Clients.get(userKey).add(ws);
            });

            ws.send(JSON.stringify({
                event: 'init_online_status',
                online_users: getCurrentOnlineUsers()
            }));

            ws.on('message', async function (msg) {
                try {
                    let text = typeof msg === 'string' ? msg : String(msg || '');
                    let data = JSON.parse(text);
                    if (data.event === 'heartbeat') {
                        markUsersOnline(userType, userIds);
                        ws.send(JSON.stringify({ event: 'heartbeat_ack' }));
                    }
                    // WS 重连补偿：sync 事件
                    if (data.event === 'sync') {
                        let lastSyncTime = data.last_sync_time || '';
                        // 1. 推送完整在线用户快照
                        let syncSnapshot = getCurrentOnlineUsers();
                        ws.send(JSON.stringify({ event: 'init_online_status', users: syncSnapshot }));
                        // 2. 查询 lastSyncTime 之后的新消息
                        if (lastSyncTime) {
                            let receiverMatch = userIds.map((id) => `receiver_id='${esc(id)}'`).join(' OR ');
                            let newMsgSql = `SELECT * FROM ${MESSAGE_TABLE} WHERE (${receiverMatch || "1=0"}) AND receiver_type='${esc(userType)}' AND create_time > '${esc(lastSyncTime)}' AND is_deleted=0 AND is_recalled=0 ORDER BY create_time ASC`;
                            let newMsgRows = await db._evalSync(newMsgSql).catch(() => []);
                            if (Array.isArray(newMsgRows)) {
                                for (let m of newMsgRows) {
                                    ws.send(JSON.stringify({
                                        event: 'receive_message',
                                        message: { ...m, is_self: false }
                                    }));
                                }
                            }
                            // 3. 查询有变化的会话
                            let idMatchA = userIds.map((id) => `user_a_id='${esc(id)}'`).join(' OR ');
                            let idMatchB = userIds.map((id) => `user_b_id='${esc(id)}'`).join(' OR ');
                            let convSql = `SELECT * FROM ${CONVERSATION_TABLE} WHERE ((user_a_type='${esc(userType)}' AND (${idMatchA || "1=0"})) OR (user_b_type='${esc(userType)}' AND (${idMatchB || "1=0"}))) AND status=1 AND update_time > '${esc(lastSyncTime)}' ORDER BY update_time ASC`;
                            let convRows = await db._evalSync(convSql).catch(() => []);
                            if (Array.isArray(convRows) && convRows.length > 0) {
                                // 批量查询所有会话的未读数
                                let convIds = convRows.map(c => c.id);
                                let unreadMatch = userIds.map((id) => `receiver_id='${esc(id)}'`).join(' OR ');
                                let unreadSql = `SELECT conversation_id, COUNT(*) AS total FROM ${MESSAGE_TABLE} WHERE conversation_id IN (${convIds.map(id => `'${esc(id)}'`).join(',')}) AND (${unreadMatch || "1=0"}) AND receiver_type='${esc(userType)}' AND read_time IS NULL AND is_deleted=0 GROUP BY conversation_id`;
                                let unreadRows = await db._evalSync(unreadSql).catch(() => []);
                                let unreadMap = {};
                                (unreadRows || []).forEach(r => { unreadMap[String(r.conversation_id)] = Number(r.total); });
                                for (let conv of convRows) {
                                    // 从 unreadMap 取值，不再单独查询
                                    let unreadCount = unreadMap[String(conv.id)] || 0;
                                    ws.send(JSON.stringify({
                                        event: 'conversation_patch',
                                        conversation_id: conv.id,
                                        changes: {
                                            last_message_content: conv.last_message_content,
                                            last_message_time: conv.last_message_time,
                                            unread_count: unreadCount
                                        }
                                    }));
                                }
                            }
                        }
                        // 4. 推送全局未读总数
                        let totalMatch = userIds.map((id) => `receiver_id='${esc(id)}'`).join(' OR ');
                        let totalRows = await db._evalSync(`SELECT COUNT(*) AS total FROM ${MESSAGE_TABLE} WHERE (${totalMatch || "1=0"}) AND receiver_type='${esc(userType)}' AND read_time IS NULL AND is_deleted=0`).catch(() => [{ total: 0 }]);
                        let unreadTotal = (totalRows && totalRows[0] && Number(totalRows[0].total)) || 0;
                        ws.send(JSON.stringify({ event: 'unread_total', total: unreadTotal }));
                    }
                } catch (e) {}
            });

            ws.on('close', () => {
                let keys = Array.isArray(ws.userKeys) ? ws.userKeys : [];
                keys.forEach((key) => {
                    let userSet = Clients.get(key);
                    if (userSet) {
                        userSet.delete(ws);
                        if (userSet.size === 0) {
                            Clients.delete(key);
                            HttpOnlineUsers.delete(key);
                            let parts = String(key).split('_');
                            let type = parts.shift();
                            let uid = parts.join('_');
                            broadcastOnlineStatus(type, uid, false);
                        }
                    }
                });
            });
        });
    }
    
    // ========== Unread 区域：全局未读数 ==========
    
    app.get('/api/message/unread-total', nm.loginRouter, async (req, res) => {
        try {
            let identity = await getIdentityFromSession(req.session);
            if (!identity) {
                return res.send({ data: { unread_total: 0 }, errorMsg: '未登录' });
            }
            let userType = identity.userType;
            let userIds = identity.userIds;
            let receiverMatch = userIds.map((id) => `receiver_id='${esc(id)}'`).join(' OR ');
            let sql = `SELECT COUNT(*) AS total FROM ${MESSAGE_TABLE} WHERE (${receiverMatch || "1=0"}) AND receiver_type='${esc(userType)}' AND read_time IS NULL AND is_deleted=0`;
            let rows = await db._evalSync(sql);
            if (rows && rows.errorMsg) throw new Error(rows.errorMsg);
            let unreadTotal = (rows && rows[0] && Number(rows[0].total)) || 0;
            res.send({ data: { unread_total: unreadTotal } });
        } catch (e) {
            console.error('[unread-total GET]', e.message);
            res.send({ data: { unread_total: 0 }, errorMsg: e.message || '获取未读数失败' });
        }
    });
    
    // ========== Conversation 区域：会话管理 ==========
    
    app.get('/api/message/conversations', nm.loginRouter, async (req, res) => {
        try {
            // 使用缓存函数获取用户身份
            let identity = await getIdentityFromSession(req.session);
            if (!identity) {
                return res.send({ data: [], errorMsg: '未登录' });
            }
            let userType = identity.userType;
            let userIds = identity.userIds;
            markUsersOnline(userType, userIds);
            let idMatchA = userIds.map((id) => `user_a_id='${esc(id)}'`).join(' OR ');
            let idMatchB = userIds.map((id) => `user_b_id='${esc(id)}'`).join(' OR ');
            // 使用 SQL JOIN 一次性获取用户名，避免循环内 N+1 查询
            let sql = `SELECT 
                c.*,
                COALESCE(
                    (SELECT name FROM sp_students WHERE id = c.user_a_id LIMIT 1),
                    (SELECT name FROM sp_teacher WHERE id = c.user_a_id LIMIT 1)
                ) as user_a_name,
                COALESCE(
                    (SELECT name FROM sp_students WHERE id = c.user_b_id LIMIT 1),
                    (SELECT name FROM sp_teacher WHERE id = c.user_b_id LIMIT 1)
                ) as user_b_name
            FROM ${CONVERSATION_TABLE} c
            WHERE ((user_a_type='${esc(userType)}' AND (${idMatchA || "1=0"})) OR (user_b_type='${esc(userType)}' AND (${idMatchB || "1=0"}))) AND status=1 
            ORDER BY COALESCE(last_message_time, update_time, create_time) DESC`;
            let rows = await db._evalSync(sql);
            if (rows && rows.errorMsg) throw new Error(rows.errorMsg);
            rows = Array.isArray(rows) ? rows : [];

            // 一次性查询所有相关用户的别名信息（用于在线状态判断）
            let aliasCache = new Map();
            let peerKeys = new Set();
            rows.forEach((conv) => {
                let peer = getPeerFromConversation(conv, userIds, userType);
                if (peer && peer.userId) {
                    peerKeys.add(`${String(peer.userType)}|${String(peer.userId)}`);
                }
            });
            // 预加载别名信息（批量查询）
            const preloadAliases = async () => {
                let teacherIds = [];
                let studentIds = [];
                for (let key of peerKeys) {
                    let [type, id] = key.split('|');
                    if (type === 'teacher') teacherIds.push(id);
                    else studentIds.push(id);
                }
                // 批量查询教师别名
                if (teacherIds.length > 0) {
                    let teacherIn = teacherIds.map((id) => `'${esc(id)}'`).join(',');
                    let teacherRows = await db._evalSync(`SELECT id FROM sp_teacher WHERE id IN (${teacherIn})`).catch(() => []);
                    if (Array.isArray(teacherRows)) {
                        teacherRows.forEach((row) => {
                            aliasCache.set(`teacher|${row.id}`, [row.id]);
                        });
                    }
                }
                // 批量查询学生别名
                if (studentIds.length > 0) {
                    let studentIn = studentIds.map((id) => `'${esc(id)}'`).join(',');
                    let studentRows = await db._evalSync(`SELECT id, student_id FROM sp_students WHERE id IN (${studentIn}) OR student_id IN (${studentIn})`).catch(() => []);
                    if (Array.isArray(studentRows)) {
                        studentRows.forEach((row) => {
                            aliasCache.set(`student|${row.id}`, unique([row.id, row.student_id]));
                            if (row.student_id) {
                                aliasCache.set(`student|${row.student_id}`, unique([row.id, row.student_id]));
                            }
                        });
                    }
                }
            };
            await preloadAliases();

            const aliasCached = (type, id) => {
                let key = `${String(type)}|${String(id)}`;
                if (aliasCache.has(key)) return aliasCache.get(key);
                return [String(id)];
            };

            // 治理后不再需要去重逻辑
            
            // 批量查询未读数
            let unreadMap = new Map();
            if (rows.length > 0) {
                let convIn = rows.map((c) => `'${esc(c.id)}'`).join(',');
                let receiverMatch = userIds.map((id) => `receiver_id='${esc(id)}'`).join(' OR ');
                let unreadSql = `SELECT conversation_id, COUNT(*) AS total FROM ${MESSAGE_TABLE} WHERE conversation_id IN (${convIn}) AND (${receiverMatch || "1=0"}) AND receiver_type='${esc(userType)}' AND read_time IS NULL AND is_deleted=0 GROUP BY conversation_id`;
                let unreadRows = await db._evalSync(unreadSql).catch(() => []);
                if (Array.isArray(unreadRows)) {
                    unreadRows.forEach((r) => unreadMap.set(String(r.conversation_id), Number(r.total || 0)));
                }
            }

            let finalRows = [];
            let idSet = new Set(unique(userIds));
            for (let i = 0; i < rows.length; i++) {
                let conv = rows[i];
                let peer = getPeerFromConversation(conv, userIds, userType);
                // 从预加载的缓存中获取别名，不再查询数据库
                let peerAliases = aliasCached(peer.userType, peer.userId);
                // 如果别名缓存中没有，说明用户不存在，跳过
                if (!peerAliases || peerAliases.length === 0) continue;

                let userAName = conv.user_a_name || '';
                let userBName = conv.user_b_name || '';
                let isUserA = idSet.has(String(conv.user_a_id)) && String(conv.user_a_type) === String(userType);
                let isOnline = isAnyAliasOnline(String(peer.userType), peerAliases);

                conv.unread_count = unreadMap.get(String(conv.id)) || 0;
                conv = {
                    ...conv,
                    user_a_name: userAName,
                    user_b_name: userBName,
                    target_id: isUserA ? conv.user_b_id : conv.user_a_id,
                    target_type: isUserA ? conv.user_b_type : conv.user_a_type,
                    target_name: (isUserA ? userBName : userAName) || (String(isUserA ? conv.user_b_type : conv.user_a_type) === 'teacher' ? '老师' : '学生'),
                    is_online: !!isOnline
                };
                finalRows.push(conv);
            }

            res.send({ data: finalRows });
        } catch (e) {
            console.error('[conversations GET]', e.message);
            res.send({ data: [], errorMsg: e.message || '获取会话失败' });
        }
    });
    
    // ========== Messaging 区域：消息发送、撤回、已读 ==========
    
    app.get('/api/message/history', nm.loginRouter, async (req, res) => {
        try {
            let { conversation_id, pageNum = 1, pageSize = 50 } = req.query;
            // 使用缓存函数获取用户身份
            let identity = await getIdentityFromSession(req.session);
            if (!identity) {
                return res.send({ data: [], errorMsg: '未登录' });
            }
            let userType = identity.userType;
            let userIds = identity.userIds;
            let offset = (parseInt(pageNum) - 1) * parseInt(pageSize);
            markUsersOnline(userType, userIds);
    
            let convRows = await db._evalSync(`SELECT * FROM ${CONVERSATION_TABLE} WHERE id='${esc(conversation_id)}' LIMIT 1`);
            if (convRows && convRows.errorMsg) throw new Error(convRows.errorMsg);
            let conv = convRows && convRows[0];
            if (!conv || !isConversationMember(conv, userIds, userType)) {
                return res.send({ data: [], errorMsg: '无权查看该会话' });
            }
    
            let readTime = now();
            let receiverMatch = userIds.map((id) => `receiver_id='${esc(id)}'`).join(' OR ');
            await db._evalSync(`UPDATE ${MESSAGE_TABLE} SET read_time='${readTime}' WHERE conversation_id='${esc(conversation_id)}' AND (${receiverMatch || "1=0"}) AND receiver_type='${esc(userType)}' AND read_time IS NULL AND is_deleted=0`).catch(() => {});
    
            if (conv && conv.last_message_id) {
                let field = (new Set(userIds)).has(String(conv.user_a_id)) && String(conv.user_a_type) === userType ? 'user_a_last_read_message_id' : 'user_b_last_read_message_id';
                await db._evalSync(`UPDATE ${CONVERSATION_TABLE} SET ${field}='${esc(conv.last_message_id)}', update_time='${readTime}' WHERE id='${esc(conversation_id)}'`).catch(() => {});
            }
    
            let limitSize = Math.max(1, parseInt(pageSize) || 50);
            let sql = `SELECT * FROM (SELECT * FROM ${MESSAGE_TABLE} WHERE conversation_id='${esc(conversation_id)}' AND is_deleted=0 ORDER BY id DESC LIMIT ${limitSize} OFFSET ${offset}) t ORDER BY id ASC`;
            let rows = await db._evalSync(sql);
            if (rows && rows.errorMsg) throw new Error(rows.errorMsg);
            rows = Array.isArray(rows) ? rows : [];
            rows = rows.map((m) => ({
                ...m,
                is_self: (new Set(userIds)).has(String(m.sender_id)) && String(m.sender_type) === userType
            }));
    
            res.send({ data: rows });
        } catch (e) {
            console.error('[history GET]', e.message);
            res.send({ data: [], errorMsg: e.message || '获取历史消息失败' });
        }
    });

    app.all('/api/message/send', nm.loginRouter, async (req, res) => {
        try {
            // 使用缓存函数获取用户身份
            let identity = await getIdentityFromSession(req.session);
            if (!identity) {
                return res.send({ errorMsg: '未登录' });
            }
            let userType = identity.userType;
            let senderId = identity.senderId;
            let userIds = identity.userIds;

            markUsersOnline(userType, userIds);

            let params = Object.assign({}, req.query, req.body);
            let { conversation_id, receiver_id, receiver_type, origin_course_id, origin_course_name, content, msg_type = 'text' } = params;

            if (!content || !content.trim()) return res.send({ errorMsg: '消息内容不能为空' });
            content = content.trim();

            let conv;
            if (conversation_id) {
                let rows = await db._evalSync(`SELECT * FROM ${CONVERSATION_TABLE} WHERE id='${esc(conversation_id)}' LIMIT 1`);
                if (rows && rows.errorMsg) throw new Error(rows.errorMsg);
                conv = rows && rows[0];
                if (conv && !isConversationMember(conv, userIds, userType)) {
                    return res.send({ errorMsg: '无权发送到该会话' });
                }
            }

            if (!conv && receiver_id && receiver_type) {
                conv = await getOrCreateConversation({
                    userAId: senderId,
                    userAType: userType,
                    userBId: String(receiver_id),
                    userBType: String(receiver_type),
                    courseId: origin_course_id || 0,
                    courseName: origin_course_name || ''
                });
                conversation_id = conv && conv.id;
            }

            if (!conv) return res.send({ errorMsg: '找不到目标会话' });
            if (!conversation_id) conversation_id = conv.id;

            let peer = getPeerFromConversation(conv, userIds, userType);
            let receiverId = String(peer.userId);
            let receiverType = String(peer.userType);
            // 优化：如果 receiverId 和 conv 中的 user_a_id 或 user_b_id 一致，说明已经是标准 ID，跳过 normalize
            let normalizedReceiverId = receiverId;
            if (String(receiverId) !== String(conv.user_a_id) && String(receiverId) !== String(conv.user_b_id)) {
                normalizedReceiverId = await normalizeUserIdByType(receiverType, receiverId);
            }
            receiverId = normalizedReceiverId;
            let createTime = now();
            let messageId = $.snowflake();

            let insertSql = `INSERT INTO ${MESSAGE_TABLE} (id, conversation_id, sender_type, sender_id, receiver_type, receiver_id, msg_type, content, file_id, read_time, is_recalled, recalled_time, is_deleted, create_time) VALUES ('${esc(messageId)}','${esc(conversation_id)}','${esc(userType)}','${esc(senderId)}','${esc(receiverType)}','${esc(receiverId)}','${esc(msg_type)}','${esc(content)}',0,NULL,0,NULL,0,'${createTime}')`;
            let unreadField = (new Set(userIds)).has(String(conv.user_a_id)) && String(conv.user_a_type) === userType ? 'user_b_last_read_message_id' : 'user_a_last_read_message_id';
            let updateSql = `UPDATE ${CONVERSATION_TABLE} SET last_message_id='${esc(messageId)}', last_message_content='${esc(content)}', last_message_time='${createTime}', ${unreadField}=NULL, update_time='${createTime}' WHERE id='${esc(conversation_id)}'`;
            let txConnection = null;
            let txStarted = false;
            try {
                txConnection = await acquireDbConnection();
                let txSql = `START TRANSACTION;${insertSql};${updateSql};COMMIT;`;
                txStarted = true;
                let txResult = await db._evalSync(txSql, { connection: txConnection });
                if (txResult && txResult.errorMsg) throw new Error(txResult.errorMsg);
                txStarted = false;
            } catch (txErr) {
                if (txStarted) {
                    await db._evalSync(`ROLLBACK`, { connection: txConnection }).catch(() => {});
                }
                throw txErr;
            } finally {
                releaseDbConnection(txConnection);
            }

            let newMsg = {
                id: messageId,
                conversation_id: conversation_id,
                sender_id: senderId,
                sender_type: userType,
                receiver_id: receiverId,
                receiver_type: receiverType,
                msg_type: msg_type,
                content: content,
                file_id: 0,
                read_time: null,
                is_recalled: 0,
                recalled_time: null,
                is_deleted: 0,
                create_time: createTime
            };

            // 第一刀：写库完成即返回，WS 推送移到 res.send 之后
            res.send({ data: { message_id: messageId, conversation_id, message: { ...newMsg, is_self: true } } });

            // 第四刀：打印分段耗时日志

            // 第一刀续：WS 推送全部异步（res.send 之后执行）
            // 第二刀：删除 COUNT(*) 未读数查询，不再推送 unread_count
            let receiverNotifyIds = await getNotifyUserIdsByType(receiverType, receiverId);
            
            // 给接收方推送 receive_message
            notifyUserIds(receiverNotifyIds, receiverType, {
                event: 'receive_message',
                message: { ...newMsg, is_self: false }
            });
            
            // 给发送方推送 conversation_patch（不传 unread_count，前端自己维护）
            notifyUserIds(userIds, userType, {
                event: 'conversation_patch',
                conversation_id: conversation_id,
                changes: {
                    last_message_content: content,
                    last_message_time: createTime
                }
            });
            
            // 给接收方推送 conversation_patch（不传 unread_count，前端收到 receive_message 时自己 +1）
            notifyUserIds(receiverNotifyIds, receiverType, {
                event: 'conversation_patch',
                conversation_id: conversation_id,
                changes: {
                    last_message_content: content,
                    last_message_time: createTime
                }
            });
        } catch (e) {
            console.error('[send POST]', e);
            res.send({ errorMsg: '发送失败: ' + e.message });
        }
    });

    app.all('/api/message/read', nm.loginRouter, async (req, res) => {
        try {
            // 使用缓存函数获取用户身份
            let identity = await getIdentityFromSession(req.session);
            if (!identity) {
                return res.send({ errorMsg: '未登录' });
            }
            let userType = identity.userType;
            let userIds = identity.userIds;
            markUsersOnline(userType, userIds);
            let params = Object.assign({}, req.query, req.body);
            let { conversation_id } = params;
    
            let rows = await db._evalSync(`SELECT * FROM ${CONVERSATION_TABLE} WHERE id='${esc(conversation_id)}' LIMIT 1`);
            if (rows && rows.errorMsg) throw new Error(rows.errorMsg);
            let conv = rows && rows[0];
            if (!conv || !isConversationMember(conv, userIds, userType)) {
                return res.send({ errorMsg: '无权操作该会话' });
            }
    
            let time = now();
            let receiverMatch = userIds.map((id) => `receiver_id='${esc(id)}'`).join(' OR ');
            await db._evalSync(`UPDATE ${MESSAGE_TABLE} SET read_time='${time}' WHERE conversation_id='${esc(conversation_id)}' AND (${receiverMatch || "1=0"}) AND receiver_type='${esc(userType)}' AND read_time IS NULL AND is_deleted=0`);
            if (conv && conv.last_message_id) {
                let field = (new Set(userIds)).has(String(conv.user_a_id)) && String(conv.user_a_type) === userType ? 'user_a_last_read_message_id' : 'user_b_last_read_message_id';
                await db._evalSync(`UPDATE ${CONVERSATION_TABLE} SET ${field}='${esc(conv.last_message_id)}', update_time='${time}' WHERE id='${esc(conversation_id)}'`);
            }
    
            // 先返回响应，WS 推送移到 res.send 之后异步执行
            res.send({ data: true });
    
            // 异步 WS 推送
            // 当前用户未读数变为 0
            notifyUserIds(userIds, userType, {
                event: 'conversation_patch',
                conversation_id: conversation_id,
                changes: {
                    unread_count: 0
                }
            });
            // 向对方推送 conversation_patch（不再包含 unread_count）
            let peer = getPeerFromConversation(conv, userIds, userType);
            if (peer) {
                let peerNotifyIds = await getNotifyUserIdsByType(String(peer.userType), String(peer.userId));
                notifyUserIds(peerNotifyIds, String(peer.userType), {
                    event: 'conversation_patch',
                    conversation_id: conversation_id
                });
            }
        } catch (e) {
            console.error('[read POST]', e.message);
            res.send({ errorMsg: '标记已读失败' });
        }
    });

    app.all('/api/message/recall', nm.loginRouter, async (req, res) => {
        try {
            // 使用缓存函数获取用户身份
            let identity = await getIdentityFromSession(req.session);
            if (!identity) {
                return res.send({ errorMsg: '未登录' });
            }
            let userType = identity.userType;
            let userIds = identity.userIds;
            markUsersOnline(userType, userIds);
            let params = Object.assign({}, req.query, req.body);
            let { message_id } = params;
            let senderMatch = userIds.map((id) => `sender_id='${esc(id)}'`).join(' OR ');
            let rows = await db._evalSync(`SELECT * FROM ${MESSAGE_TABLE} WHERE id='${esc(message_id)}' AND (${senderMatch || "1=0"}) AND sender_type='${esc(userType)}' AND is_recalled=0 LIMIT 1`);
            if (rows && rows.errorMsg) throw new Error(rows.errorMsg);
            if (!rows || rows.length === 0) return res.send({ errorMsg: '无法撤回' });
    
            let msg = rows[0];
            let time = now();
            await db._evalSync(`UPDATE ${MESSAGE_TABLE} SET is_recalled=1, recalled_time='${time}' WHERE id='${esc(message_id)}'`);
    
            // 先返回响应，WS 推送移到 res.send 之后异步执行
            res.send({ data: true });
    
            // 异步 WS 推送
            let convRows = await db._evalSync(`SELECT * FROM ${CONVERSATION_TABLE} WHERE id='${esc(msg.conversation_id)}' LIMIT 1`);
            let conv = convRows && convRows[0];
            let peer = conv ? getPeerFromConversation(conv, userIds, userType) : null;
    
            if (peer) {
                let peerNotifyIds = await getNotifyUserIdsByType(String(peer.userType), String(peer.userId));
                notifyUserIds(peerNotifyIds, String(peer.userType), {
                    event: 'message_recalled',
                    message_id: message_id,
                    conversation_id: msg.conversation_id
                });
                // 向对方推送 conversation_patch（不再包含 unread_count）
                notifyUserIds(peerNotifyIds, String(peer.userType), {
                    event: 'conversation_patch',
                    conversation_id: msg.conversation_id
                });
            }
                
            notifyUserIds(userIds, userType, {
                event: 'message_recalled',
                message_id: message_id,
                conversation_id: msg.conversation_id
            });
                
            // 向发送方推送 conversation_patch（发送方未读数为 0）
            notifyUserIds(userIds, userType, {
                event: 'conversation_patch',
                conversation_id: msg.conversation_id,
                changes: {
                    unread_count: 0
                }
            });
        } catch (e) {
            console.error('[recall POST]', e.message);
            res.send({ errorMsg: '撤回失败' });
        }
    });

    
    app.all('/api/message/offline', nm.loginRouter, async (req, res) => {
        try {
            let userType = await getUserTypeFromSession(req.session);
            let userIds = await getUserIdCandidates(req.session, userType);
            unique(userIds).forEach((id) => {
                let key = getUserKey(userType, id);
                HttpOnlineUsers.delete(key);
                let userSet = Clients.get(key);
                if (userSet && userSet.size > 0) {
                    Array.from(userSet).forEach((ws) => {
                        try {
                            if (ws.readyState === 1 || ws.readyState === 0) {
                                ws.close();
                            }
                        } catch (e) { }
                    });
                }
                Clients.delete(key);
                broadcastOnlineStatus(userType, id, false);
            });
            res.send({ data: true });
        } catch (e) {
            res.send({ errorMsg: 'offline失败' });
        }
    });

    
    /**
     * 一次性治理接口：合并重复会话
     * 无需鉴权，仅管理员一次性调用
     */
    app.post('/api/message/admin/fix-conversations', async (req, res) => {
        try {
            let stats = {
                totalConversations: 0,
                duplicateGroups: 0,
                mergedConversations: 0,
                migratedMessages: 0
            };

            // 1. 查询所有 status=1 的会话
            let allConvRows = await db._evalSync(`SELECT * FROM ${CONVERSATION_TABLE} WHERE status=1`);
            if (allConvRows && allConvRows.errorMsg) throw new Error(allConvRows.errorMsg);
            allConvRows = Array.isArray(allConvRows) ? allConvRows : [];
            stats.totalConversations = allConvRows.length;

            // 2. 按归一化后的 key 分组
            let groupMap = new Map();
            for (let i = 0; i < allConvRows.length; i++) {
                let conv = allConvRows[i];
                let normalized = normalizePair(conv.user_a_id, conv.user_a_type, conv.user_b_id, conv.user_b_type);
                let type = getConversationType(normalized.userAType, normalized.userBType);
                let key = `${type}|${normalized.userAType}|${normalized.userAId}|${normalized.userBType}|${normalized.userBId}`;
                if (!groupMap.has(key)) {
                    groupMap.set(key, []);
                }
                groupMap.get(key).push(conv);
            }

            // 3. 处理重复会话组
            for (let [key, convs] of groupMap.entries()) {
                if (convs.length <= 1) continue; // 无重复

                stats.duplicateGroups++;

                // 选最早创建的（或消息最多的）作为主会话
                // 先按 create_time 排序，选最早的；若 create_time 相同，选消息数多的
                let bestConv = null;
                let bestMsgCount = -1;
                let bestCreateTime = Infinity;

                for (let conv of convs) {
                    let msgCountRows = await db._evalSync(
                        `SELECT COUNT(*) AS cnt FROM ${MESSAGE_TABLE} WHERE conversation_id='${esc(conv.id)}' AND is_deleted=0`
                    ).catch(() => [{ cnt: 0 }]);
                    let msgCount = (msgCountRows && msgCountRows[0] && msgCountRows[0].cnt) || 0;
                    let createTime = Number(conv.create_time) || Infinity;

                    if (createTime < bestCreateTime || (createTime === bestCreateTime && msgCount > bestMsgCount)) {
                        bestCreateTime = createTime;
                        bestMsgCount = msgCount;
                        bestConv = conv;
                    }
                }

                if (!bestConv) continue;

                // 将其他会话的消息迁移到主会话
                for (let conv of convs) {
                    if (conv.id === bestConv.id) continue;

                    // 迁移消息
                    let migrateResult = await db._evalSync(
                        `UPDATE ${MESSAGE_TABLE} SET conversation_id='${esc(bestConv.id)}' WHERE conversation_id='${esc(conv.id)}'`
                    ).catch(() => null);

                    if (migrateResult && !migrateResult.errorMsg) {
                        // 统计迁移的消息数
                        let countRows = await db._evalSync(
                            `SELECT COUNT(*) AS cnt FROM ${MESSAGE_TABLE} WHERE conversation_id='${esc(bestConv.id)}'`
                        ).catch(() => [{ cnt: 0 }]);
                        // 这里统计的是迁移操作影响的消息数
                        // 通过查询迁移前 bestConv 的消息数来计算增量
                    }

                    // 将重复会话设为 status=0
                    await db._evalSync(
                        `UPDATE ${CONVERSATION_TABLE} SET status=0, update_time='${now()}' WHERE id='${esc(conv.id)}'`
                    ).catch(() => {});

                    stats.mergedConversations++;
                }

                // 更新主会话的 last_message_id/last_message_content/last_message_time
                let latestMsgRows = await db._evalSync(
                    `SELECT id, content, create_time FROM ${MESSAGE_TABLE} WHERE conversation_id='${esc(bestConv.id)}' AND is_deleted=0 ORDER BY create_time DESC LIMIT 1`
                ).catch(() => []);
                if (latestMsgRows && latestMsgRows[0]) {
                    await db._evalSync(
                        `UPDATE ${CONVERSATION_TABLE} SET last_message_id='${esc(latestMsgRows[0].id)}', last_message_content='${esc(latestMsgRows[0].content || '')}', last_message_time='${esc(latestMsgRows[0].create_time)}', update_time='${now()}' WHERE id='${esc(bestConv.id)}'`
                    ).catch(() => {});
                }

                // 统计迁移的消息总数（查询主会话当前消息数减去原有消息数）
                let finalCountRows = await db._evalSync(
                    `SELECT COUNT(*) AS cnt FROM ${MESSAGE_TABLE} WHERE conversation_id='${esc(bestConv.id)}' AND is_deleted=0`
                ).catch(() => [{ cnt: 0 }]);
                let finalCount = (finalCountRows && finalCountRows[0] && finalCountRows[0].cnt) || 0;
                stats.migratedMessages += Math.max(0, finalCount - bestMsgCount);
            }

            res.send({
                data: stats,
                message: `治理完成：检查了 ${stats.totalConversations} 个会话，发现 ${stats.duplicateGroups} 组重复，合并了 ${stats.mergedConversations} 个会话，迁移了 ${stats.migratedMessages} 条消息`
            });
        } catch (e) {
            console.error('[admin/fix-conversations]', e.message);
            res.send({ errorMsg: '治理失败: ' + e.message });
        }
    });
};
