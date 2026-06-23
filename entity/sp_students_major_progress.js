module.exports = {
    TABLE_NICK_NAME: '学生专业进度表',
    TABLE_DESC: '记录学生在专业维度下的学习进度和综合评分',
    sp_student_id: {
        type: "input",
        label: "学生ID",
    },
    sp_student_name: {
        type: "input",
        data_type: "VARCHAR(200)",
        label: "学生姓名"
    },
    grade: {
        type: "input",
        data_type: "VARCHAR(20)",
        attr: { type: "text" },
        label: "年级",
        index: true
    },
    mastery_avg: {
        type: "input",
        data_type: "DECIMAL(5,2)",
        attr: { type: "number", min: 0, max: 100, step: 0.01 },
        label: "专业掌握度(%)",
    },
    completion_avg: {
        type: "input",
        data_type: "DECIMAL(5,2)",
        attr: { type: "number", min: 0, max: 100, step: 0.01 },
        label: "专业完成度(%)",
    },
    comprehensive_score: {
        type: "input",
        data_type: "DECIMAL(5,2)",
        attr: { type: "number", min: 0, max: 100, step: 0.01, readonly: true },
        label: "综合评分(5:5权重)",
    }
};