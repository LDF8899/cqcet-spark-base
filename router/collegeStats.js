// 复制SnowflakeIdGenerator类定义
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
    // 统计学院基础信息
    async function calculateCollegeStats(collegeUnitId) {
        try {
            console.log(`开始统计学院 ${collegeUnitId} 的基础信息`);
            
            // 1. 查询学院下的所有专业
            const majors = await models.unit.listSync(
                { parentUnitId: collegeUnitId, level: 3, state: 1 },
                { projection: { unitId: 1 } }
            );
            const normalizedMajors = normalizeResult(majors);
            const majorUnitIds = normalizedMajors.rows.map(m => m.unitId);
            const majorCount = majorUnitIds.length;
            console.log(`找到 ${majorCount} 个专业`);

            // 2. 查询专业下的所有课程
            const courses = await models.sp_course.listSync(
                { unitId: { $in: majorUnitIds }, state: 1 },
                { projection: { id: 1 } }
            );
            const normalizedCourses = normalizeResult(courses);
            const courseCount = normalizedCourses.rows.length;
            console.log(`找到 ${courseCount} 门课程`);

            // 3. 统计学生数量
            let studentCount = 0;
            if (courseCount > 0) {
                const courseIds = normalizedCourses.rows.map(c => c.id);
                const students = await models.course_students.listSync(
                    { sp_course_id: { $in: courseIds }, state: 1 },
                    { projection: { sp_student_id: 1 } }
                );
                const normalizedStudents = normalizeResult(students);
                // 使用Set去重
                studentCount = new Set(normalizedStudents.rows.map(s => s.sp_student_id)).size;
            }
            console.log(`找到 ${studentCount} 名学生`);

            // 4. 统计资料数量
            let materialCount = 0;
            if (courseCount > 0) {
                const materials = await models.sp_chapter_material.listSync(
                    { sp_course_id: { $in: normalizedCourses.rows.map(c => c.id) }, state: 1 },
                    { projection: { id: 1 } }
                );
                materialCount = normalizeResult(materials).rows.length;
            }
            console.log(`找到 ${materialCount} 份资料`);

            return {
                majorCount,
                courseCount, 
                studentCount,
                materialCount
            };
        } catch (error) {
            console.error(`统计学院 ${collegeUnitId} 基础信息失败:`, error);
            throw error;
        }
    }

    // 保存学院基础信息
    async function saveCollegeStats(collegeUnitId, collegeName, stats) {
        try {
            const now = Date.now();
            const timeString = new Date(now).toISOString()
                .replace('T', ' ').replace(/\..+/, '');

            const data = {
                college_name: collegeName || '',
                major_num: stats.majorCount || 0,
                course_num: stats.courseCount || 0,
                student_num: stats.studentCount || 0,
                material_num: stats.materialCount || 0,
                unitId: collegeUnitId,
                updateTime: now,
                updateTimeString: timeString
            };

            // 检查记录是否存在
            const existing = await models.sp_college.findSync({ unitId: collegeUnitId });
            console.log('existing记录:', JSON.stringify(existing, null, 2));

            let result;
            let operationType = '';
            
            if (existing && !existing.errorMsg && !existing.nodata) {
                console.log('执行更新操作');
                operationType = '更新';
                result = await models.sp_college.updateSync(
                    { unitId: collegeUnitId },
                    data
                );
            } else {
                console.log('执行插入操作');
                operationType = '新增';
                result = await models.sp_college.insertSync({
                    ...data,
                    id: snowflakeGenerator.nextId(),
                    createTime: now,
                    createTimeString: timeString,
                    state: 1
                });
            }
            
            console.log('操作结果:', JSON.stringify(result, null, 2));
            
            // 判断操作是否成功
            if (operationType === '更新') {
                // 更新操作：检查 affectedRows 或 changedRows
                const isSuccess = Array.isArray(result) 
                    ? result.some(r => r.affectedRows > 0 || r.changedRows > 0)
                    : (result.affectedRows > 0 || result.changedRows > 0);
                
                if (isSuccess) {
                    console.log(`✅ 学院 ${collegeName} (${collegeUnitId}) 更新成功`);
                } else {
                    console.log(`⚠️ 学院 ${collegeName} (${collegeUnitId}) 更新未生效（数据可能未变化）`);
                }
            } else {
                // 新增操作：检查是否有 id 返回
                const isSuccess = result && (result.id || result.insertId);
                
                if (isSuccess) {
                    console.log(`✅ 学院 ${collegeName} (${collegeUnitId}) 新增成功`);
                } else {
                    console.log(`❌ 学院 ${collegeName} (${collegeUnitId}) 新增失败`);
                }
            }
            
            return result;
        } catch (error) {
            console.error('保存学院基础信息失败:', error);
            throw error;
        }
    }

    // 新增 stats 方法，供任务脚本调用
    async function stats(schoolUnitId) {
        // 查询学校下的所有学院
        const colleges = await models.unit.listSync(
            { parentUnitId: schoolUnitId, level: 2, state: 1 },
            { projection: { id: 1, name: 1, unitId: 1 } }
        );
        const normalizedColleges = normalizeResult(colleges);

        if (!normalizedColleges.rows || normalizedColleges.rows.length === 0) {
            return [];
        }

        // 处理每个学院
        const results = [];
        for (const college of normalizedColleges.rows) {
            try {
                console.log(`处理学院 ${college.name} (${college.unitId})`);
                const stat = await calculateCollegeStats(college.unitId);
                await saveCollegeStats(college.unitId, college.name, stat);
                results.push({
                    collegeId: college.id,
                    collegeName: college.name,
                    ...stat,
                    success: true
                });
            } catch (error) {
                console.error(`处理学院 ${college.name} 失败:`, error);
                results.push({
                    collegeId: college.id,
                    collegeName: college.name,
                    error: error.message,
                    success: false
                });
            }
        }
        return results;
    }

    // 学院统计接口
    if (app && typeof app.post === 'function') {
        app.post("/v1/college/stats", async (req, res) => {
            try {
                const schoolUnitId = req.body.schoolUnitId;
                if (!schoolUnitId) {
                    return res.status(400).json({
                        success: false,
                        message: "缺少schoolUnitId参数"
                    });
                }
                const results = await stats(schoolUnitId);
                return res.json({
                    success: true,
                    data: results
                });
            } catch (error) {
                console.error("学院统计失败:", error);
                return res.status(500).json({
                    success: false,
                    message: "服务器内部错误"
                });
            }
        });
    }

    // 最后 return stats 方法
    return {
        stats
    }
}
