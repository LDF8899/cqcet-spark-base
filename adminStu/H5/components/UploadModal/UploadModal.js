(function (G) {
  window["components_UploadModal_UploadModal"]({
    "component": true,
    "usingComponents": {}
  }, {
    template: '#TEMPLATE_components_UploadModal_UploadModal',

    props: {
      visible: {
        type: Boolean,
        default: false
      },
      title: {
        type: String,
        default: '上传文件'
      },
      showContent: {
        type: Boolean,
        default: true
      },
      contentPlaceholder: {
        type: String,
        default: '请输入说明'
      },
      fileTip: {
        type: String,
        default: ''
      },
      fileLimit: {
        type: Number,
        default: 5
      },
      acceptTypes: {
        type: String,
        default: ''
      },
      maxSize: {
        type: Number,
        default: null
      },
      strictExtension: {
        type: [String, Array],
        default: ''
      },
      autoOverwrite: {
        type: Boolean,
        default: false
      }
    },

    data: function () {
      return {
        formData: {
          content: '',
          files: []
        },
        fileList: [],
        pendingFiles: [],
        pendingFileList: [],
        uploading: false,
        submitting: false,
        isDragging: false,
        uploadError: '',
        uploadedSize: 0 // 已上传文件总大小（字节）
      }
    },

    computed: {
      showCodeWarning: function () {
        // 检查是否为压缩包类型，因为通常代码项目会打包成压缩包
        var acceptTypes = this.acceptTypes || '';
        var fileTip = this.fileTip || '';

        // 只要是压缩包就显示提示，因为依赖文件通常会让包很大
        var isArchiveFile = acceptTypes.includes('.zip') || acceptTypes.includes('.rar') ||
          fileTip.includes('压缩包');

        return isArchiveFile;
      },
      displayFileList: function () {
        var uploaded = (this.fileList || []).map(function (file, index) {
          var cloned = G.clone(file) || {};
          cloned.__uploadedIndex = index;
          cloned.__isPending = false;
          return cloned;
        });
        var pending = (this.pendingFileList || []).map(function (file, index) {
          var cloned = G.clone(file) || {};
          cloned.__pendingIndex = index;
          cloned.__isPending = true;
          return cloned;
        });
        return uploaded.concat(pending);
      }
    },

    watch: {
      visible: function (newVal) {
        if (newVal && this.query) {
          // 重新初始化数据
          if (this.query.values) {
            this.formData.content = this.query.values.content || '';
            if (this.query.values.files) {
              var files = typeof this.query.values.files === 'string'
                ? G.string(this.query.values.files).parse([])
                : this.query.values.files;
              this.fileList = files || [];
            }
          }
        } else if (!newVal) {
          // 关闭时重置
          this.initData();
        }
      }
    },

    methods: {
      // 把字节数格式化为可读字符串（例如 1024 -> "1.00 KB", 1048576 -> "1.00 MB"）
      formatBytes: function (bytes) {
        if (!bytes || bytes <= 0) return '0 B';
        var k = 1024;
        var sizes = ['B', 'KB', 'MB', 'GB'];
        var i = Math.floor(Math.log(bytes) / Math.log(k));
        var value = bytes / Math.pow(k, i);
        return (i === 0 ? Math.round(value) : value.toFixed(2)) + ' ' + sizes[i];
      },
      initData: function () {
        // 重置表单数据
        this.formData = {
          content: '',
          files: []
        };
        this.fileList = [];
        this.pendingFiles = [];
        this.pendingFileList = [];
        this.uploading = false;
        this.submitting = false;
        this.isDragging = false;
        this.uploadError = '';
      },

      open: function (query) {
        if (!query) return false;

        // 保存查询参数
        this.query = query;

        // 初始化数据
        this.initData();

        // 设置初始值
        if (query.values) {
          this.formData.content = query.values.content || '';
          if (query.values.files) {
            var files = typeof query.values.files === 'string'
              ? G.string(query.values.files).parse([])
              : query.values.files;
            this.fileList = files || [];
          }
        }

        // 触发事件通知父组件显示弹窗
        this.triggerEvent('open');
      },

      close: function () {
        // 触发事件通知父组件
        this.triggerEvent('close');
      },

      handleOverlayClick: function () {
        if (!this.submitting) {
          this.close();
        }
      },

      handleCancel: function () {
        // 点击取消时，不进行任何数据同步，保持原始状态
        // UploadModal中的修改只有在点击确定后才会生效
        this.close();
      },

      triggerUpload: function () {
        if (this.uploading || this.submitting) return;
        var limit = this.resolveUploadLimit();
        if (!limit) return;
        var _this = this;
        this.pickFiles(limit).then(function (files) {
          if (!files || !files.length) return;
          _this.addPendingFiles(files);
        });
      },

      handleFileUpload: function (limit) {
        var resolved = this.resolveUploadLimit(limit);
        if (!resolved) return;
        var _this = this;
        this.pickFiles(resolved).then(function (files) {
          if (!files || !files.length) return;
          _this.addPendingFiles(files);
        });
      },

      handleFileChange: function (e) {
        // 兼容外部直接传入文件数组/输入框 change 事件
        var files = e.target.files || e.detail.files || [];
        if (!files.length) return;
        this.addPendingFiles(Array.from(files));
      },

      pickFiles: function (limit) {
        var _this = this;
        return new Promise(function (resolve) {
          try {
            var input = document.createElement('input');
            input.type = 'file';
            if (limit > 1) input.multiple = true;
            if (_this.acceptTypes) input.accept = _this.acceptTypes;
            input.style.display = 'none';
            document.body.appendChild(input);
            input.addEventListener('change', function (event) {
              try {
                var selected = Array.from((event && event.target && event.target.files) || []);
                resolve(selected.slice(0, limit || selected.length));
              } catch (err) {
                resolve([]);
              } finally {
                try { document.body.removeChild(input); } catch (e) { }
              }
            }, { once: true });
            input.click();
          } catch (error) {
            resolve([]);
          }
        });
      },

      setPendingFiles: function (fileList) {
        this.processDroppedFiles(fileList);
      },

      addPendingFiles: function (files) {
        if (!files || !files.length) return;
        var list = Array.from(files);
        var limit = this.resolveUploadLimit(list.length);
        if (!limit) return;
        var selected = list.slice(0, limit);
        var invalidMsg = '';
        for (var i = 0; i < selected.length; i++) {
          var f = selected[i];
          var err = this.validateFileObject(f);
          if (err) {
            var displayName = (f && (f.name || f.filename || f.originalname)) || ('文件' + (i + 1));
            invalidMsg = (invalidMsg ? (invalidMsg + '; ') : '') + displayName + ': ' + err;
          }
        }
        if (invalidMsg) {
          this.setData({ uploadError: invalidMsg });
          return;
        }
        this.prepareForUpload();
        this.setData({ uploadError: '' });
        for (var j = 0; j < selected.length; j++) {
          var file = selected[j];
          this.pendingFiles.push(file);
          this.pendingFileList.push({
            originalname: file.name || file.filename || file.originalname || '未命名文件',
            size: file.size || 0,
            type: file.type || '',
            pending: true
          });
        }
      },

      resolveUploadLimit: function (requestedCount) {
        if (this.autoOverwrite && this.fileLimit === 1) {
          return requestedCount ? 1 : 1;
        }
        var currentCount = this.fileList.length + this.pendingFiles.length;
        var remaining = this.fileLimit - currentCount;
        if (remaining > 0) {
          return requestedCount ? Math.min(remaining, requestedCount) : remaining;
        }
        // 已达上限，设置错误提示以在界面显示
        try {
          this.setData && this.setData({ uploadError: '已达到上传数量限制' });
        } catch (e) { }
        return 0;
      },

      prepareForUpload: function () {
        if (this.autoOverwrite && this.fileLimit === 1) {
          this.fileList = [];
          this.pendingFiles = [];
          this.pendingFileList = [];
          if (this.query && this.query.values) {
            this.query.values.files = [];
          }
        }
      },

      getNormalizedExtensions: function () {
        // 优先使用 strictExtension
        if (this.strictExtension && (Array.isArray(this.strictExtension) ? this.strictExtension.length > 0 : this.strictExtension !== '')) {
          var extensions = Array.isArray(this.strictExtension) ? this.strictExtension : [this.strictExtension];
          return extensions
            .filter(Boolean)
            .map(function (ext) {
              return String(ext).replace(/^\./, '').toLowerCase();
            });
        }

        // 如果 strictExtension 为空，尝试从 acceptTypes 提取扩展名作为兜底
        if (this.acceptTypes) {
          var acceptStr = String(this.acceptTypes);
          var extMatches = acceptStr.match(/\.\w+/g) || [];
          return extMatches
            .map(function (ext) {
              return ext.replace(/^\./, '').toLowerCase();
            })
            .filter(function (ext, index, arr) {
              return arr.indexOf(ext) === index; // 去重
            });
        }

        return [];
      },

      validateFileObject: function (fileObject) {
        // 支持多种 fileObject 形态：File、{ blob }、第三方上传库对象等
        var fileName = (fileObject && (fileObject.name || fileObject.filename || fileObject.originalname || (fileObject.file && fileObject.file.name))) || '';
        var fileType = (fileObject && (fileObject.type || fileObject.mime || (fileObject.blob && fileObject.blob.type) || (fileObject.file && fileObject.file.type))) || '';
        var size = fileObject && (fileObject.size || (fileObject.blob && fileObject.blob.size) || (fileObject.file && fileObject.file.size)) || 0;

        // 检查尺寸
        var maxSize = this.maxSize;
        if (maxSize && size > maxSize) {
          var msg = '文件大小超过限制，最大允许 ' + this.formatBytes(maxSize) + '，当前文件 ' + this.formatBytes(size) + '。';
          return msg;
        }

        // 规范化后缀列表
        var extensions = this.getNormalizedExtensions(); // ['jpg','zip', ...]
        // acceptTypes 优先级更高（如果提供）
        var acceptStr = (this.acceptTypes || '').toString();
        var acceptList = acceptStr ? acceptStr.split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean) : [];

        // 校验：当提供 acceptList 时，优先匹配 MIME 或扩展；否则尝试扩展名匹配
        var matched = false;

        if (acceptList.length) {
          // 优先用 MIME 类型匹配（支持 image/* 等通配符）
          if (fileType) {
            var lowerType = fileType.toLowerCase();
            matched = acceptList.some(function (a) {
              if (a.indexOf('/') > -1) {
                // 支持 image/* 或精确 mime
                if (a.endsWith('/*')) {
                  return lowerType.split('/')[0] === a.split('/')[0];
                }
                return lowerType.indexOf(a) !== -1 || lowerType === a;
              }
              // accept 里也可能是扩展名 like .zip 或 .zip
              var ext = a.replace(/^\./, '');
              return fileName.toLowerCase().endsWith('.' + ext) || fileName.toLowerCase().endsWith(ext);
            });
          }

          // 如果 MIME 不可用，再尝试根据扩展名匹配 acceptList
          if (!matched && fileName) {
            var lowName = fileName.toLowerCase();
            matched = acceptList.some(function (a) {
              var ext = a.replace(/^\./, '');
              return lowName.endsWith('.' + ext) || lowName.endsWith(ext);
            });
          }
        }

        // 如果仍未匹配，尝试 strictExtension 后缀列表
        if (!matched && extensions.length && fileName) {
          var lowerName = fileName.toLowerCase();
          matched = extensions.some(function (ext) {
            return lowerName.endsWith('.' + ext);
          });
        }

        // 若没有任何限制，默认允许
        if (!matched && acceptList.length === 0 && extensions.length === 0) {
          return '';
        }

        if (!matched) {
          // 记录调试信息，方便排查（开发可查看控制台）
          try {
            console.warn('[UploadModal] 文件未通过校验', { fileName: fileName, fileType: fileType, acceptList: acceptList, extensions: extensions });
          } catch (e) { }

          // 收集所有允许的扩展名，去重后显示
          var allowedExtensions = [];

          // 从extensions数组添加扩展名
          if (extensions.length) {
            extensions.forEach(function (ext) {
              if (allowedExtensions.indexOf(ext) === -1) {
                allowedExtensions.push(ext);
              }
            });
          }

          // 从acceptList中提取扩展名（包括以点开头的和从MIME类型推导的）
          if (acceptList.length) {
            acceptList.forEach(function (accept) {
              var ext = '';
              if (accept.indexOf('.') === 0) {
                // 直接是以点开头的扩展名
                ext = accept.substring(1);
              } else if (accept.indexOf('/') > -1) {
                // MIME类型，提取常见的扩展名映射
                if (accept === 'image/jpeg' || accept === 'image/jpg') {
                  ext = 'jpg';
                } else if (accept === 'image/png') {
                  ext = 'png';
                } else if (accept === 'image/gif') {
                  ext = 'gif';
                } else if (accept === 'video/mp4') {
                  ext = 'mp4';
                } else if (accept === 'video/avi') {
                  ext = 'avi';
                } else if (accept === 'application/zip' || accept === 'application/x-zip-compressed') {
                  ext = 'zip';
                } else if (accept === 'application/x-rar-compressed') {
                  ext = 'rar';
                } else if (accept === 'application/pdf') {
                  ext = 'pdf';
                } else if (accept === 'text/plain') {
                  ext = 'txt';
                }
              }

              if (ext && allowedExtensions.indexOf(ext) === -1) {
                allowedExtensions.push(ext);
              }
            });
          }

          // 格式化为用户友好的显示
          var allowedFormats = allowedExtensions.map(function (ext) {
            return '.' + ext;
          });

          var allowText = allowedFormats.length ? allowedFormats.join(' / ') : '指定格式';
          return '文件格式不支持，请上传 ' + allowText + '。';
        }

        return '';
      },

      formatUploadedFile: function (file) {
        var APIURL = G.Storage.get('APIURL');
        if (!file.originalname && file.url) {
          var segments = file.url.split('/');
          file.originalname = segments[segments.length - 1].replace(/\?.+$/, '');
        }
        if (typeof file.url == 'string' && file.url.charAt(0) === '/') {
          file.url = APIURL + file.url;
        }
        return file;
      },

      buildUploadConfig: function (limit) {
        var _this = this;
        var APIURL = G.Storage.get('APIURL');
        var uploadConfig = {
          id: 'file',
          url: APIURL + '/upload',
          urlFormat: function (ret) {
            ret.url = APIURL + '/file/' + ret.id;
            return ret;
          },
          ajax: {
            loading: {
              open: function () {
                _this.setData({ uploading: true });
              },
              close: function () {
                _this.setData({ uploading: false });
              }
            }
          },
          // 关闭上传库基于 MIME 的前置拦截，统一走 validateFileObject 的扩展名/类型校验。
          // 原因：doc/docx 在不同浏览器或系统下 MIME 可能不稳定，易被误判为“文件类型不符”。
          accept: '*',
          limit: typeof limit === 'number' && limit > 0 ? limit : Math.max(this.fileLimit - this.fileList.length - this.pendingFiles.length, 1),
          beforeAction: function (continueFn, fileObject) {
            // 调试日志：记录.txt fileObject 的关键信息，便于排查客户端上传时的对象结构
            try {
              var dbgName = (fileObject && (fileObject.name || fileObject.filename || fileObject.originalname || (fileObject.file && fileObject.file.name))) || '';
              var dbgType = (fileObject && (fileObject.type || fileObject.mime || (fileObject.blob && fileObject.blob.type) || (fileObject.file && fileObject.file.type))) || '';
              var dbgSize = fileObject && (fileObject.size || (fileObject.blob && fileObject.blob.size) || (fileObject.file && fileObject.file.size)) || 0;
              // console.log('[UploadModal.beforeAction] file:', { name: dbgName, type: dbgType, size: dbgSize });
            } catch (e) {
              // console.log('[UploadModal.beforeAction] 无法读取 fileObject 信息', e);
            }

            var errorMsg = _this.validateFileObject(fileObject);
            if (errorMsg) {
              // 写入错误信息，阻止本次上传，只在弹窗内显示错误提示
              fileObject.errorMsg = errorMsg;
              _this.setData({ uploadError: errorMsg, uploading: false });
              return;
            }

            // 额外：按类型累计大小校验（调用后端接口，project_score 级别限制）
            try {
              // 仅在 query.values 中存在 project_score_id 时启用类型累计校验
              var projValues = _this.query && _this.query.values ? _this.query.values : null;
              if (projValues && projValues.projectId && projValues.project_score_id) {
                var projectId = projValues.projectId;
                var sp_students_id = projValues.sp_students_id || null;
                var project_score_id = projValues.project_score_id;
                // 获取当前文件大小（兼容多种对象）
                var size = fileObject && (fileObject.size || (fileObject.blob && fileObject.blob.size) || (fileObject.file && fileObject.file.size)) || 0;

                // 调用后端接口获取已上传总大小（按 project_score_id 聚合）
                G.get('/api/project/uploads/total-size', { projectId: projectId, sp_students_id: sp_students_id, project_score_id: project_score_id })
                  .then(function (resp) {
                    try {
                      var used = (resp && resp.data && resp.data.totalBytes) ? Number(resp.data.totalBytes) : 0;
                      // 检查当前文件大小是否超过剩余空间
                      var maxSize = _this.maxSize || 50 * 1024 * 1024; // 兜底为50MB
                      if ((used + Number(size || 0)) > maxSize) {
                        var remain = maxSize - used;
                        var msg = '该项上传已达到或超过允许的最大总量（' + _this.formatBytes(maxSize) + '），剩余可上传 ' + _this.formatBytes(remain > 0 ? remain : 0) + '。';
                        _this.setData({ uploadError: msg, uploading: false });
                        // 不调用 continueFn，阻止上传
                        return;
                      }
                      // 清除之前的错误提示并继续
                      _this.setData({ uploadError: '' });
                      continueFn();
                    } catch (e) {
                      // 若处理响应异常，允许上传以避免阻塞正常流程（但记录警告）
                      console.warn('[UploadModal.beforeAction] total-size 处理异常', e);
                      _this.setData({ uploadError: '' });
                      continueFn();
                    }
                  }).catch(function (err) {
                    // 若接口调用失败，允许上传但记录警告
                    console.warn('[UploadModal.beforeAction] 获取已上传总大小失败，允许继续上传', err);
                    _this.setData({ uploadError: '' });
                    continueFn();
                  });
                return; // 等待异步检查完成后再调用 continueFn 或阻止
              }
            } catch (e) {
              // 出错则降级为允许上传
              console.warn('[UploadModal.beforeAction] 类型累计校验异常，允许上传', e);
            }

            // 清除之前的错误提示
            _this.setData({ uploadError: '' });
            continueFn();
          },
          callback: function (ret, errs) {
            _this.setData({ uploading: false });

            if (errs) {
              _this.setData({ uploadError: errs });
              return;
            }

            for (var i = 0; i < ret.length; i++) {
              var formattedFile = _this.formatUploadedFile(ret[i]);
              _this.fileList.push(formattedFile);
              // 累加已上传文件大小
              var fileSize = formattedFile.size || formattedFile.file_size || 0;
              _this.uploadedSize += Number(fileSize) || 0;
            }
          }
        };

        // 合并自定义配置
        if (this.query && this.query.attr) {
          G.merge(uploadConfig, this.query.attr);
        }

        // 合并 models 中的 files 配置
        if (this.query && this.query.models && this.query.models.files && this.query.models.files.attr) {
          G.merge(uploadConfig, this.query.models.files.attr);
        }

        return uploadConfig;
      },

      startUpload: function (files, limit) {
        var _this = this;
        return new Promise(function (resolve, reject) {
          if (!files || !files.length) {
            resolve([]);
            return;
          }
          var uploadConfig = _this.buildUploadConfig(limit || files.length);
          uploadConfig.callback = function (ret, errs) {
            _this.setData({ uploading: false });
            if (errs) {
              reject(typeof errs === 'string' ? errs : '上传失败，请重试');
              return;
            }
            var list = Array.isArray(ret) ? ret : (ret ? [ret] : []);
            var uploadedFiles = [];
            for (var i = 0; i < list.length; i++) {
              uploadedFiles.push(_this.formatUploadedFile(list[i]));
            }
            resolve(uploadedFiles);
          };
          var uploader = new G.Upload(uploadConfig);
          try {
            uploader.uploads(files, 'file');
          } catch (error) {
            reject('上传失败，请重试');
          }
        });
      },
      uploadPendingFiles: function () {
        var _this = this;
        if (!this.pendingFiles.length) return Promise.resolve([]);
        var pendingFiles = this.pendingFiles.slice();
        return this.startUpload(pendingFiles, pendingFiles.length).then(function (uploadedFiles) {
          for (var i = 0; i < uploadedFiles.length; i++) {
            var uploaded = uploadedFiles[i];
            _this.fileList.push(uploaded);
            var fileSize = uploaded.size || uploaded.file_size || 0;
            _this.uploadedSize += Number(fileSize) || 0;
          }
          _this.pendingFiles = [];
          _this.pendingFileList = [];
          return uploadedFiles;
        });
      },

      processDroppedFiles: function (fileList) {
        if (!fileList || !fileList.length) {
          this.isDragging = false;
          return;
        }
        this.addPendingFiles(Array.from(fileList));
        this.isDragging = false;
      },

      handleDrop: function (event) {
        this.isDragging = false;
        var files = event && event.dataTransfer && event.dataTransfer.files;
        this.processDroppedFiles(files);
      },

      handleDragOver: function () {
        this.isDragging = true;
      },

      handleDragLeave: function () {
        this.isDragging = false;
      },

      removeFile: function (file, index) {
        var _this = this;
        var removePending = !!(file && file.__isPending);
        var pendingIndex = removePending ? file.__pendingIndex : -1;
        var uploadedIndex = removePending ? -1 : (file && typeof file.__uploadedIndex === 'number' ? file.__uploadedIndex : index);
        var fileToRemove = removePending ? this.pendingFileList[pendingIndex] : this.fileList[uploadedIndex];

        // 弹出确认框
        if (this.$confirm) {
          this.$confirm('确定删除该文件吗？', '提示', {
            confirmButtonText: '确定',
            cancelButtonText: '取消',
            type: 'warning'
          }).then(function () {
            // 用户确认删除
            if (fileToRemove) {
              var fileSize = fileToRemove.size || fileToRemove.file_size || 0;
              if (!removePending) {
                _this.uploadedSize -= Number(fileSize) || 0;
              }
            }
            if (removePending) {
              if (pendingIndex > -1) {
                _this.pendingFiles.splice(pendingIndex, 1);
                _this.pendingFileList.splice(pendingIndex, 1);
              }
            } else if (uploadedIndex > -1) {
              _this.fileList.splice(uploadedIndex, 1);
            }
            // 注意：不在这里同步到query.values.files，只在UI上删除
          }).catch(function () {
            // 用户取消删除，不做任何操作
          });
        } else {
          // 如果没有$confirm方法，直接删除（兼容性处理）
          if (fileToRemove) {
            var fileSize = fileToRemove.size || fileToRemove.file_size || 0;
            if (!removePending) {
              this.uploadedSize -= Number(fileSize) || 0;
            }
          }
          if (removePending) {
            if (pendingIndex > -1) {
              this.pendingFiles.splice(pendingIndex, 1);
              this.pendingFileList.splice(pendingIndex, 1);
            }
          } else if (uploadedIndex > -1) {
            this.fileList.splice(uploadedIndex, 1);
          }
        }
      },

      // 获取可接受的文件类型文本
      getAcceptTypesText: function () {
        if (!this.acceptTypes) return '任意类型';

        var extensions = [];
        var types = this.acceptTypes.split(',').map(function (type) {
          return type.trim().toLowerCase();
        });

        // 只提取文件扩展名
        types.forEach(function (type) {
          if (type.startsWith('.')) {
            // 直接是扩展名，如 .doc, .pdf
            extensions.push(type.toLowerCase());
          } else if (type.includes('/')) {
            // MIME类型，转换为常见扩展名
            var mimeToExt = {
              'application/pdf': '.pdf',
              'application/msword': '.doc',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
              'image/jpeg': '.jpg',
              'image/png': '.png',
              'image/gif': '.gif',
              'video/mp4': '.mp4',
              'application/zip': '.zip',
              'application/x-zip-compressed': '.zip',
              'application/x-rar-compressed': '.rar',
              'text/plain': '.txt'
            };
            if (mimeToExt[type]) {
              extensions.push(mimeToExt[type]);
            }
          } else if (type === 'image/*') {
            extensions.push('.jpg', '.png', '.gif');
          } else if (type === 'video/*') {
            extensions.push('.mp4', '.avi');
          }
        });

        // 去重并排序
        var uniqueExtensions = [];
        extensions.forEach(function (ext) {
          if (uniqueExtensions.indexOf(ext) === -1) {
            uniqueExtensions.push(ext);
          }
        });

        return uniqueExtensions.length > 0 ? uniqueExtensions.join('、') : '任意类型';
      },

      // 获取大小限制文本
      getSizeLimitText: function () {
        if (!this.maxSize) return '50MB';
        return this.formatBytes(this.maxSize);
      },

      handleConfirm: function () {
        var _this = this;

        if (this.submitting) return;
        var totalFileCount = (this.fileList ? this.fileList.length : 0) + (this.pendingFiles ? this.pendingFiles.length : 0);
        if (!totalFileCount) {
          this.setData({ uploadError: '请先上传符合要求的文件' });
          return;
        }
        if (this.uploadError) {
          return;
        }
        this.setData({ submitting: true });
        this.setData({ uploadError: '' });

        this.uploadPendingFiles().then(function () {
          var data = G.clone(_this.query.values || {});
          data.content = _this.formData.content;

          var APIURL = G.Storage.get('APIURL');
          var files = [];
          for (var i = 0; i < _this.fileList.length; i++) {
            var file = G.clone(_this.fileList[i]);
            if (file.url && file.url.indexOf(APIURL) === 0) {
              file.url = file.url.replace(APIURL, '');
            }
            files.push(file);
          }
          data.files = JSON.stringify(files);

          if (_this.query.submit && typeof _this.query.submit === 'function') {
            var submitResult = _this.query.submit.call(_this, data, _this.query);
            if (submitResult && submitResult.then) {
              submitResult.then(function (result) {
                if (result !== false) {
                  _this.doSubmit(data);
                } else {
                  _this.setData({ submitting: false });
                }
              }).catch(function () {
                _this.setData({ submitting: false });
              });
              return;
            }
          }
          _this.doSubmit(data);
        }).catch(function (errorMsg) {
          _this.setData({
            submitting: false,
            uploadError: typeof errorMsg === 'string' ? errorMsg : '上传失败，请重试'
          });
        });
      },

      doSubmit: function (data) {
        var _this = this;
        var query = this.query;

        if (!query.url) {
          this.setData({ submitting: false });
          return;
        }

        // 合并数据
        data = G.merge(query.values || {}, data);

        // 发送请求
        G.ajax(query.url, function (ret) {
          _this.setData({ submitting: false });

          if (ret.errorMsg) {
            _this.setData({ uploadError: ret.errorMsg });
            return false;
          }

          // 更新 ID（如果是新建）
          if (query.meth == 'POST' && ret.id) {
            data.id = ret.id;
          }

          // 刷新回调
          if (query.refresh && typeof query.refresh === 'function') {
            query.refresh(function () { }, data);
          }

          // 关闭弹窗
          _this.close();

          // 成功提示（使用Element UI消息）
          if (_this.$message && typeof _this.$message.success === 'function') {
            _this.$message.success('提交成功');
          } else {
            // 回退方案
            console.log('提交成功');
          }
          // 执行到这里，说明一定提交成功，触发成功事件 回传给页面
          _this.triggerEvent('submit-success', ret);
        }, {
          data: data,
          meth: query.meth || 'POST'
        });
      }
    }
  });
})(Y)
