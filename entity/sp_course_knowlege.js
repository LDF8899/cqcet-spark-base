module.exports = {
    TABLE_NICK_NAME: '课程知识库表',
    TABLE_DESC: '知识库表',
    sp_course_id: {
        label: "课程id",
        data_type: "varchar(200)",
        type: "input",
        desc: "课程id",
        rule: { NotNull: true }
    },
    name: {
        label: "文件名称",
        data_type: "varchar(200)",
        type: "input",
        desc: "文件名称",
        rule: { NotNull: true }
    },
    type: {
        type: "input",
        data_type: "VARCHAR(20)",
        label: "文件类型",
        desc: "文件类型",
        rule: { NotNull: true }
    },
    docsize: {
        type: "input",
        data_type: "VARCHAR(50)",
        label: "文件大小",
        desc: "文件大小",
        rule: { NotNull: false }
    },
    doclist: {
        type: "textarea",
        unList: true,
        data_type: "LONGTEXT",
        label: "文档ID",
        desc: "拆分的文档IDS",
        rule: { NotNull: false }
    },
    sp_chapter_material_id: {
        label: "章节资料ID",
        data_type: "VARCHAR(255)",
        type: "input",
        desc: "关联的sp_chapter_material表主键，用于判断是否为学习资料",
        rule: { NotNull: false }
    },
    file_url: {
        label: '文件地址',
        rule: { NotNull: true, MaxLength: 500, NotSql: false },
        type: 'input'
    },
}