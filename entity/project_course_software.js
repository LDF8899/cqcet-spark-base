module.exports = {
    TABLE_NICK_NAME: '项目课程软件关联表',
    TABLE_DESC: '存储项目课程与所需软件的关联关系',
    sp_course_id: {
        label: '课程ID',
        data_type: 'VARCHAR(255)',
        type: 'input',
        desc: '关联的课程ID',
        rule: { NotNull: true }
    },
    software_id: {
        label: '软件ID',
        data_type: 'VARCHAR(255)',
        type: 'input',
        desc: '关联的软件ID',
        rule: { NotNull: true }
    },
    sort_order: {
        label: '排序',
        data_type: 'int',
        type: 'input',
        attr: { type: 'number' },
        defaultValue: 0,
        desc: '排序顺序，数字越小越靠前',
        rule: { NotNull: false }
    },
    notes: {
        label: '备注',
        data_type: 'VARCHAR(500)',
        type: 'textarea',
        desc: '关联备注信息',
        rule: { NotNull: false }
    }
}

