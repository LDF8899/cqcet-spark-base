module.exports = {
    TABLE_NICK_NAME:'electron版本信息表',
    TABLE_DESC:'electron版本信息表',
    os_type: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "操作系统类型",
    },
    version: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "版本号",
    },
    yml_path: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "yml文件路径",
    },
    file_name: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "更新文件路径",
    },
    yml_data: {
        type: "input",
        data_type: "VARCHAR(5000)",
        attr: { type: "text" },
        label: "yml_文件内容",
    },
}