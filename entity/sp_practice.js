module.exports = {
    TABLE_NICK_NAME: '作业表', // 表的昵称
    TABLE_DESC: '作业记录表', // 表的描述
    name: {
        type: "input",
        data_type: "VARCHAR(200)",
        attr: { type: "text" },
        label: "作业名称",
        rule: { NotNull: true }
    },
    sp_course_id: {
        type: "input",
        data_type: "VARCHAR(50)",
        attr: { type: "text" },
        label: "课程id",
    },
    sp_chapter_id: {
        type: "input",
        data_type: "VARCHAR(200)",
        attr: { type: "text" },
        label: "章节id",
    },
    knowledge_points: {
        type: "input",
        data_type: "VARCHAR(10000)",
        attr: { type: "text" },
        label: "知识点",
    },
    total_score: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "作业总分",
    },
    weight_score: {
        type: "input",
        data_type: "decimal(5,2)",
        attr: { type: "text" },
        label: "作业权重分数",
    },
    
    remark: {
        type: "input",
        data_type: "VARCHAR(1000)",
        attr: { type: "text" },
        label: "备注",
    },
    type: {
        type: "select",
        attr: {
            actions: [
                { name: "课后练习", value: 0, },
                { name: "单元测试", value: 1, },
                { name: "期中测试", value: 2, },
                { name: "期末测试", value: 3, },
                { name: "错题再练", value: 4, },
                { name: "自主练习", value: 6, },
            ]
        },
        label: "作业类型（0课后练习 1单元测试 2期中测试 3期末测试 4错题再练 6自主练习）",
        defaultValue: 1,
    },
    assign_scope: {
        type: "select",
        defaultValue: "all",
        attr: {
            actions: [
                { name: "全部学生", value: "all" },
                { name: "指定学生", value: "selected" }
            ]
        },
        label: "发布范围",
        rule: { NotNull: false }
    },
    status: {
        type: "select",
        attr: {
            actions: [
                { name: "生成中", value: 0, },
                { name: "可用(未截止)", value: 1, },
                { name: "已截止", value: 2, },
                { name: "生成失败", value: 3, },
            ]
        },
        label: "状态（0=生成中, 1=可用未截止, 2=已截止, 3=生成失败）",
        defaultValue: 0,
    },
    
    // 新增：异步生成相关字段
    generation_progress: {
        type: "input",
        data_type: "INT",
        attr: { type: "number", min: 0, max: 100 },
        label: "生成进度百分比(0-100)",
        defaultValue: 0,
        rule: { NotNull: false }
    },
    generation_message: {
        type: "input",
        data_type: "VARCHAR(500)",
        attr: { type: "text" },
        label: "生成状态消息",
        rule: { NotNull: false }
    },
    generation_start_time: {
        type: "input",
        data_type: "BIGINT",
        attr: { type: "number" },
        label: "生成开始时间",
        rule: { NotNull: false }
    },
    generation_end_time: {
        type: "input",
        data_type: "BIGINT",
        attr: { type: "number" },
        label: "生成结束时间",
        rule: { NotNull: false }
    },
    
    create_by: {
        type: "input",
        data_type: "BIGINT",
        attr: { type: "text" },
        label: "创建人",
        rule: { NotNull: false }
    },
    version: {
        type: "input",
        data_type: "BIGINT",
        attr: { type: "text" },
        label: "乐观锁版本号",
        defaultValue: 0,
        rule: { NotNull: false }
    },
    update_by: {
        type: "input",
        data_type: "BIGINT",
        attr: { type: "text" },
        label: "更新人",
        rule: { NotNull: false }
    }

};
