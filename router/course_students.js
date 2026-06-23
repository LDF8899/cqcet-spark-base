//学生课程相关
const excelServer = require('../server/excel')
module.exports = function (app, models, $, db, nm) {
    let excel = excelServer(app, models, $, db, nm)

    //获取课程学生列表
    async function courseStudents(query){
        let args = {
            projection:{
                id:1,
                sp_student_id:1
            },
            join:{
                sp_student_id:{
                    name:'sp_students',
                    key:'student_id',
                    query:{
                        // name:{ $regex:req.query.name }
                    },
                    projection:{
                        name:1,
                        college:1,
                        grade:1,
                        major:1
                    }
                }
            }
        }
        if(query.name) args.join.sp_student_id.query.name = $.string(query.name).parse('')
        
        
        let ret = await models.course_students.listSync({
            sp_course_id:query.sp_course_id,
            pageNum:query.pageNum,
            pageSize:query.pageSize
        },args)
        return ret
    }
    //课程学生列表
    app.get('/v1/course_students/list',async function(req,res){
        res.send(await courseStudents(req.query))
    })

    //导出课程excel
    app.get('/toExcel/course_students',async(req,res,next) => {
        req.columns = {//models
            sp_student_id:{
              label:'学号'
            },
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
            college: {
                type: "input",
                data_type: "VARCHAR(255)",
                attr: { type: "text" },
                label: "所属学院",
                rule: {
                    MaxLength: 255,
                    MinLength: 1,
                    NotNull: true,
                }
            },
            grade: {
                type: "input",
                data_type: "VARCHAR(255)",
                attr: { type: "text" },
                label: "年级",
                rule: {
                    MaxLength: 255,
                    MinLength: 1,
                    NotNull: true,
                }
            },
            major: {
                type: "input",
                data_type: "VARCHAR(255)",
                attr: { type: "text" },
                label: "专业",
                rule: {
                    MaxLength: 255,
                    MinLength: 1,
                    NotNull: true,
                }
            }
        }
        req.rows = await courseStudents(req.query)
        req.filename = '学生列表'
        next()
    },excel.toExcelRouter)
        
}