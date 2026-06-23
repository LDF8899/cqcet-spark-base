module.exports = {
    TABLE_NICK_NAME: '项目上传记录',
    TABLE_DESC: '存储用户上传的项目压缩包信息',
    sp_course_id: {
        type: "onlyselect",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "课程id",
    },
    file_name: {
        label: '文件名',
        type: 'input'
    },
    file_path: {
        label: '文件存储路径',
        type: 'input',
        unList: true,
        rule: { NotSql: false } // 禁用SQL注入检查，因为路径中可能包含URL编码字符（如%20）
    },
    file_size: {
        label: '文件大小（字节）',
        defaultValue: 0,
        type: 'number'
    },
    file_type: {
        label: '文件类型',
        type: 'input',
        unList: true
    },
    sp_teacher_id: {
        label: '上传用户ID',
        type: 'input',
        unList: true
    },
    user_name: {
        label: '上传用户名称',
        type: 'input',
        unList: true
    },
    extract_path: {
        label: '解压路径',
        type: 'input',
        unList: true
    },
    status: {
        label: '处理状态',
        defaultValue: 0,
        attr: {
            actions: [
                { name: '处理中', value: 0 },
                { name: '处理完成', value: 1 },
                { name: '处理失败', value: -1 }
            ]
        },
        type: 'select'
    },
    error_message: {
        label: '错误信息',
        type: 'textarea',
        unList: true,
        unEdit: true
    },
    artifact_type: {
        label: '资源类型',
        data_type: 'VARCHAR(50)',
        type: 'select',
        desc: '资源类型(cover-项目封面 code-代码包 video-视频 image-图片 doc-文档)',
        attr: {
            actions: [
                { name: '项目封面', value: 'cover' },
                { name: '代码包', value: 'code' },
                { name: '视频', value: 'video' },
                { name: '图片', value: 'image' },
                { name: '文档', value: 'doc' }
            ]
        },
        defaultValue: 'code'
    },
    title: {
        label: '资源标题',
        data_type: 'VARCHAR(200)',
        type: 'input',
        attr: { type: 'text' },
        desc: '资源标题，用于显示',
        rule: { NotNull: false }
    },
    env_selection: {
        label: '环境选择',
        data_type: 'TEXT',
        type: 'textarea',
        desc: '关联的软件环境ID列表JSON数组',
        unList: true
    }
}