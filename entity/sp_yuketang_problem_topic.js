module.exports = {
    TABLE_NICK_NAME:'雨课堂题目关联表',
    TABLE_DESC:'用于关联雨课堂的题目和大模型的题目',
    sp_topic_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "大模型题目id",
    },
    problem_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "雨课堂题目id",
    },
}