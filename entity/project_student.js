module.exports = {
    TABLE_NICK_NAME: '学生项目',
    TABLE_DESC: '学生项目情况',
    projectId: {
        type: "onlyselect",
        label: "项目",
    },
    sp_students_id: {
        type: "input",
        label: "学号"
    },
    score:{
        type: "input",
        label: "项目得分"
    },
    status: {
        type: "switch",
        label: "批阅完成",
        defaultValue: 0
    }
}