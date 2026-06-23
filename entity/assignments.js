module.exports = {
    TABLE_NICK_NAME:'作业',
    TABLE_DESC:'发布的作业和已完成的作业',
    title: {
        label: '标题',
        rule: { NotNull: true },
        allWidth: true,
        // unList: true,
        type: 'input'
    },
    assignmentsId: {
        label: '作业ID',
        unList: true,
        type: 'bigint'
    },
    assignmentsType: {
        label: '作业类型',
        type: 'date'
    },
    assignmentsContent: {
        label: '作业内容',
        type: 'date'
    },
    assignmentsRemark: {
        label: '作业备注',
        type: 'varchar(255)'
    },
    createTime: {
        label: '创建时间',
        type: 'indatetimet'
    },
    updateTime: {
        label: '更新时间',
        type: 'indatetimet'
    },
    state: {
        label: '状态',
        type: 'int'
    },
    updateTime: {
        label: '更新时间',
        type: 'date'
    },
    updateTime: {
        label: '更新时间',
        type: 'date'
    },
    updateTime: {
        label: '更新时间',
        type: 'date'
    },

}