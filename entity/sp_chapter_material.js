module.exports = {
    TABLE_NICK_NAME: '章节资料',
    TABLE_DESC: '存储课程章节相关的学习资料信息，包括文档、视频、音频等多种类型',
    name: {
        label: '资料名称',
        rule: { NotNull: true, MaxLength: 200 },
        allWidth: true,
        type: 'input'
    },
    type: {
        label: '资料类型',
        rule: { NotNull: true, MaxLength: 20 },
        defaultValue: 'pdf',
        type: 'input'
    },
    file_size: {
        label: '文件大小',
        data_type: 'BIGINT',
        defaultValue: 0,
        type: 'number'
    },
    file_url: {
        label: '文件地址',
        rule: { NotNull: true, MaxLength: 500, NotSql: false },
        type: 'input'
    },
    sp_course_id: {
        label: '关联课程ID',
        rule: { NotNull: true, MaxLength: 50 },
        type: 'input'
    }
}