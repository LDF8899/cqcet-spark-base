module.exports = {
    TABLE_NICK_NAME: '学生课程进度表', // 表的昵称
    TABLE_DESC: '学生课程进度表', // 表的描述
    grade: {
        type: "input",
        data_type: "VARCHAR(50)",
        attr: { type: "text" },
        label: "年级",
    },
    sp_course_id: {
        type: "input",
        data_type: "VARCHAR(200)",
        attr: { type: "text" },
        label: "课程id",
    },
    sp_student_id: {
        type: "input",
        data_type: "VARCHAR(200)",
        attr: { type: "text" },
        label: "学生id",
    },
    sp_student_name: {
        type: "input",
        data_type: "VARCHAR(200)",
    },
    mastery_degree: {
        type: "input",
        data_type: "decimal(5,2)",
        attr: { type: "text" },
        label: "掌握度（百分比）",
    },
    completion_degree: {
        type: "input",
        data_type: "decimal(5,2)",
        attr: { type: "text" },
        label: "完成度（百分比）",
    },
    remark: {
        type: "input",
        data_type: "VARCHAR(1000)",
        attr: { type: "text" },
        label: "备注",
    },
};
