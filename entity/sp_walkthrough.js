module.exports = {
    TABLE_NICK_NAME: '代码走读',
    TABLE_DESC: '章节的代码走读内容',
    sp_chapter_id: {
        label: '章节ID',
        rule: { NotNull: true },
        type: 'onlyselect'
    },
    sp_course_id: {
        label: '课程ID',
        desc: '冗余，方便查询',
        rule: { NotNull: true },
        type: 'onlyselect'
    },
    content: {
        label: '走读内容',
        desc: 'Markdown格式的走读内容',
        data_type: 'TEXT',
        type: 'textarea',
        rule: { NotSql: true },
    },
    entry_point: {
        label: '入口',
        desc: '如 POST /api/user/login',
        type: 'input'
    },
    related_files: {
        label: '涉及文件列表',
        desc: 'JSON数组',
        data_type: 'TEXT',
        type: 'textarea'
    },
    is_edited: {
        label: '是否人工编辑',
        desc: '0=AI生成 1=人工已编辑',
        defaultValue: 0,
        attr: {
            actions: [
                { name: 'AI生成', value: 0 },
                { name: '人工已编辑', value: 1 }
            ]
        },
        type: 'select'
    }
}

