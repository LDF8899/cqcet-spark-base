module.exports = {
    TABLE_NICK_NAME: '作业学生关联表',
    TABLE_DESC: '指定哪些学生可以看到该作业',
    sp_practice_id: {
        type: "input",
        data_type: "VARCHAR(50)",
        label: "作业ID",
        rule: { NotNull: true }
    },
    sp_students_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        label: "学生ID",
        rule: { NotNull: true }
    },
    sp_course_id: {
        type: "input",
        data_type: "VARCHAR(50)",
        label: "课程ID",
        rule: { NotNull: true }
    },
    createTime: {
        type: "input",
        data_type: "BIGINT",
        label: "创建时间",
        rule: { NotNull: false }
    }
}
