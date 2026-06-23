module.exports = {
    TABLE_NICK_NAME: '学生项目得分点',
    TABLE_DESC: '项目各模块打分',
    projectId: {
        type: "onlyselect",
        label: "项目",
    },
    sp_students_id: {
        type: "input",
        label: "学号"
    },
    //打分项
    project_score_id:{
        type: "onlyselect",
        label: "打分项"
    },
    content:{
        type: "textarea",
        label: "说明"
    },
    files:{
        type: "file",
        attr:{
            accept:"jpg,png,jpeg,zip,mp4,avi,doc,docx,pdf",
            maxSize:10 * 1024 * 1024,
            limit:1
        },
        label: "附件"
    },
    resume_imgs:{
        type: "textarea",
        label: "简历图片ID"
    },
    score: {
        type: "input",
        label: "最终得分"
    },
    get_point:{
        type: "textarea",
        label: "得分点",
        rule:{ NotSql:false }
    },
    loss_point: {
        type: "textarea",
        label: "扣分点",
        rule:{ NotSql:false }
    },
    review_result: {
        type: "textarea",
        label: "评审结果",
        rule:{ NotSql:false }
    }
}
