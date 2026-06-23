module.exports = {
    TABLE_NICK_NAME: '课程进度表', // 表的昵称
    TABLE_DESC: '课程进度表，及其资料数，用于管理端大屏，记录课程基本信息、进度及学习数据',
    course_name: {
        type: "input",
        data_type: "VARCHAR(200)",
        attr: { type: "text" },
        label: "课程名称",
    },

    teacher_name: {
        type: "input",
        data_type: "VARCHAR(200)",
        attr: { type: "text" },
        label: "任课教师名字",
    },
    sp_course_id: {
        type: "input",
        data_type: "VARCHAR(200)",
        attr: { type: "text" },
        label: "课程id",
    },
    student_num: {
        type: "input",
        data_type: "INT",
        label: "学生人数",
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
    word_num: {
        type: "input",
        data_type: "INT",
        attr: { type: "text" },
        label: "学习文档次数",
    },
    video_num: {
        type: "input",
        data_type: "INT",
        label: "学习视频次数",
    },
    practice_num: {
        type: "input",
        data_type: "INT",
        label: "学习作业次数",
    },
    grade: {
        type: "input",
        data_type: "VARCHAR(100)",
        attr: { type: "text" },
        label: "年级",
    },
    school_name: {
        label: "学校名称",
    },
    school_unit_id: {
        label: "学校unitId",
    },
    major_name: {
        label: "专业名称",
    },
    major_unit_id: {
        label: "学院名称",
    },
    total_tokens: {
        label: "课程token数",
    },
    teacher_id: {
        label: "任课教师id",
    },
    introduce: {
        type: "input",
        data_type: "VARCHAR(500)",
        attr: { type: "text" },
        label: "学期",
        desc: "学期",
        rule: { NotNull: false }
    },
    has_chapter: {
        type: "input",
        data_type: "tinyint",
        attr: { type: "number" },
        label: "是否有章节",
        desc: "是否有章节(0-无 1-有)",
    }
};
