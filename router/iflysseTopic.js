const SnowflakeIdGenerator = class {
  constructor(workerId, dataCenterId) {
    this.workerId = workerId || 1;
    this.dataCenterId = dataCenterId || 1;
    this.sequence = 0;
    this.twepoch = 1420041600000; // 2015-01-01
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
    return idStr.length < 19 ? idStr.padStart(19, '0') : idStr;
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

const iflysseTopic = function(app, models, $, db, nm) {
  const exports = {};

  /**
   * 批量创建博思题目关联关系
   */
  app.post('/v1/iflysse-topic/batch', async (req, res) => {
    try {
      const dtos = req.body;
      
      // 参数校验
      if (!Array.isArray(dtos) || dtos.length === 0) {
        return res.status(400).json({
          success: false,
          message: '请求数据不能为空'
        });
      }

      // 校验必填字段
      for (const dto of dtos) {
        if (!dto.userId) {
          return res.status(400).json({
            success: false,
            message: '用户ID不能为空'
          });
        }
        if (!dto.unitId) {
          return res.status(400).json({
            success: false,
            message: '单元ID不能为空'
          });
        }
        if (!dto.spCourseId) {
          return res.status(400).json({
            success: false,
            message: '课程ID不能为空'
          });
        }
      }

      // 批量查询已存在的关联
      const existRelations = await db._evalSync(`
        SELECT sp_topic_id, iflysse_topic_id 
        FROM iflysse_topic
        WHERE (sp_topic_id, iflysse_topic_id) IN (
          ${dtos.map(dto => `('${dto.spTopicId}', '${dto.iflysseTopicId}')`).join(',')}
        )
        AND state = 1
      `);
        // console.log('existRelations',existRelations);
        
      const existKeys = new Set(
        existRelations.map(r => `${r.sp_topic_id}_${r.iflysse_topic_id}`)
      );

      // 准备需要插入的数据
      const newEntities = [];
      const duplicates = [];
      const now = Date.now();
      const nowStr = new Date(now).toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }).replace(/\//g, '-').replace(',', '');

      dtos.forEach(dto => {
        const key = `${dto.spTopicId}_${dto.iflysseTopicId}`;
        if (existKeys.has(key)) {
          duplicates.push(dto);
        } else {
          newEntities.push({
            id: snowflakeGenerator.nextId(),
            sp_topic_id: dto.spTopicId,
            iflysse_topic_id: dto.iflysseTopicId,
            user_id: dto.userId,
            unitId: dto.unitId,
            sp_course_id: dto.spCourseId,
            createTime: now,
            createTimeString: nowStr,
            state: 1
          });
        }
      });

      // 执行批量插入
      let saveSuccess = false;
      if (newEntities.length > 0) {
        saveSuccess = await db._evalSync(`
          INSERT INTO iflysse_topic (
            id, sp_topic_id, iflysse_topic_id, user_id,
            unitId, sp_course_id, createTime, createTimeString, state
          ) VALUES ${newEntities.map(e => `
            ('${e.id}', '${e.sp_topic_id}', '${e.iflysse_topic_id}', '${e.user_id}',
            '${e.unitId}', '${e.sp_course_id}', ${e.createTime}, '${e.createTimeString}', 1)
          `).join(',')}
        `);
        // console.log('saveSuccess',saveSuccess);
        
      }

      // 返回结果
      if (duplicates.length === dtos.length) {
        return res.status(200).json({
          success: true,
          data: {
            message: '插入失败，所有数据已存在'
          }
        });
      } else if (duplicates.length === 0) {
        return res.status(200).json({
          success: true,
          data: {
            message: '数据插入成功'
          }
        });
      } else {
        return res.status(201).json({
          success: true,
          data: {
            message: '部分数据已存在',
            duplicates: duplicates.map(d => ({
              spTopicId: d.spTopicId,
              iflysseTopicId: d.iflysseTopicId
            }))
          }
        });
      }
    } catch (error) {
      console.error('批量创建失败:', error);
      return res.status(500).json({
        success: false,
        message: '服务异常: ' + error.message
      });
    }
  });

  return exports;
};

module.exports = iflysseTopic;
