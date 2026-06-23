module.exports = {
    TABLE_NICK_NAME: '答题记录', // 表的昵称
    TABLE_DESC: '答题记录表', // 表的描述
    sp_practice_id: {
        type: "input",
        data_type: "VARCHAR(50)",
        attr: { type: "text" },
        label: "作业id",
        rule: { NotNull: true }
    },
    grade: {
        type: "input",
        data_type: "DOUBLE",
        attr: { type: "text" },
        label: "分数",
    },
    content: {
        type: "input",
        data_type: "VARCHAR(500)",
        attr: { type: "text" },
        label: "评语",
    },
    remark: {
        type: "input",
        data_type: "varchar(500)",
        attr: { type: "text" },
        label: "备注",
    },
    sp_students_id: {
        type: "input",
        data_type: "varchar(50)",
        attr: { type: "text" },
        label: "学生id",
    },
    status: {
        label: "状态",
        desc: "0未批改，1部分批改，2批改完成",
        defaultValue: '0',
        attr:{
            actions: [
                { name: '批改完成', value: '2' },
                { name: '部分批改', value: '1' },
                { name: '未批改', value: '0' },
            ]
        },
    },
    create_by: {
        type: "input",
        data_type: "BIGINT",
        attr: { type: "text" },
        label: "创建人",
        rule: {
            NotNull: false,
            readOnly: true
        }
    },
    update_by: {
        type: "input",
        data_type: "BIGINT",
        attr: { type: "text" },
        label: "更新人",
        rule: { NotNull: false }
    }

};
