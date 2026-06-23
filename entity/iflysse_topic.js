module.exports = {
    TABLE_NICK_NAME: '博思题目关联表', // 表的昵称
    TABLE_DESC: '博思题目关联表', // 表的描述
    sp_topic_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "大模型教学题目id",

    },
    iflysse_topic_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "博思题目id",
    },
    sp_course_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "课程id",

    },
};