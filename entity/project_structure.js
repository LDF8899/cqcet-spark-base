module.exports = {
    TABLE_NICK_NAME: '项目结构信息',
    TABLE_DESC: '存储项目的目录结构和文件信息',
    sp_course_id: {
        type: "onlyselect",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "课程id",
    },
    project_upload_id: {
        label: '关联的上传记录ID',
        rule: { NotNull: true },
        type: 'input',
        unList: true
    },
    file_name: {
        label: '文件名',
        rule: { NotNull: true },
        type: 'input'
    },
    file_path: {
        label: '文件路径',
        rule: { NotNull: true },
        type: 'input',
        unList: true
    },
    file_type: {
        label: '文件类型',
        rule: { NotNull: true },
        attr: {
            actions: [
                { name: '目录', value: 'directory' },
                { name: 'Java文件', value: 'java_file' },
                { name: '其他文件', value: 'other_file' }
            ]
        },
        type: 'select'
    },
    file_size: {
        label: '文件大小（字节）',
        defaultValue: 0,
        type: 'number'
    },
    parent_path: {
        label: '父目录路径',
        type: 'input',
        unList: true
    },
    relative_path: {
        label: '相对于项目根目录的路径',
        type: 'input',
        unList: true
    },
    has_children: {
        label: '是否有子节点',
        defaultValue: false,
        type: 'switch'
    },
    method_count: {
        label: '方法数量',
        defaultValue: 0,
        type: 'number'
    },
    status: {
        label: '状态',
        defaultValue: 1,
        type: 'switch'
    }
}