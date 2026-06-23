module.exports = {
    TABLE_NICK_NAME: '作业题目关系表', // 表的昵称
    TABLE_DESC: '作业题目关系表', // 表的描述
    id: {
        type: "input",
        data_type: "VARCHAR(50)",
        attr: { type: "text" },
        label: "作业题目关联id",
        rule: { NotNull: true }
    },
    sp_practice_id: {
        type: "input",
        data_type: "VARCHAR(50)",
        attr: { type: "text" },
        label: "作业id",
        rule: { NotNull: true }
    },
    sp_topic_id: {
        type: "input",
        data_type: "VARCHAR(50)",
        attr: { type: "text" },
        label: "题目id",
        rule: { NotNull: true }
    },
    grade: {
        type: "input",
        data_type: "DOUBLE",
        attr: { type: "text" },
        label: "分数",
    },
    remark: {
        type: "input",
        data_type: "varchar(500)",
        attr: { type: "text" },
        label: "备注",
    },
    sort_no: {
        type: "input",
        data_type: "INT",
        attr: { type: "text" },
        label: "题目编号",
        rule: { NotNull: false }
    },
    status: {
        type: "switch",
        label: "状态",
        unList: true,
    },
    createTime: {
        type: "input",
        data_type: "BIGINT",
        attr: { type: "text" },
        label: "创建时间",
        rule: { NotNull: false }
    },
    create_by: {
        type: "input",
        data_type: "BIGINT",
        attr: { type: "text" },
        label: "创建人",
        rule: { NotNull: false }
    },
    createTimeString: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "创建时间字符串",
        rule: { NotNull: false }
    },
    updateTime: {
        type: "input",
        data_type: "BIGINT",
        attr: { type: "text" },
        label: "更新时间",
        rule: { NotNull: false }
    },
    updateTimeString: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "更新时间字符串",
        rule: { NotNull: false }
    },
    state: {
        type: "input",
        data_type: "INT",
        attr: { type: "text" },
        label: "逻辑删除控制",
        rule: { NotNull: false }
    },
    update_by: {
        type: "input",
        data_type: "BIGINT",
        attr: { type: "text" },
        label: "更新人",
        rule: { NotNull: false }
    },
    unitId: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "数据隔离字段",
        rule: { NotNull: false }
    }
};