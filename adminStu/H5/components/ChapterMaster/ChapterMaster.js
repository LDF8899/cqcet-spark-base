(function (G) {
  window["components_ChapterMaster_ChapterMaster"]({
    "component": true,
    "usingComponents": {
      "drawer": "/components/Drawer/Drawer",
    }
  }, {
    template: '#TEMPLATE_components_ChapterMaster_ChapterMaster',

    props: {
      title: {
        type: String,
        default: ''
      },
      activenum: {
        type: Number,
        default: 0
      },
      totalChapterProgress: {
        type: String,
        default: '10'
      }
    },
    data: function () {
      return {
        dynamicTitle: this.title,
        isCollapse: true,
        currentChapter: 0,
        pages: [
          {
            page: '/pages/chapter/list/index',
            text: '章节列表',
            active: false
          },
          // {
          //   page: '/pages/chapter/LearnPath/index',
          //   text: '学习路径',
          //   active: false
          // },
        ]
      }
    },
    created() {
      this.updateActivePage();
    },
    watch: {
      activenum: {
        immediate: true,
        handler(newVal) {
          console.log('activenum changed:', newVal);
          this.updateActivePage();
        }
      }
    },
    mounted() {
      this.dynamicTitle = JSON.parse(sessionStorage.getItem('course')).csname;
    },
    methods: {
      updateActivePage() {
        this.pages.forEach((page, index) => {
          page.active = index === this.activenum;
        });
      },
      handleOpen(key, keyPath) {
        console.log(key, keyPath);
      },
      handleClose(key, keyPath) {
        console.log(key, keyPath);
      },
      toPage(activenum) {
        console.log('activenum',activenum);
        
        if (this.pages[activenum].text === '退出登录') {
          // 使用Element UI的确认弹窗
          this.$confirm('确定要退出登录吗？', '提示', {
            confirmButtonText: '确定',
            cancelButtonText: '取消',
            type: 'warning'
          }).then(() => {
            let ajaxHeader = G.Storage.get('ajaxHeader') || [];
            console.log(ajaxHeader);
            ajaxHeader = ajaxHeader.filter(header => header.key !== "token");
            G.Storage.set('ajaxHeader', ajaxHeader);
            console.log(ajaxHeader);
            sessionStorage.clear();
            console.log('退出登录');
            G.$go(this.pages[activenum].page);
          }).catch(() => {
            // 用户点击取消，不执行任何操作
          });
        }else{
          G.$go(this.pages[activenum].page)
        }
      },
    }
  })
})(Y)
