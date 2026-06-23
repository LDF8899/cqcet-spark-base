module.exports = {
    TABLE_NICK_NAME: '章节和文件关联关系',
    TABLE_DESC: '章节和文件关联关系',
    sp_course_id: {
        type: "onlyselect",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "课程id",
    },
    project_structure_id: {
        label: '关联的项目结构ID',
        rule: { NotNull: true },
        type: 'onlyselect',
        unList: true
    },
    sp_chapter_id: {
        label: '章节id',
        rule: { NotNull: true },
        type: 'onlyselect',
        unList: true
    }
}