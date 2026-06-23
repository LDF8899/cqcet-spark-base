module.exports = {
    TABLE_NICK_NAME: '教师管理表', // 表的昵称
    TABLE_DESC: '教师表', // 表的描述
    name: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "姓名",
        rule: {
            MaxLength: 255,
            MinLength: 1,
            NotNull: true,
        }
    },
    title: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "教师职称（如教授、讲师）",
        rule: {
            MaxLength: 255,
            MinLength: 1,
            NotNull: true,
        }
    },
    email: {
        type: "input",
        data_type: "VARCHAR(255)",
        attr: { type: "text" },
        label: "邮箱",
        unList: true,
        unique: true,
        rule: { "Email": true,

         }
    },
    phone: {
        type: "input",
        data_type: "VARCHAR(255)",
        "attr": { "type": "number" },
        label: "手机号码",
        unique: true,
        NotNull: true,
        rule: { "Phone": true, NotNull: true }
    },
    bearer_token: {
        type: "input",
        data_type: "VARCHAR(255)",
        label: "博思token",
        unList: true,
        unique: false,
        readOnly: true,
    },
    passWord: {
        label: '登录密码',
        attr: { type: 'password' },
        rule:{ NotNull: true },
        type: 'input',
        default: '408a9ae385542515612a6c1da2aa4b71',
        unList: true,
    },
    unitId: {
        label: "所属学院",
        data_type: "VARCHAR(255)",
        type: 'onlyselect',
        attr: {
            url: '/api/model/unit?level=2',
            skey: 'name',
            vkey: 'unitId',
            title: '请选择所属学院',
            canClear: true
        },
        rule: { NotNull: true }
    }
};
