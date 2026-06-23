(function (G) {
  window["components_VisNetWork_VisNetWork"]({
    "component": true,
    "usingComponents": {}
  }, {
    template: '#TEMPLATE_components_VisNetWork_VisNetWork',

    options: {
      multipleSlots: true
    },

    props: {
      dark: {
        type: Boolean,
        default: false
      },
      legendStyle:{
        type: String,
        default:'margin-left: 50%;transform: translateX(-50%);margin-top: -60px;'
      }
    },
    data() {
      return {
        id: 'id' + G.zIndex(),
        rect:{
          width: 300,
          height: 300
        },
        datas: [],
        sp_course_id:'',
        colors:[
            [0,'rgb(204, 204, 204)'],
            [60,'rgb(178, 255, 117)'],
            [80,'rgb(50, 163, 79)']
        ],
        scores:[],
        loading:true
      }
    },
    methods: {
      tree2data(tree) {
          let datas = []
          for(let i = 0; i < tree.length; i++){
            datas.push({
              id: tree[i].id,
              name: tree[i].name,
              score: tree[i].score
            })
            if(tree[i].children){
              datas = datas.concat(this.tree2data(tree[i].children))
            }
          }
          return datas
      },
      toNumeric(value) {
        if (value === null || value === undefined || value === '') {
          return null
        }
        const num = Number(value)
        return Number.isNaN(num) ? null : num
      },
      deriveScoreValue(record) {
        if (!record) return null
        const directScore = this.toNumeric(record.score)
        if (directScore !== null) {
          return Math.max(0, Math.min(100, directScore))
        }
        const grade = this.toNumeric(record.grade)
        const totalGrade = this.toNumeric(record.totalGrade)
        if (grade !== null && totalGrade && totalGrade > 0) {
          return Math.max(0, Math.min(100, Math.round((grade / totalGrade) * 100)))
        }
        if (grade !== null) {
          return Math.max(0, Math.min(100, Math.round(grade)))
        }
        return null
      },
      hasScoreData(record) {
        if (!record) return false
        const score = this.toNumeric(record.score)
        const totalGrade = this.toNumeric(record.totalGrade)
        const grade = this.toNumeric(record.grade)
        const hasGradeInfo = (totalGrade !== null && totalGrade > 0) || (grade !== null && grade > 0)
        if (hasGradeInfo) {
          return true
        }
        if (score === null) {
          return false
        }
        return !(score === 0 && !hasGradeInfo)
      },
      buildDatas(data){
        // 将scores数组转换为id到分值及状态的映射对象
        const scoreList = Array.isArray(this.scores) ? this.scores : []
        let scoresMap = {}
        for(let i = 0; i < scoreList.length; i++){
          const current = scoreList[i] || {}
          scoresMap[current.id] = {
            value: this.deriveScoreValue(current),
            hasData: this.hasScoreData(current)
          }
        }
        let nodes = [], edges = []
        data.forEach(item => {
          if(item.type <= 3) {
            let node = {
              id: item.id,
              label: item.name,
              size:80 - item.type * 10,
            }
            if(item.color){
              // 如果 item 已经有 color 属性，直接使用
              node.color = item.color;
            } else {
              // 判断是否有数据：检查scoresMap中是否存在这个id
              const scoreInfo = scoresMap[item.id]
              const hasData = scoreInfo ? scoreInfo.hasData : false
              const score = scoreInfo ? scoreInfo.value : null
              item.score = hasData && score !== null ? score : null
              
              // 如果没有数据（scoresMap中没有这个id），显示灰色
              if(!hasData || score === null || score === undefined){
                node.color = 'rgb(204, 204, 204)' // 灰色 - 没有数据
              }
              // 如果有数据但分数小于60，显示黄色
              else if(score < 60){
                node.color = 'rgb(255, 237, 73)' // 黄色 - 有数据但<60
              }
              // 如果有数据，分数 >= 60 且 < 80，显示浅绿色
              else if(score >= 60 && score < 80){
                node.color = 'rgb(178, 255, 117)' // 浅绿色 - 60-79
              }
              // 如果有数据，分数 >= 80，显示深绿色
              else if(score >= 80){
                node.color = 'rgb(50, 163, 79)' // 深绿色 - >=80
              }
            }
            edges.push({
              to: item.parent_id,
              from: item.id
            })
            nodes.push(node)
          }
        })
        return {
          nodes,
          edges
        }
      },
      show(datas) {
        datas = {
          nodes: new vis.DataSet(datas.nodes),
          edges: new vis.DataSet(datas.edges),
        }
        let container = document.getElementById(this.id)
        let options = {
          autoResize: true,
          height: '100%',
          width: '100%',
          locale: "cn",
          edges: {
            color: '#fff'
          },
          configure: {
            enabled: false,
            filter: "nodes,edges",
            container,
            showButton: true,
          },
          nodes: {
            shape: "dot",
            color: {
              border: "transparent",
              highlight: {
                border: "rgb(117, 218, 167)",
                background: "rgb(117, 218, 167)"
              },
              hover: {
                border: "#dff9fb",
                background: "#88dab1"
              }
            },
            font: {
              size: 20,
              color: this.dark ? '#fff' : '#333',
              align: "center"
            },
            borderWidth: 1,
            borderWidthSelected: 3,
            labelHighlightBold: false
          },
          edges: {
            width: 1,
            length: 100,// 原始的连线长度（后续会根据不同组间的设置覆盖）
            color: {
              color: "#848499",
              highlight: "rgb(117, 218, 167)",
              hover: "#88dab1",
              inherit: "from",
              opacity: 1.0,
            },
            font: {
              color: "#343434",
              size: 18, // px
              face: "arial",
              background: "none",
              strokeWidth: 2, // px
              strokeColor: "#ffffff",
              align: "horizontal",
              multi: false,
              vadjust: 0,
              bold: {
                color: "#343434",
                size: 14, // px
                face: "arial",
                vadjust: 0,
                mod: "bold",
              },
              ital: {
                color: "#343434",
                size: 14, // px
                face: "arial",
                vadjust: 0,
                mod: "italic",
              },
              boldital: {
                color: "#343434",
                size: 14, // px
                face: "arial",
                vadjust: 0,
                mod: "bold italic",
              },
              mono: {
                color: "#343434",
                size: 15, // px
                face: "courier new",
                vadjust: 2,
                mod: "",
              },
            },
            shadow: false,
            smooth: {
              //设置两个节点之前的连线的状态
              enabled: true, //默认是true，设置为false之后，两个节点之前的连线始终为直线，不会出现贝塞尔曲线
            },
            arrows: { to: true }, //箭头指向to
          },
          // 布局
          layout: {
            randomSeed: 1, //配置每次生成的节点位置都一样，参数为数字1、2等
            // hierarchical: {
            //   direction: "DU", //UD:上下 DU:下上 LR:左右 RL:右左
            //   sortMethod: "directed",
            // }, //层级结构显示}
          },
          //物理引擎-计算节点之前斥力，进行自动排列的属性
          physics: {
            enabled: true, //默认是true，设置为false后，节点将不会自动改变，拖动谁谁动。不影响其他的节点
            // enabled属性用于控制物理引擎是否启用。当设置为true时，物理引擎生效，节点之间会基于相关物理规则（如斥力等）自动排列；
            // 若设置为false，则节点失去自动排列的能力，只有手动拖动某个节点时，该节点才会移动，不会影响其他未被拖动的节点位置。
            // solver: "forceAtlas2Based", // 使用更合适的布局算法
            stabilization: { iterations: 200 }, // 增加迭代次数，使布局更加稳定
            barnesHut: {
              gravitationalConstant: -12000,
              // 引力常量，用于控制节点之间的引力大小，值为负数表示是吸引力的作用方向，具体数值大小影响吸引力的强度，
              // 该值与其他参数共同作用来决定节点在布局中的相对位置关系。
              centralGravity: 0.3,
              // 中心引力系数，决定了整体布局向中心聚集的趋势强度，取值范围通常在0到1之间，
              // 该值越大，节点越倾向于向整个布局的中心位置聚集。
              springLength: 120,
              // 弹性长度，可理解为节点之间通过类似弹簧连接时的原始长度，当节点间距离偏离这个长度时，会基于弹簧系数产生相应的作用力，
              // 用于调整节点之间的间距，使其在一定程度上保持相对合理的分布。
              springConstant: 0.04,
              // 弹簧系数，决定了节点之间类似弹簧连接时的弹性强度，即当节点间距偏离弹簧长度时，该系数决定了节点受到的拉力或推力大小，
              // 与弹簧长度配合影响节点的动态排列效果。
              damping: 0.09,
              // 阻尼系数，用于模拟物理世界中的摩擦力等阻尼效果，控制节点在运动过程中的减速情况，避免节点无限制地来回摆动或运动，
              // 使节点的运动能更自然、平稳地趋于稳定状态。
              avoidOverlap: 0,
              // 避免重叠系数（具体含义可能因库的实现有所差异），通常用于控制节点之间尽量不出现重叠的程度，
              // 值越大越倾向于严格避免节点重叠，这里设置为0可能表示不进行相关的强力避免重叠处理或采用默认的较弱处理方式。
            },
          },
          //用于所有用户与网络的交互。处理鼠标和触摸事件以及导航按钮和弹出窗口
          interaction: {
            hover: true,
            // 当鼠标悬停（hover）在节点或连线上时，触发相应的交互效果（比如改变样式等），这里设置为true表示启用该交互功能。
            dragNodes: true, //是否能拖动节点
            // 设置为true表示允许用户通过鼠标拖动节点来改变其在网络拓扑图中的位置，若为false则禁止拖动节点操作。
            dragView: true, //是否能拖动画布
            // 如果设置为true，用户可以通过鼠标拖动整个网络拓扑图的视图（画布）来进行平移查看不同区域，若为false则不能进行此操作。
            hover: true, //鼠标移过后加粗该节点和连接线
            // 再次出现的hover属性（这里可能存在代码重复或可优化的情况，但功能上同样是控制鼠标悬停交互效果），
            // 设置为true表示当鼠标悬停在节点或连线上时，相应的节点和连接线会以加粗等方式突出显示，便于用户识别和查看。
            multiselect: true, //按 ctrl 多选
            // 设置为true后，用户可以通过按住Ctrl键（在常见的操作系统交互习惯下）来实现多选节点或其他元素的操作，方便批量处理。
            selectable: true, //是否可以点击选择
            // 若为true，则用户可以通过鼠标点击来选中节点等元素，选中后可进行后续相关的操作（比如查看属性、删除等），若为false则禁止点击选择操作。
            selectConnectedEdges: true, //选择节点后是否显示连接线
            // 当用户选中某个节点时，设置为true会自动显示与该节点相连接的所有连接线，便于查看节点之间的关联关系，若为false则不显示相关连接线。
            hoverConnectedEdges: true, //鼠标滑动节点后是否显示连接线
            // 当鼠标悬停在某个节点上时，设置为true会显示与该节点相关的连接线，方便用户直观了解节点的连接情况，若为false则不进行此显示。
            hideEdgesOnDrag: true, //拖动视图时不会绘制边
            // 在拖动画布（视图）的过程中，设置为true表示暂时隐藏连接线，这样可以减少拖动过程中的视觉干扰，使视图拖动更流畅，
            // 拖动结束后连接线会恢复显示，若为false则拖动时连接线依然正常显示。
            zoomView: true, //是否能缩放画布
            // 设置为true表示允许用户通过鼠标滚轮等方式对整个网络拓扑图的视图进行缩放操作，方便查看不同比例下的布局情况，若为false则禁止缩放操作。
          }
        }
        this.network = new vis.Network(container, datas, options)
        this.network.moveTo({ scale: 0.3 })
        this.network.on("click", params => {
          // if (params.nodes.length > 0) {
          //   console.log("你点击了节点 ID:", params.nodes[0])
          // }
          this.$emit('click', params)
        })
      },
      getRect(){
        return document.getElementById(this.id).parentNode.getBoundingClientRect()
      },
      async init(data){
        for(let key in data) this[key] = data[key]
        let datas = this.datas
        if(this.sp_course_id){
          datas = await G.get('/api/model/sp_chapter', {
            sp_course_id: this.sp_course_id
          })
        }
        if(datas.length) {
          datas = this.buildDatas(datas)
          this.show(datas)
        }
        this.loading = false
      }
    },
    async mounted() {
      this.rect = this.getRect()
    }
  });
})(Y);
