module.exports = {
    TABLE_NICK_NAME:'学生错题表',
    TABLE_DESC:'包括了学生错题的数据',
    sp_student_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "学生ID（关联sp_students.id",
    },
    sp_course_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "课程ID（关联sp_course.id）",
    },
    sp_topic_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "题目ID（关联sp_topic.id）",
    },
    sp_practice_grade_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "关联判题记录ID（sp_practice_grade.id）",
    },
    error_count: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "错误次数",
    },
    last_practice_time: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "最后一次练习时间戳",
    },
    is_mastered: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "是否掌握（0-未掌握 1-已掌握）",
    },

}