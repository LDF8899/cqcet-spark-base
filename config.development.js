module.exports = {
  port: 3001,
  router: {
    default: './admin/H5',
    teacher:{html:'./adminTeacher/H5'},
    stu:{html:'./adminStu/H5'},
    //www:{html:'./www'},
    logs:{html:'./logs'},
    releases:{html:'./releases'}
  },
  templates:[//框架小程序配置
    {
      path:'./admin/H5/js/config.template.js',
      // APIURL:'http://39.98.55.206:81',
      APIURL:'http://localhost:3001',
      // PYTHONURL: 'http://39.98.55.206:81/pycqcet',
      PYTHONURL:'http://localhost:8000',
      env:'dev'
    },
    {
      path:'./adminStu/H5/js/config.template.js',
      // APIURL:'http://39.98.55.206:81',
      APIURL:'http://localhost:3001',
      // PYTHONURL: 'http://39.98.55.206:81/pycqcet',
      PYTHONURL:'http://localhost:8000',
      env:'dev'
    },
    {
      path:'./adminTeacher/H5/js/config.template.js',
      // APIURL:'http://39.98.55.206:81',
      APIURL:'http://localhost:3001',
      // PYTHONURL: 'http://39.98.55.206:81/pycqcet',
      PYTHONURL:'http://localhost:8000',
      env:'dev'
    }
  ],
  sql: {
    host: '123.56.3.98',
    port:3306,
    user:'root',
    password: 'sdfgsdf_876',
    database: 'cqcetSpark'
  },
  // sql: {
  //   host: '127.0.0.1',
  //   port:3306,
  //   user:'root',
  //   password: '123456',
  //   database: 'cqcetspark'
  // },

  hosting:'http://39.98.55.206:3001',
  // hosting:'http://127.0.0.1:3001',
  authRouter:'/v1',
  PYTHONURL:'http://localhost:8000',
  unitId:'cqcetSpark'
}
