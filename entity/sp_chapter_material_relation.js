module.exports = {
    TABLE_NICK_NAME: '资料关联',
    TABLE_DESC: '记录章节与学习资料的关联关系',
    sp_course_id: {
        label: '关联课程ID',
        rule: { NotNull: true, MaxLength: 50 },
        type: 'input'
    },
    sp_chapter_id: {
        label: '章节ID',
        rule: { NotNull: true, MaxLength: 50 },
        type: 'input'
    },
    sp_chapter_material_id: {
        label: '资料ID',
        rule: { NotNull: true, MaxLength: 50 },
        type: 'input'
    },
    sort_order: {
        label: '排序权重',
        data_type: 'INT',
        defaultValue: 0,
        type: 'number'
    },
    is_required: {
        label: '是否必学',
        data_type: 'TINYINT',
        defaultValue: 1,
        attr: {
            actions: [
                { name: '选学', value: 0 },
                { name: '必学', value: 1 }
            ]
        },
        type: 'select'
    },
    visible_status: {
        label: '可见状态',
        data_type: 'TINYINT',
        defaultValue: 1,
        attr: {
            actions: [
                { name: '隐藏', value: 0 },
                { name: '可见', value: 1 }
            ]
        },
        type: 'select'
    },
}