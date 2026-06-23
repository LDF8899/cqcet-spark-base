module.exports = {
    TABLE_NICK_NAME: '章节资料管理表', // 表的昵称
    TABLE_DESC: '章节资料表', // 表的描述
    "sp_chapter_id": {
        "label": "知识点名称",
        "data_type": "bigint",
        "type": "onlyselect",
        desc: "所属知识点的唯一标识"
    },
    "type": {
        "type": "select", 
        "label": "资料类型", 
        "rule": { "NotNull": true }, 
        "defaultValue": "PPT",
        "attr": { "actions": [{ "name": "PPT", "value": "PPT" }, { "name": "视频", "value": "视频" }] },
        desc: "资料类型"
    },
    "address": {
        "label": "资料地址",
        attr: {
            limit: 1,///数量限制
            maxSize: 200 * 1024 * 1024///大小限制
        },
        type: 'file',
        desc: "资料地址",
    },
    "introduce": {
        "label": "介绍",
        "data_type": "varchar(500)",
        attr: { type: "text", placeholder: "输入资料的介绍" },
        "type": "input",
        desc: "资料的介绍",
        rule: { NotNull: false }
    },
}