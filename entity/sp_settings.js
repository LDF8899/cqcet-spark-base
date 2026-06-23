module.exports = {
    TABLE_NICK_NAME: '配置', // 表的昵称
    TABLE_DESC: '基础配置信息表', // 表的描述
    name: {
        type: "input",
        label: "名称",
        rule: {
            NotNull: true
        }
    }, 
    keya: {
        type: "input",
        rule: {
            NotNull: true
        },
        label: "关键字"
    }, 
    valuea: {
        type: "input",
        label: "配置值"
    }, 
    files: {
        label: '文件',
        attr: {
          limit:1,///数量限制
          maxSize:200 * 1024 * 1024///大小限制
        },
        type: 'file'
    },
}; 