module.exports = {
    TABLE_NICK_NAME: '私信消息记录表',
    TABLE_DESC: '存储聊天消息记录详情',
    conversation_id: {
        type: "input",
        data_type: "INT",
        label: "关联的会话ID"
    },
    sender_id: {
        type: "input",
        data_type: "VARCHAR(64)",
        label: "发送者ID"
    },
    sender_type: {
        type: "input",
        data_type: "VARCHAR(20)",
        label: "发送者类型"
    },
    content: {
        type: "input",
        data_type: "TEXT",
        label: "消息内容"
    },
    msg_type: {
        type: "input",
        data_type: "VARCHAR(20)",
        label: "消息类型(text/image/file)"
    },
    is_recalled: {
        type: "input",
        data_type: "INT",
        label: "是否被撤回(0否, 1是)"
    },
    create_time: {
        type: "datetime",
        data_type: "DATETIME",
        label: "创建时间"
    }
};
