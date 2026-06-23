// 雪花ID生成器
const SnowflakeIdGenerator = class {
    constructor(workerId, dataCenterId) {
        this.workerId = workerId || 1;
        this.dataCenterId = dataCenterId || 1;
        this.sequence = 0;
        this.twepoch = 1420041600000;
        this.workerIdBits = 5;
        this.dataCenterIdBits = 5;
        this.sequenceBits = 12;
        this.maxWorkerId = -1 ^ (-1 << this.workerIdBits);
        this.maxDataCenterId = -1 ^ (-1 << this.dataCenterIdBits);
        this.sequenceMask = -1 ^ (-1 << this.sequenceBits);
        this.workerIdShift = this.sequenceBits;
        this.dataCenterIdShift = this.sequenceBits + this.workerIdBits;
        this.timestampLeftShift = this.sequenceBits + this.workerIdBits + this.dataCenterIdBits;
        this.lastTimestamp = -1;
    }
    nextId() {
        let timestamp = Date.now();
        if (timestamp < this.lastTimestamp) {
            throw new Error(`时钟回拨，拒绝生成ID。${this.lastTimestamp - timestamp}ms`);
        }
        if (this.lastTimestamp === timestamp) {
            this.sequence = (this.sequence + 1) & this.sequenceMask;
            if (this.sequence === 0) {
                timestamp = this.tilNextMillis(this.lastTimestamp);
            }
        } else {
            this.sequence = 0;
        }
        this.lastTimestamp = timestamp;
        const id = (
            (BigInt(timestamp - this.twepoch) << BigInt(this.timestampLeftShift)) |
            (BigInt(this.dataCenterId) << BigInt(this.dataCenterIdShift)) |
            (BigInt(this.workerId) << BigInt(this.workerIdShift)) |
            BigInt(this.sequence)
        );
        const idStr = id.toString();
        if (idStr.length < 19) {
            return idStr.padStart(19, '0');
        }
        return idStr;
    }
    tilNextMillis(lastTimestamp) {
        let timestamp = Date.now();
        while (timestamp <= lastTimestamp) {
            timestamp = Date.now();
        }
        return timestamp;
    }
};
const snowflakeGenerator = new SnowflakeIdGenerator(1, 1);

const http = require('http');
const https = require('https');

module.exports = function (app, models, $, db, nm) {
    // 重庆经纬度
    const lat = 29.56301;
    const lon = 106.55156;
    const apiKey = '45a71a86fbde49c6f16d7057914d9d49';
    const axios = require('axios');

    // 新增 updateWeather 方法，供任务脚本调用
    async function updateWeather(unitId) {
        const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric&lang=zh_cn`;
        console.log('[天气] 开始请求API:', url, 'unitId:', unitId);
        const start = Date.now();
        let response;
        try {
            response = await axios.get(url, {
                timeout: 60000, // 超时时间加长到60秒
                httpAgent: new http.Agent({ keepAlive: true, family: 4 }),
                httpsAgent: new https.Agent({ keepAlive: true, family: 4 })
            });
        } catch (err) {
            console.error('[天气] axios请求失败:', err.message);
            // 不抛出异常，返回null，保证主流程继续
            return null;
        }
        const apiDuration = Date.now() - start;
        console.log(`[天气] API响应耗时: ${apiDuration}ms`);
        const data = response.data;
        if (!data) {
            console.error('[天气] API无数据');
            return null;
        }
        console.log('[天气] API返回数据:', JSON.stringify(data));
        // 解析数据
        const weather = data.weather && data.weather[0] ? data.weather[0] : {};
        const now = Date.now();
        const nowString = new Date(now).toISOString().replace('T', ' ').replace(/\..+/, '');
        const id = snowflakeGenerator.nextId();
        // 构造插入数据
        const weatherInfo = {
            id,
            city_name: data.name,
            city_id: String(data.id),
            lat: data.coord.lat,
            lon: data.coord.lon,
            weather_main: weather.main,
            weather_desc: weather.description,
            weather_icon: weather.icon,
            temp: data.main.temp,
            feels_like: data.main.feels_like,
            temp_min: data.main.temp_min,
            temp_max: data.main.temp_max,
            pressure: data.main.pressure,
            humidity: data.main.humidity,
            wind_speed: data.wind.speed,
            wind_deg: data.wind.deg,
            clouds: data.clouds.all,
            dt: data.dt,
            sunrise: data.sys.sunrise,
            sunset: data.sys.sunset,
            createTime: now,
            createTimeString: nowString,
            updateTime: now,
            updateTimeString: nowString,
            state: 1,
            unitId: unitId
        };
        console.log('[天气] 删除旧数据...');
        await models.weather_info.removeSync({ city_id: weatherInfo.city_id, unitId: unitId }, { real: true });
        console.log('[天气] 插入新数据...');
        await models.weather_info.insertSync(weatherInfo);
        console.log('[天气] 天气信息已保存:', weatherInfo);
        return weatherInfo;
    }

    // 保留原有接口
    if (app && typeof app.post === 'function') {
        app.post('/api/weather/fetch', async (req, res) => {
            try {
                const unitId = req.body.unitId || req.query.unitId || '';
                const weatherInfo = await updateWeather(unitId);
                res.json({ success: true, data: weatherInfo });
            } catch (error) {
                console.error('[天气] 接口调用失败:', error);
                res.status(500).json({ success: false, message: error.message });
            }
        });
    }
    if (app && typeof app.get === 'function') {
        app.get('/api/weather/latest', async (req, res) => {
            try {
                const unitId = req.query.unitId || '';
                console.log('[天气] 查询最新天气数据...unitId:', unitId);
                const query = unitId ? { unitId } : {};
                const rows = await models.weather_info.listSync(query, { sort: { dt: -1 }, limit: 1 });
                let latest = Array.isArray(rows) ? rows[0] : (rows.rows && rows.rows[0]);
                if (!latest) {
                    console.warn('[天气] 无天气数据');
                    return res.json({ success: false, message: '无天气数据' });
                }
                console.log('[天气] 查询结果:', latest);
                res.json({ success: true, data: latest });
            } catch (error) {
                console.error('[天气] 查询天气数据失败:', error);
                res.status(500).json({ success: false, message: error.message });
            }
        });
    }

    // 最后 return updateWeather 方法
    return {
        updateWeather
    }
} 