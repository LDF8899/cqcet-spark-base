module.exports = {
    TABLE_NICK_NAME: '项目管理',
    TABLE_DESC: '课程项目、实验等',
    name: {
        type: "input",
        rule:{ NotNull: true },
        label: "项目名称",
    },
    sp_course_id:{
        type:'onlyselect',
        rule:{ NotNull: true },
        label:'所属课程'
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
        label: "类型"
    },
    content: {
        type: "textarea",
        data_type: "LONGTEXT",
        label: "说明"
    },
files:{
    label: "附件",
    type: "file",
    attr: { limit: 5 }
},
    startTime: {
        type: "datetime",
        rule:{ NotNull: true },
        label: "开始时间"
    },
    endTime: {
        type: "datetime",
        rule:{ NotNull: true },
        label: "结束时间"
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
        type: "switch",
        defaultValue: 1,
        label: "启用"
    }
};