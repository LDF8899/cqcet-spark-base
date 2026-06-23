(function (G) {
  window["components_ProjectTypeNav_ProjectTypeNav"]({
    "component": true,
    "usingComponents": {}
  }, {
    template: '#TEMPLATE_components_ProjectTypeNav_ProjectTypeNav',

    props: {
      currentType: {
        type: Number,
        default: 1
      }
    },

    data: function () {
      return {
        tabs: [
          { label: '项目', value: 2 },
          { label: '实验', value: 1 }
        ]
      };
    },

    methods: {
      handleClick: function (value) {
        if (value === this.currentType) return;
        this.$emit && this.$emit('change', value);
      }
    }
  });
})(Y);


