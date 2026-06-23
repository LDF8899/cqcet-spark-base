var fs = require('fs');
var minConfig = { removeComments: true, collapseWhitespace: true, minifyJS: true, minifyCSS: true };
//var minifier = require('html-minifier');
var $ = {},min = false;
(function(a){
  //层级计数器 编程式函数 记忆
a.zIndex = (function(){
    var n = 0;
    return function(type){
        return (type || 4) * 10000 + (n ++);
    };
})()a.Vnode = (function(){
  function _Vnode(tagName,args){
    args = args || {};
    this.parentNode = null;
    this.childNodes = [];
    this.nextSibling = null;
    this.firstChild = null;
    this.lastChild = null;
    this._id_ = a.zIndex();
    this.attributes = {};
    this.tagName = tagName;
    this.nodeType = 1;
    this.nodeValue = null;
    for(var key in args) this[key] = args[key];
    this.getAttribute = function(name){
      return this.attributes[name];
    }
    this.setAttribute = function(name,value){
      this.attributes[name] = value;
    }
    this.removeAttribute = function(name){
      var attributes = {};
      for(var key in this.attributes) if(key != name) attributes[key] = this.attributes[key];
      this.attributes = attributes;
    }
    this.events = {};
    this.addEventListener = function(type,func,useCapture){
      if(!this.events[type]) this.events[type] = {};
      var name = func.toString().match(/^function\s*([\S]*)\(/)[1] || 'default';
      this.events[type][name] = {func:func,useCapture:useCapture};
    }
    this.removeEventListener = function(type,func){
      if(this.events[type]){
        if(!func) {
          this.events[type] = null;
        }else{
          var name = func.toString().match(/^function\s*([\S]*)\(/)[1];
          if(name && this.events[type][name]) this.events[type][name] = null;
        }
      }
    }
    this.attributesToString = function(){
      if(this.nodeType === 3){
        return this.nodeValue;
      }else{
        var rc = '<' + this.tagName + ' ';
        for(var key in this.attributes) {
          if(this.attributes[key] != undefined) {
            if(this.attributes[key] === true){
              rc += key + ' ';
            }else{
              rc += key + '="' + this.attributes[key] + '" ';
            }
          }
        }
        return rc.replace(/ $/,'') + '>';
      }
    }
    this.toString = function(before){
      if(typeof before == 'function') before.call(this);
      if(this.nodeType === 3){
        return this.nodeValue;
      }else{
        var innerHTML = '';
        for(var i = 0; i < this.childNodes.length; i ++) innerHTML += this.childNodes[i].toString(before);
        return this.attributesToString() + innerHTML + '</' + this.tagName + '>';
      }
    }
    this.appendChild = function(vnode){
      if(vnode.parentNode) vnode.parentNode.removeChild(vnode);
      vnode.parentNode = this;
      var prev = this.childNodes[this.childNodes.length - 1];
      if(prev) prev.nextSibling = vnode;
      vnode.previousSibling = prev;
      vnode.nextSibling = null;
      this.childNodes.push(vnode);
      if(this.childNodes.length == 1) this.firstChild = vnode;
      this.lastChild = vnode;
    }
    this.removeChild = function(vnode){
      var index = null;
      for(var i = 0; i < this.childNodes.length; i ++) if(this.childNodes[i]._id_ == vnode._id_) index = i;
      if(index >= 0){
        if(vnode.previousSibling) vnode.previousSibling.nextSibling = vnode.nextSibling;
        if(vnode.nextSibling) vnode.nextSibling.previousSibling = vnode.previousSibling;
        this.childNodes.splice(index,1);
        vnode.parentNode = null;
        vnode.nextSibling = null;
        vnode.previousSibling = null;
      }
    }
    this.insertBefore = function(vnode,existingvnode){
      if(!existingvnode){
        this.appendChild(vnode);
      }else{
        var index = null;
        for(var i = 0; i < this.childNodes.length; i ++) if(this.childNodes[i]._id_ == existingvnode._id_) index = i;
        if(index >= 0){
          if(vnode.parentNode) vnode.parentNode.removeChild(vnode);
          if(existingvnode.previousSibling){
            existingvnode.previousSibling.nextSibling = vnode;
            vnode.previousSibling = existingvnode.previousSibling;
          }
          vnode.nextSibling = existingvnode;
          existingvnode.previousSibling = vnode;
          vnode.parentNode = this;
          this.childNodes.splice(index,0,vnode);
        }
      }
    }
    this.replaceChild = function(newVnode,oldVnode){
      this.insertBefore(newVnode,oldVnode);
      this.removeChild(oldVnode);
    }
    this.vnodeTree = function(){
      var rc = {
        attributes:this.attributes,
        tagName:this.tagName,
        nodeType:this.nodeType,
        nodeValue:this.nodeValue,
        childNodes:[]
      }
      for(var i = 0; i < this.childNodes.length; i ++) rc.childNodes.push(this.childNodes[i].vnodeTree());
      return rc;
    }
    this.cloneNode = function(deep){
      return _Vnode.parseVnodeTree(this.vnodeTree());
    }
  }
  _Vnode.parseVnodeTree = function(obj){
    var rc = new _Vnode(obj.tagName);
    rc.attributes = obj.attributes;
    rc.tagName = obj.tagName;
    rc.nodeType = obj.nodeType;
    rc.nodeValue = obj.nodeValue;
    rc.childNodes = [];
    var previousSibling = null;
    for(var i = 0; i < obj.childNodes.length; i ++){
      var childNode = _Vnode.parseVnodeTree(obj.childNodes[i]);
      if(previousSibling) previousSibling.nextSibling = childNode;
      if(i == 0) rc.firstChild = childNode;
      if(i == obj.childNodes.length - 1) rc.lastChild = childNode;
      childNode.parentNode = rc;
      childNode.previousSibling = previousSibling;
      rc.childNodes.push(childNode);
      previousSibling = childNode;
    }
    return rc;
  }
  _Vnode.parseXml = function(xml,args){
    var i = 0;
    var prev = '',word = '',current,vnode;
    var building = false;
    var state = {
      tagNameing:false,//开始标签
      attrNameing:false,//属性名称
      attrValueing:false//属性值
    }
    function state_to(name){
      if(!name) {
        building = false;
        for(var key in state) state[key] = false;
      }else{
        building = true;
        for(var key in state) state[key] = (key === name);
      }
    }
    function buildNode(tagName){
      var node = new _Vnode(tagName);
      if(!current) {
        vnode = node;
      }else{
        current.appendChild(node);
      }
      current = node;
      word = '';
      state_to('attrNameing');
    }
    var attrName = '';
    while(i < xml.length){
      var addWord = false,now = xml.charAt(i);
      switch(now){
        case '<':
          if(!building) {
            if(word/*.replace(/\s/g,'')*/){
              var node = new _Vnode('');
              node.nodeType = 3;
              node.nodeValue = word;
              current.appendChild(node);
            }
            word = '';
            state_to('tagNameing');
          }else{
            addWord = true;
          }
          break;
        case '>':
          if(state.tagNameing) {
            if(word.charAt(0) === '/'){
              if(current && current.tagName === word.replace('/','')) {
                current = current.parentNode;
                word = '';
              }else{
                var parent = current.parentNode;
                parent.removeChild(current);
                current = parent;
                word = '<' + word + '>';
              }
            }else{
              buildNode(word);
            }
            state_to();
          }else if(state.attrValueing){
            if((word.charAt(0) === '"' || word.charAt(0) === "'") && word.charAt([word.length - 1]) === word.charAt(0)){
              current.setAttribute(attrName,word.replace(/^"/,'').replace(/^'/,'').replace(/"$/,'').replace(/'$/,''));
              state_to();
              word = '';
            }else{
              addWord = true;
            }
          }else if(state.attrNameing){
            attrName = word.replace(' ','');
            current.setAttribute(attrName,true);
            word = '';
            state_to();
          }else{
            addWord = true;
          }
          break;
        case '=':
          if(state.attrNameing) {
            attrName = word.replace(' ','');
            word = '';
            state_to('attrValueing');
          }else if(state.attrValueing && !word.replace(/\s/g,'')){
            //
          }else{
            addWord = true;
          }
          break;
        case ' ':
          if(state.tagNameing){
            if(word.charAt(0) !== '/'){
              if(/\w$/.test(word)){
                buildNode(word);
              }else{
                addWord = true;
              }
            }else{
              addWord = true;
            }
          }else if(state.attrValueing){
            if(word.replace(/\s/g,'')){
              if((word.charAt(0) === '"' || word.charAt(0) === "'") && word.charAt([word.length - 1]) === word.charAt(0)){
                current.setAttribute(attrName,word.replace(/^"/,'').replace(/^'/,'').replace(/"$/,'').replace(/'$/,''));
                state_to('attrNameing');
                word = '';
              }else{
                addWord = true;
              }
            }
          }else if(state.attrNameing){
            attrName = word.replace(' ','');
            current.setAttribute(attrName,true);
            state_to('attrValueing');
            word = '';
          }else{
            addWord = true;
          }
          break;
        default:
          if(state.attrValueing && !word.replace(/\s/g,'') && /\w/.test(now)){
            state_to('attrNameing');
          }
          addWord = true;
          break;
      }
      if(addWord) word += now;
      prev = now;
      i ++;
    }
    return vnode;
  }
  return _Vnode;
})()var fs = require('fs');
var https = require('https');
var http = require('http');
var request;
///下载文件
function downLoad(from,to,func){
  request = request || require('request');
  var writeStream = fs.createWriteStream(to);
  var readStream = request(from);
  readStream.pipe(writeStream);
  readStream.on('end', function() {
    
  });
  readStream.on('error', function(err) {
    console.log("错误信息:" + err);
    func({errorMsg:JSON.stringify(err)});
  })
  writeStream.on("finish", function() {
    writeStream.end();
    func({});
  });
}
///复制文件
function copyFile(from,to,replace,func,type){
  var pathArr = to.split('/'),file = pathArr[pathArr.length - 1];
  if(/\./.test(file)) pathArr.pop();
  var nowPath = '';
  for(var i = 0; i < pathArr.length; i ++){
    if(!pathArr[i]) continue;
    var p = nowPath ? '/' + pathArr[i] : (to.charAt(0) == '/' ? '/' + pathArr[i] : pathArr[i]);
    if (!fs.existsSync(nowPath + p)) fs.mkdirSync(nowPath + p);
    nowPath += p;
  }
  if(!/\./.test(file)) return false;
  var fromString = fs.readFileSync(from, type === false ? null : (type || 'utf-8'));
  if(typeof replace == 'object'){
    fromString = fileReplace(fromString,replace);
  }else if(typeof replace == 'function'){
    fromString = replace(fromString,from,to);
  }
  if(func) fromString = func(fromString);
  if(fromString == null || fromString == undefined) return;
  fs.writeFileSync(to, fromString);
}
///
function fileReplace(string,replace){
  if(typeof replace == 'function'){
    string = replace(string);
  }else if(replace && typeof replace == 'object'){
    for(var key in replace){
      switch(typeof replace[key]){
        case 'string':
          string = string.replace ? string.replace(new RegExp(key,'gmi'),replace[key]) : string;
          break;
        case 'function':
          string = replace[key](string,key);
          break;
        default:
          break;
      }
    }
  }
  return string;
}
///复制文件夹
function copyFolder(from,to,replace,func){
  if(!fs.existsSync(from)) return false;
  try{
    var files = fs.readdirSync(from);
    if(files && files.length){
      var pathArr = to.split('/'),file = pathArr[pathArr.length - 1];
      var nowPath = '';
      for(var i = 0; i < pathArr.length; i ++){
        if(!pathArr[i]) continue;
        var p = nowPath ? '/' + pathArr[i] : (to.charAt(0) == '/' ? '/' + pathArr[i] : pathArr[i]);
        if (!fs.existsSync(nowPath + p)) fs.mkdirSync(nowPath + p);
        nowPath += p;
      }
      for(var i = 0; i < files.length; i ++ ) {
        (function(i){
          if(files[i].indexOf('.') === -1){
            copyFolder(from + '/' + files[i],to + '/' + files[i],replace,func);
          }else{
            var type = /\.(text)|(js)|(css)|(html)|(json)|(wxml)|(wxss)|(axml)|(acss)$/.test(files[i]) ? 'utf-8' : undefined;
            var fromString = fs.readFileSync(from + '/' + files[i],type);
            if(typeof replace == 'object'){
              fromString = fileReplace(fromString,replace);
            }else if(typeof replace == 'function'){
              fromString = replace(fromString,from + '/' + files[i],to + '/' + files[i]);
            }
            if(func) fromString = func(fromString,from + '/' + files[i],to + '/' + files[i]);
            if(fromString == null || fromString == undefined) return;
            fs.writeFileSync(to + '/' + files[i], fromString);
          }
        })(i)
      }
    }
  }catch(e){
    console.log(from,to,e)
  }
}
///删除文件
function deleteFile(path) {
  if( fs.existsSync(path) ) fs.rmdirSync(path);
}
///删除文件夹
function deleteFolder(path) {
  var files = [];
  if( fs.existsSync(path) ) {
    files = fs.readdirSync(path);
    files.forEach(function(file,index){
      var curPath = path + "/" + file;
      if(fs.statSync(curPath).isDirectory()) { // recurse
          deleteFolder(curPath);
      } else { // delete file
          fs.unlinkSync(curPath);
      }
    });
    fs.rmdirSync(path);
  }
}
a.node = {
  downLoad,
  copyFile,
  fileReplace,
  copyFolder,
  deleteFile,
  deleteFolder,
  proxy:function(options){
    if(Config.proxy){
      if(typeof options == 'string'){
        let oldUrl = options
        for(let key in Config.proxy){
          options = options.replace(key,Config.proxy[key])
        }
        if(options != oldUrl) console.log('代理:',oldUrl,options)
      }else if(options.url){
        let oldUrl = options.url
        for(let key in Config.proxy){
          options.url = options.url.replace(key,Config.proxy[key])
        }
        if(options.url != oldUrl) console.log('代理:',oldUrl,options.url)
      }
    }
    return options;
  },
  get:function(url,next,dataType){
    url = this.proxy(url)
    dataType = dataType || 'json';
    (url.indexOf('https://') == 0 ? https : http).get(url, function(response){
        var data = '';
        response.on('data', function(chunk){
            data += chunk;
        });
        response.on('end', function(){
          try{
            next(dataType == 'json' ? JSON.parse(data) : data);
            data = '';
          }catch(e){
            console.log(data,e)
            next({ errorMsg: 'GET数据格式错误' });
            data = '';
          }
        })
    })
  },
  // ajax:function(options,bodyString,next){
  //   options = this.proxy(options);
  //   bodyString = typeof bodyString == 'string' ? bodyString : JSON.stringify(bodyString);
  //   options.dataType = options.dataType || 'json';
  //   var _options = {
  //     hostname: options.hostname,
  //     port: options.port || 443,
  //     path: options.path,
  //     method: options.method || 'POST',
  //     headers: options.headers || {
  //         'Content-Type': options.contentType || 'application/json',
  //         'Content-Length': bodyString.length
  //       }
  //   };
  //   var req = (_options.port == 443 ? https : http).request(_options, function(response){
  //     response.setEncoding(options.encoding || 'utf8');
  //     var data = '';
  //     response.on('data', function(d){
  //       data += d;
  //     });
  //     response.on('end', function(){
  //       try{
  //         data = decodeURIComponent(data)
  //         next(options.dataType == 'json' ? JSON.parse(data) : data);
  //       }catch(e){
  //         next(data);
  //       }
  //     })
  //   });
  //   req.on('error', function(err){
  //     next({errorMsg:err.errno});
  //   });
  //   req.write(bodyString);
  //   req.end();
  // },
  fetch(options,args){
    if(typeof options == 'string' && args){
      options = {
        url: options,
        method: args.method || 'POST',
        headers: args.headers || {},
        data: args.data || args.body || {}
      }
    }
    options = this.proxy(options)
    request = request || require('request');
    return new Promise(next => {
      if(typeof options == 'string'){
        this.get(options,next)
      }else{
        options.dataType = options.dataType || 'json'
        options.headers = options.headers || {}
        options.headers['Content-Type'] =  options.headers['Content-Type'] || 'application/json'
        let body = options.data || options.body || {}
        request({
          url: options.url,
          method: options.method || 'POST',
          headers: options.headers || {},
          body: typeof body == 'string' ? body : JSON.stringify(body) 
        }, function (err, response, ret) {
          try{
            if(err){
              next({errorMsg:err.toString()})
            }else{
              next(typeof ret == 'string' && options.dataType == 'json' ? JSON.parse(ret) : ret)
            }
          }catch(e){
            console.log(err,ret,e)
            next({ errorMsg:'数据格式错误' })
          }
        })
      }
    })
  },
  buildXML:function(json){
    var xml2js = require('xml2js');
    var builder = new xml2js.Builder();
    return builder.buildObject(json);
  },
  parseXML:function(xml, fn){
    var xml2js = require('xml2js');
    var parser = new xml2js.Parser({ trim:true, explicitArray:false, explicitRoot:false });
    parser.parseString(xml, fn||function(err, result){});
  },
  parseRaw:function(){
    return function(req, res, next){
      var buffer = [];
      req.on('data', function(trunk){
        buffer.push(trunk);
      });
      req.on('end', function(){
        req.rawbody = Buffer.concat(buffer).toString('utf8');
        next();
      });
      req.on('error', function(err){
        next(err);
      });
    }
  },
  pipe:function(stream, fn){
    var buffers = [];
    stream.on('data', function (trunk) {
      buffers.push(trunk);
    });
    stream.on('end', function () {
      fn(null, Buffer.concat(buffers));
    });
    stream.once('error', fn);
  },
  mix:function(){
    var root = arguments[0];
    if (arguments.length==1) { return root; }
    for (var i=1; i<arguments.length; i++) {
      for(var k in arguments[i]) {
        root[k] = arguments[i][k];
      }
    }
    return root;
  },
  generateNonceString:function(length){
    var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var maxPos = chars.length;
    var noceStr = "";
    for (var i = 0; i < (length || 32); i++) {
      noceStr += chars.charAt(Math.floor(Math.random() * maxPos));
    }
    return noceStr;
  }
}
a.Version = {"createTime":1769394523510,"authorize":0};

})($)

var builded = {
  w_h:false,
  w_a:false,
  a_h:false
}

function minify(string,config){
  /*try{
    return minifier.minify(string, config)
  }catch(e){
    return string;
  }*/
  return string;
}

function build_w_h(fromPath,toPath,compile,buildConfig){
  if(!fs.existsSync(fromPath) || !fs.existsSync(toPath) || builded.w_h) return false;
  fromPath += '/';
  toPath += '/';
  builded.w_h = true;
  buildConfig = buildConfig || {};
  buildConfig.indexScript = buildConfig.indexScript || '<!--  -->'
  buildConfig.indexStyle = buildConfig.indexStyle || '<!--  -->'
  var config = fs.readFileSync(fromPath + 'app.json', 'utf-8');
  //移动框架代码
  $.node.copyFile(fromPath + 'common.wxss',toPath + 'css/common.css',function(s){
    return s.replace(/\spage|^page/gmi,'.page').replace(/rpx/igm,'px');
  });
  $.node.copyFile(fromPath + 'utils/common.js',toPath + 'js/common.js',function(s){
    return s.replace(/const \$(.+)require(.+);/,'').replace(/\$\./igm,'Y.').replace(/module.exports/,'Y.common');
  });
  $.node.copyFile(toPath + 'index.html',toPath + 'index.html',function(s){
    if(buildConfig && buildConfig.indexScript) s = s.replace(/\$\{indexScript\}/,buildConfig.indexScript);
    if(buildConfig && buildConfig.indexStyle) s = s.replace(/\$\{indexStyle\}/,buildConfig.indexStyle);
    return s.replace(/\?id=\d+__/gmi,'?id=' + new Date().getTime() + '__');
  });
  if(compile){
    $.node.copyFile(fromPath + 'config.js',toPath + 'js/config.js',function(s){
      //return s.replace(/wx\.\$/,'Y').replace(/APIURL:([^,]+),/g,"APIURL: '.',");
      return s.replace(/wx\.\$/,'Y');
    });
    $.node.copyFile(fromPath + 'app.js',toPath + 'js/app.js',function(s){
      s = s.replace(/require\(/g,'//require(');
      s = s.replace('G.App({','G.App(' + config + ',{');
      return s.replace(/wx\.\$/,'Y');
    });
    $.node.copyFile(fromPath + 'app.wxss',toPath + 'css/app.css',function(s){
      return s.replace(/^page/gmi,'.page').replace(/\spage/gmi,' .page').replace(/rpx/igm,'px').replace(/@import\s[^;]+;/g,'');
    });
  }
  //拷贝images文件夹
  $.node.copyFolder(fromPath + 'images',toPath + 'images');
  //拷贝asset文件夹
  $.node.copyFolder(fromPath + 'asset',toPath + 'asset');
  config = JSON.parse(config);
  if(!buildConfig.nodemvc && !compile) config.pages = config.pagesA;
  //编译业务代码
  for (i = 0; i < config.pages.length; i ++){
    (function(i){
      try{
        var _path = config.pages[i].split('/');
        _path.pop();
        _path = _path.join('/');
        $.node.copyFile(fromPath + _path,toPath + _path);
        var isComponent = (config.pages[i].indexOf('components/') == 0);
        var id = config.pages[i].replace(/\//g, '_');
        var js = fs.readFileSync(fromPath + config.pages[i] + '.js', 'utf-8');
        var json = fs.readFileSync(fromPath + config.pages[i] + '.json', 'utf-8');
        //去掉 /* */
        js = js.replace(/\/\*/gmi, '').replace(/\*\//gmi, '');
        js = js.replace('wx.$', 'Y');
        js = js.replace(/wx\./gmi, 'G.');
        js = js.replace(/G\.vue\(/, 'G.vue(' + json + ',');
        var wxss = fs.readFileSync(fromPath + config.pages[i] + '.wxss', 'utf-8');
        var tag = isComponent ? '.' : '#';
        // wxss = wxss.replace(/([\.#]?.+){/gim, tag + id + ' ' + '$1{').replace(/,([\.#]?.+){/gim, ',' + tag + id + ' ' + '$1{');
        // wxss = wxss.replace(new RegExp(tag + id + ' .Web','gmi'),'.Web ' + tag + id);
        // wxss = wxss.replace(new RegExp(tag + id + ' .iOS','gmi'),'.iOS ' + tag + id);
        // wxss = wxss.replace(new RegExp(tag + id + ' .Android','gmi'),'.Android ' + tag + id);
        // wxss = wxss.replace(/rpx/gmi,'px').replace(/^page|\spage/gmi,'');
        wxss = wxss.replace(/@import\s[^;]+;/g,'');
        var wxml = fs.readFileSync(fromPath + config.pages[i] + '.wxml', 'utf-8');
        wxml = $.Vnode.parseXml(wxml).toString(function(){
          switch(this.tagName){
            case 'view':
              this.tagName = 'div';
              break;
            case 'text':
              this.tagName = 'span';
              break;
            case 'switch':
              this.tagName = 'switch_'
              break;
            case 'image':
              this.tagName = 'img';
              break;
            case 'button':
              this.tagName = 'button_';
              break;
            default:
              break;
          }
          var attr = {};
          for(var key in this.attributes){
            if(key === 'wx:if'){
              attr['v-if'] = this.attributes['wx:if'].replace('{{','').replace('}}','');
            }else if(key === 'wx:elif'){
              attr['v-else-if'] = this.attributes['wx:elif'].replace('{{','').replace('}}','');
            }else if(key === 'wx:else'){
              attr['v-else'] = true;
            }else if(key === 'wx:for'){
              var items = this.attributes['wx:for'].replace('{{','').replace('}}',''),item = this.attributes['wx:for-item'] || 'item',index = this.attributes['wx:for-index'] || 'index';
              attr['v-for'] = '(' + item + ',' + index + ') in ' + items;
            }else if(key === 'wx:key'){
              attr['key'] = this.attributes['wx:key'];
            }else if(key === 'bindtap'){
              attr['@click'] = this.attributes['bindtap'];
            }else if(key === 'catchtap'){
              attr['@click.stop'] = this.attributes['catchtap'];
            }else if(key === 'bindinput'){
              attr['@change'] = this.attributes['bindinput'];
            }else if(key == 'bindlongpress'){
               attr['@touchstart'] = "on($event,'longpress','" + this.attributes['bindlongpress'] + "')"
            }else{
              var value = this.attributes[key];
              if(/^bind/.test(key)) {
                attr[key.replace('bind','@')] = this.attributes[key].replace('{{','').replace('}}','');
              }else if(/^catch/.test(key)) {
                attr[key.replace('catch','@') + '.stop'] = this.attributes[key].replace('{{','').replace('}}','');
              }else if(/^\{\{.+\}\}$/.test(this.attributes[key])){
                attr[':' + (key === 'id' ? 'ref' : key)] = this.attributes[key].replace(/^\{\{/,'').replace(/\}\}$/,'');
              }else if(key == 'style'){
                attr[':' + key] = "computStyle('" + this.attributes[key] + "')";
              }else if(key !== 'wx:for-item' && key !== 'wx:for-index'){
                attr[key === 'id' ? 'ref' : key] = this.attributes[key];
              }
            }
          }
          this.attributes = attr;
        })
        if (isComponent) {
          wxml = '<div class="' + id + '">\r\n' + wxml + '\r\n</div>';
        }else{
          wxml = '<template>\r\n' + wxml + '\r\n</template>';
        }
        if (isComponent){
          //wxml = minify(wxml, minConfig);
          js = js.replace('G.component({', 'window["' + id + '"](' + json + ',{\r\ntemplate:\'#TEMPLATE_' + id + '\',\r\n');
        }else{
          wxml += '\r\n<script type="text/javascript">\r\n' + js + '\r\n</script>\r\n<style scoped>\r\n' + wxss + '\r\n</style>';
          js = '';
          wxss = '';
        }
        if (min &&　compile) {
          wxml = minify(wxml, minConfig);
          wxss = minify(wxss, minConfig);
          js = minify(js, minConfig);
        }
        if(wxml) fs.writeFileSync(toPath + config.pages[i] + '.html', wxml);
        if(isComponent) fs.writeFileSync(toPath + config.pages[i] + '.css', '/* scoped */\r\n' + wxss);
        if(js) fs.writeFileSync(toPath + config.pages[i] + '.js', js);
        //if(compile) console.log('编译' + config.pages[i] + '成功');
      }catch(e){
        console.log('编译' + config.pages[i] + '出错!!!!');
        console.log(e);
      }
    })(i)
  }
}
function build_a_h(fromPath,toPath,compile,buildConfig){
  if(!fs.existsSync(fromPath) || !fs.existsSync(toPath) || builded.w_h || builded.a_h) return false;
  fromPath += '/';
  toPath += '/';
  builded.a_h = true;
  var config = JSON.parse(fs.readFileSync(fromPath + 'app.json', 'utf-8'));
  if(buildConfig && !buildConfig.nodemvc && !compile) config.pages = config.pagesA;
  buildConfig.indexScript = buildConfig.indexScript || '<!--  -->'
  buildConfig.indexStyle = buildConfig.indexStyle || '<!--  -->'
  if(compile){
    $.node.copyFile(fromPath + 'config.js',toPath + 'js/config.js',function(s){
      return s.replace(/my\.\$/,'Y').replace(/APIURL([^,]+),/g,"APIURL: '.',");
    });
    $.node.copyFile(fromPath + 'app.js',toPath + 'js/app.js',function(s){
      return s.replace(/my\.\$/,'Y');
    });
    $.node.copyFile(fromPath + 'app.acss',toPath + 'css/app.css',function(s){
      return s.replace(/^page/gmi,'.page').replace(/\spage/gmi,' .page').replace(/rpx/igm,'px').replace(/@import\s[^;]+;/g,'/*@import*/');
    });
  }
  //拷贝images文件夹
  $.node.copyFolder(fromPath + 'images',toPath + 'images');
  //拷贝asset文件夹
  $.node.copyFolder(fromPath + 'assets',toPath + 'assets');
  $.node.copyFile(toPath + 'index.html',toPath + 'index.html',function(s){
    if(buildConfig && buildConfig.indexScript) s = s.replace(/\$\{indexScript\}/,buildConfig.indexScript);
    if(buildConfig && buildConfig.indexStyle) s = s.replace(/\$\{indexStyle\}/,buildConfig.indexStyle);
    return s.replace(/\?id=\d+__/gmi,'?id=' + new Date().getTime() + '__');
  });
  //支付宝小程序app.json里面没有/components/ 需通过页面json提取出来
  var components = [],_components = {};
  for (var i = 0; i < config.pages.length; i ++){
    var json = fs.readFileSync(fromPath + config.pages[i] + '.json', 'utf-8');
    json = JSON.parse(json);
    if(json.usingComponents){
      for(var key in json.usingComponents){
        var name = json.usingComponents[key].replace(/\//g,'_');
        if(!_components[name]){
          components.push(json.usingComponents[key].replace('/',''));
          _components[name] = true;
        }
      }
    }
  }
  config.pages = config.pages.concat(components);
  //编译业务代码
  for (i = 0; i < config.pages.length; i ++){
    (function(i){
      var _path = config.pages[i].split('/');
      _path.pop();
      _path = _path.join('/');
      $.node.copyFile(fromPath + _path,toPath + _path);
      var isComponent = (config.pages[i].indexOf('components/') == 0);
      var id = config.pages[i].replace(/\//g, '_');
      var js = fs.readFileSync(fromPath + config.pages[i] + '.js', 'utf-8');
      var json = fs.readFileSync(fromPath + config.pages[i] + '.json', 'utf-8');
      //去掉 /* */
      js = js.replace(/\/\*/gmi, '').replace(/\*\//gmi, '');
      js = js.replace('my.$', 'Y');
      js = js.replace(/my\./gmi, 'G.');
      js = js.replace(/G\.vue\(\{/, 'G.vue("' + id + '",' + json + ',{');
      var wxss = fs.readFileSync(fromPath + config.pages[i] + '.acss', 'utf-8');
      var tag = isComponent ? '.' : '#';
      wxss = wxss.replace(/([\.#]?.+){/gim, tag + id + ' ' + '$1{').replace(/,([\.#]?.+){/gim, ',' + tag + id + ' ' + '$1{');
      wxss = wxss.replace(new RegExp(tag + id + ' .Web','gmi'),'.Web ' + tag + id);
      wxss = wxss.replace(new RegExp(tag + id + ' .iOS','gmi'),'.iOS ' + tag + id);
      wxss = wxss.replace(new RegExp(tag + id + ' .Android','gmi'),'.Android ' + tag + id);
      wxss = wxss.replace(/rpx/gmi,'px').replace(/^page|\spage/gmi,'');
      wxss = wxss.replace(/scoped/gmi,'').replace(/@import\s[^;]+;/g,'');
      var wxml = fs.readFileSync(fromPath + config.pages[i] + '.axml', 'utf-8');
      //id转ref
      var wxml = fs.readFileSync(fromPath + config.pages[i] + '.wxml', 'utf-8');
      wxml = $.Vnode.parseXml(wxml).toString(function(){
        switch(this.tagName){
          case 'view':
            this.tagName = 'div';
            break;
          case 'text':
            this.tagName = 'span';
            break;
          case 'image':
            this.tagName = 'img';
            break;
          case 'button':
            this.tagName = 'button_';
            break;
          default:
            break;
        }
        var attr = {};
        for(var key in this.attributes){
          if(key === 'a:if'){
            attr['v-if'] = this.attributes['a:if'].replace('{{','').replace('}}','');
          }else if(key === 'a:elif'){
            attr['v-else-if'] = this.attributes['a:elif'].replace('{{','').replace('}}','');
          }else if(key === 'a:else'){
            attr['v-else'] = true;
          }else if(key === 'a:for'){
            var items = this.attributes['a:for'].replace('{{','').replace('}}',''),item = this.attributes['a:for-item'] || 'item',index = this.attributes['a:for-index'] || 'index';
            attr['v-for'] = '(' + item + ',' + index + ') in ' + items;
          }else if(key === 'a:key'){
            attr['key'] = this.attributes['a:key'];
          }else if(key === 'onTap'){
            attr['@click'] = this.attributes['onTap'];
          }else if(key === 'onInput'){
            attr['@change'] = this.attributes['onInput'];
          }else if(key == 'onLongTap'){
            attr['@touchstart'] = "on($event,'longpress','" + this.attributes['onLongTap'] + "')"
          }else{
            var value = this.attributes[key];
            if(/^on([A-Z])([a-z,A-Z]+)/.test(key)) {
              attr[key.replace(/^on([A-Z])(\w+)/,function($0,$1,$2){
                return '@' + $1.toLowerCase() + $2;
              })] = this.attributes[key].replace('{{','').replace('}}','');
            }else if(/^\{\{.+\}\}$/.test(this.attributes[key])){
              attr[':' + (key === 'id' ? 'ref' : key)] = this.attributes[key].replace(/^\{\{/,'').replace(/\}\}$/,'');
            }else if(key == 'style'){
              attr[':' + key] = "computStyle('" + this.attributes[key] + "')";
            }else if(key !== 'a:for-item' && key !== 'a:for-index'){
              attr[key === 'id' ? 'ref' : key] = this.attributes[key];
            }
          }
        }
        this.attributes = attr;
      })
      if (isComponent) {
        wxml = '<div class="' + id + '">' + wxml + '</div>';
      }else{
        wxml = '<template>' + wxml + '</template>';
      }
      if (isComponent){
        //wxml = minify(wxml, minConfig);
        js = js.replace('G.component(Component,{', 'window["' + id + '"](' + json + ',{\r\ntemplate:\'#TEMPLATE_' + id + '\',\r\n');
      }else{
        wxml += '\r\n<script type="text/javascript">\r\n' + js + '\r\n</script>';
        js = '';
      }
      if (min == '-min' && compile) {
        wxml = minify(wxml, minConfig);
        wxss = minify(wxss, minConfig);
        js = minify(js, minConfig);
      }
      if(wxml) fs.writeFileSync(toPath + config.pages[i] + '.html', wxml);
      fs.writeFileSync(toPath + config.pages[i] + '.css', wxss);
      if(js) fs.writeFileSync(toPath + config.pages[i] + '.js', js);
    })(i)
  }
}
function build_w_a(fromPath,toPath,compile,replace){
  if(!fs.existsSync(fromPath) || !fs.existsSync(toPath) || builded.w_a) return false;
  fromPath += '/';
  toPath += '/';
  builded.w_a = true;
  var config = JSON.parse(fs.readFileSync(fromPath + 'app.json', 'utf-8'));
  //移动框架代码
  var codeFiles = [
    'common.wxss',
    'utils/common.js',
    'app.js'
  ];
  for(i = 0; i < codeFiles.length; i ++){
    var from = fromPath + codeFiles[i];
    var to = toPath + codeFiles[i].replace(/wxss/,'acss').replace(/wxml/,'axml');
    $.node.copyFile(from,to,replace || {},function(s){
      return s.replace(/\.wxss/igm,'.acss').replace(/wx\./gmi, 'my.');
    });
  }
  //拷贝images文件夹
  $.node.copyFolder(fromPath + 'images',toPath + 'images');
  //拷贝asset文件夹
  $.node.copyFolder(fromPath + 'assets',toPath + 'assets');
  //编译业务代码
  for (i = 0; i < config.pages.length; i ++){
    (function(i){
      var isComponent = (config.pages[i].indexOf('components/') == 0);
      $.node.copyFile(fromPath + config.pages[i] + '.js',toPath + config.pages[i] + '.js',function(js){
        js = js.replace(/wx\./gmi, 'my.');
        if(isComponent) js = js.replace('G.component({','G.component(Component,{')
        return js;
      })
      $.node.copyFile(fromPath + config.pages[i] + '.json',toPath + config.pages[i] + '.json');
      $.node.copyFile(fromPath + config.pages[i] + '.wxss',toPath + config.pages[i] + '.acss',function(wxss){
        return wxss.replace(/\.wxss/gmi,'.acss');
      })
      $.node.copyFile(fromPath + config.pages[i] + '.wxml',toPath + config.pages[i] + '.axml',function(wxml){
        //wx:转换
        wxml = wxml.replace(/\swx:/gmi, ' a:');
        //bind事件转on
        wxml = wxml.replace(/\sbind([a-z])([a-z,A-Z]+)=/gmi, function($0,$1,$2){
          return ' on' + $1.toUpperCase() + $2 + '=';
        });
        //组件传递事件
        wxml = wxml.replace(/\sbind:(\w+)=/gmi, function($0,$1){
          var first = $1.charAt(0).toUpperCase();
          $1 = first + $1.substring(1,$1.length);
          return ' on' + $1;
        });
        return wxml;
      })
    })(i)
  }
}
function build(from,to,_min,compile,config){
  min = _min;
  build_w_h(from + 'WeChat',to + 'H5',compile,config);
  build_w_a(from + 'WeChat',to + 'Alipay',compile,config);
  build_a_h(from + 'Alipay',to + 'H5',compile,config);
}
if(process.argv[2] == 'compile'){
  build('./','./',process.argv[3] == '-min',true);
}else{
  module.exports = build;
}