module.exports = {
    TABLE_NICK_NAME: '平台配置', // 表的昵称
    TABLE_DESC: '平台基础配置信息表', // 表的描述
    name: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "平台名称",
        rule: {
            MaxLength: 255,
            MinLength: 1,
            NotNull: true,
        }
    }, 
    files: {
        label: '平台logo',
        attr: {
          limit:1,///数量限制
          maxSize:200 * 1024 * 1024///大小限制
        },
        type: 'file'
    },

}; 