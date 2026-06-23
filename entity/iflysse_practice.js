module.exports = {
    TABLE_NICK_NAME: '博思作业关联表', // 表的昵称
    TABLE_DESC: '博思作业关联表', // 表的描述
    sp_practice_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "大模型教学作业id",

    },
    iflysse_practice_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "博思作业id",
    },
    sp_course_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "课程id",

    },
};

