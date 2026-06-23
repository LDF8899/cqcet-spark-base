module.exports = {
    TABLE_NICK_NAME:'博思题目id关联表',
    TABLE_DESC:'关联大模型教学和博思的题目id',
    sp_topic_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "大模型教学题目id",
    },
    bearser_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "博思题目id",
    },
}