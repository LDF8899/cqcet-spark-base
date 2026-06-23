module.exports = {
    TABLE_NICK_NAME:'课程学生关联表',
    TABLE_DESC:'课程学生关联表',
    sp_student_id: {
        type: "onlyselect",
        data_type: "VARCHAR(255)",
        attr: { 
            url: '/api/model/sp_students',
            skey: 'name',
            vkey: 'student_id',
            title: '学生',
            canClear: true
        },
        label: "学生",
    },
    sp_course_id: {
        type: "onlyselect",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "课程id",
    },
    score:{
        attr: { type: "number" },
        label: "评分",
    },
    completion: {
        attr: { type: "number" },
        label: "完成度",
        description: "百分比表示的课程完成度，范围0-100"
    }
}