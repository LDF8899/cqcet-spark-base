module.exports = {
    TABLE_NICK_NAME: '项目安装步骤',
    TABLE_DESC: '存储项目安装步骤的详细信息',
    sp_course_id: {
      label: '课程ID',
      type: 'input',
      data_type: 'VARCHAR(36)',
      desc: '引用课程主键',
      rule: { NotNull: true }
    },
  
    number: {
      label: '步骤编号',
      type: 'input',
      data_type: 'INT',
      attr: { type: 'number', min: 1 },
      desc: '安装步骤顺序（与课程内唯一）',
      rule: { NotNull: true }
    },
  
    title: {
      label: '步骤标题',
      type: 'input',
      data_type: 'VARCHAR(255)',
      attr: { type: 'text' },
      desc: '安装步骤的标题',
      rule: { NotNull: true, MaxLength: 255 }
    },
  
    description: {
      label: '步骤描述',
      type: 'input',
      data_type: 'TEXT', // 放宽长度，原 500
      attr: { type: 'text' },
      desc: '安装步骤的简要描述',
      rule: { NotNull: true }
    },
  
    details: {
      label: '详细操作',
      type: 'input',
      data_type: 'LONGTEXT',
      attr: { type: 'text' },
      desc: '安装步骤的详细操作说明',
      rule: { NotNull: false }
    },
  
    commands: {
      label: '命令列表',
      type: 'input',
      data_type: 'JSON', // 若不支持 JSON，可用 TEXT
      desc: '安装/启动相关命令数组',
      rule: { NotNull: false }
    },
  
    verify: {
      label: '验证方式',
      type: 'input',
      data_type: 'TEXT',
      desc: '验证命令或检查方式（可与 verification_requirement 配合）',
      rule: { NotNull: false }
    },
  
    verification_requirement: {
      label: '验证要求',
      type: 'input',
      data_type: 'VARCHAR(500)',
      attr: { type: 'text' },
      desc: '完成后的验证要求说明',
      rule: { NotNull: false, MaxLength: 500 }
    },
  
    estimated_time: {
      label: '预估耗时',
      type: 'input',
      data_type: 'VARCHAR(64)',
      desc: '如 10-15 min',
      rule: { NotNull: false, MaxLength: 64 }
    },
  
    notes: {
      label: '备注/风险',
      type: 'input',
      data_type: 'TEXT',
      desc: '补充说明、风险提示等',
      rule: { NotNull: false }
    },
  
    source_refs: {
      label: '来源文件',
      type: 'input',
      data_type: 'JSON', // 若不支持 JSON，可用 TEXT
      desc: '生成依据的文件列表，如 README.md、Dockerfile',
      rule: { NotNull: false }
    }
  };