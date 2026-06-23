module.exports = {
    TABLE_NICK_NAME: '章节资料',
    TABLE_DESC: '存储课程章节相关的学习资料信息，包括文档、视频、音频等多种类型',
    sp_students_id: {
        label: '学生ID',
        type: 'input'
    },
    sp_chapter_id: {
        label: '章节ID',
        type: 'input'
    },
    sp_chapter_material_id: {
        label: '资料ID',
        type: 'input'
    },
    sp_course_id: {
        label: '课程ID',
        type: 'input'
    },
    learning_status: {
        label: '学习状态(未开始:0,进行中:1,已完成:2)',
        attr: {
            actions: [
                { name: '未开始', value: '0' },
                { name: '进行中', value: '1' },
                { name: '已完成', value: '2' },
            ]
        },
        type: 'select'
    },
    progress: {
        label: '学习进度',
        type: 'number'
    },
    learn_count: {
        label: '学习次数',
        type: 'number'
    },
    complete_time: {
        label: '完成学习时间',
        type: 'input'
    },
    last_watch_time:{
        label: '上次观看时间(视频资料)',
        type: 'input'
    },

}