module.exports = {
    TABLE_NICK_NAME: '项目软件环境表',
    TABLE_DESC: '存储项目课程所需的软件及版本信息',
    name: {
        label: '软件名称',
        data_type: 'VARCHAR(100)',
        type: 'input',
        attr: { type: 'text' },
        desc: '软件名称，如JDK、Maven、MySQL等',
        rule: { NotNull: true }
    },
    version: {
        label: '版本要求',
        data_type: 'VARCHAR(100)',
        type: 'input',
        attr: { type: 'text' },
        desc: '版本要求，如11或更高版本、3.6+、8.0等',
        rule: { NotNull: true }
    },
    category: {
        label: '分类',
        data_type: 'VARCHAR(50)',
        type: 'select',
        desc: '软件分类',
        attr: {
            actions: [
                { name: '开发工具', value: '开发工具' },
                { name: '数据库', value: '数据库' },
                { name: '构建工具', value: '构建工具' },
                { name: '运行环境', value: '运行环境' },
                { name: '其他', value: '其他' }
            ]
        },
        rule: { NotNull: true }
    },
    description: {
        label: '描述',
        data_type: 'VARCHAR(500)',
        type: 'textarea',
        attr: { type: 'text' },
        desc: '软件描述信息',
        rule: { NotNull: false }
    },
    status: {
        label: '启用状态',
        data_type: 'int',
        type: 'select',
        defaultValue: 1,
        desc: '启用状态(1-启用 0-停用)',
        attr: {
            actions: [
                { name: '启用', value: 1 },
                { name: '停用', value: 0 }
            ]
        }
    }
}

