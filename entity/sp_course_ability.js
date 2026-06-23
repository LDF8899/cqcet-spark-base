module.exports = {
    TABLE_NICK_NAME: '课程能力表', // 表的昵称
    TABLE_DESC: '每门课程的能力项', // 表的描述
    sp_course_id: {
        type: "input",
        data_type: "VARCHAR(36)", // 引用课程主键
        label: "课程ID",
        rule: {
            NotNull: true
        }
    },
    ability_name: {
        type: "input",
        label: "能力名称",
        rule: {
            MaxLength: 255,
            MinLength: 1,
            NotNull: true
        }
    },
    ability_desc: {
        type: "input",
        label: "能力描述",
        rule: {
            MaxLength: 255,
            MinLength: 1,
            NotNull: false
        }
    },
};
