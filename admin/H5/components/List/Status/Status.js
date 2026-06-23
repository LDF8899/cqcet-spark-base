(function (G) {
  window["components_List_Status_Status"]({
  "component": true,
  "usingComponents": {}
},{
template:'#TEMPLATE_components_List_Status_Status',

    props: {
      status: {
        type: Object
      },
      loadingText: {
        type: String,
        default: '加载中...'
      },
      beforeLoadText: {
        type: String,
        default: '数据准备中...'
      },
      noDataText: {
        type: String,
        default: '还没有内容哦~'
      },
      allLoadedText: {
        type: String,
        default: '已全部加载'
      },
      loadMoreText: {
        type: String,
        default: '点击加载更多'
      },
      loadErrText: {
        type: String,
        default: '~~'
      },
      count: {
        type: Number,
        default: -1
      },
      dataset: {
        type: Object
      }
    },
    methods: {
      _load: function () {
        this.triggerEvent('load',{currentTarget:{dataset:this.getData('dataset')}});
      }
    }
  })
})(Y)
