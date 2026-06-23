module.exports = {
    TABLE_NICK_NAME: '课程管理表', // 表的昵称
    TABLE_DESC: '课程表', // 表的描述

    // 基础信息（放在最前面）
    name: {
        label: "课程名称",
        data_type: "varchar(200)",
        type: "input",
        attr: { type: "text" },
        desc: "课程名称",
        rule: { NotNull: true }
    },
    type: {
        type: "select",
        data_type: "VARCHAR(20)",
        label: "课程类型",
        desc: "课程类型",
        defaultValue: "高校",
        attr: {
            actions: [
                { name: "中小学", value: "中小学" },
                { name: "高校", value: "高校" },
                { name: "其他", value: "其他" }
            ]
        },
        rule: { NotNull: true }
    },
    major: {
        type: "input",
        data_type: "VARCHAR(50)",
        attr: { type: "text" },
        label: "专业",
        desc: "专业",
        rule: { NotNull: false },
        unList: true,
    },
    unitId: {
        label: "所属专业",
        data_type: "VARCHAR(255)",
        type: 'onlyselect',
        attr: {
            url: '/api/model/unit?level=3',
            skey: 'name',
            vkey: 'unitId',
            title: '所属专业',
            canClear: true
        },
        rule: { NotNull: true }
    },

    // 教师/班级 关联
    sp_teacher_id: {
        type: "onlyselect",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "教师",
        desc: "教师",
        rule: { NotNull: false }
    },
    sp_class_id: {
        label: '班级',
        unList: true,
    },

    // 课程属性
    class_hour: {
        data_type: "int",
        defaultValue: "1",
        type: "input",
        attr: { type: "number", min: 1, max: 10, placeholder: '输入课程学分（1-10）' },
        label: "学分",
        desc: "输入课程学分（1-10）",
        // rule: { Min: 1, Max: 10 }
        rule: { NotNull: false },
        unList: true,
    },
    grade: {
        label: '年级',
        unList: true,
    },
    for_grade: {
        label: "适合年级",
        data_type: "varchar(200)",
        type: "select",
        desc: "适合年级",
        attr: {
            actions: [
                { "name": "适合大一", "value": "1" },
                { "name": "适合大二", "value": "2" },
                { "name": "适合大三", "value": "3" },
                { "name": "适合大四", "value": "4" }
            ]
        },
        unList: true,
    },

    // 状态与权限
    status: {
        data_type: "int",
        type: "select",
        attr: {
            actions: [
                { name: "正常", value: 1, },
                { name: "准备中", value: 0, },
                { name: "停用", value: 10, }
            ]
        },
        label: "状态",
        defaultValue: 1,
        desc: "状态(1正常 0准备中 10停用)",
        unList: true,
    },
    is_project_course: {
        label: "是否项目课程",
        data_type: "tinyint",
        type: "select",
        defaultValue: 0,
        desc: "是否项目课程(0-否 1-是)",
        attr: {
            actions: [
                { name: "否", value: 0 },
                { name: "是", value: 1 }
            ]
        },
        readOnly: true
    },
    access_scope: {
        label: "访问范围",
        data_type: "VARCHAR(20)",
        type: "select",
        defaultValue: "class",
        desc: "访问范围(class-班级 public-所有学生)",
        attr: {
            actions: [
                { name: "班级", value: "class" },
                { name: "所有学生", value: "public" }
            ]
        },
        readOnly: true
    },

    // 描述与备注
    introduce: {
        type: "input",
        data_type: "VARCHAR(500)",
        attr: { type: "text" },
        label: "介绍",
        desc: "介绍",
        rule: { NotNull: false }
    },
    remark: {
        type: "input",
        data_type: "VARCHAR(500)",
        attr: { type: "text" },
        label: "备注",
        desc: "备注",
        rule: { NotNull: false }
    },
    project_env_required: {
        label: "运行环境摘要",
        data_type: "TEXT",
        type: "textarea",
        desc: "冗余存储已关联的软件列表摘要，便于快速展示",
        unList: true
    },

    // 项目相关/只读字段
    pro_type: {
        label: "项目类型",
        data_type: "varchar(200)",
        type: "input",
        desc: "项目类型",
        unList: true,
        readOnly: true
    },

    // 第三方/同步字段
    iflysse_course_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "博思课程id",
        desc: "博思课程id",
        rule: { NotNull: false },
        unList: true,
        readOnly: true
    },
    yuketang_course_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "雨课堂课程id",
        desc: "雨课堂课程id",
        rule: { NotNull: false },
        unList: true,
        readOnly: true
    },
    dify_knowledge_id: {
        label: "知识库id",
        desc: "知识库id",
        unList: true,
        readOnly: true
    },
    dify_api_key: {
        label: "会话id",
        desc: "dify的会话id",
        unList: true,
        readOnly: true
    }
}