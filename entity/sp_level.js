module.exports = {
  TABLE_NICK_NAME: '级别基础表',
  TABLE_DESC: '级别基础表',
  name: {
    type: "input",
    data_type: "VARCHAR(255)",
    attr: { type: "text", placeholder: "如：初级/中级/高级" },
    label: "等级名称",
    rule: { NotNull: true }
  },
  description: {
    type: "textarea",
    data_type: "TEXT",
    attr: { type: "text", placeholder: "等级描述" },
    label: "等级描述",
    rule: { NotNull: false }
  }
};