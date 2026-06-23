module.exports = {
    TABLE_NICK_NAME:'雨课堂作业关联表',
    TABLE_DESC:'用于关联雨课堂的作业和大模型的作业',
    sp_practice_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "大模型作业id",
        rule: {
            NotNull: true,
        }
    },
    homework_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "雨课堂作业id",
        rule: {
            NotNull: true,
        }
    },
}