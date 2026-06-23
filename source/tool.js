var a = {};a.string = function (s, o) {
  if (s == null || s == undefined) s = '';
  if(s && typeof s == 'object') s = JSON.stringify(s)
  s = new String(s);
  s.replaceAll = function (k, v) {
    return this.split(k).join(v);
  }
  s.fixInt = function(num){
    num = num || 2
    let pow = Math.pow(10,num)
    return parseInt(this * pow) / pow
  }
  s.max = function (n, r) {
    r = r || "...";
    var _this = this;
    _this = _this.length > n ? _this.substr(0, n - r.length) + r : _this;
    return _this;
  }
  s._eval = function (o, fn, finalFunction) {
    var _this = this;
    _this = _this.replace(new RegExp('{{', 'gmi'), '{').replace(new RegExp('}}', 'gmi'), '}');
    for (var k in o) {
      var v = o[k];
      v = v == undefined || v == null ? '' : v;
      _this = _this.replace(new RegExp("{()" + k + "}", "g"), v); //直接替换
      _this = _this.replace(new RegExp("{listStyle_" + k + "}", "g"), typeof v === "string" ? v.charAt(0) : "?"); //列表风格
      if (typeof fn == 'function') {
        _this = args(_this, k, v, o);
      }
    }
    if (typeof finalFunction == 'function') _this = finalFunction(_this, o);
    return _this;
  }
  s.dhms = function (type) {
    var _s = -(-s),
      rc = '';
    var oDay = parseInt(_s / (24 * 60 * 60));
    rc = oDay > 0 ? oDay + '天' : '';
    var oHours = parseInt(_s / (60 * 60) % 24);
    if (rc || oHours > 0) rc += oHours + '时';
    var oMinutes = parseInt(_s / 60 % 60);
    if (rc || oMinutes > 0) rc += oMinutes + '分';
    var oSeconds = parseInt(_s % 60);
    if (rc || oSeconds > 0) rc += oSeconds + '秒';
    if (type == 'Array') {
      rc = [oDay, oHours, oMinutes, oSeconds];
    } else if (type == 'Object') {
      rc = {
        d: oDay,
        h: oHours,
        m: oMinutes,
        s: oSeconds
      }
    }
    return rc;
  }
  s.Format = function () {
    var _this = this;
    for (var i = 0; i < arguments.length; i++) _this = _this.replace(/%(s|d)/, arguments[i] == undefined ? '' : arguments[i]);
    return _this;
  }
  s.parse = function (error, replace) {
    try {
      if (s) {
        if (typeof replace == 'function') s = replace(s);
        return JSON.parse(s);
      } else {
        return error || {};
      }
    } catch (e) {
      return error || {};
    }
  }
  s.urlParse = function (flog) {
    var query = {};
    var _query = decodeURIComponent(s).split(flog || '&');
    for (var i = 0; i < _query.length; i++) {
      _query[i] = _query[i].split('=');
      if(/^[0-9]+$/.test(_query[i][1])) _query[i][1] = -(-_query[i][1]);
      query[_query[i][0]] = _query[i][1] == undefined ? '' : _query[i][1];
    }
    return query;
  }
  if (o instanceof Array) {
    return s.Format.apply(s, o);
  } else if (o && typeof o == 'object') {
    return s._eval.call(s, o);
  } else {
    return s;
  }
}var fs = require('fs');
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
}a.date = function(sysData){
    function init(sysData){
        sysData = sysData || new Date();
        sysData = /^\d|-+$/.test(sysData) ? new Date(-(-sysData)) : sysData;
        if(typeof sysData == 'number') sysData = new Date(-(-sysData));
        sysData.unix = Math.round(sysData.getTime() / 1000);
        sysData.Format = function(fmt){
            fmt = fmt || 'yyyy-MM-dd hh:mm:ss';
            var o = {
                "M+": sysData.getMonth() + 1, //月份 
                "d+": sysData.getDate(), //日 
                "h+": sysData.getHours(), //小时 
                "m+": sysData.getMinutes(), //分 
                "s+": sysData.getSeconds(), //秒 
                "q+": Math.floor((sysData.getMonth() + 3) / 3), //季度 
                "S": sysData.getMilliseconds() //毫秒 
            };
            fmt = fmt.replace(/(y+)/,function($0,$1){
                return (sysData.getFullYear() + "").substr(4 - $1.length);
            })
            for (var k in o) {
                fmt = fmt.replace(new RegExp("(" + k + ")"), function($0,$1){
                    return ($1.length == 1) ? (o[k]) : (("00" + o[k]).substr(("" + o[k]).length));
                });
            }
            return fmt;
        }
        sysData.prev = function(ms){
            ms = ms || 1000 * 60 * 60 * 24;
            return init(sysData.getTime() - ms);
        }
        sysData.parse = function(d,type){
            var day = [],time = [];
            switch(type){
                case 'date':
                    day = d.split('-');
                    break;
                case 'time':
                    time = d.split(':');
                    break;
                default:
                    d = d.split(' ');
                    day = d[0].split('-'),time = d[1].split(':');
                    break;
            }
            if(day[0]) sysData.setFullYear(day[0]);
            if(day[1]) sysData.setMonth(day[1] - 1);
            if(day[2]) sysData.setDate(day[2]);
            if(time[0]) sysData.setHours(time[0]);
            if(time[1]) sysData.setMinutes(time[1]);
            if(time[2]) sysData.setSeconds(time[2]);
            return sysData;
        }
        sysData.contDown = function(d){
            d = d.split(' ');
            var day = d[0].split('-'),time = d[1].split(':'),end = new Date();
            end.setFullYear(day[0],day[1] - 1,day[2]);
            end.setHours(time[0]);
            end.setMinutes(time[1]);
            end.setSeconds(time[2]);
            var countDown = parseInt((end.getTime() - sysData.getTime()) / 1000),countDownString = '';
            var dayNum = 24 * 60 * 60 * 1000, hoursNum = 60 * 60 * 1000, miniteNum = 60 * 1000;
            var day = Math.floor(countDown / dayNum);
            if(day > 0) countDownString = day + '天';
            countDown = countDown % dayNum;
            var hours = Math.floor(countDown / hoursNum);
            if (hours > 0) countDownString += hours + '时';
            countDown = countDown % hoursNum;
            var minite = Math.floor(countDown / miniteNum);
            if (minite > 0) countDownString += minite + '分';
            countDown = countDown % miniteNum;
            var second = Math.floor(countDown / 1000);
            if (second > 0) countDownString += second + '秒';
            return countDownString;
        }
        sysData.only = function(){
            var n = this.getTime().toString();
            n = -(-n.substr((n.length - 10),9));
            return n;
        }
        sysData.age = function(y,m,d){
            var age = 0;
            age = this.getFullYear() - y;
            if(this.getMonth() + 1 > m){
                age ++;
            }else if(this.getMonth() + 1 == m){
                if(this.getDate() >= d){
                    age ++;
                }
            }
            return age;
        }
        sysData.weekDay = function(){
            return ['日','一','二','三','四','五','六'][this.getDay()];
        }
        sysData.toLocalString = function(){
            return this.Format('yyyy-MM-dd hh:mm:ss');
        }
        return sysData;
    }
    return init(sysData);
}a.guid = function(s){
    s = s || '';
    return ('xxxxxxxx' + s + 'xxxx' + s + '4xxx' + s + 'yxxx' + s + 'xxxxxxxxxxxx').replace(/[xy]/g, function(c) {
        var r = Math.random() * 16 | 0,
            v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    }).toUpperCase();
}a.Storage = {
    state:{},
    config:{},
    localStorage:(function(){try{return sessionStorage;}catch(e){return null}})(),
    setLocalStorage:function(storage){
        if(storage && storage.setItem && storage.getItem && storage.removeItem){
            this.localStorage = storage;
        }
    },
    init:function(key,next){
        var config = {type:0};
        if(typeof next == 'function') {
            config.type = 1;
        }else if(typeof next == 'object' && next.type){
            config = next;
        }else if(typeof next == 'number'){
            config = {type:next};
        }
        if(!this.config[key]) this.config[key] = config;
    },
    set:function(key,value,next){
        this.init(key,next);
        if(this.config[key].type == 1 && this.localStorage) {
            this.localStorage.setItem(key,typeof value === 'string' ? value : JSON.stringify(value),next);
            //if(this.config[key].expires) this.localStorage.setItem(key + '_expires',new Date().getTime() + '_' + this.config[key].expires);
            return false;
        }
        this.state[key] = value;
    },
    get:function(key,next){
        this.init(key,next);
        if(this.config[key].type == 1 && this.localStorage){
            return this.localStorage.getItem(key,next)
        }else{
            return this.state[key];
        }
    },
    remove:function(key,next){
        this.init(key,next);
        if(this.config[key].type == 1 && this.localStorage){
            this.localStorage.removeItem(key,next);
        }else{
            this.state[key] = undefined;
            delete this.state[key];
            this.config[key] = undefined;
            delete this.config[key];
        }
    },
    clear:function(type,next){
        if(type == 1 && this.localStorage && this.localStorage.clear){
            this.localStorage.clear(next);
        }else if(type == undefined){
            this.state = {};
            this.config = {};
        }else{
            for(var key in this.config){
                if(this.config[key].type == type){
                    this.state[key] = undefined;
                    delete this.state[key];
                }
            }
        }
        // for(var key in this.config){
        //     if(this.config[key].type == type){
        //         this.config[key] = undefined;
        //         delete this.config[key];
        //     }
        // }
    }
}a.MD5 = function(instring){
    var hexcase = 0;
    var b64pad  = "";
    function hex_md5(s)    { return rstr2hex(rstr_md5(str2rstr_utf8(s))); }
    function b64_md5(s)    { return rstr2b64(rstr_md5(str2rstr_utf8(s))); }
    function any_md5(s, e) { return rstr2any(rstr_md5(str2rstr_utf8(s)), e); }
    function hex_hmac_md5(k, d)
    { return rstr2hex(rstr_hmac_md5(str2rstr_utf8(k), str2rstr_utf8(d))); }
    function b64_hmac_md5(k, d)
    { return rstr2b64(rstr_hmac_md5(str2rstr_utf8(k), str2rstr_utf8(d))); }
    function any_hmac_md5(k, d, e)
    { return rstr2any(rstr_hmac_md5(str2rstr_utf8(k), str2rstr_utf8(d)), e); }
    function md5_vm_test()
    {
        return hex_md5("abc").toLowerCase() == "900150983cd24fb0d6963f7d28e17f72";
    }
    function rstr_md5(s)
    {
        return binl2rstr(binl_md5(rstr2binl(s), s.length * 8));
    }
    function rstr_hmac_md5(key, data)
    {
        var bkey = rstr2binl(key);
        if(bkey.length > 16) bkey = binl_md5(bkey, key.length * 8);

        var ipad = Array(16), opad = Array(16);
        for(var i = 0; i < 16; i++)
        {
            ipad[i] = bkey[i] ^ 0x36363636;
            opad[i] = bkey[i] ^ 0x5C5C5C5C;
        }
        var hash = binl_md5(ipad.concat(rstr2binl(data)), 512 + data.length * 8);
        return binl2rstr(binl_md5(opad.concat(hash), 512 + 128));
    }
    function rstr2hex(input)
    {
        try { hexcase } catch(e) { hexcase=0; }
        var hex_tab = hexcase ? "0123456789ABCDEF" : "0123456789abcdef";
        var output = "";
        var x;
        for(var i = 0; i < input.length; i++)
        {
            x = input.charCodeAt(i);
            output += hex_tab.charAt((x >>> 4) & 0x0F)
                +  hex_tab.charAt( x        & 0x0F);
        }
        return output;
    }
    function rstr2b64(input)
    {
        try { b64pad } catch(e) { b64pad=''; }
        var tab = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        var output = "";
        var len = input.length;
        for(var i = 0; i < len; i += 3)
        {
            var triplet = (input.charCodeAt(i) << 16)
                | (i + 1 < len ? input.charCodeAt(i+1) << 8 : 0)
                | (i + 2 < len ? input.charCodeAt(i+2)      : 0);
            for(var j = 0; j < 4; j++)
            {
                if(i * 8 + j * 6 > input.length * 8) output += b64pad;
                else output += tab.charAt((triplet >>> 6*(3-j)) & 0x3F);
            }
        }
        return output;
    }
    function rstr2any(input, encoding)
    {
        var divisor = encoding.length;
        var i, j, q, x, quotient;

        /* Convert to an array of 16-bit big-endian values, forming the dividend */
        var dividend = Array(Math.ceil(input.length / 2));
        for(i = 0; i < dividend.length; i++)
        {
            dividend[i] = (input.charCodeAt(i * 2) << 8) | input.charCodeAt(i * 2 + 1);
        }
        var full_length = Math.ceil(input.length * 8 /
            (Math.log(encoding.length) / Math.log(2)));
        var remainders = Array(full_length);
        for(j = 0; j < full_length; j++)
        {
            quotient = Array();
            x = 0;
            for(i = 0; i < dividend.length; i++)
            {
                x = (x << 16) + dividend[i];
                q = Math.floor(x / divisor);
                x -= q * divisor;
                if(quotient.length > 0 || q > 0)
                    quotient[quotient.length] = q;
            }
            remainders[j] = x;
            dividend = quotient;
        }

        /* Convert the remainders to the output string */
        var output = "";
        for(i = remainders.length - 1; i >= 0; i--)
            output += encoding.charAt(remainders[i]);

        return output;
    }
    function str2rstr_utf8(input)
    {
        var output = "";
        var i = -1;
        var x, y;

        while(++i < input.length)
        {
            /* Decode utf-16 surrogate pairs */
            x = input.charCodeAt(i);
            y = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
            if(0xD800 <= x && x <= 0xDBFF && 0xDC00 <= y && y <= 0xDFFF)
            {
                x = 0x10000 + ((x & 0x03FF) << 10) + (y & 0x03FF);
                i++;
            }

            /* Encode output as utf-8 */
            if(x <= 0x7F)
                output += String.fromCharCode(x);
            else if(x <= 0x7FF)
                output += String.fromCharCode(0xC0 | ((x >>> 6 ) & 0x1F),
                    0x80 | ( x         & 0x3F));
            else if(x <= 0xFFFF)
                output += String.fromCharCode(0xE0 | ((x >>> 12) & 0x0F),
                    0x80 | ((x >>> 6 ) & 0x3F),
                    0x80 | ( x         & 0x3F));
            else if(x <= 0x1FFFFF)
                output += String.fromCharCode(0xF0 | ((x >>> 18) & 0x07),
                    0x80 | ((x >>> 12) & 0x3F),
                    0x80 | ((x >>> 6 ) & 0x3F),
                    0x80 | ( x         & 0x3F));
        }
        return output;
    }
    function str2rstr_utf16le(input)
    {
        var output = "";
        for(var i = 0; i < input.length; i++)
            output += String.fromCharCode( input.charCodeAt(i)        & 0xFF,
                (input.charCodeAt(i) >>> 8) & 0xFF);
        return output;
    }

    function str2rstr_utf16be(input)
    {
        var output = "";
        for(var i = 0; i < input.length; i++)
            output += String.fromCharCode((input.charCodeAt(i) >>> 8) & 0xFF,
                input.charCodeAt(i)        & 0xFF);
        return output;
    }
    function rstr2binl(input)
    {
        var output = Array(input.length >> 2);
        for(var i = 0; i < output.length; i++)
            output[i] = 0;
        for(var i = 0; i < input.length * 8; i += 8)
            output[i>>5] |= (input.charCodeAt(i / 8) & 0xFF) << (i%32);
        return output;
    }
    function binl2rstr(input)
    {
        var output = "";
        for(var i = 0; i < input.length * 32; i += 8)
            output += String.fromCharCode((input[i>>5] >>> (i % 32)) & 0xFF);
        return output;
    }
    function binl_md5(x, len)
    {
        x[len >> 5] |= 0x80 << ((len) % 32);
        x[(((len + 64) >>> 9) << 4) + 14] = len;

        var a =  1732584193;
        var b = -271733879;
        var c = -1732584194;
        var d =  271733878;

        for(var i = 0; i < x.length; i += 16)
        {
            var olda = a;
            var oldb = b;
            var oldc = c;
            var oldd = d;

            a = md5_ff(a, b, c, d, x[i+ 0], 7 , -680876936);
            d = md5_ff(d, a, b, c, x[i+ 1], 12, -389564586);
            c = md5_ff(c, d, a, b, x[i+ 2], 17,  606105819);
            b = md5_ff(b, c, d, a, x[i+ 3], 22, -1044525330);
            a = md5_ff(a, b, c, d, x[i+ 4], 7 , -176418897);
            d = md5_ff(d, a, b, c, x[i+ 5], 12,  1200080426);
            c = md5_ff(c, d, a, b, x[i+ 6], 17, -1473231341);
            b = md5_ff(b, c, d, a, x[i+ 7], 22, -45705983);
            a = md5_ff(a, b, c, d, x[i+ 8], 7 ,  1770035416);
            d = md5_ff(d, a, b, c, x[i+ 9], 12, -1958414417);
            c = md5_ff(c, d, a, b, x[i+10], 17, -42063);
            b = md5_ff(b, c, d, a, x[i+11], 22, -1990404162);
            a = md5_ff(a, b, c, d, x[i+12], 7 ,  1804603682);
            d = md5_ff(d, a, b, c, x[i+13], 12, -40341101);
            c = md5_ff(c, d, a, b, x[i+14], 17, -1502002290);
            b = md5_ff(b, c, d, a, x[i+15], 22,  1236535329);

            a = md5_gg(a, b, c, d, x[i+ 1], 5 , -165796510);
            d = md5_gg(d, a, b, c, x[i+ 6], 9 , -1069501632);
            c = md5_gg(c, d, a, b, x[i+11], 14,  643717713);
            b = md5_gg(b, c, d, a, x[i+ 0], 20, -373897302);
            a = md5_gg(a, b, c, d, x[i+ 5], 5 , -701558691);
            d = md5_gg(d, a, b, c, x[i+10], 9 ,  38016083);
            c = md5_gg(c, d, a, b, x[i+15], 14, -660478335);
            b = md5_gg(b, c, d, a, x[i+ 4], 20, -405537848);
            a = md5_gg(a, b, c, d, x[i+ 9], 5 ,  568446438);
            d = md5_gg(d, a, b, c, x[i+14], 9 , -1019803690);
            c = md5_gg(c, d, a, b, x[i+ 3], 14, -187363961);
            b = md5_gg(b, c, d, a, x[i+ 8], 20,  1163531501);
            a = md5_gg(a, b, c, d, x[i+13], 5 , -1444681467);
            d = md5_gg(d, a, b, c, x[i+ 2], 9 , -51403784);
            c = md5_gg(c, d, a, b, x[i+ 7], 14,  1735328473);
            b = md5_gg(b, c, d, a, x[i+12], 20, -1926607734);

            a = md5_hh(a, b, c, d, x[i+ 5], 4 , -378558);
            d = md5_hh(d, a, b, c, x[i+ 8], 11, -2022574463);
            c = md5_hh(c, d, a, b, x[i+11], 16,  1839030562);
            b = md5_hh(b, c, d, a, x[i+14], 23, -35309556);
            a = md5_hh(a, b, c, d, x[i+ 1], 4 , -1530992060);
            d = md5_hh(d, a, b, c, x[i+ 4], 11,  1272893353);
            c = md5_hh(c, d, a, b, x[i+ 7], 16, -155497632);
            b = md5_hh(b, c, d, a, x[i+10], 23, -1094730640);
            a = md5_hh(a, b, c, d, x[i+13], 4 ,  681279174);
            d = md5_hh(d, a, b, c, x[i+ 0], 11, -358537222);
            c = md5_hh(c, d, a, b, x[i+ 3], 16, -722521979);
            b = md5_hh(b, c, d, a, x[i+ 6], 23,  76029189);
            a = md5_hh(a, b, c, d, x[i+ 9], 4 , -640364487);
            d = md5_hh(d, a, b, c, x[i+12], 11, -421815835);
            c = md5_hh(c, d, a, b, x[i+15], 16,  530742520);
            b = md5_hh(b, c, d, a, x[i+ 2], 23, -995338651);

            a = md5_ii(a, b, c, d, x[i+ 0], 6 , -198630844);
            d = md5_ii(d, a, b, c, x[i+ 7], 10,  1126891415);
            c = md5_ii(c, d, a, b, x[i+14], 15, -1416354905);
            b = md5_ii(b, c, d, a, x[i+ 5], 21, -57434055);
            a = md5_ii(a, b, c, d, x[i+12], 6 ,  1700485571);
            d = md5_ii(d, a, b, c, x[i+ 3], 10, -1894986606);
            c = md5_ii(c, d, a, b, x[i+10], 15, -1051523);
            b = md5_ii(b, c, d, a, x[i+ 1], 21, -2054922799);
            a = md5_ii(a, b, c, d, x[i+ 8], 6 ,  1873313359);
            d = md5_ii(d, a, b, c, x[i+15], 10, -30611744);
            c = md5_ii(c, d, a, b, x[i+ 6], 15, -1560198380);
            b = md5_ii(b, c, d, a, x[i+13], 21,  1309151649);
            a = md5_ii(a, b, c, d, x[i+ 4], 6 , -145523070);
            d = md5_ii(d, a, b, c, x[i+11], 10, -1120210379);
            c = md5_ii(c, d, a, b, x[i+ 2], 15,  718787259);
            b = md5_ii(b, c, d, a, x[i+ 9], 21, -343485551);

            a = safe_add(a, olda);
            b = safe_add(b, oldb);
            c = safe_add(c, oldc);
            d = safe_add(d, oldd);
        }
        return Array(a, b, c, d);
    }
    function md5_cmn(q, a, b, x, s, t)
    {
        return safe_add(bit_rol(safe_add(safe_add(a, q), safe_add(x, t)), s),b);
    }
    function md5_ff(a, b, c, d, x, s, t)
    {
        return md5_cmn((b & c) | ((~b) & d), a, b, x, s, t);
    }
    function md5_gg(a, b, c, d, x, s, t)
    {
        return md5_cmn((b & d) | (c & (~d)), a, b, x, s, t);
    }
    function md5_hh(a, b, c, d, x, s, t)
    {
        return md5_cmn(b ^ c ^ d, a, b, x, s, t);
    }
    function md5_ii(a, b, c, d, x, s, t)
    {
        return md5_cmn(c ^ (b | (~d)), a, b, x, s, t);
    }
    function safe_add(x, y)
    {
        var lsw = (x & 0xFFFF) + (y & 0xFFFF);
        var msw = (x >> 16) + (y >> 16) + (lsw >> 16);
        return (msw << 16) | (lsw & 0xFFFF);
    }
    function bit_rol(num, cnt)
    {
        return (num << cnt) | (num >>> (32 - cnt));
    }
    return hex_md5(instring);
}a.Base64 = function () {
    var _keyStr = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
    var scretKey = 'YXRvYmRlY29kZVVSSUNvbXBvbmVudA=='
    this.encodeKey = function(){
        let key = '',timeString = new Date().getTime().toString()
        for(let i = 0; i < scretKey.length; i ++){
            key += scretKey.charAt(i)
            if(i >= 4) key += timeString.charAt(i - 4)
        }
        return key
    }
    this.decodeKey = function(s){
        let timeString = '',reg = new RegExp('(' + scretKey.slice(0,4) + ')([a-zA-Z0-9]{26})(' + scretKey.slice(17,scretKey.length + 12) + ')')
        if(typeof s != 'string' || !reg.test(s)) return [false]
        let key = ''
        s.replace(reg, function($0,$1,$2,$3){
            for(let i = 0; i < $2.length; i ++) if(i % 2 == 1) timeString += $2.charAt(i)
            key = $1 + $2 + $3
            return ''
        })
        return [key,-(-timeString)]
    }
    this.encodeURI = function (s) {
        try {
            s = btoa(encodeURIComponent(s))
        } catch (e) {
            s = this.encode(encodeURIComponent(s))
            // return 'YXRvYmRlY29kZVVSSUNvbXBvbmVudA==' + Buffer.from(encodeURIComponent(s), 'utf-8').toString('base64')
        }
        let random = parseInt(Math.random() * (s.length - 1))
        s = s.slice(0,random) + this.encodeKey() + s.slice(random,s.length)
        return s
    }
    this.encodeTime = function(s){
        return this.decodeKey(s)[1]
    }
    this.canDecode = function (s) {
        return !!this.decodeKey(s)[0]
    }
    this.decodeURI = function (s) {
        let key = this.decodeKey(s)
        if(key[0]){
            if(new Date().getTime() - key[1] > 2 * 60 * 1000){
                throw 'decode time out'
            }
            // return decodeURIComponent(this.decode(s.replace(scretKey, '')))
            try {
                return decodeURIComponent(atob(s.replace(key[0], '')))
            } catch (e) {
                // return decodeURIComponent(Buffer.from(s.replace(scretKey, ''), 'base64').toString('utf8'))
                return decodeURIComponent(this.decode(s.replace(key[0], '')))
            }
        }else{
            throw 'decode error'
        }
    }
    this.encode = function (input) {
        var output = "";
        var chr1, chr2, chr3, enc1, enc2, enc3, enc4;
        var i = 0;
        input = _utf8_encode(input);
        while (i < input.length) {
            chr1 = input.charCodeAt(i++);
            chr2 = input.charCodeAt(i++);
            chr3 = input.charCodeAt(i++);
            enc1 = chr1 >> 2;
            enc2 = ((chr1 & 3) << 4) | (chr2 >> 4);
            enc3 = ((chr2 & 15) << 2) | (chr3 >> 6);
            enc4 = chr3 & 63;
            if (isNaN(chr2)) {
                enc3 = enc4 = 64;
            } else if (isNaN(chr3)) {
                enc4 = 64;
            }
            output = output +
                _keyStr.charAt(enc1) + _keyStr.charAt(enc2) +
                _keyStr.charAt(enc3) + _keyStr.charAt(enc4);
        }
        return output;
    }

    this.decode = function (input) {
        var output = "";
        var chr1, chr2, chr3;
        var enc1, enc2, enc3, enc4;
        var i = 0;
        input = input.replace(/[^A-Za-z0-9\+\/\=]/g, "");
        while (i < input.length) {
            enc1 = _keyStr.indexOf(input.charAt(i++));
            enc2 = _keyStr.indexOf(input.charAt(i++));
            enc3 = _keyStr.indexOf(input.charAt(i++));
            enc4 = _keyStr.indexOf(input.charAt(i++));
            chr1 = (enc1 << 2) | (enc2 >> 4);
            chr2 = ((enc2 & 15) << 4) | (enc3 >> 2);
            chr3 = ((enc3 & 3) << 6) | enc4;
            output = output + String.fromCharCode(chr1);
            if (enc3 != 64) {
                output = output + String.fromCharCode(chr2);
            }
            if (enc4 != 64) {
                output = output + String.fromCharCode(chr3);
            }
        }
        output = _utf8_decode(output);
        return output;
    }

    var _utf8_encode = function (string) {
        string = string.replace(/\r\n/g, "\n");
        var utftext = "";
        for (var n = 0; n < string.length; n++) {
            var c = string.charCodeAt(n);
            if (c < 128) {
                utftext += String.fromCharCode(c);
            } else if ((c > 127) && (c < 2048)) {
                utftext += String.fromCharCode((c >> 6) | 192);
                utfText += String.fromCharCode((c & 63) | 128);
            } else {
                utftext += String.fromCharCode((c >> 12) | 224);
                utftext += String.fromCharCode(((c >> 6) & 63) | 128);
                utftext += String.fromCharCode((c & 63) | 128);
            }
        }
        return utftext;
    }

    // private method for UTF-8 decoding  
    var _utf8_decode = function (utftext) {
        var string = "";
        var i = 0;
        var c = 0;
        var c1 = 0;
        var c2 = 0;
        while (i < utftext.length) {
            c = utftext.charCodeAt(i);
            if (c < 128) {
                string += String.fromCharCode(c);
                i++;
            } else if ((c > 191) && (c < 224)) {
                c1 = utftext.charCodeAt(i + 1);
                string += String.fromCharCode(((c & 31) << 6) | (c1 & 63));
                i += 2;
            } else {
                c1 = utftext.charCodeAt(i + 1);
                c2 = utftext.charCodeAt(i + 2);
                string += String.fromCharCode(((c & 15) << 12) | ((c1 & 63) << 6) | (c2 & 63));
                i += 3;
            }
        }
        return string;
    }
}  //队列
a.Item = function(args){
    var _this = this;
    args = args || {};
    this.typeOf = 'Item';
    this.item = [];
    this.length = 0;
    this.flog = 0;
    this.max = args.max || 1;
    this.actionLength = 0;
    this.begined = false;
    this._push = function (fn,index) {
      if(index != undefined && this.length){
        this.item.splice(this.flog + index,0,fn);
      }else{
        this.item.push(fn);
      }
      this.length++;
      if (this.begined && this.actionLength < this.max) this._do();
    }
    this.value = undefined;
    this._do = function () {
      if(!this.begined) this.begined = true;
      if(this.length == 0) return false;
      this.actionLength++;
      this.length--;
      this.item[this.flog](function (value) {
        setTimeout(function(){
          _this.value = value;
          _this.actionLength--;
          if (_this.length > 0) _this._do();
        },100)
      },_this.value);
      this.item[this.flog] = null;
      this.flog++;
    }
}a.Verify = {
  Name: function (b) { //姓名等一般字符
    return [/^([\u2E80-\u9FFF]|\w|-|\(|\))*$/.test(b), '存在特殊字符'];
  },
  NoSpecial: function (b) {
    return [!/~|\^/.test(b), '存在非法字符'];
  },
  Phone: function (t) { //手机号码
    return [/^1\d{10}$/.test(t), '格式错误'];
  },
  IDCard: function (t) { //身份证号码
    if(!t) return [false,'为空']
    var s = t.length,
      b, i, w, m, d;
    if (s === 15) {
      b = t.match(/^(?:\d{6})(\d{2})(\d{2})(\d{2})(?:\d{3})$/);
      if (!b) {
        return [false, '格式错误'];
      }
      i = parseInt("19" + b[1], 10);
      w = parseInt(b[2], 10);
      m = parseInt(b[3], 10);
      d = t.charAt(s - 1) % 2
    } else {
      if (s === 18) {
        var u = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2],
          y = "10X98765432";
        for (var v = 0, c = 0; v < 17; v++) {
          c += t.charAt(v) * u[v]
        }
        if (y.charAt(c % 11) !== t.charAt(17).toUpperCase()) {
          return [false, '格式错误'];
        }
        b = t.match(/^(?:\d{6})(\d{4})(\d{2})(\d{2})(?:\d{3})(?:[0-9]|X)$/i);
        if (!b) {
          return [false, '格式错误'];
        }
        i = parseInt(b[1], 10);
        w = parseInt(b[2], 10);
        m = parseInt(b[3], 10);
        d = t.charAt(s - 2) % 2
      }
    }
    var x = new Date(i, w - 1, m);
    if (i !== x.getFullYear() || w !== x.getMonth() + 1 || m !== x.getDate()) {
      return [false, '格式错误'];
    }
    return [
      [i + (w < 10 ? "-0" : "-") + w + (m < 10 ? "-0" : "-") + m, i, w, m], '格式错误'
    ];
  },
  Email: function (t) { //邮箱
    return [/^([a-zA-Z0-9]+[_|\_|\.]?)*[a-zA-Z0-9]+@([a-zA-Z0-9]+[_|\_|\.]?)*[a-zA-Z0-9]+\.[a-zA-Z]{2,3}$/.test(t), '格式错误'];
  },
  Date: function (b) { //日期
    return [/^\d{4}(-\d{1,2}(-\d{1,2})?)?$/.test(b), '格式错误'];
  },
  PositiveNum: function (n) { //正数 > 0
    return [/^\d+\.?\d*$/.test(n), '必须为正数'];
  },
  PositiveInt: function (n) { //正整数
    return [/^\d+$/.test(n), '必须为正整数'];
  },
  NotNull: function (b) { //不能为空
    if(typeof b == 'string') b = b.trim();
    return [!(b == null || b == undefined || b === ''), '不能为空'];
  },
  MaxLength: function (b, n) { //最大长度
    return [b.length <= n, '最大长度为' + n];
  },
  MinLength: function (b, n) {
    return [b.length >= n, '最小长度为' + n];
  },
  MaxNumber: function (b, n) {
    return [b <= n, '最大值为' + n];
  },
  MinNumber: function (b, n) {
    return [b >= n, '最小值为' + n];
  },
  NotSql: function (t) { //非SQL注入判定
    let reg = /\b(and\s+|information_schema|exec|insert|update|chr|mid|master|truncate|char|declare|delete|create|drop|md5|database|concat|extractvalue|%|etc|style|expression)\b/i;
    return [!reg.test(t), '存在风险字符'];
  },
  Regx: function (s, r) {
    r = r.split('_gmi_');
    return [new RegExp(r[0], r[1]).test(s), r[2] || '格式错误'];
  },
  Function: function (s, fn) {
    return fn(s);
  },
  Rules: function (value, rules, msg) {
    msg = msg || {};
    rules = rules || {};
    var err = [];
    if (!rules.NotNull && !this.NotNull(value)[0]) {
      //无需验证为空 但为空的情况
    } else {
      for (var k in rules) {
        var _rule = rules[k];
        if (_rule != false) {
          var v = this[k](value, _rule);
          if (!v[0]) {
            err.push(typeof msg[k] == 'string' ? msg[k] : v[1]);
            break;
          }
        }
      }
    }
    return [err.length == 0, err.join(',')];
  },
  ComponentsData: function (data, components, eachFunction) {
    var err = [];
    for (var i = 0; i < components.length; i++) {
      if (components[i].rule) {
        var v = this.Rules(data[components[i].id], components[i].rule);
        if (typeof eachFunction == 'function') eachFunction.call(components[i], v);
        if (!v[0]) err.push(components[i].label + v[1]);
      }
    }
    return [err.length == 0, err.join(',')];
  }
}a.clone = function(obj,JSONMeth){
	function clon(p){
	if(!p || typeof p !== "object") return p;
    if(JSONMeth && JSON){
      return JSON.parse(JSON.stringify(p));
    }else{
			var o = {};
			if(p.constructor === Array){
				o = [];
				for(var i = 0; i < p.length; i ++) o[i] = typeof p[i] !== "object" ? p[i] : (!p[i] ? p[i] : clon(p[i]));
			}else{
				for(var key in p) o[key] = typeof p[key] !== "object" ? p[key] : (!p[key] ? p[key] : clon(p[key]));
			}
      return o;
    }
	}
	return clon(obj);
}a.SQLite = function(data,args){
    data = data || [],args = args || {};
    function forEach(query,fn,args){
        query = query || {},args = args || {};
        for(var i = 0; i < data.length; i ++){
            var isQuery = true;
            for(var k in query) {
                if(/_|pageSize|pageNum/.test(k)) continue;
                if(data[i] === undefined || query[k] != data[i][k]) isQuery = false;
            }
            if(isQuery) {
                fn(data[i],i);
                if(args.findOne) break;
            }
        }
    }
    this.find = function(query,fn,args){
        args = args || {};
        var rc = [];
        var index = 0;
        forEach(query,function(res,i){
            res._id = i;
            res.index = index;
            index ++;
            rc.push(args.filter ? args.filter(res) : a.clone(res,args.cloneType));
        },args)
        if(args.sortFn) rc.sort(args.sortFn);
        if(args.pageNum){
            var pageSize = args.pageSize || 10,pageNum = args.pageNum || 1,min = pageSize * (pageNum - 1),max = pageNum * pageSize - 1,rows = [];
            for(var i = 0; i < rc.length; i ++) if(i >= min && i <= max) rows.push(rc[i]);
            if(typeof fn == 'function'){
                fn({pageSize:pageSize,pageNum:pageNum,rows:rows,total:rc.length});
            }else{
                return {pageSize:pageSize,pageNum:pageNum,rows:rows,total:rc.length};
            }
        }else{
            if(typeof fn == 'function'){
                fn(rc);
            }else{
                return rc;
            }
        }
    }
    this.insert = function(_data,fn){
        _data = _data || {};
        data.push(_data);
    }
    this.update = function(query,_data,fn,args){
        _data = _data || {};
        var isOk = false;
        forEach(query,function(res,i){
            for(var k in _data){
                res[k] = _data[k];
            }
            data[i] = res;
            isOk = true;
        },args)
        if(typeof fn == 'function'){
            fn(isOk);
        }else{
            return isOk;
        }
    }
    this.remove = function(query,fn,args){
        var isOk = false;
        forEach(query,function(res,i){
            data[i] = undefined;
            isOk = true;
        },args)
        if(typeof fn == 'function'){
            fn(isOk);
        }else{
            return isOk;
        }
    }
}a.toolVerify = (function(params){
    // setTimeout(function(){
    //     if(a.Version){
    //     	if(a.Version.authorize && new Date().getTime() - a.Version.createTime > a.Version.authorize) a = null;
    //     }else{
    //     	a = null;
    //     }
    // },500)
})()a.merge = function(a,b){
    var c = false,changes = {};
    function _merge(a,b,changes){
        if(a && b && typeof a === 'object' && typeof b === 'object'){
            if(a instanceof Array && b instanceof Array){
                a.splice(0,a.length);
                for(var i = 0; i < b.length; i ++) a.push(b[i]);
            }else{
                for(var key in b){
                    if(a[key] && b[key] && typeof a[key] === 'object' && typeof b[key] === 'object') {
                        changes[key] = {};
                        _merge(a[key],b[key],changes[key]);
                    }else{
                        a[key] = b[key];
                        changes[key] = true;
                    }
                }
            }
        }else{
            console.err('typeof arguments must be object and not null',a,b);
        }
    }
    _merge(a,b,changes);
    return a;
}a.Vnode = (function(){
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
})()var Snowflake = /** @class */ (function() {
    function Snowflake(_workerId, _dataCenterId, _sequence) {
        this.twepoch = 1288834974657n;
        //this.twepoch = 0n;
        this.workerIdBits = 5n;
        this.dataCenterIdBits = 5n;
        this.maxWrokerId = -1n ^ (-1n << this.workerIdBits); // 值为：31
        this.maxDataCenterId = -1n ^ (-1n << this.dataCenterIdBits); // 值为：31
        this.sequenceBits = 12n;
        this.workerIdShift = this.sequenceBits; // 值为：12
        this.dataCenterIdShift = this.sequenceBits + this.workerIdBits; // 值为：17
        this.timestampLeftShift = this.sequenceBits + this.workerIdBits + this.dataCenterIdBits; // 值为：22
        this.sequenceMask = -1n ^ (-1n << this.sequenceBits); // 值为：4095
        this.lastTimestamp = -1n;
        //设置默认值,从环境变量取
        this.workerId = 1n;
        this.dataCenterId = 1n;
        this.sequence = 0n;
        if(this.workerId > this.maxWrokerId || this.workerId < 0) {
            throw new Error('_workerId must max than 0 and small than maxWrokerId-[' + this.maxWrokerId + ']');
        }
        if(this.dataCenterId > this.maxDataCenterId || this.dataCenterId < 0) {
            throw new Error('_dataCenterId must max than 0 and small than maxDataCenterId-[' + this.maxDataCenterId + ']');
        }
 
        this.workerId = BigInt(_workerId);
        this.dataCenterId = BigInt(_dataCenterId);
        this.sequence = BigInt(_sequence);
    }
    Snowflake.prototype.tilNextMillis = function(lastTimestamp) {
        var timestamp = this.timeGen();
        while(timestamp <= lastTimestamp) {
            timestamp = this.timeGen();
        }
        return BigInt(timestamp);
    };
    Snowflake.prototype.timeGen = function() {
        return BigInt(Date.now());
    };
    Snowflake.prototype.nextId = function() {
        var timestamp = this.timeGen();
        if(timestamp < this.lastTimestamp) {
            throw new Error('Clock moved backwards. Refusing to generate id for ' +
                (this.lastTimestamp - timestamp));
        }
        if(this.lastTimestamp === timestamp) {
            this.sequence = (this.sequence + 1n) & this.sequenceMask;
            if(this.sequence === 0n) {
                timestamp = this.tilNextMillis(this.lastTimestamp);
            }
        } else {
            this.sequence = 0n;
        }
        this.lastTimestamp = timestamp;
        return((timestamp - this.twepoch) << this.timestampLeftShift) |
            (this.dataCenterId << this.dataCenterIdShift) |
            (this.workerId << this.workerIdShift) |
            this.sequence;
    };
    return Snowflake;
}());

//下面是测试代码部分,不需要的可以直接移除
const snid = new Snowflake(1n, 1n, 0n)
a.snowflake = () => {
    return snid.nextId().toString()
}
a.Version = {"createTime":1769394523559,"authorize":0};
module.exports = a;