module.exports = {
    TABLE_NICK_NAME: '项目方法信息',
    TABLE_DESC: '存储Java文件中的方法详细信息和完整代码',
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
    project_structure_id: {
        label: '关联的文件结构ID',
        rule: { NotNull: true },
        type: 'input',
        unList: true
    },
    file_name: {
        label: '所属文件名',
        rule: { NotNull: true },
        type: 'input'
    },
    method_name: {
        label: '方法名',
        rule: { NotNull: true },
        type: 'input'
    },
    return_type: {
        label: '返回类型',
        type: 'input'
    },
    params: {
        label: '参数列表',
        type: 'textarea',
        unList: true
    },
    modifier: {
        label: '访问修饰符',
        type: 'input'
    },
    signature: {
        label: '方法签名',
        type: 'textarea',
        unList: true
    },
    code: {
        label: '方法完整代码',
        rule: { NotNull: true },
        type: 'editor',
        unList: true,
        attr: {
            file: true
        }
    },
    start_position: {
        label: '方法在文件中的起始位置',
        defaultValue: 0,
        type: 'number',
        unList: true
    },
    line_count: {
        label: '方法代码行数',
        defaultValue: 0,
        type: 'number'
    },
    is_main: {
        label: '是否为主方法',
        defaultValue: false,
        type: 'switch'
    },
    is_constructor: {
        label: '是否为构造方法',
        defaultValue: false,
        type: 'switch'
    }
}