module.exports = {
  TABLE_NICK_NAME: '学生级别进度表',
  TABLE_DESC: '学生级别进度表',
  student_id: {
    type: "input",
    data_type: "VARCHAR(255)",
    attr: { type: "text" },
    label: "学生ID",
    rule: { NotNull: true },
  },
  sp_level_id: {
    type: "input",
    data_type: "VARCHAR(255)",
    attr: { type: "text" },
    label: "级别ID",
    rule: { NotNull: true },
  },
  progress: {
    type: "input",
    data_type: "DECIMAL(5,2)",
    attr: { type: "number", min: 0, max: 100, placeholder: "0-100" },
    label: "完成进度",
    defaultValue: 0,
    rule: { NotNull: false }
  },
  expectedDate: {
    type: "input",
    data_type: "VARCHAR(255)",
    label: "预计完成时间",
    rule: { NotNull: false }
  }
};