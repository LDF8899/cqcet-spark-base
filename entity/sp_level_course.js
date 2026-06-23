module.exports = {
  TABLE_NICK_NAME: '级别课程关联表',
  TABLE_DESC: '级别课程关联表',
  sp_level_id: {
    type: "input",
    data_type: "VARCHAR(255)",
    attr: { type: "text" },
    label: "等级ID",
    rule: { NotNull: true },
  },
  sp_course_id: {
    type: "input",
    data_type: "VARCHAR(255)",
    attr: { type: "text" },
    label: "课程ID",
    rule: { NotNull: true },
  }
};
