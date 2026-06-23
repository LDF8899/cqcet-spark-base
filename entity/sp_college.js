module.exports = {
    TABLE_NICK_NAME: '学院基础信息表', // 表的昵称
    TABLE_DESC: '学院基础信息表，用于管理端大屏，记录学院基本信息',
    college_name: {
        type: "input",
        data_type: "VARCHAR(200)",
        attr: { type: "text" },
        label: "学院名称",
    },
    major_num: {
        type: "input",
        data_type: "INT",
        label: "专业数量",
    },
    material_num: {
        type: "input",
        data_type: "INT",
        label: "资料数量",
    },
    course_num: {
        type: "input",
        data_type: "INT",
        label: "课程数量",
    },
    student_num: {
        type: "input",
        data_type: "INT",
        label: "学生数量",
    },
};
