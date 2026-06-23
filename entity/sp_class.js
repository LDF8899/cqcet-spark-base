module.exports = {
    TABLE_NICK_NAME: '班级表', // 表的昵称
    TABLE_DESC: '班级表', // 表的描述
    name: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "名称",
        rule: {
            MaxLength: 255,
            MinLength: 1,
            NotNull: true,
        }
    },
    grade: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "年级",
    },
    iflysse_class_id: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "博思班级id",

    },
};

