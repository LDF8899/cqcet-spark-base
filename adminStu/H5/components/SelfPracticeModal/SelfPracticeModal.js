(function (G) {
  window["components_SelfPracticeModal_SelfPracticeModal"]({
    "component": true,
    "usingComponents": {}
  }, {
    template: '#TEMPLATE_components_SelfPracticeModal_SelfPracticeModal',
    props: {
      visible: { type: Boolean, default: false },
      loading: { type: Boolean, default: false },
      list: {
        type: Array,
        default: function () {
          return [];
        }
      },
      total: { type: Number, default: 0 },
      pageSize: { type: Number, default: 5 },
      currentPage: { type: Number, default: 1 },
      sortField: { type: String, default: 'createTime' },
      sortOrder: { type: String, default: 'desc' },
      difficulty: { type: String, default: '' },
      summary: {
        type: Object,
        default: function () {
          return { total: 0, completed: 0, pending: 0 };
        }
      },
      pageSizeOptions: {
        type: Array,
        default: function () {
          return [5, 10, 20];
        }
      }
    },
    data: function () {
      return {
        localDifficulty: this.difficulty || '',
        localPageSize: this.pageSize
      };
    },
    watch: {
      difficulty(newVal) {
        this.localDifficulty = newVal || '';
      },
      pageSize(newVal) {
        if (newVal && this.localPageSize !== newVal) {
          this.localPageSize = newVal;
        }
      }
    },
    computed: {
      totalPages() {
        if (!this.total || !this.pageSize) return 1;
        return Math.max(1, Math.ceil(this.total / this.pageSize));
      }
    },
    methods: {
      handleClose() {
        this.$emit('close');
      },
      onDifficultyChange(value) {
        this.$emit('difficulty-change', value);
      },
      onPageSizeChange(value) {
        const size = Number(value) || this.pageSize;
        this.$emit('page-size-change', size);
      },
      toggleSort(field) {
        let order = 'asc';
        if (this.sortField === field) {
          order = this.sortOrder === 'asc' ? 'desc' : 'asc';
        }
        this.$emit('sort-change', { field, order });
      },
      changePage(page) {
        if (page === this.currentPage || page < 1 || page > this.totalPages) return;
        this.$emit('page-change', page);
      },
      handleStart(item) {
        this.$emit('start-practice', item);
      },
      handleView(item) {
        this.$emit('view-practice', item);
      },
      formatDifficulty(value) {
        const map = {
          easy: '简单',
          medium: '中等',
          hard: '困难'
        };
        return map[String(value || '').toLowerCase()] || '未知';
      },
      formatStage(level) {
        if (!level) return '-';
        return `阶段 ${level}`;
      },
      formatDate(value) {
        if (!value) return '--';
        try {
          return G.date(Number(value)).Format('yyyy-MM-dd hh:mm');
        } catch (error) {
          return '--';
        }
      },
      formatScore(value) {
        if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
          return '-';
        }
        return Number(value);
      },
      getStatusText(item) {
        if (item.completed) return '已完成';
        if (Number(item.status) === 2) return '已截止';
        if (Number(item.status) === 0) return '生成中';
        return '未完成';
      },
      getStatusClass(item) {
        if (item.completed) return 'success';
        if (Number(item.status) === 2) return 'closed';
        return 'pending';
      }
    }
  });
})(Y);

