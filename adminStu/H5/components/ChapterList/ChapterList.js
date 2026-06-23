(function (G) {
  window["components_ChapterList_ChapterList"]({
    "component": true,
    "usingComponents": {}
  }, {
    template: '#TEMPLATE_components_ChapterList_ChapterList',

    props: {
      chapters: {
        type: Array,
        default: function() {
          return [];
        }
      }
    },

    data: function() {
      return {
        showChapterList: true
      };
    },

    methods: {
      toggleChapter(chapterIndex) {
        const chapter = this.chapters[chapterIndex];
        chapter.expanded = !chapter.expanded;
        this.$emit('chapter-toggle', chapterIndex, chapter);
      },
      selectLesson(chapterIndex, lessonIndex) {
        try {
          const chapter = this.chapters[chapterIndex] || {};
          const lesson = (chapter.lessons || [])[lessonIndex] || {};
          const id = lesson.id;
          if (!id) return;
          this.$emit('select', { id: id, level: 3, parentId: chapter.id });
        } catch (e) {}
      },
      toggleAll() {
        if (this.showChapterList) {
          this.showChapterList = false;
        } else {
          this.showChapterList = true;
          this.chapters.forEach(c => { c.expanded = false; });
        }
        this.$emit('toggle-all', this.showChapterList);
      },
      statusIconClass(status) {
        if (status === 'done') return 'status-icon-done';
        if (status === 'todo') return 'status-icon-todo';
        return 'status-icon-todo';
      },
      getProgressClass(progress) {
        if (progress >= 100) return 'progress-complete';
        if (progress >= 50) return 'progress-medium';
        return 'progress-low';
      }
    }
  });
})(Y);

