module.exports = {
    TABLE_NICK_NAME: '私信会话表',
    TABLE_DESC: '记录用户之间两两私信的对话会话列表',
    user_a_id: {
        type: "input",
        data_type: "VARCHAR(64)",
        label: "用户A的ID"
    },
    user_a_type: {
        type: "input",
        data_type: "VARCHAR(20)",
        label: "用户A的类型(teacher/student)"
    },
    user_a_name: {
        type: "input",
        data_type: "VARCHAR(100)",
        label: "用户A的姓名"
    },
    user_b_id: {
        type: "input",
        data_type: "VARCHAR(64)",
        label: "用户B的ID"
    },
    user_b_type: {
        type: "input",
        data_type: "VARCHAR(20)",
        label: "用户B的类型(teacher/student)"
    },
    user_b_name: {
        type: "input",
        data_type: "VARCHAR(100)",
        label: "用户B的姓名"
    },
    origin_course_id: {
        type: "input",
        data_type: "INT",
        label: "发起来源的课程ID"
    },
    origin_course_name: {
        type: "input",
        data_type: "VARCHAR(255)",
        label: "发起来源的课程名"
    },
    last_message_content: {
        type: "input",
        data_type: "TEXT",
        label: "最后一条消息的概述"
    },
    last_message_time: {
        type: "datetime",
        data_type: "DATETIME",
        label: "最后互动时间"
    },
    unread_a: {
        type: "input",
        data_type: "INT",
        label: "用户A的未读数"
    },
    unread_b: {
        type: "input",
        data_type: "INT",
        label: "用户B的未读数"
    }
};
