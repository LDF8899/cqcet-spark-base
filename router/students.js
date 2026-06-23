//学生
const { log } = require('console');
const ExcelJS = require('../server/excel');
module.exports = function (app, models, $, db, nm) {
    //学号登录
    app.post('/students/login', async function (req, res) {
        let studentId = req.body.userName, passWord = req.body.passWord
        if (!studentId || !passWord) {
            res.send({ errorMsg: '帐号和密码不能为空' })
            return
        }
        var student = await models.sp_students.findSync({ student_id: studentId });
        if (student.errorMsg) {
            res.send(student)
            return
        }
        if (student.passWord != passWord) {
            let defaultPassWord = $.MD5(studentId.substr(-6))
            if (defaultPassWord != passWord) {
                res.send({ errorMsg: '密码错误' })
                return
            }
        }
        nm.setSessionRouter(req, res, {
            unitId: student.unitId,
            userId: student.id,
            stu: student,
            userName: student.name
        }, ret => {
            res.send(ret)
        })
    })

    // 学生作业列表
    app.post('/v1/students/sp_practice', async function (req, res) {
        let stu_id = req.body.stu_id
        let sp_course_id = req.body.sp_course_id
        console.log('========>req.body', req.body);

        let sql1 = `
                select 
                r.id record_id,a.sp_student_id,a.id from (
                SELECT 
                cs.sp_student_id,p.id,p.sp_course_id
                FROM sp_practice p
                LEFT JOIN course_students cs on cs.sp_course_id=p.sp_course_id
                ) a ,sp_practice_record r where r.sp_practice_id = a.id 
                and r.sp_students_id = a.sp_student_id and
                a.sp_student_id=${stu_id} and a.sp_course_id=${sp_course_id}
        `
        let sql2 = `
            SELECT 
            cs.sp_student_id,
            p.* 
            FROM sp_practice p
            LEFT JOIN course_students cs on cs.sp_course_id=p.sp_course_id
            where 
            cs.sp_student_id=${stu_id} and p.sp_course_id=${sp_course_id}
        `
        let List = await db._evalSync(sql1)
        let List1 = await db._evalSync(sql2)
        console.log('List===', List);
        console.log('List1===', List1);

        res.send({
            record_practice: List,
            rows: List1,
            total: List1.length
        })
    })

    // 导入学生Excel 前端解析
    app.post('/v1/students/import', async function (req, res) {
        const { students, courseId } = req.body;
        console.log('req.body', req.body);

        if (!students || !Array.isArray(students)) {
            return res.status(400).send({ errorMsg: '缺少学生数据' });
        }

        if (!courseId) {
            return res.status(400).send({ errorMsg: '缺少课程ID' });
        }

        // 从请求头获取unitId
        const unitId = req.headers['unitId'] || req.headers['unitid'];
        if (!unitId) {
            return res.status(400).send({ errorMsg: '缺少unitId请求头' });
        }

        try {
            console.log('students', students);
            console.log('courseId', courseId);
            console.log('unitId', unitId);

            const result = await SaveStudentsDetails(students, courseId, unitId);
            res.send(result);
        } catch (error) {
            console.error('导入学生数据出错:', error);
            res.status(500).send({ errorMsg: '导入失败: ' + error.message });
        }
    });

    async function SaveStudentsDetails(students, courseId, unitId) {
        try {
            console.log('🚀 SaveStudentsDetails函数接收到的参数:', {
                studentsCount: students.length,
                courseId: courseId,
                unitId: unitId
            });
            const course_id = courseId;
            let successCount = 0;
            let skipCount = 0;
            let createStudentCount = 0;
            let reactivateCount = 0;

            // 1. 根据courseId查询课程信息 -> 根据课程的unitId找到所属学院名称
            let collegeName = '';
            try {
                const courseResponse = await models.sp_course.findSync({ id: course_id });
                let courseRecord = null;
                if (courseResponse && !courseResponse.errorMsg) {
                    courseRecord = Array.isArray(courseResponse) ? courseResponse[0] : courseResponse;
                }

                if (courseRecord && courseRecord.unitId) {
                    // 先根据课程的unitId查出对应unit（通常是专业，level=3）
                    const unitResponse = await models.unit.findSync({ unitId: courseRecord.unitId });
                    let unitRecord = null;
                    if (unitResponse && !unitResponse.errorMsg) {
                        unitRecord = Array.isArray(unitResponse) ? unitResponse[0] : unitResponse;
                    }

                    if (unitRecord) {
                        let collegeUnitRecord = unitRecord;

                        // 结构：1学校 -> 2学院 -> 3专业
                        // 课程unitId是专业(level=3)，需取父级学院(level=2)
                        if (unitRecord.level === 3 && unitRecord.parentUnitId) {
                            const parentUnitResp = await models.unit.findSync({ unitId: unitRecord.parentUnitId });
                            if (parentUnitResp && !parentUnitResp.errorMsg) {
                                const parentUnit = Array.isArray(parentUnitResp) ? parentUnitResp[0] : parentUnitResp;
                                if (parentUnit) collegeUnitRecord = parentUnit;
                            }
                        }

                        // 如果直接就是学院(level=2)也能直接使用
                        if (collegeUnitRecord && collegeUnitRecord.level === 2 && collegeUnitRecord.name) {
                            collegeName = collegeUnitRecord.name;
                            console.log('📚 课程所属学院信息:', {
                                courseId: course_id,
                                courseUnitId: courseRecord.unitId,
                                collegeUnitId: collegeUnitRecord.unitId || collegeUnitRecord.id,
                                collegeName
                            });
                        }
                    }
                }
            } catch (error) {
                console.warn('⚠️ 获取课程学院信息失败:', error.message);
            }

            // 2. 获取所有已关联本课程的学生ID
            const allRelationsResponse = await models.course_students.listSync({
                sp_course_id: course_id,
                unitId: unitId,
                state: 1
            });
            let existingStudentIds = [];
            if (allRelationsResponse && allRelationsResponse.rows) {
                existingStudentIds = allRelationsResponse.rows.map(relation => relation.sp_student_id);
            } else if (Array.isArray(allRelationsResponse)) {
                existingStudentIds = allRelationsResponse.map(relation => relation.sp_student_id);
            }
            existingStudentIds = new Set(existingStudentIds);
            
            // 3. 处理每个学生
            for (const student of students) {
                // 数据验证和处理 - 简化为只处理学号和姓名，college使用从课程获取的专业名称
                const school_number = student.school_number || student.student_id || student['学号'] || student['0']; // 第一列：学号
                const name = student.name || student['姓名'] || student['1']; // 第二列：姓名

                console.log('🔍 处理学生数据:', { 
                    原始数据: student, 
                    处理后: { school_number, name, college: collegeName } 
                });

                // 只验证必填字段：学号和姓名
                if (!school_number) {
                    console.log('⚠️ 跳过无效学生数据（缺少学号）:', student);
                    continue;
                }
                
                if (!name) {
                    console.log('⚠️ 跳过无效学生数据（缺少姓名）:', student);
                    continue;
                }

                try {
                    // 检查学生是否存在（只按学号查询，因为学号是全局唯一的）
                    const studentExistResponse = await models.sp_students.listSync({
                        student_id: school_number,
                        state: { $in: [0, 1] } // 查询所有状态的学生
                    });
                    let studentRecord = null;
                    let studentExists = false;
                    
                    if (studentExistResponse && studentExistResponse.rows && studentExistResponse.rows.length > 0) {
                        studentRecord = studentExistResponse.rows[0];
                        studentExists = true;
                    } else if (Array.isArray(studentExistResponse) && studentExistResponse.length > 0) {
                        studentRecord = studentExistResponse[0];
                        studentExists = true;
                    }

                    // 如果学生不存在，创建新学生
                    if (!studentExists) {
                        const newStudentData = {
                            student_id: school_number,
                            name: name,
                            college: collegeName || null, // 使用从课程获取的专业名称
                            unitId: unitId,
                            passWord: $.MD5(school_number.substr(-6)), // 密码设置为学号后六位的MD5
                            state: 1,
                            createTime: Date.now(),
                            createTimeString: new Date().toLocaleString()
                        };
                        
                        console.log('👤 创建新学生:', newStudentData);
                        try {
                            await models.sp_students.insertSync(newStudentData);
                            createStudentCount++;
                            console.log(`✨ 成功创建学生: ${name} (${school_number})`);
                        } catch (insertError) {
                            if (insertError.message && insertError.message.includes('Duplicate entry')) {
                                console.log(`⚠️ 学生 ${school_number} 已存在，跳过创建`);
                                skipCount++;
                            } else {
                                console.error(`❌ 创建学生 ${school_number} 失败:`, insertError.message);
                                throw insertError;
                            }
                        }
                    } else if (studentRecord.state === 0) {
                        // 如果学生被逻辑删除，重新激活并更新信息
                        const updateData = { 
                            state: 1, 
                            name: name, // 更新姓名
                            updateTime: Date.now(),
                            updateTimeString: new Date().toLocaleString()
                        };
                        
                        // 更新专业信息（如果从课程获取到）
                        if (collegeName) updateData.college = collegeName;
                        
                        await models.sp_students.updateSync(
                            { student_id: school_number },
                            updateData
                        );
                        reactivateCount++;
                        console.log(`🔄 重新激活学生: ${name} (${school_number})`);
                    } else {
                        // 学生已存在且状态正常，跳过
                        console.log(`👤 学生 ${name} (${school_number}) 已存在，跳过创建`);
                        skipCount++;
                    }

                    // 检查并创建课程关联
                    if (!existingStudentIds.has(school_number)) {
                        // 先检查是否有被逻辑删除的课程关联记录
                        const existingRelationResponse = await models.course_students.listSync({
                            sp_course_id: course_id,
                            sp_student_id: school_number,
                            unitId: unitId,
                            state: { $in: [0, 1] }
                        });
                        
                        let relationExists = false;
                        let relationRecord = null;
                        if (existingRelationResponse && existingRelationResponse.rows && existingRelationResponse.rows.length > 0) {
                            relationRecord = existingRelationResponse.rows[0];
                            relationExists = true;
                        } else if (Array.isArray(existingRelationResponse) && existingRelationResponse.length > 0) {
                            relationRecord = existingRelationResponse[0];
                            relationExists = true;
                        }

                        if (relationExists && relationRecord.state === 0) {
                            // 重新激活课程关联
                            await models.course_students.updateSync(
                                { sp_course_id: course_id, sp_student_id: school_number, unitId: unitId },
                                { 
                                    state: 1,
                                    updateTime: Date.now(),
                                    updateTimeString: new Date().toLocaleString()
                                }
                            );
                            console.log(`🔄 重新激活课程关联: ${name}`);
                        } else if (!relationExists) {
                            // 创建新的课程关联
                            const courseStudentData = {
                                sp_course_id: course_id,
                                sp_student_id: school_number,
                                unitId: unitId,
                                state: 1,
                                createTime: Date.now(),
                                createTimeString: new Date().toLocaleString()
                            };
                            console.log('📝 准备插入course_students表的数据:', courseStudentData);
                            await models.course_students.insertSync(courseStudentData);
                        }
                        
                        successCount++;
                        console.log(`🔗 成功关联学生 ${name} 到课程`);
                    } else {
                        skipCount++;
                        console.log(`⏭️ 跳过已关联学生: ${name}`);
                    }

                } catch (error) {
                    console.error(`❌ 处理学生 ${name} 时出错:`, error);
                }
            }

            const failedCount = students.length - successCount - skipCount;
            let message = `导入完成：成功关联 ${successCount} 人`;
            if (createStudentCount > 0) {
                message += `，新建学生 ${createStudentCount} 人`;
            }
            if (reactivateCount > 0) {
                message += `，重新激活学生 ${reactivateCount} 人`;
            }
            if (skipCount > 0) {
                message += `，跳过已关联 ${skipCount} 人`;
            }
            if (failedCount > 0) {
                message += `，失败 ${failedCount} 人`;
            }

            return {
                total: students.length,
                success: successCount,
                skipped: skipCount,
                created: createStudentCount,
                reactivated: reactivateCount,
                failed: failedCount,
                message: message
            };

        } catch (error) {
            console.error('💥 保存学生信息出错:', error);
            throw error;
        }
    }

    // 学生基础信息导入模板下载（完整版8列）
    app.get('/toExcel/students_input_template', (req, res) => {
        const fs = require('fs');
        const path = require('path');
        const filePath = path.join(__dirname, '../template/studentsImputTemplate.xlsx');

        if (fs.existsSync(filePath)) {
            res.download(filePath, '学生基础信息导入模版.xlsx');
        } else {
            res.status(404).send({ errorMsg: '模板文件不存在' });
        }
    });

    // 简化学生导入模板下载（仅学号姓名2列）
    app.get('/toExcel/simple_students_template', (req, res) => {
        const fs = require('fs');
        const path = require('path');
        const filePath = path.join(__dirname, '../template/studentsImputTemplate.xlsx');

        if (fs.existsSync(filePath)) {
            res.download(filePath, '学生导入模版.xlsx');
        } else {
            res.status(404).send({ errorMsg: '模板文件不存在' });
        }
    });
    // 学生课程关联模板下载
    app.get('/toExcel/course_students_template', (req, res) => {
        const fs = require('fs');
        const path = require('path');
        const filePath = path.join(__dirname, '../template/courseStudentsInputTemplate.xlsx');

        if (fs.existsSync(filePath)) {
            res.download(filePath, '学生导入模版.xlsx');
        } else {
            res.status(404).send({ errorMsg: '模板文件不存在' });
        }
    });

  // 课程学生列表+进度，支持分页、筛选、模糊、排序
  app.get('/v1/students', async function(req, res) {
    try {
      const {
        sp_course_id, pageNum = 1, pageSize = 10,
        name, nameLike, sp_student_id, sp_student_idLike,
        college, grade, major,
        orderBy, order = 'asc'
      } = req.query;
      if (!sp_course_id) {
        return res.status(400).json({
          code: 400,
          message: '缺少sp_course_id参数'
        });
      }

      // 1. 构建主表查询条件
      const mainQuery = { sp_course_id, state: 1 };
      if (sp_student_id) mainQuery.sp_student_id = sp_student_id;
      if (sp_student_idLike) mainQuery.sp_student_id = { $regex: sp_student_idLike };

      // 2. 构建学生表查询条件
      const studentQuery = { state: 1 };
      if (name) studentQuery.name = name;
      if (nameLike) studentQuery.name = { $regex: nameLike };
      if (college) studentQuery.college = college;
      if (grade) studentQuery.grade = grade;
      if (major) studentQuery.major = major;

      // 3. 先查询所有课程学生关联（不分页）
      const allCourseStudents = await models.course_students.listSync(mainQuery);
      const allCourseStudentRows = Array.isArray(allCourseStudents.rows) ? allCourseStudents.rows : allCourseStudents;

      // 4. 查询所有相关学生信息
      const allStudentIds = allCourseStudentRows.map(r => r.sp_student_id);
      if (allStudentIds.length === 0) {
        return res.json({ code: 200, message: 'ok', total: 0, rows: [], pageNum: Number(pageNum) || 1, pageSize: Number(pageSize) || 10 });
      }

      studentQuery.student_id = { $in: allStudentIds };
      const students = await models.sp_students.listSync(
        studentQuery,
        { projection: { id: 1, student_id: 1, name: 1, college: 1, grade: 1, major: 1 } }
      );
      const studentMap = {};
      (Array.isArray(students.rows) ? students.rows : students).forEach(s => {
        studentMap[s.student_id] = s;
      });

      // 5. 过滤出有效的学生关联（学生信息存在且符合筛选条件）
      const validCourseStudents = allCourseStudentRows.filter(r => studentMap[r.sp_student_id]);

      // 6. 批量查询进度信息
      const validStudentIds = validCourseStudents.map(r => r.sp_student_id);
      const progresses = await models.sp_students_course_progress.listSync(
        { sp_course_id, sp_student_id: { $in: validStudentIds } },
        { projection: { sp_student_id: 1, mastery_degree: 1, completion_degree: 1 } }
      );
      const progressMap = {};
      (Array.isArray(progresses.rows) ? progresses.rows : progresses).forEach(p => {
        progressMap[p.sp_student_id] = p;
      });

      // 7. 合并完整数据
      let fullResultRows = validCourseStudents.map(r => ({
        sp_student_id: r.sp_student_id,
        ...studentMap[r.sp_student_id],
        mastery_degree: progressMap[r.sp_student_id]?.mastery_degree ?? 0,
        completion_degree: progressMap[r.sp_student_id]?.completion_degree ?? 0
      }));

      // 8. 移除grade和major字段，处理college字段
      fullResultRows = fullResultRows.map(row => {
        const { grade, major, ...rest } = row;
        // 保证sp_student_id始终有值
        rest.sp_student_id = rest.sp_student_id || row.student_id || '';
        // 处理college字段的null值
        if (rest.college === null || rest.college === undefined) {
          rest.college = '';
        }
        return rest;
      });

      // 9. 排序
      if (orderBy) {
        fullResultRows = fullResultRows.sort((a, b) => {
          let va = a[orderBy], vb = b[orderBy];
          if (typeof va === 'string' && typeof vb === 'string') {
            va = va.toLowerCase();
            vb = vb.toLowerCase();
          }
          if (va === undefined) return 1;
          if (vb === undefined) return -1;
          if (order === 'desc') {
            return va < vb ? 1 : va > vb ? -1 : 0;
          } else {
            return va > vb ? 1 : va < vb ? -1 : 0;
          }
        });
      }

      // 10. 分页处理
      const total = fullResultRows.length;
      const start = (pageNum - 1) * pageSize;
      const end = start + Number(pageSize);
      const pagedRows = fullResultRows.slice(start, end);

      res.json({
        code: 200,
        message: 'ok',
        total,
        rows: pagedRows,
        pageNum: Number(pageNum) || 1,
        pageSize: Number(pageSize) || 10
      });
    } catch (err) {
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });

  // 查询未关联学生（分页）
  app.get('/v1/students/unbound', async function(req, res) {
    try {
      const { sp_course_id, unitId, pageNum = 1, pageSize = 10, nameLike, student_idLike } = req.query;
      if (!sp_course_id) return res.status(400).json({ code: 400, message: '缺少sp_course_id' });
      let studentQuery = { state: 1 };
      if (unitId) studentQuery.unitId = unitId;
      if (nameLike) studentQuery.name = { $regex: nameLike };
      if (student_idLike) studentQuery.student_id = { $regex: student_idLike };
      const allStudents = await models.sp_students.listSync(studentQuery);
      const bound = await models.course_students.listSync({ sp_course_id, state: 1 });
      const boundIds = new Set((bound.rows || bound).map(r => r.sp_student_id));
      // 过滤未关联并只返回需要的字段
      let unbound = (allStudents.rows || allStudents)
        .filter(s => !boundIds.has(s.student_id))
        .map(s => ({
          student_id: s.student_id,
          name: s.name,
          college: s.college,
          major: s.major,
          unitId: s.unitId // 增加 unitId 字段
        }));
      const total = unbound.length;
      // 分页
      const start = (pageNum - 1) * pageSize;
      const end = start + Number(pageSize);
      const rows = unbound.slice(start, end);
      res.json({ code: 200, total, rows, pageNum: Number(pageNum), pageSize: Number(pageSize) });
    } catch (err) {
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });

  // 删除课程学生关联（逻辑删除）
  app.post('/v1/students/delete', async function(req, res) {
    try {
      const { sp_course_id, sp_student_id } = req.body;
      if (!sp_course_id || !sp_student_id) {
        return res.status(400).json({ code: 400, message: '缺少参数' });
      }
      const result = await models.course_students.updateSync(
        { sp_course_id, sp_student_id, state: 1 },
        { state: 0, updateTime: Date.now(), updateTimeString: new Date().toLocaleString() }
      );
      if (result && result.affectedRows > 0) {
        res.json({ code: 200, message: '删除成功' });
      } else {
        res.json({ code: 404, message: '未找到对应记录' });
      }
    } catch (err) {
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });

  // 批量绑定学生到课程
  app.post('/v1/students/bind', async function(req, res) {
    try {
      const { courseId, students } = req.body;
      if (!courseId || !Array.isArray(students) || students.length === 0) {
        return res.status(400).json({ code: 400, message: '参数错误' });
      }

      // 从请求头获取unitId
      const unitId = req.headers['unitId'] || req.headers['unitid'];
      if (!unitId) {
        return res.status(400).json({ code: 400, message: '缺少unitId请求头' });
      }

      const studentIds = students.map(s => s.student_id);
      // 查询已存在的关联，避免重复
      const exist = await models.course_students.listSync({ sp_course_id: courseId, sp_student_id: { $in: studentIds }, state: 1 });
      const existIds = new Set((exist.rows || exist).map(r => r.sp_student_id));
      let success = 0, skip = 0, fail = 0;
      for (const student of students) {
        if (existIds.has(student.student_id)) { skip++; continue; }
        try {
          console.log('unitId', unitId);

          await models.course_students.insertSync({ sp_course_id: courseId, sp_student_id: student.student_id, unitId: unitId, state: 1 });
          success++;
        } catch (e) { fail++; }
      }
      res.json({ code: 200, message: '批量绑定完成', success, skip, fail });
    } catch (err) {
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });

  // 查询所有学院（level=2）
  app.get('/v1/units/colleges', async function(req, res) {
    try {
      const colleges = await models.unit.listSync({ level: 2, state: 1 });
      let rows = (colleges.rows || colleges).map(item => {
        const { unitId, parentUnitId, ...rest } = item;
        return rest;
      });
      res.json({ code: 200, rows });
    } catch (err) {
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });
   // 查询指定学院下的专业（level=3）
    app.get('/v1/units/majors', async function(req, res) {
      try {
        const { collegeUnitId } = req.query;
        if (!collegeUnitId) return res.status(400).json({ code: 400, message: '缺少 collegeUnitId' });
        // 先查出学院的 unitId
        const college = await models.unit.findSync({ id: collegeUnitId });
        const unitId = Array.isArray(college) ? (college[0]?.unitId) : (college?.unitId);
        if (!unitId) return res.json({ code: 200, rows: [] });
        // 再查专业
        const majors = await models.unit.listSync({ parentUnitId: unitId, level: 3, state: 1 });
        let rows = (majors.rows || majors).map(item => {
          const { unitId, parentUnitId, ...rest } = item;
          return { ...rest, id: unitId };
        });
        res.json({ code: 200, rows });
      } catch (err) {
        res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
      }
    });

    // 获取学生个人中心详情（包含头像、姓名、学号、专业、课程总量等）
    app.get('/v1/students/profile', async function(req, res) {
          try {
            const { student_id } = req.query;
            if (!student_id) {
              return res.status(400).json({ code: 400, message: '缺少 student_id 参数' });
            }

            // 1. 查询学生基本信息
            const student = await models.sp_students.findSync({ student_id: student_id, state: 1 });
            if (student.errorMsg || !student || (Array.isArray(student) && student.length === 0)) {
              return res.status(404).json({ code: 404, message: '学生不存在或已注销' });
            }

            const studentData = Array.isArray(student) ? student[0] : student;

            // 2. 查询学生关联的课程数量（在学课程）
            // 使用 listSync 查询所有关联，然后计算数量
            const courseStudents = await models.course_students.listSync({
              sp_student_id: student_id,
              state: 1
            });

            let courseCount = 0;
            if (courseStudents && courseStudents.rows) {
              courseCount = courseStudents.rows.length;
            } else if (Array.isArray(courseStudents)) {
              courseCount = courseStudents.length;
            }

            // 3. 查询学生的学习进度统计和作业完成情况
            let finishedChapters = 0;
            let studyHours = 0;
            let homeworkDone = 0;
            let totalPoints = 0;
            let pendingHomework = 0;
            let completedHomework = 0;

            try {
              // 查询课程进度
              const progressList = await models.sp_students_course_progress.listSync({
                sp_student_id: student_id,
                state: 1
              });

              if (progressList && progressList.rows) {
                const totalProgress = progressList.rows.reduce((sum, p) => {
                  return sum + (p.completion_degree || 0);
                }, 0);
                finishedChapters = Math.floor(totalProgress / 100);
              }

              // 查询作业完成情况（基于学生已选课程）
              const courseStudents = await models.course_students.listSync({
                sp_student_id: student_id,
                state: 1
              });

              const courseIds = [];
              if (courseStudents && courseStudents.rows) {
                courseIds.push(...courseStudents.rows.map(cs => cs.sp_course_id));
              } else if (Array.isArray(courseStudents)) {
                courseIds.push(...courseStudents.map(cs => cs.sp_course_id));
              }

              if (courseIds.length > 0) {
                // 获取所有课程作业
                const allPractices = await models.sp_practice.listSync({
                  sp_course_id: { $in: courseIds },
                  state: 1
                });

                const practiceArray = Array.isArray(allPractices) ? allPractices : (allPractices.rows || []);
                const practiceIds = practiceArray.map(p => p.id);

                if (practiceIds.length > 0) {
                  // 查询学生已完成的作业记录
                  const completedRecords = await models.sp_practice_record.listSync({
                    sp_students_id: student_id,
                    sp_practice_id: { $in: practiceIds }
                  });

                  const completedPracticeIds = new Set();
                  if (completedRecords && completedRecords.rows) {
                    completedRecords.rows.forEach(record => {
                      completedPracticeIds.add(record.sp_practice_id);
                    });
                  }

                  // 统计：总作业数 = 所有作业，已完成 = 有记录的，待完成 = 总作业 - 已完成
                  completedHomework = completedPracticeIds.size;
                  pendingHomework = practiceIds.length - completedHomework;
                }
              }
            } catch (e) {
              console.warn('查询学习进度或作业统计失败:', e.message);
            }

            // 返回学生个人中心完整信息
            res.json({
              code: 200,
              message: 'success',
              data: {
                student_id: studentData.student_id,
                name: studentData.name,
                college: studentData.college || '',
                major: studentData.major || '',
                grade: studentData.grade || '',
                unitId: studentData.unitId,
                courseCount: courseCount || 0,
                finishedChapters: finishedChapters,
                studyHours: studyHours,
                pendingHomework: pendingHomework,
                completedHomework: completedHomework,
                totalPoints: totalPoints
              }
            });
          } catch (err) {
            console.error('获取学生个人中心详情失败:', err);
            res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
          }
      });
}
