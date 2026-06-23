module.exports = {
    TABLE_NICK_NAME: '项目候选',
    TABLE_DESC: '课程解析后生成的项目候选快照',
    sp_course_id: {
        type: "onlyselect",
        data_type: "VARCHAR(255)",
        label: "课程ID",
        rule: { NotNull: true }
    },
    candidate_key: {
        type: "input",
        data_type: "VARCHAR(255)",
        label: "候选标识",
        rule: { NotNull: true }
    },
    name: {
        type: "input",
        label: "候选名称"
    },
    type: {
        type: "select",
        defaultValue: '2',
        attr: {
            actions: [
                { name: '实验', value: '1' },
                { name: '项目', value: '2' }
            ]
        },
        label: "项目类型"
    },
    type_name: {
        type: "input",
        label: "能力类型(front/back/database/project)",
        rule: { NotSql: false }
    },
    sort_order: {
        type: "input",
        data_type: "INT",
        label: "排序"
    },
    content: {
        type: "textarea",
        data_type: "LONGTEXT",
        label: "候选说明"
    },
    startTime: {
        type: "datetime",
        label: "开始时间"
    },
    endTime: {
        type: "datetime",
        label: "结束时间"
    },
    publish_status: {
        type: "switch",
        defaultValue: 0,
        label: "发布状态"
    },
    published_project_id: {
        type: "input",
        label: "已发布项目ID",
        unList: true
    },
    publishTime: {
        type: "datetime",
        label: "发布时间",
        unList: true
    },
    scoreSetup: {
        type: "textarea",
        data_type: "LONGTEXT",
        label: "评分配置",
        unList: true
    },
    source_data: {
        type: "textarea",
        data_type: "LONGTEXT",
        label: "原始数据",
        unList: true
    }
};
