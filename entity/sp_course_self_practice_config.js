module.exports = {
    TABLE_NICK_NAME: '课程自主练习配置表',
    TABLE_DESC: '存储课程自主练习作业的配置信息，按难度等级区分',

    sp_course_id: {
        label: '课程ID',
        data_type: 'VARCHAR(255)',
        desc: '关联的课程ID',
        rule: { NotNull: true }
    },

    level: {
        label: '难度等级',
        data_type: 'int',
        desc: '练习难度等级(1-基础 2-中等 3-提高)',
        rule: { NotNull: true }
    },

    unlock_threshold: {
        label: '解锁阈值(%)',
        data_type: 'int',
        defaultValue: 80,
        desc: '解锁下一阶段所需正确率百分比',
        rule: { NotNull: false }
    },

    // 题型配置 - 通过数量>0判断是否启用
    type_1_count: {
        label: '单选题数量',
        data_type: 'int',
        defaultValue: 10,
        desc: '单选题数量(>0表示启用)',
        rule: { NotNull: false }
    },

    type_2_count: {
        label: '判断题数量',
        data_type: 'int',
        defaultValue: 10,
        desc: '判断题数量(>0表示启用)',
        rule: { NotNull: false }
    },

    type_3_count: {
        label: '多选题数量',
        data_type: 'int',
        defaultValue: 2,
        desc: '多选题数量(>0表示启用)',
        rule: { NotNull: false }
    },

    type_4_count: {
        label: '填空题数量',
        data_type: 'int',
        defaultValue: 1,
        desc: '填空题数量(>0表示启用)',
        rule: { NotNull: false }
    },

    type_5_count: {
        label: '简答题数量',
        data_type: 'int',
        defaultValue: 1,
        desc: '简答题数量(>0表示启用)',
        rule: { NotNull: false }
    },

    // 分值配置（可选，用于自定义分值）
    type_1_score: {
        label: '单选题分值',
        data_type: 'int',
        defaultValue: 2,
        desc: '单选题每题分值',
        rule: { NotNull: false }
    },

    type_2_score: {
        label: '判断题分值',
        data_type: 'int',
        defaultValue: 3,
        desc: '判断题每题分值',
        rule: { NotNull: false }
    },

    type_3_score: {
        label: '多选题分值',
        data_type: 'int',
        defaultValue: 3,
        desc: '多选题每题分值',
        rule: { NotNull: false }
    },

    type_4_score: {
        label: '填空题分值',
        data_type: 'int',
        defaultValue: 5,
        desc: '填空题每题分值',
        rule: { NotNull: false }
    },

    type_5_score: {
        label: '简答题分值',
        data_type: 'int',
        defaultValue: 10,
        desc: '简答题每题分值',
        rule: { NotNull: false }
    }
}
