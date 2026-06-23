(function (G) {
  window["components_Form_Model_edit"]({
  "usingComponents": {
    "modal": "/components/Modal/Modal",
    "formitems": "/components/Form/Items/Items"
  }
},{
template:'#TEMPLATE_components_Form_Model_edit',

    props: {
      oid:{
        type:Number,
        default:G.zIndex()
      }
    },
    data(){
      return {
        oid: '',
        show:false,
        title: '',
        models: {},
        values: {},
        readOnly:false,
        submiting:false,
        submitText:'保存',
        submitStyle:'',
        backStyle:'',
        submitingText:'保存中...',
        tips:[],
        platform: G.platform
      }
    },
    methods: {
      open(query){
        if (!query) {
          return false
        }
        G.Storage.set(this.getData('oid'),query);
        var models = G.clone(query.models),value = G.clone(query.values);
        if (models.createTime) models.createTime = undefined
        if (models.updateTime) models.updateTime = undefined
        if(models.longitude && models.latitude){
          models.MAPPOINT = {
            label:'位置',
            attr:{},
            type:'mappoint'
          }
          models.longitude.type = ''
          models.latitude.type = ''
          if(value.longitude && value.latitude) value.MAPPOINT = [[value.longitude, value.latitude]]
          if(models.address){
            models.address.type = ''
            models.address.attr = models.address.attr || {}
            models.MAPPOINT.label = models.address.label
            models.MAPPOINT.attr.geocodeRegeo = models.address.attr.geocodeRegeo || true
            if(value.address) value.MAPPOINT[0].push(value.address)
          }
        }
        this.setData({ show:true,backStyle:query.backStyle, submitStyle:query.submitStyle, submitText:query.submitText || '保存', submitingText:query.submitingText || '保存中...',title: query.title || '编辑', readOnly: query.readOnly,tips:query.tips || [] });
        query.values = G.clone(query.values)
        setTimeout(()=>{
          this.selectComponent('#form' + this.getData('oid')).init(models, value, query.readOnly,query.tips || [])
        },300)
      },
      change(event){
        var query = G.Storage.get(this.getData('oid'));
        if(query.change) query.change(event)
      },
      close(){
        this.setData({ show:false })
      },
      submit: async function (type) {
        var _this = this;
        var query = G.Storage.get(this.getData('oid'));
        if(this.getData('submiting') || this.getData('readOnly')) return false;
        var data = this.selectComponent('#form' + this.getData('oid')).submit()
        if(data.MAPPOINT){
          let point = JSON.parse(data.MAPPOINT)[0]
          data.longitude = point[0]
          data.latitude = point[1]
          if(point[2]) data.address = point[2]
        }
        if (query.submit && data) {
          data = query.submit.call(this,data,query)
          if(data.then) data = await data
        }
        if (data && query.url) {
          data = G.merge(query.values,data);
          this.setData({ submiting: true });
          G.ajax(query.url, function (ret) {
            _this.setData({ submiting: false });
            if(ret.errorMsg) {
              G.alertx(ret.errorMsg);
              return false;
            }
            if(query.meth == 'POST') {
              //if(ret._id) data._id = ret._id;
              if(ret.id) data.id = ret.id;
            }
            query.refresh(function(){},data);
            G.Storage.remove('modeleditquery');
            _this.setData({ show:false })
          }, {
              data: data,
              meth: query.meth || 'POST'
            })
        }
      }
    }
  });
})(Y)
