module.exports = {
    TABLE_NICK_NAME: '教师课程关联表', // 表的昵称
    TABLE_DESC: '教师课程关联表', // 表的描述
    sp_course_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: {
            type: 'text',
        },
        label: "课程id",
        rule: {
            MaxLength: 255,
            MinLength: 1,
            NotNull: true,
        },
    },
    sp_teacher_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: {
            type: 'text',
        },
        label: "教师id",
        rule: {
            MaxLength: 255,
            MinLength: 1,
            NotNull: true,
        },
    },

};
