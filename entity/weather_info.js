module.exports = {
    TABLE_NICK_NAME: '天气信息表', // 表的昵称
    TABLE_DESC: '存储城市最新天气信息', // 表的描述

    city_name: {
        type: "input",
        data_type: "VARCHAR(64)",
        label: "城市名",
        rule: { NotNull: true }
    },
    city_id: {
        type: "input",
        data_type: "VARCHAR(32)",
        label: "城市ID"
    },
    lat: {
        type: "input",
        data_type: "FLOAT",
        label: "纬度"
    },
    lon: {
        type: "input",
        data_type: "FLOAT",
        label: "经度"
    },
    weather_main: {
        type: "input",
        data_type: "VARCHAR(32)",
        label: "天气主类"
    },
    weather_desc: {
        type: "input",
        data_type: "VARCHAR(64)",
        label: "天气描述"
    },
    weather_icon: {
        type: "input",
        data_type: "VARCHAR(8)",
        label: "天气图标代码"
    },
    temp: {
        type: "input",
        data_type: "FLOAT",
        label: "当前温度"
    },
    feels_like: {
        type: "input",
        data_type: "FLOAT",
        label: "体感温度"
    },
    temp_min: {
        type: "input",
        data_type: "FLOAT",
        label: "最低温"
    },
    temp_max: {
        type: "input",
        data_type: "FLOAT",
        label: "最高温"
    },
    pressure: {
        type: "input",
        data_type: "INT",
        label: "气压"
    },
    humidity: {
        type: "input",
        data_type: "INT",
        label: "湿度"
    },
    wind_speed: {
        type: "input",
        data_type: "FLOAT",
        label: "风速"
    },
    wind_deg: {
        type: "input",
        data_type: "INT",
        label: "风向"
    },
    clouds: {
        type: "input",
        data_type: "INT",
        label: "云量"
    },
    dt: {
        type: "input",
        data_type: "BIGINT",
        label: "天气数据时间戳"
    },
    sunrise: {
        type: "input",
        data_type: "BIGINT",
        label: "日出时间戳"
    },
    sunset: {
        type: "input",
        data_type: "BIGINT",
        label: "日落时间戳"
    },
    unitId: {
        type: "input",
        data_type: "VARCHAR(255)",
        label: "数据隔离字段"
    }
}; 