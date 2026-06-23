module.exports = {
    TABLE_NICK_NAME: '面试表', // 表的昵称
    TABLE_DESC: '面试表', // 表的描述
    status: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "状态：0-待面试，1-已面试，等待报告中，2-已完成",
        rule: { NotNull: true },
        unList: true,
    },
    resume_file_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: {
            type: 'text'
        },
        label: "简历源文件id",
        unique: false,
        rule: {
            NotNull: false,
        },
    },
    resume_file_imgs_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: {
            type: 'text'
        },
        label: "简历源文件图片id",
        unique: false,
        rule: {
            NotNull: false,
        },
    },
    stu_score_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: {
            type: 'text'
        },
        label: "project_student_score表的id",
        unique: true,
        rule: {
            NotNull: true,
        },
    },
    student_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: {
            type: 'text',
            placeholder: '请输入学号' //占位符
        },
        label: "学号",
        unique: false,
        rule: {
            NotNull: true,
        },
    },
    name: {
        type: "input",
        data_type: "VARCHAR(30)",
        attr: { type: "text" },
        label: "姓名",
        rule: {
            NotNull: false,
        }
    },
    video_url: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "视频fileId",
        rule: { NotNull: false },
        unList: true,
    },
    resume_text: {
        type: "input",
        data_type: "longtext",
        attr: { type: "text" },
        label: "简历转文本",
        rule: { NotNull: false,NotSql: false, },
        unList: true,
    },
    audio_text: {
        type: "input",
        data_type: "text",
        attr: { type: "text" },
        label: "音频转文本",
        rule: { NotNull: false, NotSql: false},
        unList: true,
    },
    audio_task: {
        type: "input",
        data_type: "text",
        attr: { type: "text" },
        label: "任务task状态",
        rule: { NotNull: false, NotSql: false },
        unList: true,
    },
    ques_answer: {
        type: "input",
        data_type: "text",
        attr: { type: "text" },
        label: "ai提供的面试题和答案",
        rule: { NotNull: false, NotSql: false,  },
        unList: true,
    },
    ques_answer_evaluation: {
        type: "input",
        data_type: "mediumtext",
        attr: { type: "text" },
        label: "对面试题和答案的评价与打分",
        rule: { NotNull: false, NotSql: false,  },
        unList: true,
    },
    overall_evaluation: {
        type: "input",
        data_type: "text",
        attr: { type: "text" },
        label: "对整个面试的评价与打分",
        rule: { NotNull: false, NotSql: false,  },
        unList: true,
    },
    report_url: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "面试可导出的报告文件的url",
        rule: { NotNull: false, NotSql: false, },
        unList: true,
    },
    project_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "项目id",
        rule: { NotNull: true },
        unList: true,
    },
    course_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "课程id",
        rule: { NotNull: true },
        unList: true,
    }
};
