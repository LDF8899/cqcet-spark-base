module.exports = {
    TABLE_NICK_NAME: '学生代码得分',
    TABLE_DESC: '学生项目打分',
    projectId: {
        type: "onlyselect",
        label: "项目",
        unList:true
    },
    sp_students_id: {
        type: "input",
        label: "学号",
        unList:true
    },
    project_score_id:{
        type: "onlyselect",
        label: "评分项",
        unList:true
    },
    project_student_score_id:{
        type: "onlyselect",
        label: "学生评分项",
        unList:true
    },
    type: {
        type: "input",
        label: "类型",
        unList:true
    },
    type_name: {
        type: "input",
        label: "类型名称"
    },
    url: {
        type: "input",
        label: "代码路径"
    },
    score: {
        type: "input",
        label: "得分"
    },
    get_point:{
        type: "textarea",
        label: "得分点",
        rule:{ NotSql:false },
        unList:true
    },
    loss_point: {
        type: "textarea",
        label: "扣分点",
        rule:{ NotSql:false },
        unList:true
    }
}