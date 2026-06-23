module.exports = {
    TABLE_NICK_NAME: '实践课学习进度',
    TABLE_DESC: '学习实践课的进度信息',
    sp_course_id: { label: "课程id" },
    project_upload_id: { label: "项目id" },
    status: {
        defaultValue: 0,
        attr: {
            actions: [
                { name: '未安装环境', value: 0 },
                { name: '已安装环境', value: 1 },
            ]
        },
        label: "学习进度"
    },
    sp_student_id: { label: "学号" }
}