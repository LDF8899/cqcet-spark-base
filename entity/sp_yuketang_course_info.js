module.exports = {
    TABLE_NICK_NAME:'雨课堂课程信息保存表',
    TABLE_DESC:'包括了雨课堂课程信息',
    sp_course_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "大模型教学课程id",
    },
    class_room_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "雨课堂班级id",
    },
    uv_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "雨课堂学院id,university_id",
    },
    free_sku_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "雨课堂free_sku_id",
    },
    course_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "雨课堂课程id",
    },
}