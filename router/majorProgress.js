const SnowflakeIdGenerator = class {
  constructor(workerId, dataCenterId) {
    this.workerId = workerId || 1;
    this.dataCenterId = dataCenterId || 1;
    this.sequence = 0;
    this.twepoch = 1420041600000; // 2015-01-01作为基准时间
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

// 标准化查询结果
function normalizeResult(result) {
    if (!result) return { rows: [] };
    if (Array.isArray(result)) return { rows: result };
    if (result.rows) return result;
    return { rows: [result] };
}

module.exports = function (app, models, $, db, nm) {
    // 新增 rankAll 方法，供任务脚本调用
    async function rankAll(schoolUnitId) {
        // 1. 查询学校下的所有学院
        const colleges = await models.unit.listSync(
            { parentUnitId: schoolUnitId, level: 2, state: 1 },
            { projection: { unitId: 1 } }
        );
        const normalizedColleges = normalizeResult(colleges);
        if (normalizedColleges.rows.length === 0) {
            return [];
        }
        const collegeUnitIds = normalizedColleges.rows.map(c => c.unitId);

        // 2. 查询学院下的所有专业
        const majors = await models.unit.listSync(
            { parentUnitId: { $in: collegeUnitIds }, level: 3, state: 1 },
            { projection: { unitId: 1 } }
        );
        const normalizedMajors = normalizeResult(majors);
        if (normalizedMajors.rows.length === 0) {
            return [];
        }
        const majorUnitIds = normalizedMajors.rows.map(m => m.unitId);

        // 3. 查询专业下学生的课程进度
        const courseProgress = await models.sp_students_course_progress.listSync(
            { unitId: { $in: majorUnitIds }, state: 1 },
            { projection: { grade: 1, sp_student_id: 1, sp_student_name: 1, mastery_degree: 1, completion_degree: 1, unitId: 1 } }
        );
        const normalizedProgress = normalizeResult(courseProgress);
        if (normalizedProgress.rows.length === 0) {
            return [];
        }

        // 4. 按年级和学生分组计算平均值
        const progressByGradeAndStudent = {};
        normalizedProgress.rows.forEach(progress => {
            const grade = progress.grade;
            const studentId = progress.sp_student_id;
            const majorUnitId = progress.unitId;
            const studentName = progress.sp_student_name || '';

            if (!progressByGradeAndStudent[grade]) {
                progressByGradeAndStudent[grade] = {};
            }

            if (!progressByGradeAndStudent[grade][studentId]) {
                progressByGradeAndStudent[grade][studentId] = {
                    majorUnitId,
                    studentName,
                    masterySum: 0,
                    completionSum: 0,
                    count: 0
                };
            }

            progressByGradeAndStudent[grade][studentId].masterySum += progress.mastery_degree || 0;
            progressByGradeAndStudent[grade][studentId].completionSum += progress.completion_degree || 0;
            progressByGradeAndStudent[grade][studentId].count++;
        });

        // 5. 计算平均值和综合评分
        const now = Date.now();
        const timeString = new Date(now).toISOString()
            .replace('T', ' ').replace(/\..+/, '');

        const results = [];
        for (const grade in progressByGradeAndStudent) {
            for (const studentId in progressByGradeAndStudent[grade]) {
                const data = progressByGradeAndStudent[grade][studentId];
                const masteryAvg = data.count > 0 && !isNaN(data.masterySum) 
                    ? (data.masterySum / data.count).toFixed(2) 
                    : 0;
                const completionAvg = data.count > 0 && !isNaN(data.completionSum) 
                    ? (data.completionSum / data.count).toFixed(2) 
                    : 0;
                const comprehensiveScore = data.count > 0 
                    ? (parseFloat(masteryAvg) * 0.5 + parseFloat(completionAvg) * 0.5).toFixed(2)
                    : 0;

                results.push({
                    sp_student_id: studentId,
                    sp_student_name: data.studentName,
                    grade,
                    mastery_avg: masteryAvg,
                    completion_avg: completionAvg,
                    comprehensive_score: comprehensiveScore,
                    unitId: data.majorUnitId,
                    createTime: now,
                    createTimeString: timeString,
                    updateTime: now,
                    updateTimeString: timeString,
                    state: 1
                });
            }
        }

        // 6. 保存到sp_students_major_progress表
        if (results.length > 0) {
            for (const result of results) {
                const existing = await models.sp_students_major_progress.findSync({ 
                    sp_student_id: result.sp_student_id, 
                    unitId: result.unitId 
                });
                
                if (existing && !existing.errorMsg && !existing.nodata) {
                    await models.sp_students_major_progress.updateSync(
                        { sp_student_id: result.sp_student_id, unitId: result.unitId },
                        result
                    );
                } else {
                    result.id = snowflakeGenerator.nextId();
                    await models.sp_students_major_progress.insertSync(result);
                }
            }
        }
        return results;
    }

    // 保留原有接口
    if (app && typeof app.post === 'function') {
        app.post("/v1/major/progress/rank", async (req, res) => {
            try {
                const schoolUnitId = req.body.schoolUnitId;
                if (!schoolUnitId) {
                    return res.status(400).json({
                        success: false,
                        message: "缺少schoolUnitId参数"
                    });
                }
                const results = await rankAll(schoolUnitId);
                return res.json({
                    success: true,
                    data: results,
                    message: '专业学生评价排名计算完成'
                });
            } catch (error) {
                console.error("计算专业学生评价排名失败:", error);
                return res.status(500).json({
                    success: false,
                    message: "服务器内部错误"
                });
            }
        });
    }

    // 最后 return rankAll 方法
    return {
        rankAll
    }
}
