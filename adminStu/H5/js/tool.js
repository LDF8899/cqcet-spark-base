var Y = {};
(function (a) {
a.string = function (s, o) {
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
}a.merge = function(a,b){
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
}//队列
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
}//层级计数器 编程式函数 记忆
a.zIndex = (function(){
    var n = 0;
    return function(type){
        return (type || 4) * 10000 + (n ++);
    };
})()a.Base64 = function () {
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
}  a.Ajax = function(url,fn,args){
    var _$ = a;
    args = args || {};
    var _this = this;
    this.url = url;
    this.id = args.id || _$.zIndex();
    this.header = args.header || [];
    this.loading = args.loading || {};
    this.type = args.meth ? args.meth.toLowerCase() : 'GET';
    this.dataType = args.dataType || 'json';
    this.contentType = args.contentType || this.dataType == 'json' ? 'application/json' : 'application/x-www-form-urlencoded; charset=UTF-8';
    this.async = args.async === false ? false : true;
    this.data = args.data || {};
    this.progress = args.progress;
    this.cache = args.cache === false ? false : true;
    this.finalFn = fn;
    this.storage = args.storage || {};
    this.autoLogin = args.autoLogin || false;//拦截到登录失效时 是否自动登录
    if(args.storageName) this.storage.name = args.storageName;
    if(this.storage.name) _$.Storage.init(this.storage.name,this.storage);
    if(!_$.Storage.get('ajaxing')) _$.Storage.set('ajaxing',{});
    this.xhr = args.xhr || new XMLHttpRequest();
    if(_this.xhr.upload){
        _this.xhr.upload.onprogress = function (e) {
            if (e.lengthComputable && _this.progress) _this.progress(e);
        }
        _this.xhr.onload = function (e) {
            _this.complete(e);
        }
        _this.xhr.onabort = function (e) {
            if(_this.loading.close) _this.loading.close();
            _this.returnFn({errorMsg:_this.xhr.responseText ? _this.xhr.responseText : '请求中断'});
        }
        _this.xhr.onerror = function (e) {
            if(_this.loading.close) _this.loading.close();
            _this.returnFn({errorMsg:_this.xhr.responseText ? _this.xhr.responseText : '连接服务器失败'});
        }
    }else{
        _this.xhr.onreadystatechange = function(){
            if(_this.xhr.readyState == 4){
                _this.complete();
            }
        }
    }
    this.abort = function(){
        if(_this.xhr.onabort) _this.xhr.abort();
    }
    this.complete = function(res){
        if(_this.loading.close) _this.loading.close();
        if(_this.xhr.status == 404){
            this.returnFn({errorMsg:_this.xhr.statusText || '404'});
        }else{
            res = _this.xhr.responseText || res || '';
            if(this.dataType.toLowerCase() == 'json' && typeof res == 'string'){
                try{
                    let base64 = new _$.Base64()
                    if(base64.canDecode(res)) res = base64.decodeURI(res)
                    res = JSON.parse(res)
                }catch(e){
                    console.log(e)
                    res = {errorMsg:'返回数据格式错误'}
                }
            }
            var loginAction = _$.Storage.get('loginAction');
            if(loginAction && !args.noLoginAction) {
                loginAction.call(_this,res,function(res){
                    _this.returnFn('',res);
                })
            }else{
                _this.returnFn('',res);
            }
        }
    }
    this.actionKey = '';
    this.itemNext = '';
    this.returned = false;
    this.timeoutTimer = '';
    this.returnFn = function(err,res,storageReturn){
        if(this.timeoutTimer) {
            clearTimeout(this.timeoutTimer);
            this.timeoutTimer = '';
        }
        if(this.returned) return false;
        this.returned = true;
        if(err) {
            res = err;
            err.xhr = this.xhr;
        }
        if(!storageReturn && !res.errorMsg && this.storage.name){
            _$.Storage.set(this.storage.name,res);
        }
        this.finalFn(res,err,this.actionKey);
        if(this.itemNext) this.itemNext();
    }
    this.action = function(key,finalFn){
        try{
            this.returned = false;
            var beforeLoginAction = _$.Storage.get('beforeLoginAction');
            if(beforeLoginAction && !args.noBeforeLoginAction) beforeLoginAction.call(this);
            var url = _$.string(this.url)._eval(this.data).toString();
            this.actionKey = key;
            if(finalFn && typeof finalFn == 'function') this.finalFn = finalFn;
            var storageData = this.storage && this.storage.name && _$.Storage.get(this.storage.name);
            if(storageData){//从缓存获取
                this.returnFn('',storageData,true);
            }else{
                var dataString = '';
                if(this.data && this.data.constructor && (this.data.constructor.toString().indexOf('function FormData()') == 0 || this.data.constructor.toString().indexOf('function Blob()') == 0)){
                    dataString = this.data;
                    this.contentType = '';//文件上传去掉Content-Type
                }else{
                    if(this.cache && this.type.toUpperCase() == 'GET') this.data['_'] = (new Date()).getTime();
                    var theOne = true;
                    var data = _$.clone(this.data,true);
                    for(var k in data) {
                        if(data[k] === undefined) continue;
                        data[k] = encodeURI(typeof data[k] == 'object' ? JSON.stringify(data[k]) : data[k]);
                        if(theOne){
                            dataString += k + '=' + data[k];
                            theOne = false;
                        }else{
                            dataString += '&' + k + '=' + data[k];
                        }
                    }
                    if(args.urlQuery || this.type.toUpperCase() == 'GET' || this.type.toUpperCase() == 'DELETE'){
                        if(url.indexOf('?') == -1) url += '?';
                        url += (url.charAt(url.length - 1) == '?' ? '' : '&') + dataString;
                        dataString = '';
                    }
                    args.dataJson = args.dataJson == undefined ? true : args.dataJson;
                    if((this.type.toUpperCase() == 'POST' || this.type.toUpperCase() == 'PUT') && args.dataJson){
                        var dataEmpty = true;
                        for(var k in this.data) dataEmpty = false;
                        dataString = !dataEmpty ? JSON.stringify(this.data) : '';
                        this.contentType = 'application/json;charset=utf-8';
                    }
                }
                var item = '';
                if(args.Item == true){
                    item = _$.Storage.get('_ajaxItems');
                    if(!item){
                        item = new _$.Item({max:5});
                        _$.Storage.set('_ajaxItems',item);
                    }
                }else{
                    item = args.Item;
                }
                if(typeof item == 'object' && item.typeOf == 'Item'){
                    item._push(itemFn);
                }else{
                    itemFn();
                }
                function itemFn(next){
                    if(next) _this.itemNext = next;
                    if(_this.loading.open) _this.loading.open();
                    _this.xhr.open(_this.type, url,_this.async);
                    if(_this.contentType) _this.xhr.setRequestHeader('Content-Type', _this.contentType);
                    try{
                        if(args.unAjaxHeader !== true){
                            var ajaxHeader = _$.Storage.get('ajaxHeader');
                            for(i = 0; i < ajaxHeader.length; i++){
                                _this.xhr.setRequestHeader(ajaxHeader[i].key, ajaxHeader[i].value);
                            }
                        }
                    }catch(e){}
                    for(var i = 0; i < _this.header.length; i ++){
                        _this.xhr.setRequestHeader(_this.header[i].key, _this.header[i].value);
                    }
                    _this.xhr.send(dataString);
                    var timeout = args.timeout ? args.timeout : _$.Storage.get('ajaxTimeOut');
                    if(timeout > 0){
                        _this.timeoutTimer = setTimeout(function(){
                            if(_this.loading.close) _this.loading.close();
                            _this.returnFn({errorMsg:'请求超时'});
                        },timeout)
                    }
                }
            }
        }catch(e){
            console.log(e);
            _this.returnFn({errorMsg:'请求异常'});
        }
        
    }
    this.fetch = (url,args)=>{
        if(url) this.url = url
        if(args) {
            if(args.method) this.type = args.method
            if(args.body) this.data = args.body
            if(args.headers) for(let key in args.headers) this.header.push({key,value:args.headers[key]})
        }
        return new Promise(next => {
            this.action(null,(data)=>{
                next(data)
            })
        })
    }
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
}a.List = function (args) {
  args = args || {};
  this.idKey = args.idKey || 'id';
  this.pageSize = args.pageSize || 10;
  this.pageNum = args.pageNum || 1;
  this.total = args.total || 0;
  this.rows = args.rows || [];
  this.show = typeof args.showFn == 'function' ? args.showFn : function () {}
  this.disClicks = args.disClicks || '';
  this.SQLite = args.data ? new a.SQLite(args.data) : '';
  this.get = args.get || '';
  this.loadFn = '';
  this.res = {
    pageSize: 10,
    pageNum: 0,
    rows: [],
    total: 0
  };
  this.beforeLoadFn = args.beforeLoadFn || '';
  this.status = args.status || {
    allLoaded: false,
    loading: false,
    refreshing: false,
    noData: false,
    beforeLoad: true,
    loadErr: false
  }
  this.allChecked = args.allChecked || false;
  this.checkNum = args.checkNum || 0;
  this.init = function (args) {
    args = args || {};
    a.merge(this.status, {
      allLoaded: false,
      loading: false,
      refreshing: false,
      noData: false,
      beforeLoad: true,
      loadErr: false
    })
    this.allChecked = false;
    this.checkNum = 0;
    this.res = {};
    this.rows.splice(0, this.rows.length);
    if (args.rows) a.merge(this.rows, args.rows);
    this.pageSize = args.pageSize || 10;
    this.pageNum = args.pageNum || 1;
    this.total = args.total || 0;
  }
  this.refresh = function (fn, n) {
    if (this.status.loading) return false;
    if (this.status.refreshing) return false;
    this.pageNum = n || 1;
    this.status.refreshing = true;
    this.status.allLoaded = false;
    this.allChecked = false;
    this.checkNum = 0;
    this.load(fn);
  }
  this.load = function (fn) {
    var self = this;
    if (this.status.loading) return false;
    if (this.status.allLoaded) return false;
    if (!this.status.refreshing) this.status.loading = true;
    if (this.status.beforeLoad) this.status.beforeLoad = false;
    if (this.status.noData) this.status.noData = false;
    if (typeof this.beforeLoadFn == 'function') this.beforeLoadFn.call(this);
    if (this.SQLite) {
      this.SQLite.find(this.get.data, function (res) {
        setTimeout(function () {
          self.add(res, fn);
        }, 100)
      }, {
        pageNum: this.pageNum,
        pageSize: this.pageSize
      });
    } else if (this.get) {
      this.get.data.pageNum = this.pageNum;
      this.get.data.pageSize = this.pageSize;
      this.get.action('', function (res) {
        self.add(res, fn);
      })
    }
  }
  this.add = function (res, fn) {
    this.res = res;
    if (this.status.refreshing) this.rows.splice(0, this.rows.length);
    if (res && res.rows instanceof Array) {
      this.status.loadErr = false;
      this.total = res.total;
      if (res.rows.length > 0) {
        for (var i = 0; i < res.rows.length; i++) {
          if (typeof args.addDataChange == 'function') args.addDataChange.call(res.rows[i]);
          if (typeof args.dataFormat == 'function') args.dataFormat(res.rows[i]);
          if (this.disClicks && this.idKey && this.disClicks.indexOf('|' + res.rows[i][this.idKey] + '|') > -1) res.rows[i].disClick = true;
          res.rows[i].checked = res.rows[i].checked || false;
          this.rows.push(res.rows[i]);
        }
      }
      if (this.total == 0) this.status.noData = true;
      if (this.total == this.rows.length) this.status.allLoaded = true;
      this.pageNum++;
    } else {
      this.status.loadErr = true;
    }
    this.status.loading = false;
    this.status.refreshing = false;
    if (typeof this.show == 'function') this.show.call(this, this.getData(), 'add');
    if (typeof fn == 'function') fn.call(this);
  }
  this.checkn = function (n, fn) {
    if (this.status.loading || this.status.refreshing) return false;
    if (this.disClicks && this.disClicks.indexOf('|' + this.rows[n][this.idKey] + '|') > -1) return false;
    if (typeof fn == 'function') {
      if (fn.call(this, this.rows[n])) {
        this.rows[n].checked = !this.rows[n].checked;
        this.checkNum += this.rows[n].checked ? 1 : -1;
        this.allChecked = this.checkNum == this.rows.length;
        this.show.call(this, this.getData(), 'checkn');
      }
    } else {
      this.rows[n].checked = !this.rows[n].checked;
      this.checkNum += this.rows[n].checked ? 1 : -1;
      this.allChecked = this.checkNum == this.rows.length;
      this.show.call(this, this.getData(), 'checkn');
    }
  }
  this.checkAll = function (bool, fn) {
    if (this.status.loading || this.status.refreshing) return false;
    for (var i = 0; i < this.rows.length; i++) {
      if(typeof fn == 'function'){
        if(fn.call(this,this.rows[i])){
          if (this.disClicks && this.disClicks.indexOf('|' + this.rows[i][this.idKey] + '|') > -1) continue;
          this.rows[i].checked = !!bool;
        }
      }else{
        if (this.disClicks && this.disClicks.indexOf('|' + this.rows[i][this.idKey] + '|') > -1) continue;
        this.rows[i].checked = !!bool;
      }
    }
    this.allChecked = !!bool;
    this.checkNum = this.allChecked ? this.rows.length : 0;
    this.show.call(this, this.getData(), 'checkAll');
  }
  this.getData = function () {
    return {
      status: this.status,
      allChecked: this.allChecked,
      rows: this.rows,
      pageNum: this.pageNum,
      pageSize: this.pageSize,
      total: this.total,
      checkNum: this.checkNum
    }
  }
  this.val = function (s) {
    if (s) {
      for (var i = 0; i < this.rows.length; i++) {
        if (s[this.rows[i][this.idKey]]) {
          this.rows[i].checked = true;
          this.checkNum++;
        }
      }
      if (this.checkNum == this.rows.length) this.allChecked = true;
      this.show.call(this, this.getData(), 'val');
    } else {
      var rc = [];
      for (var i = 0; i < this.rows.length; i++)
        if (this.rows[i].checked) rc.push(this.rows[i]);
      return rc;
    }
  }
  //this.init(args);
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
})()a.Vue = (function(){
  var components = {};
  function _Vue(args){
    var _this = this;
    this.id = args.id || a.zIndex();
    this.created = args.created || function(){};
    this.mounted = args.mounted || function(){};
    this.dom = null;
    this._dom = args._dom;
    this.refs = {};
    this.$slots = args.slots;
    this.parent = args.parent;
    this.domToVnodeTree = function(dom){
      var rc = {
        tagName:dom.tagName,
        nodeType:dom.nodeType,
        nodeValue:dom.nodeValue,
        attributes:{},
        childNodes:[]
      }
      if(dom.nodeType == 1){
        if(dom.attributes.length > 0) {
          for(var i = 0; i < dom.attributes.length; i ++) {
            rc.attributes[dom.attributes[i].name] = dom.attributes[i].value;
          }
        }
        for(var i = 0; i < dom.childNodes.length; i ++) {
          rc.childNodes.push(this.domToVnodeTree(dom.childNodes[i]));
        }
      }
      return rc;
    }
    if(typeof args.el == 'string'){
      if(args.el.charAt(0) == '#'){
        var id = args.el.replace('#','');
        this._dom = document.getElementById(id);
        this.dom = this.domToVnodeTree(this._dom);
      }
    }else{
      var dom = document.createElement('div');
      dom.innerHTML = args.template || '';
      var node = dom.firstChild;
      while(node){
        if(node.nodeType == 1){
          this.dom = this.domToVnodeTree(node);
          node = null;
        }else{
          node = node.nextSibling;
        }
      }
    }
    for(var key in args.data) this[key] = args.data[key];
    for(var key in args.methods) _this[key] = args.methods[key];
    this.buildScript = function(_script,o){
      var ogobal = '';
      for(var key in o) ogobal += ',' + key + '=o["' + key + '"]';
      return '(function(){\rvar _this=o' + ogobal + ';\r' + _script + ';\r}).call(o)';
    }
    this.parseString = function(s,o){
      s = s.replace(/{{/g,'{').replace(/}}/g,'}');
      s = s.replace(new RegExp('{([^}]+)}','gmi'),function($0,$1){
        var _VALUE_ = '';
        eval(_this.buildScript('_VALUE_ = ' + $1,o));
        return _VALUE_;
      });
      return s;
    }
    this.addEventListener = function(dom,name,fun,bool){
      bool = bool || false;
      if(dom.addEventListener){
        dom.addEventListener(name,function(event){
          fun.call(dom,event || window.event);
        },bool);
      }else if(dom.attachEvent){
        dom.attachEvent('on' + name,function(event){
          fun.call(dom,event || window.event);
        },bool);
      }
    }
    this.parseAttr = function(dom,o,key,prefix){
      prefix = prefix || ':';
      var attr = dom.getAttribute(prefix + key),_VALUE_ = '';
      if(attr) eval(this.buildScript('_VALUE_=' + attr,o));
      switch(key){
        case 'style':
          if(typeof _VALUE_ == 'string'){
            dom.attributes['style'] = _VALUE_;
          }else if(typeof _VALUE_ == 'object' && _VALUE_){
            var styles = '';
            for(var k in _VALUE_){
              styles += k.replace(/([A-Z])/,function($0,$1){
                return '-' + $1.toLowerCase($1);
              })
              styles += ':' + _VALUE_[k] + ';';
            }
            dom.attributes['style'] = styles;
          }
          break;
        case 'class':
          var classes  = _VALUE_;
          if(typeof _VALUE_ == 'object' && _VALUE_){
            classes  = '';
            for(var k in _VALUE_) if(_VALUE_[k]) classes += ' ' + k;
          }
          dom.attributes['class'] = classes.replace(' ','');
          break;
        case 'model':
          if(dom.tagName == 'INPUT' || dom.tagName == 'textarea'){
            dom.value = _VALUE_ == undefined ? '' : _VALUE_;
            attr = dom.getAttribute(prefix + key);
            dom.addEventListener('change',function(){
              if(this.type == 'password'){
                eval(_this.buildScript('_this.' + attr + '="' + this.value + '"'));
              }else{
                var obj = {};
                eval(_this.buildScript('obj.' + attr + '="' + this.value + '"'));
                _this.setData(obj);
              }
            })
          }
          break;
        default:
          if(dom.tagName == 'INPUT' || dom.tagName == 'textarea'){
            if(key == 'disabled' && !_VALUE_) {
              break;
            }else if(key == 'maxlength' && !/^\d+$/.test(_VALUE_)){
              break;
            }
          }
          dom.setAttribute(key,_VALUE_);
          break;
      }
      dom.removeAttribute(prefix + key);
    }
    this.parseMethod = function(dom,o,key){
      var method = dom.getAttribute('@' + key);
      if(method) {
        method = method.split('(');
        dom.addEventListener(key,function(event){
          event = event || window.event;
          var args = [event];
          if(method[1] && /\)$/.test(method[1])) {
            args = method[1].replace(/\)$/,'').split(',');
            for(var i = 0; i < args.length; i ++){
              if(args[i] == '$event') {
                args[i] = event;
              }else{
                eval(_this.buildScript('args[i] = ' + args[i],o));
              }
            }
          }
          if(method[0] && typeof _this[method[0]] == 'function') _this[method[0]].apply(_this,args);
        })
      }
      dom.removeAttribute('@' + key);
    }
    this.parseElem = function(dom,o,attrs){
      for(var key in dom.attributes){
        switch(key.charAt(0)){
          case ':':
            this.parseAttr(dom,o,key.replace(':',''));
            break;
          case '@':
            this.parseMethod(dom,o,key.replace('@',''));
            break;
          default:
            if(dom.tagName == 'INPUT' && key == 'v-model') this.parseAttr(dom,o,key.replace('v-',''),'v-');
            break;
        }
      }
    }
    this.mounting = function(dom,o){
      var inIf = false;
      var node = dom.firstChild;
      var _ids = {},_id = dom._id || this.id;
      while(node){
        if(node.nodeType == 3 && /\S/.test(node.nodeValue)){
          node.nodeValue = this.parseString(node.nodeValue,o);
          inIf = false;
          if(!_ids[node.tagName]) _ids[node.tagName] = 0;
          node._id = _id + 'text' + _ids['text'];
          _ids['text'] ++;
          node = node.nextSibling;
          //node = node.previousSibling;
        }else if(node.nodeType == 1){
          if(!_ids[node.tagName]) _ids[node.tagName] = 0;
          node._id = _id + node.tagName + _ids[node.tagName];
          _ids[node.tagName] ++;
          var vif = node.getAttribute('v-if'),velif = node.getAttribute('v-else-if'),velse = node.getAttribute('v-else');
          velse = velse == undefined ? false : true;
          var vfor = node.getAttribute('v-for');
          var _VALUE_ = false;
          if(vif){
            node.removeAttribute('v-if');
            eval(this.buildScript('_VALUE_ = ' + vif,o));
            if(!_VALUE_) inIf = true;
          }else if(velif){
            node.removeAttribute('v-else-if');
            if(inIf) {
              eval(this.buildScript('_VALUE_ = ' + velif,o));
              if(_VALUE_) inIf = false;
            }
          }else if(velse){
            node.removeAttribute('v-else');
            if(inIf) _VALUE_ = true;
            inIf = false;
          }else{
            _VALUE_ = true;
            inIf = false;
          }
          if(vfor) {
            node.removeAttribute('v-for');
            vfor = vfor.split(' in ');
            eval(this.buildScript('vfor[1] = ' + vfor[1],o));
            if(vfor[1].length == 0) _VALUE_ = false;
          }
          if(!_VALUE_) {
            var _node = node;
            node = node.nextSibling;
            dom.removeChild(_node);
          }else{
            if(vfor){
              var items = vfor[1],itemNames = vfor[0].replace('(','').replace(')','').split(',');
              var itemName = itemNames[0],indexName = itemNames[1] || 'index';
              var index = 0,cloneNode;
              for(var key in items){
                if(key == 'forEach' && items instanceof Array) continue;
                cloneNode = node.cloneNode(true);
                cloneNode._id = node._id;
                node._id = _id + node.tagName + _ids[node.tagName];
                _ids[node.tagName] ++;
                dom.insertBefore(cloneNode,node);
                o[indexName] = index;
                o[itemName] = items[key];
                this.mounting(cloneNode,o);
                cloneNode = this.component(cloneNode,o);
                index ++;
              }
              dom.removeChild(node);
              node = cloneNode.nextSibling;
              //node = cloneNode.previousSibling;
              
            }else{
              this.mounting(node,o);
              node = this.component(node,o);
              node = node.nextSibling;
              //node = node.previousSibling;
            }
          }
        }else{
          node = node.nextSibling;
          //node = node.previousSibling;
        }
      }
    }
    this.$emit = function(name,_args){
      if(name && args.$emits[name]) args.$emits[name](_args);
    }
    this.slots = {};
    this.component = function(dom,o){
      var tagName = dom.tagName.toUpperCase();
      var attrs = dom.attributes;
      if(tagName == 'SLOT'){
        this.slots[dom.getAttribute('name') || '_default'] = dom;
        return dom;
      } else if(components[tagName]){
        this.refs[dom._id] = dom;
        return dom;
      }else{
        this.parseElem(dom,o,attrs);
        return dom;
      }
    }
    this.parseComponent = function(refName){
      var vdom = this.refs[refName],attrs = vdom.attributes;
      var component = a.clone(components[vdom.tagName]);
      component._dom = vdom.realdom;
      component.data = component.data();
      component.$emits = {};
      var props = {};
      if(component.props instanceof Array) {
        for(var i = 0; i < component.props.length; i++) {
          props[component.props[i]] = {type: Object};
          props[component.props[i]]['value'] = '';
        }
      }else{
        for(var key in component.props) {
          props[key] = component.props[key];
          if(props[key]['default'] != undefined) props[key]['value'] = props[key]['default'];
        }
      }
      for(var key in attrs){
        (function(i){
          var attrName = attrs[i],_VALUE_ = vdom.getAttribute(attrs[i]);
          switch(attrs[i].charAt(0)){
            case ':':
              attrName = attrs[i].replace(':','').replace(new RegExp('-([a-z])'),function($0,$1){return $1.toUpperCase()});
              eval(_this.buildScript('_VALUE_ = ' + _VALUE_,o));
              if(props[attrName]) props[attrName].value = _VALUE_;
              break;
            case '@':
              attrName = attrs[i].replace('@','').replace(new RegExp('-([a-z])'),function($0,$1){return $1.toUpperCase()});
              component.$emits[attrName] = function(args){
                _this[_VALUE_](args);
              }
              break;
            default:
              if(props[attrName]) props[attrName].value = _VALUE_;
              break;
          }
          if(attrName == 'ref') refName = _VALUE_;
        })(key)
      }
      var propData;
      for(var key in props) {
        if(!propData) propData = {};
        propData[key] = props[key].value;
        component.data[key] = props[key].value;
      }

      var node = vdom.firstChild,slots = {};
      while(node){
        var slotName = '_default';
        if(node.nodeType == 1) slotName = node.getAttribute('slot') || '_default';
        if(!slots[slotName]) slots[slotName] = [];
        slots[slotName].push(node);
        node = node.nextSibling;
      }
      component.slots = slots;
      if(this.refs[refName] instanceof _Vue){
        this.refs[refName].$emits = component.$emits;
        this.refs[refName].slots = slots;
        this.refs[refName].setData(propData);
      }else{
        component.parent = this;
        this.refs[refName] = new _Vue(component);
      }
    }
    this.prevVdom = null;
    this.currentVdom = null;
    this.createElement = function(vnode){
      var node = null;
      if(vnode.nodeType == 1) {
        node = document.createElement(vnode.tagName);
        node.vnode = vnode;
        vnode.realdom = node;
        for(var key in vnode.attributes){
          switch(key){
            case 'class':
              node.className = vnode.attributes[key];
              break;
            case 'id':
              node.id = vnode.attributes[key];
              break;
            default:
              node.setAttribute(key,vnode.attributes[key]);
              break;
          }
        }
        for(var eventType in vnode.events){
          for(var funName in vnode.events[eventType]){
            var fun = vnode.events[eventType][funName];
            this.addEventListener(node,eventType,fun.func,fun.useCapture);
          }
        }
      }else if(vnode.nodeType == 3){
        node = document.createTextNode(vnode.nodeValue);
      }
      /*if(node){
        node.vnode = vnode;
        vnode.realdom = node;
      }*/
      return node;
    }
    this.vnodeToDom = function(vnode){
      var node = this.createElement(vnode);
      if(vnode.nodeType == 1 && vnode.childNodes.length > 0){
        for(var i = 0; i < vnode.childNodes.length; i ++){
          var childi = this.vnodeToDom(vnode.childNodes[i]);
          if(childi) node.appendChild(childi);
        }
      }
      return node;
    }
    this.mergeVnode = function(newVnode,oldVnode){
      var domNode = this.vnodeToDom(newVnode);
      this._dom.parentNode.replaceChild(domNode,this._dom);
      this._dom = domNode;
    }
    this.setData = function(data){
      if(data) a.merge(this,data);
      this.currentVdom = a.Vnode.parseVnodeTree(this.dom);
      this.parseElem(this.currentVdom,this);
      this.mounting(this.currentVdom,this);
      if(!this.prevVdom) {
        var domNode = this.vnodeToDom(this.currentVdom);
        this._dom.parentNode.replaceChild(domNode,this._dom);
        this._dom = domNode;
      }else{
        this.mergeVnode(this.currentVdom,this.prevVdom);
      }
      this.prevVdom = this.currentVdom;
      for(var key in this.refs) this.parseComponent(key);
      //解析slot
      for(key in this.slots){
        if(!args.slots[key] && this.slots[key].realdom) continue;
        var slotsRealdom = this.slots[key].realdom,parent = slotsRealdom.parentNode;
        for(var i = 0; i < args.slots[key].length; i ++){
          slotsRealdom.parentNode.insertBefore(args.slots[key][i].realdom,slotsRealdom);
        }
        slotsRealdom.parentNode.removeChild(slotsRealdom);
      }
    }
    if(this.created) this.created.call(this);
    this.setData();
    if(this.mounted) this.mounted.call(this);
  }
  _Vue.component = function(tagName,args){
    if(args.template.charAt(0) === '#') args.template = document.getElementById(args.template.replace('#','')).innerHTML;
    components[tagName.toUpperCase()] = args;
  }
  return _Vue;
})()//图片剧中算法 // w:真实宽度 h:真实高度 _w:显示区域宽度 _h:显示区域高度
a.setImgSize = function(args){
    args.type = args.type || 1;
    var w = args.w,h = args.h;
    var box_w = args._w,box_h = args._h;
    var _w,_h,_t,_l;
    if(w <= box_w && h <= box_h){
        _w = w;
        _h = h;
    }else{
        switch(args.type){
            case 'x'://x轴铺满
                if(w >= box_w){
                    _w = box_w;
                    _h = scaleH();
                }
                break;
            case 'y'://y轴铺满
                if(h >= box_h){
                    _h = box_h;
                    _w = scaleW();
                }
                break;
            default://完全限制在容器内
                if(w >= box_w){
                    _w = box_w;
                    _h = scaleH();
                    if(_h > box_h){
                        _h = box_h;
                        _w = scaleW();
                    }
                }else if(h >= box_h){
                    _h = box_h;
                    _w = scaleW();
                }
                break;
        }
    }
    function scaleW(){
        return box_h / h * w;
    }
    function scaleH(){
        return box_w / w * h;
    }
    _l = (box_w - _w) / 2;
    _t = (box_h - _h) / 2;
    return [_w,_h,_t,_l,_w / w];//width height top left
}//prototypes begin
window.error = function () {}
window.log = console && console.log;
(function () {
  var s = a.string();
  for (var k in s)
    if (typeof s[k] == 'function') String.prototype[k] = s[k];
  var d = a.date();
  for (k in d)
    if (typeof d[k] == 'function') Date.prototype[k] = d[k];
  if (!Array.prototype.forEach) {
    Array.prototype.forEach = function (fun) {
      for (var i = 0; i < this.length; i++) fun.call(this, this[i], i, this);
    }
  }
})()
//prototypes end
//creatElement begin
a.creatElement = function (tagName, args) {
  args = args || {};
  var o = args.svg ? document.createElementNS('http://www.w3.org/2000/svg',tagName) : document.createElement(tagName);
  for (var key in args)
    if (key != 'parent' && key != 'attr' && key != 'style') o[key] = args[key];
  if (args.attr)
    for (key in args.attr) o.setAttribute(key, args.attr[key]);
  if (args.style) {
    if (typeof args.style == 'string') args.style = a.styleSheet(args.style);
    for (key in args.style) o.style[key] = args.style[key];
  }
  if (args.parent) {
    if (args.parent.appendChild) {
      args.parent.appendChild(o);
    } else {
      document.body.appendChild(o);
    }
  }
  return o;
}
//creatElement end
//computPX begin
//px单位按照分辨率等比转换
a.body = document.body;
a.computPX = function (n) {
  return n == 1 ? 1 : n * (a.Storage.state.pxScale || a.body.clientWidth / 750);
}
//computPX end
//computStyle begin
a.computStyle = function (styleString, args) {
  styleString = styleString.replace(new RegExp('([0-9]+)px', 'gm'), function ($0, $1) {
    return a.computPX($1) + 'px';
  }).replace(new RegExp('([0-9]+)rpx', 'gm'), function ($0, $1) {
    return a.computPX($1) + 'rpx';
  })
  if (args)
    for (var key in args) styleString = styleString.replace(new RegExp('{' + key + '}', 'g'), args[key]);
  return styleString;
}
//computStyle end
//computCSS begin
a.computCSS = function (url, next, args) {
  args = args || {};
  var id = args.id || 'setStyle' + a.zIndex();
  args.dataType = 'text';
  args.noLoginAction = true;
  args.noBeforeLoginAction = true;
  var styleElem = document.getElementById(id);
  if (!styleElem) {
    styleElem = a.creatElement('style', {
      id: id,
      type: 'text/css',
      parent: args.parent || true
    })
    styleElem.css = document.styleSheets[document.styleSheets.length - 1];
  }

  function parseCSS(ret) {
    ret = a.computStyle(typeof ret == 'string' ? ret : '');
    if (args.replace) ret = args.replace(ret);
    if (!styleElem.css.cssRules) {
      var rules = ret.split('}');
      for (var i = rules.length - 2; i >= 0; i--) {
        rules[i] = rules[i].split('{');
        try {
          styleElem.css.addRule(rules[i][0], rules[i][1]);
        } catch (e) {}
      }
    } else if (styleElem.css.cssRules) {
      styleElem.innerHTML += '\r' + ret;
    }
    if (next) next();
  }
  if (/\.css/.test(url)) {
    var ajax = new a.Ajax(url, function (ret) {
      parseCSS(ret);
    }, args)
    ajax.action();
  } else {
    parseCSS(url);
  }
}
//computCSS end
//styleSheet begin
a.styleSheet = function (styles, o) {
  var rc = {};
  styles = a.string(styles)._eval(o || {}).replace(/rpx/g, 'px');
  styles = styles.split(';');
  for (var i = 0; i < styles.length; i++) {
    if (!styles[i] || styles[i].indexOf(':') == -1) continue;
    var style = styles[i].split(':');
    var name = style[0].replace(/\s/g, '').replace(/-([a-z])/g, function ($0, $1) {
      return $1.toUpperCase();
    })
    rc[name] = style[1];
  }
  return rc;
}
//styleSheet end
//detectZoom begin
//获取浏览器缩放比例
a.detectZoom = function () {
  var ratio = 0;
  if (window.devicePixelRatio) {
    ratio = window.devicePixelRatio;
  } else if (window.screen && window.screen.deviceXDPI && window.screen.logicalXDPI) {
    ratio = window.screen.deviceXDPI / window.screen.logicalXDPI;
  } else if (window.outerWidth !== undefined && window.innerWidth !== undefined) {
    ratio = window.outerWidth / window.innerWidth;
  }
  return Math.round(ratio * 100);
}
//detectZoom end
//getParam begin
//window获取参数
a.getParam = function (name) {
  var r = window.location.href.split('?');
  if(!r[1]) return null;
  var reg = new RegExp("(^|&)" + name + "=([^&]*)(&|$)");
  r = r[1].match(reg);
  if (r != null) return decodeURIComponent(r[2]);
  return null;
}
//getParam end
//Cookie begin
a.Cookie = {
  useH5: true,
  Get: function (name) {
    if (localStorage && this.useH5) {
      return localStorage[name];
    }
    var start = document.cookie.indexOf(name + '=');
    var len = start + name.length + 1;
    if ((!start) && (name != document.cookie.substring(0, name.length)))
      return null;
    if (start == -1)
      return null;
    var end = document.cookie.indexOf(';', len);
    if (end == -1) end = document.cookie.length;
    return unescape(document.cookie.substring(len, end));
  },
  Set: function (name, value, expires, path, domain, secure) { //设置cookie Set("flight_search", log, 7, "/");
    if (localStorage && this.useH5) {
      localStorage[name] = value;
      return false;
    }
    var today = new Date();
    today.setTime(today.getTime());
    if (expires) {
      expires = expires * 1000 * 60 * 60 * 24;
    }
    var expires_date = new Date(today.getTime() + (expires));
    document.cookie = name + "=" + escape(value) +
      ((expires) ? ";expires=" + expires_date.toGMTString() : "") +
      ((path) ? ";path=" + path : "") +
      ((domain) ? ";domain=" + domain : "") +
      ((secure) ? ";secure" : "");
  },
  Delete: function (name, path, domain) {
    if (localStorage && this.useH5) {
      localStorage[name] = '';
      return false;
    }
    if (this.Get(name)) {
      document.cookie =
        name + '=' +
        ((path) ? ';path=' + path : '') +
        ((domain) ? ';domain=' + domain : '') +
        ';expires=Thu, 01-Jan-1970 00:00:01 GMT';
    }
  }
}
//Cookie end
//BlobFileToURL begin 临时URL对象 非base64
a.BlobFileToURL = (window.URL && URL.createObjectURL.bind(URL)) || (window.webkitURL && webkitURL.createObjectURL.bind(webkitURL)) || window.createObjectURL;
//BlobFileToURL end
//RevokeBlobFileToURL begin
a.RevokeBlobFileToURL = (window.URL && URL.revokeObjectURL.bind(URL)) || (window.webkitURL && webkitURL.revokeObjectURL.bind(webkitURL)) || window.revokeObjectURL;
//RevokeBlobFileToURL end
//UrlToBlob begin base64 url转blob
a.UrlToBlob = function (dataurl) {
  var arr = dataurl.split(','),
    mime = arr[0].match(/:(.*?);/)[1],
    bstr = atob(arr[1]),
    n = bstr.length,
    u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new Blob([u8arr], {
    type: mime
  });
}
//UrlToBlob end
//FileBlobToUrl begin file以及blob转base64 url
a.FileBlobToUrl = function (file, callback) {
  var f = new FileReader();
  f.onload = function (e) {
    callback(e.target.result);
  }
  f.readAsDataURL(file);
}
//FileBlobToUrl end
//useStrict begin
//判断浏览器是否支持js严格模式 IE10及以上
a.useStrict = (function () {
  "use strict";
  try {
    useStrict = undefined;
  } catch (e) {
    return true;
  }
})()
//useStrict end
//isIE7 begin
//利用ie7 css的*属性 检测是否ie7
a.isIE7 = (function () {
  var body = document.getElementsByTagName('body')[0];
  var hick = document.createElement('div');
  hick.setAttribute('style', 'position:absolute;left:100px;*left:1px;width:1px;');
  body.appendChild(hick);
  var rect = hick.getBoundingClientRect();
  body.removeChild(hick);
  return rect.left < 90;
})()
//isIE7 end
//platform begin
a.platform = (function () {
  if (a.body.clientWidth > 750) return 'Web'
  var agent = navigator.userAgent.toLowerCase();
  if (/iphone|ipad/.test(agent)) {
    return 'iOS';
  } else if (/android/.test(agent)) {
    return 'Android';
  } else {
    return 'Web';
  }
})()
//platform end
//on begin
a.on = function (elem, type, callback, args) {
  args = args || {};
  var xy = args.xy,
    z = args.z,
    hasType = true,
    _event;
  switch (type) { //滑动动作
    case 'pan':
      xy = [70, 1000];
      break;
    case 'move':
      xy = [0, 10000];
      break;
    case 'longpress':
      xy = [0, 50];
      z = 500;
      break;
    default:
      hasType = false;
      if (elem.addEventListener) {
        elem.addEventListener(type, function (event) {
          event = event || window.event;
          callback.call(this, event);
        }, typeof args == 'boolean');
      } else if (elem.attachEvent) {
        elem.attachEvent('on' + type, function (event) {
          event = event || window.event;
          callback.call(this, event);
        });
      }
      break;
  }
  if (!hasType) return false;
  var moveing = false,
    touchStartX, touchStartY, touchStartZ, move;
  var touchname = ('ontouchstart' in document.documentElement || 'ontouchstart' in document) && navigator.userAgent.match(/(iPhone|iPod|Android|ios|iPad|SymbianOS|Windows Phone)/i) ? ['touchstart', 'touchmove', 'touchend', 'touchleave'] : ['mousedown', 'mousemove', 'mouseup', 'mouseout'];
  a.on(elem, touchname[0], _start);
  a.on(elem, touchname[1], function (event) {
    _event = event;
    if (type == 'move' && moveing) _end(event, true);
  });
  a.on(elem, touchname[2], _end);
  a.on(elem, touchname[3], _end);
  var timer = 0;

  function _start(e) {
    e = e || window.event;
    _event = e;
    moveing = true;
    if (args.start) move = args.start(e);
    touchStartX = e.changedTouches ? e.changedTouches[0].clientX : e.clientX;
    touchStartY = e.changedTouches ? e.changedTouches[0].clientY : e.clientY;
    touchStartZ = new Date();
    if (type == 'longpress' && z) {
      timer = setTimeout(function () {
        if (timer) {
          timer = 0;
          _end(_event, true);
        }
      }, z)
    }
  }

  function _end(e, ismoveing) {
    e = e || window.event;
    _event = e;
    if (!ismoveing) {
      moveing = false;
      if (typeof args.end == 'function') args.end(e);
    }
    if (type == 'longpress' && timer) {
      clearTimeout(timer);
      timer = 0;
      moveing = false;
    }
    if (!moveing) return false;
    var xyz = {
      x: 0,
      y: 0,
      z: 0,
      type: type
    };
    var _touchStartX = e.changedTouches ? e.changedTouches[0].clientX : e.clientX;
    _touchStartX = _touchStartX - touchStartX;
    xyz.x = _touchStartX;
    _touchStartX = Math.abs(_touchStartX);
    var _touchStartY = e.changedTouches ? e.changedTouches[0].clientY : e.clientY;
    _touchStartY = _touchStartY - touchStartY;
    xyz.y = _touchStartY;
    _touchStartY = Math.abs(_touchStartY);
    var _touchStartZ = new Date();
    xyz.z = _touchStartZ - touchStartZ;
    _touchStartZ = Math.abs(_touchStartZ);
    if (move && move.length) {
      xyz._x = move[0] + xyz.x;
      xyz._y = move[1] + xyz.y;
      if (move[2]) xyz._z = move[2] + xyz.z;
    }
    var _xy = Math.sqrt(_touchStartX * _touchStartX + _touchStartY * _touchStartY);
    if (xy && (_xy < xy[0] || _xy > xy[1])) return false;
    if (z && (_touchStartZ < z[0] || _touchStartZ > z[1])) return false;
    e.xyz = xyz;
    callback(e);
  }
  return [_start, _end];
}
//on end
//getBoundingClientRect begin
a.getBoundingClientRect = function (dom) {
  var rect = dom.getBoundingClientRect();
  return {
    element:dom,
    trueWidth: rect.width,
    top: rect.top - document.documentElement.clientTop,
    bottom: rect.bottom,
    left: rect.left - document.documentElement.clientLeft,
    right: rect.right,
    width: rect.width || dom.offsetWidth,
    height: rect.height || dom.offsetHeight
  }
}
//getBoundingClientRect end
//Upload begin
a.Upload = function (args) {
  args = args || {};
  var _this = this;
  this.id = args.id;
  this.url = args.url;
  this.callback = args.callback || new Function();
  this.limit = args.limit ? args.limit : 1;
  this.maxSize = args.maxSize != undefined ? args.maxSize : (10 * 1024 * 1024);
  this.header = args.header ? args.header : [];
  this.fileKey = args.fileKey || 'file';
  this.accept = args.accept || '*';
  this.ImgEdit = args.ImgEdit == false ? '' : new a.ImgEdit(args);
  this.urlFormat = args.urlFormat;
  this.uploadFile = args.uploadFile;
  this.upIndex = args.upIndex;
  this.init = function (args) {
    args = args || {};
    a.merge(this, args);
    if (this.ImgEdit) this.ImgEdit.init(args);
    this.uploaded.splice(0, this.uploaded.length);
  }
  this.click = function () {
    var attr = {
      accept: this.accept
    };
    if (this.limit > 1 && this.upIndex == undefined) attr.multiple = 'multiple';
    var input = a.creatElement('input', {
      type: 'file',
      attr: attr,
      onchange: function () {
        _this.uploads(this.files, 'file');
      }
    })
    input.click();
  }
  this.uploaded = [];
  this.remove = function (i) {
    this.uploaded.splice(i, 1);
    this.callback(this.uploaded);
  }
  this.uploads = function (files, type) {
    var fileItems = new a.Item(),
      errs = [];
    for (var i = 0; i < files.length; i++) {
      (function (i) {
        fileItems._push(function (next) {
          function _next(ret) {
            if (!ret.errorMsg) {
              ret = _this.urlFormat ? _this.urlFormat.call(_this,ret) : ret;
              if(_this.upIndex >= 0){
                _this.uploaded[-(-_this.upIndex)] = ret;
                _this.upIndex = undefined;
              }else{
                _this.uploaded.push(ret);
              }
            } else {
              errs.push(ret.errorMsg)
            }
            next();
          }
          if (type == 'file') {
            a.FileBlobToUrl(files[i], function (url) {
              _this.upload({
                url: url,
                blob: a.UrlToBlob(url),
                name: files[i].name
              }, _next);
            })
          } else if (type == 'blob') {
            a.FileBlobToUrl(files[i].blob, function (url) {
              files[i].url = url;
              _this.upload(files[i], _next);
            })
          } else if (type == 'base64') {
            files[i].blob = a.UrlToBlob(files[i].url);
            _this.upload(files[i], _next);
          } else {
            _this.upload(files[i], _next);
          }
        })
      })(i)
    }
    fileItems._push(function () {
      _this.callback(_this.uploaded, errs.join(','));
    });
    fileItems._do();
  }
  this.beforeAction = args.beforeAction;
  this.upload = function (fileObject, next) {
    if (this.uploaded.length >= this.limit) {
      next({
        errorMsg: '已超过上传数量限制,' + fileObject.name + '无须上传'
      });
      return false;
    }
    if (this.ImgEdit && /image/.test(fileObject.blob.type)) {
      this.ImgEdit.open(fileObject.url, _do, {
        name: fileObject.name
      });
    } else {
      _do(fileObject);
    }

    function _do(fileObject) {
      if (fileObject.errorMsg) {
        next(fileObject);
        return false;
      }
      // if (fileObject.blob.size > _this.maxSize) {
      //   next({
      //     errorMsg: fileObject.name + '文件超过大小限制'
      //   });
      //   return false;
      // }
      if (_this.accept != '*' && !new RegExp(_this.accept).test(fileObject.blob.type)) {
        next({
          errorMsg: fileObject.name + '文件类型不符'
        });
        return false;
      }
      var ajaxConfig = a.clone(args.ajax || {});
      ajaxConfig.data = new FormData();
      fileObject.name = fileObject.name || (new Date().getTime() + '.' + fileObject.blob.type);
      if (typeof _this.beforeAction == 'function') {
        _this.beforeAction.call(_this, function () {
          uploadFile()
        }, fileObject, ajaxConfig)
      } else {
        uploadFile()
      }

      function uploadFile() {
        if(_this.uploadFile){
          _this.uploadFile.call(_this,fileObject, ajaxConfig,next);
        }else{
          ajaxConfig.meth = ajaxConfig.meth || 'POST';
          if (ajaxConfig.data && ajaxConfig.data.constructor && ajaxConfig.data.constructor.toString().indexOf('function FormData()') == 0) {
            ajaxConfig.data.append(_this.fileKey, fileObject.blob, fileObject.name);
            if (ajaxConfig.formData)
              for (var key in ajaxConfig.formData) ajaxConfig.data.append(key, ajaxConfig.formData[key]);
          }
          new a.Ajax(ajaxConfig.url || _this.url, next, ajaxConfig).action();
        }
      }
    }
  }
}
//Upload end
//showFile begin
a.showFile = function (url) {
  window.open(url, '_blank');
}
//下载文件
a.downFile = async function(url){
  try {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
    }
    let urls = url.split('/')
    const blob = await response.blob()
    const _url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = _url
    a.download = urls[urls.length - 1]
    a.click()
    window.URL.revokeObjectURL(_url)
  } catch (error) {
      console.error('下载文件时出错:', error)
  }
}
//数据准备页面
a.PageLoading = {
  count:0,
  dom:null,
  innerHTML:'',
  style:{
    position:'fixed',
    left:'0',
    top:'0',
    right:'0',
    bottom:'0',
    zIndex:a.zIndex(4),
    background:'#fff',
    color:'#ccc',
    fontSize:'18px',
    display:'flex',
    justifyContent:'center',
    alignItems:'center'
  },
  firstOpenTime:0,
  maxtime:10,//10秒后不再准备
  loadingMaxTime:2 * 60,//默认1分钟最大准备时间
  timer:0,
  open(innerHTML){
    let nowTime = new Date().getTime()
    //页面准备完成后就不需要启动loading了
    if(this.firstOpenTime && nowTime - this.firstOpenTime > this.maxtime * 1000){
      return
    }
    this.count ++
    if(this.count == 1){
      this.dom = a.creatElement('div',{
        innerHTML:innerHTML || this.innerHTML,
        style:this.style
      })
      a.body.appendChild(this.dom)
      this.firstOpenTime = nowTime
      this.timer = setTimeout(()=>{//最大加载时间后移出
        a.body.removeChild(this.dom)
        this.dom = null
        this.timer = 0
        if(confirm('长时间未响应，刷新页面试试？')) location.reload()
      },this.loadingMaxTime * 1000)
    }
  },
  close(){
    this.count --
    if(this.count <= 0 && this.dom) {
      a.body.removeChild(this.dom)
      this.dom = null
      this.count = 0
      if(this.timer){
        clearTimeout(this.timer)
        this.timer = 0
      }
    }
  }
}
//showFile end
//RichEditor begin
a.RichEditor = function (element,args) {
  var _this = this;
  args = args || {};
  args.width = args.width || 375;
  this.name = args.name || a.guid();

  var APIURL = a.Storage.get('APIURL');
  this.uploadConfig = {
    url: APIURL + '/upload',
    urlFormat: function (ret) {
      ret.url = APIURL + '/file/' + ret.id
      return ret;
    }
  }
  var mixinputUpload = a.Storage.get('mixinputUpload');
  if(typeof mixinputUpload == 'function'){
    mixinputUpload.call(this,this.uploadConfig);
  }else if(mixinputUpload && typeof mixinputUpload == 'object'){
    a.merge(this.uploadConfig, mixinputUpload);
  }
  a.merge(this.uploadConfig, args.uploadConfig || {});
  this.restoreRange = function(){
    document.getSelection().removeAllRanges();      //把没用的Ranges删除
    document.getSelection().addRange(this.range); 
    // var _selection = document.createRange();
    // _selection.setStart(this.range.startContainer,this.range.startOffset);
    // _selection.setEnd(this.range.endContainer,this.range.endOffset);
    // _selection.collapse(this.range.collapsed);
  }
  this.tools = [
    {
      tagName:'button',
      innerHTML:'插入图片',
      className:'editorButton',
      onclick:()=>{
        new a.Upload({
          ...this.uploadConfig,
          callback:(ret, errs) =>{
            if(ret.length && this.range) {
              this.restoreRange();
              document.execCommand('insertImage',false,ret[0].url);
              this.change();
            }
          }
        }).click();
      }
    },
    {
      tagName:'button',
      innerHTML:'字号',
      className:'editorButton',
      onclick:(e)=>{
        new a.Picker().pick({
          items:[
            {value:1,name:'一号'},
            {value:2,name:'二号'},
            {value:3,name:'三号'},
            {value:4,name:'四号'},
            {value:5,name:'五号'},
            {value:6,name:'六号'},
            {value:7,name:'七号'}
          ],
          pickBox:a.string('left:{pageX}px;top:{pageY}px;')._eval(e)
        },ret => {
          if(ret.length && this.range) {
            this.restoreRange();
            document.execCommand('fontSize', false,ret.data.value);
            this.change();
          }
        })
      }
    },
    // {
    //   tagName:'button',
    //   innerHTML:'颜色',
    //   className:'editorButton',
    //   onclick:(e)=>{
    //     new a.Picker().pickColor({
    //       pickBox:a.string('left:{pageX}px;top:{pageY}px;')._eval(e)
    //     },ret => {
    //       if(ret.data && this.range) {
    //         this.restoreRange();
    //         if(ret.data.value) document.execCommand('foreColor', false,ret.data.value);
    //         this.change();
    //       }
    //     })
    //   }
    // },
    {
      tagName:'button',
      innerHTML:'背景色',
      className:'editorButton',
      onclick:(e)=>{
        if(!this.range) return false;
        new a.Picker().pickColor({
          pickBox:a.string('left:{pageX}px;top:{pageY}px;')._eval(e)
        },ret => {
          if(ret.data && this.range) {
            this.restoreRange();
            document.execCommand('backColor', false,ret.data.value);
            this.change();
          }
        })
      }
    },
    {
      tagName:'button',
      innerHTML:'加粗',
      className:'editorButton',
      onclick:(e)=>{
        document.execCommand('bold', false);
        this.change();
      }
    }
  ]
  this.toolBar = null
  this.buildToolBar = function(event){
    var toolBar = a.creatElement('div',{
      style:{
        background:'#fff',
        border:'1px solid #e4e4e4',
        borderBottom:'none'
      },
      parent:element
    })
    for(var i = 0; i < this.tools.length; i ++){
      a.creatElement(this.tools[i].tagName,{
        ...this.tools[i],
        parent:toolBar
      })
    }
  }
  this.selection = null;
  this.range = null;
  this.container = null;
  this.init = function(){
    element.style.width = args.width + 'px';
    //element.style.border = '1px solid #e4e4e4';
    this.buildToolBar();
    this.container = a.creatElement('div',{
      parent:element,
      attr:{
        contenteditable:!args.disabled
      },
      style:{
        height:args.height ? args.height + 'px' : '100%',
        overflow:'auto',
        minHeight:'200px',
        border:'1px solid #e4e4e4'
      },
      className:'editor',
      onblur:event => {
        this.change(event);
      },
      onmouseup:event => {
        this.selection = window.getSelection();
        this.range = this.selection.getRangeAt(0);
        if(this.selection && !args.disabled){
          return false;
        }
        this.change(event);
      },
      onkeyup:event => {
        this.change(event);
      },
      onkeypress:event => {
        this.change(event);
      },
      onpaste:event => {
        this.change(event);
      }
    });
    a.creatElement('style',{
      innerHTML:'.editor img{max-width:90%;margin:16px;}.editorButton{margin:4px;border: 1px solid #e4e4e4;background: #e4e4e4;cursor: pointer;}',
      parent:element
    })
    if(args.value) this.container.innerHTML = args.value;
  }
  this.change = function(event){
    if(args.bindinput && this.value != this.container.innerHTML) {
      this.value = this.container.innerHTML;
      args.bindinput({
        event,
        detail:{
          html:this.value
        }
      })
    }
  }
  this.value = '';
  this.setContents = function(data){
    var html = data.delta || data.html;
    if(this.container.innerHTML != html){
      this.container.innerHTML = html;
      this.value = html;
    }
  }
  this.init();
}
//RichEditor enda.Storage.state.Theme = {};
//SelectH5 begin
a.SelectH5 = function(items,index,changeFn,args){
    var _this = this;
    args = args || {};
    var itemsHeight = a.computPX(args.itemsHeight || 600);
    var itemHeight = a.computPX(args.itemHeight || 60);
    this.dom = a.creatElement('div',{
        style:{
            height:itemsHeight + 'px',
            overflow:'hidden'
        }
    });
    var content = a.creatElement('div',{
        style:{
            transition:'all 0.3s',
            marginTop:'0px'
        },
        parent:this.dom
    })
    var active = '';
    this.selectedStyle = args.selectedStyle || function(dom,bool){
        if(dom){
            if(bool){
                dom.style.opacity = 1;
                dom.style.fontWeight = 'bold';
            }else{
                dom.style.opacity = 0.5;
                dom.style.fontWeight = 'normal';
            }
        }
    }
    var end = false;
    this.run = function(n,step){
        if(active) this.selectedStyle(active);
        index = index > items.length - 1 ? items.length - 1 : index;
        index = index < 0 ? 0 : index;
        active = content.childNodes[index];
        var top = index * itemHeight - itemsHeight / 2;
        content.style.marginTop = -top + 'px';
        this.selectedStyle(active,true);
        changeFn(index);
        if(end) {
            if(args.endFn) args.endFn(index);
            end = false;
        }
        if(n && n > 0) {
            setTimeout(function(){
                index = index + step;
                if(n == 1) end = true;
                _this.run(n - 1,step);
            },1000 / 60)
        }
    }
    this.builded = false;
    this.build = function(_items,_index){
        if(_items && _index != undefined){
            items = _items;
            index = _index;
            this.builded = false;
        }
        if(!this.builded){
            active = '';
            content.innerHTML = '';
            for(var i = 0; i < items.length; i ++) {
                (function(i){
                    content.appendChild(items[i]);
                    if(args.click) {
                        a.on(items[i],'click',function(){
                            var n = Math.abs(i - index);
                            _this.run(n,(i - index) / n);
                        })
                    }
                })(i)
            }
            var y0 = 0,index0 = index,z0 = 0;
            function show(y,z,force){
                y = y0 - y || 0;
                index = index0 + parseInt(y / itemHeight);
                z = z - z0;
                var n = 0;
                if(z > 50 && Math.abs(y) > 0 && z < 370) n = parseInt(z / 120);
                _this.run(n,y < 0 ? -1 : 1);
            }
            show();
            if(!this.dom.binded) {
                var bindType = a.Storage.get('Theme').SelectH5_bindType || 'touch';
                if(bindType == 'touch'){
                    this.dom.addEventListener('touchstart', function(e){
                        e.preventDefault();
                        e.stopPropagation();
                        index0 = index;
                        y0 = e.changedTouches[0].clientY;
                        z0 = new Date();
                    }, false);
                    this.dom.addEventListener('touchmove', function(e){
                        e.preventDefault();
                        e.stopPropagation();
                        show(e.changedTouches[0].clientY);
                    }, false);
                    this.dom.addEventListener('touchend', function(e){
                        e.preventDefault();
                        var now = new Date();
                        if(now - z0 >= 370) end = true;
                        show(e.changedTouches[0].clientY,now,e.changedTouches[0].force);
                    }, false);
                }else{
                    a.on(this.dom,'DOMMouseScroll',function(event){
                        event.preventDefault();
                        event.stopPropagation();
                        _this.run(1,event.detail / Math.abs(event.detail));
                    })
                    a.on(this.dom,'mousewheel',function(event){
                        event.preventDefault();
                        event.stopPropagation();
                        _this.run(1,-event.wheelDelta / Math.abs(event.wheelDelta));
                    })
                }
                this.dom.binded = true;
            }
        }
        this.builded = true;
    }
}
//SelectH5 end
//Picker begin
a.Picker = function(){
    this.dom = a.body;
    this.cover = null;
    this.callback = null;
    this.rc = null;
    this.content = null;
    var theme = a.Storage.state.Theme.Picker || {};
    this.addStyles = function(){
        var rc = '';
        for(var i = 0; i < arguments.length; i ++) rc += arguments[i] || '';
        return a.computStyle(rc);
    }
    this.remove = function(){
        if(this.closeFn) this.closeFn();
        if(this.cover) this.dom.removeChild(this.cover);
        if(this.content) this.dom.removeChild(this.content);
        this.cover = null;
        this.content = null;
    }
    this.build = function(o,args){
        if(this.cover) return false;
        var _this = this;
        args = args || {};
        var box = '';
        if(!args.box){
            this.cover = a.creatElement('div',{
                style:this.addStyles('position:fixed;left:0px;top:0px;right:0px;bottom:0px;font-size:32px;background:#000000;opacity:0.5;filter:alpha(opacity=50);zIndex:{zIndex};'._eval({zIndex:a.zIndex()}),theme.pickCover,args.pickCover),
                className:'pickCover',
                parent:this.dom,
                onclick:function(event){
                    _this.callback({result:'close'});
                    _this.remove();
                }
            });
            box = a.creatElement('div',{
                className:'pickBox',
                style:this.addStyles('user-select:none;position:absolute;left:0px;bottom:0px;right:0px;background:#ffffff;zIndex:{zIndex};'._eval({zIndex:a.zIndex()}),theme.pickBox,args.pickBox),
                parent:this.dom
            })
            var title = a.creatElement('div',{
                className:'pickTitle',
                style:this.addStyles('height:80px;display:flex;justify-content:space-between;background:#F7FBFD;',theme.pickTitle,args.pickTitle),
                parent:box
            })
            var pickBtn = 'color:#03A9F4;fontSize:28px;border:1px solid #F7FBFD;width:100px;height:48px;line-height:48px;text-align:center;margin-top:16px;border-radius:6px;';
            var cancel = a.creatElement('div',{
                style:this.addStyles(pickBtn,'margin-left:32px;',theme.pickBtn,theme.btnCancel,args.btnCancel),
                innerHTML:args.cancelText || '取消',
                className:'pickBtn',
                onclick:function(){
                    _this.callback({result:'cancel'});
                    _this.remove();
                },
                parent:title
            })
            var titleText = a.creatElement('div',{
                style:this.addStyles('flex:1;',theme.titleText,args.titleText),
                innerHTML:args.title || '',
                className:'titleText',
                parent:title
            })
            if(args.clear){
                a.creatElement('div',{
                    style:this.addStyles(pickBtn,'margin-right:0px;',theme.pickBtn,theme.btnClear,args.btnClear),
                    innerHTML:'清空',
                    className:'pickBtn',
                    onclick:function(){
                        _this.callback({result:'clear'});
                        _this.remove();
                    },
                    parent:title
                })
            }
            var selected = a.creatElement('div',{
                style:this.addStyles(pickBtn,'margin-right:32px;',theme.pickBtn,theme.btnSelect,args.btnSelect),
                innerHTML:args.selectedText || '确定',
                className:'pickBtn',
                onclick:function(){
                    _this.callback(_this.rc);
                    _this.remove();
                },
                parent:title
            })
            this.content = box;
        }else{
            box = args.box;
        }
        a.creatElement('div',{className:'pickContent',parent:box,style:this.addStyles(theme.pickContent,args.pickContent)}).appendChild(o);
    }
    this.itemStyle = {};
    this.createDomItems = function(items,nameEval){
        var _items = [];
        var style = 'height:60px;line-height:60px;overflow:hidden;text-align:center;color:#000000;opacity:0.5;transition:all 0.3s;'
        style = this.addStyles(style,theme.pickItem,this.pickItem);
        for(var i = 0; i < items.length;i ++){
            var name = items[i].name ? items[i].name : items[i];
            if(nameEval) {
                if(typeof nameEval == 'string') {
                    name = nameEval.replace(/{value}/g,name);
                }else if(typeof nameEval == 'function'){
                    name = nameEval(name);
                }
            }
            _items.push(a.creatElement('div',{
                innerHTML:name,
                style:style
            }))
        }
        return _items;
    }
    var selectArgs = theme.Select || {};
    this.args = {};
    this.pick = function(args,callback){
        var _this = this;
        args = args || {};
        args.index = args.index || 0;
        this.args = args;
        _this.callback = callback;
        this.itemStyle = args.itemStyle || {};
        var domItem = new a.SelectH5(this.createDomItems(args.items),args.index,function(index){
            _this.rc = {result:'success',data:_this.args.items[index],index:index};
        },a.merge(a.clone(selectArgs),args));
        domItem.build();
        this.build(domItem.dom,args);
        return domItem;
    }
    this.pickColor = function(args,calllback){
        args.colors = {
            '#ff0000':'红色',
            '#0521fb':'蓝色',
            '#198f10':'绿色',
            '#f5f411':'黄色',
            '#000000':'黑色'
        };
        args.items = [];
        for(var key in args.colors){
            args.items.push({
                value:key,
                name:'<div style="width:50%;margin:0 auto;color:#ffffff;height:100%;padding:10px;background:' + key + '">' + args.colors[key] + '</div>'
            })
        }
        this.pick(args,calllback);
      }
    this.createItems = function(min,max){
        var items = [],index ;
        for(var i = min; i <= max; i ++) items.push(i);
        return items;
    }
    this.numFormat = function(n){
        return typeof n == 'string' ? (n.charAt(0) == 0 ? n.charAt(1) : n) : (n > 9 ? n.toString() : '0' + n);
    }
    this.pickTime = function(args,callback){
        var _this = this;
        args = args || {};
        args.type = args.type || 3;
        this.args = args;
        _this.callback = callback;
        var o = {};
        o.build = function(_args){
            if(_args) for(var k in _args) args[k] = _args[k];
            var box = a.creatElement('div',{
                style:{
                    display:'flex',
                    flex:1
                }
            })
            if(args.box) args.box.innerHTML = '';
            _args = {endFn:args.endFn};
            var now = new Date();
            var value = args.value ? args.value.split(':') : [now.getHours(),now.getMinutes(),now.getSeconds()];
            value[0] = _this.numFormat(value[0]);
            var hItems = _this.createItems(0,23);
            var hIndex = value[0] - hItems[0];
            var mItems = _this.createItems(0,59);
            var mIndex = value[1] - mItems[0];
            var sItems = _this.createItems(0,59);
            var sIndex = value[2] - sItems[0];

            var hDomItems = new a.SelectH5(_this.createDomItems(hItems,'{value} 时'),hIndex,function(index){
                hIndex = index;
                toString();
            },a.merge(a.clone(selectArgs),_args));
            hDomItems.build();
            hDomItems.dom.style.flex = 1;
            hDomItems.dom.style.float = 'left';
            hDomItems.dom.style.width = '100%';
            box.appendChild(hDomItems.dom);
            o.run = function(value_){
                var n0 = _this.numFormat(value_) - hIndex;
                hDomItems.run(Math.abs(n0),n0 / Math.abs(n0));
            }
            if(args.type > 1){
                value[1] = _this.numFormat(value[1]);
                var mDomItems = new a.SelectH5(_this.createDomItems(mItems,'{value} 分'),mIndex,function(index){
                    mIndex = index;
                    toString();
                },a.merge(a.clone(selectArgs),_args));
                mDomItems.build();
                mDomItems.dom.style.flex = 1;
                mDomItems.dom.style.float = 'left';
                mDomItems.dom.style.width = '50%';
                hDomItems.dom.style.width = '50%';
                box.appendChild(mDomItems.dom);
                o.run = function(value_){
                    value_ = value_.split(':')
                    var n0 = _this.numFormat(value_[0]) - hIndex;
                    hDomItems.run(Math.abs(n0),n0 / Math.abs(n0));
                    var n1 = _this.numFormat(value_[1]) - mIndex;
                    mDomItems.run(Math.abs(n1),n1 / Math.abs(n1));
                }
            }
            if(args.type > 2){
                value[2] = _this.numFormat(value[2]);
                var sDomItems = new a.SelectH5(_this.createDomItems(sItems,'{value} 秒'),sIndex,function(index){
                    sIndex = index;
                    toString();
                },a.merge(a.clone(selectArgs),_args));
                sDomItems.build();
                sDomItems.dom.style.flex = 1;
                sDomItems.dom.style.float = 'left';
                sDomItems.dom.style.width = '33%';
                mDomItems.dom.style.width = '33%';
                hDomItems.dom.style.width = '33%';
                box.appendChild(sDomItems.dom);
                o.run = function(value_){
                    value_ = value_.split(':')
                    var n0 = _this.numFormat(value_[0]) - hIndex;
                    hDomItems.run(Math.abs(n0),n0 / Math.abs(n0));
                    var n1 = _this.numFormat(value_[1]) - mIndex;
                    mDomItems.run(Math.abs(n1),n1 / Math.abs(n1));
                    var n2 = _this.numFormat(value_[2]) - sIndex;
                    sDomItems.run(Math.abs(n1),n1 / Math.abs(n1));
                }
            }
            _this.build(box,args);
            function toString(){
                var rc = _this.numFormat(hItems[hIndex]);
                if(args.type > 1) rc += ':' + _this.numFormat(mItems[mIndex]);
                if(args.type > 2) rc += ':' + _this.numFormat(sItems[sIndex]);
                _this.rc = {result:'success',data:rc};
                if(args.change) args.change(_this.rc);
            }
        }
        o.build();
        return o;
    }
    this.pickDate = function(args,callback){
        var _this = this;
        _this.callback = callback;
        args = args || {};
        args.type = args.type || 3;//类型1-3 分别对应到年月日
        this.args = args;
        var o = {};
        o.build = function(_args){
            if(_args) for(var k in _args) args[k] = _args[k];
            var now = new Date();
            var defaultTime = [[1900,1,1],[2050,12,31]];
            var box = a.creatElement('div',{
                style:{
                    display:'flex',
                    flex:1
                }
            })
            if(args.box) args.box.innerHTML = '';
            _args = {endFn:args.endFn};
            switch(args.type){
                case 1:
                    var years = _this.createItems(args.min || defaultTime[0][0],args.max || defaultTime[1][0]);
                    var yearIndex = (args.value || now.getFullYear()) - years[0];
                    var yearDomItems = new a.SelectH5(_this.createDomItems(years,'{value} 年'),yearIndex,function(index){
                        yearIndex = index;
                        _this.rc = {result:'success',data:years[yearIndex],index:yearIndex};
                        if(args.change) args.change.call({year:[yearIndex,years]},_this.rc);
                    },a.merge(a.clone(selectArgs),_args))
                    yearDomItems.build();
                    yearDomItems.dom.style.flex = 1;
                    box.appendChild(yearDomItems.dom);
                    o.run = function(value_){
                        var index_ = _this.numFormat(value_) - years[0];
                        var n = index_ - yearIndex;
                        yearDomItems.run(Math.abs(n),n / Math.abs(n));
                    }
                    break;
                case 2:
                    var value = args.value ? args.value.split('-') : [now.getFullYear(),now.getMonth() + 1];
                    value[1] = _this.numFormat(value[1]);
                    var min = args.min ? args.min.split('-') : [defaultTime[0][0],defaultTime[0][1]];
                    var max = args.max ? args.max.split('-') : [defaultTime[1][0],defaultTime[1][1]];
                    var yearsItems = _this.createItems(min[0],max[0]);
                    var yearsIndex = value[0] - yearsItems[0];
                    var monthItems = _this.createItems(1,12);
                    var monthIndex = value[1] - monthItems[0];
                    var changeContext = {year:[yearIndex,yearsItems],month:[monthIndex,monthItems]};
                    var yearDomItems = new a.SelectH5(_this.createDomItems(yearsItems,'{value} 年'),yearsIndex,function(index){
                        yearsIndex = index;
                        _this.rc = {result:'success',data:yearsItems[yearsIndex] + '-' + _this.numFormat(monthItems[monthIndex])};
                        if(args.change) args.change.call(changeContext,_this.rc);
                    },a.merge(a.clone(selectArgs),_args))
                    yearDomItems.build();
                    var monthDomItems = new a.SelectH5(_this.createDomItems(monthItems,'{value} 月'),monthIndex,function(index){
                        monthIndex = index;
                        _this.rc = {result:'success',data:yearsItems[yearsIndex] + '-' + _this.numFormat(monthItems[monthIndex])};
                        if(args.change) args.change.call(changeContext,_this.rc);
                    },a.merge(a.clone(selectArgs),_args))
                    monthDomItems.build();
                    yearDomItems.dom.style.flex = 1;
                    yearDomItems.dom.style.width = '50%';
                    yearDomItems.dom.style.float = 'left';
                    box.appendChild(yearDomItems.dom);
                    monthDomItems.dom.style.flex = 1;
                    monthDomItems.dom.style.width = '50%';
                    monthDomItems.dom.style.float = 'left';
                    box.appendChild(monthDomItems.dom);
                    o.run = function(value_){
                        value_ = value_.split('-');
                        var n0 = _this.numFormat(value_[0]) - yearIndex;
                        yearDomItems.run(Math.abs(n0),n0 / Math.abs(n0));
                        var n1 = _this.numFormat(value_[1]) - monthIndex;
                        monthDomItems.run(Math.abs(n1),n1 / Math.abs(n1));
                    }
                    break;
                default:
                    var value = args.value ? args.value.split('-') : [now.getFullYear(),now.getMonth() + 1,now.getDate()];
                    value[1] = _this.numFormat(value[1]);
                    value[2] = _this.numFormat(value[2]);
                    var min = args.min ? args.min.split('-') : defaultTime[0];
                    var max = args.max ? args.max.split('-') : defaultTime[1];
                    var yearsItems = _this.createItems(min[0],max[0]);
                    var yearsIndex = value[0] - yearsItems[0];
                    var monthItems = _this.createItems(1,12);
                    var monthIndex = value[1] - monthItems[0];
                    var dateItems = _this.createItems(1,30);
                    var dateIndex = value[2] - dateItems[0];
                    var month12 = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
                    var changeContext = {year:[yearIndex,yearsItems],month:[monthIndex,monthItems],date:[dateIndex,dateItems]};
                    var dateDomItems = new a.SelectH5(_this.createDomItems(dateItems,'{value} 日'),dateIndex,function(index){
                        dateIndex = index;
                        _this.rc = {result:'success',data:yearsItems[yearsIndex] + '-' + _this.numFormat(monthItems[monthIndex]) + '-' + _this.numFormat(dateItems[dateIndex])};
                        if(args.change) args.change.call(changeContext,_this.rc);
                    },a.merge(a.clone(selectArgs),_args))
                    var monthDomItems = new a.SelectH5(_this.createDomItems(monthItems,'{value} 月'),monthIndex,function(index){
                        monthIndex = index;
                        dateItems = _this.createItems(1,month12[monthIndex]);
                        dateIndex = dateIndex > dateItems[dateItems.length - 1] ? dateItems[dateItems.length - 1] : dateIndex;
                        dateDomItems.build(_this.createDomItems(dateItems,'{value} 日'),dateIndex);
                    },a.clone(selectArgs))
                    var yearDomItems = new a.SelectH5(_this.createDomItems(yearsItems,'{value} 年'),yearsIndex,function(index){
                        yearsIndex = index;
                        month12[1] = (yearsItems[yearsIndex] % 4 == 0 && yearsItems[yearsIndex] % 100 != 4) || yearsItems[yearsIndex] % 400 == 0 ? 29 : 28;
                        monthDomItems.build();
                        _this.rc = {result:'success',data:yearsItems[yearsIndex] + '-' + _this.numFormat(monthItems[monthIndex]) + '-' + _this.numFormat(dateItems[dateIndex])};
                        if(args.change) args.change.call(changeContext,_this.rc);
                    },a.clone(selectArgs))
                    yearDomItems.build();
                    yearDomItems.dom.style.flex = 1;
                    yearDomItems.dom.style.width = '33%';
                    yearDomItems.dom.style.float = 'left';
                    box.appendChild(yearDomItems.dom);
                    monthDomItems.dom.style.flex = 1;
                    monthDomItems.dom.style.width = '33%';
                    monthDomItems.dom.style.float = 'left';
                    box.appendChild(monthDomItems.dom);
                    dateDomItems.dom.style.flex = 1;
                    dateDomItems.dom.style.width = '33%';
                    dateDomItems.dom.style.float = 'left';
                    box.appendChild(dateDomItems.dom);
                    o.run = function(value_){
                        o.build({value:value_});
                    }
                    break;
            }
            _this.build(box,args);
        }
        o.build();
        return o;
    }
    this.picks = function(args,callback){
        args = args || {};
        var _this = this;
        var box = a.creatElement('div',{
            style:{
                display:'flex'
            }
        })
        this.rc = {result:'success'};
        var pickers = [];
        var pickDoms = [];
        var arr = args.args;
        for(var i = 0; i < arr.length; i ++){
            (function(i){
                arr[i].box = a.creatElement('div',{
                    style:a.merge({
                        flex:1,
                        float:'left',
                        width: (100 / arr.length) + '%'
                    }, arr[i].styles || {}),
                    parent:box
                })
                arr[i].endFn = function(index){
                    (function(i,index){
                        if(args.endFn) args.endFn(i,pickers,index,pickDoms);
                    })(i,index)
                }
                pickers[i] = new a.Picker();
                pickDoms[i] = pickers[i][arr[i].pickType](arr[i]);
            })(i)
        }
        _this.callback = function(ret){
            if(ret.result == 'success'){
                var rc = [];
                for(var i = 0; i < pickers.length; i ++) rc.push(pickers[i].rc.data);
                callback({result:'success',data:rc});
            }else{
                callback(ret);
            }
        }
        this.build(box,args);
        return pickers;
    }
}
//Picker end
//Toask begin
a.Toask = {
    cover:null,
    content:null,
    contentCover:null,
    dom:a.body,
    buildCover:function(coverStyle,toaskArgs){
        coverStyle = coverStyle || {};
        if(this.cover) this.close();
        if(toaskArgs.mask){
            coverStyle.background = '#000000';
            coverStyle.opacity = '0.01';
            coverStyle.filter = 'alpha(opacity=1)';
        }else{
            coverStyle.background = 'none';
        }
        this.cover = a.creatElement('div',{
            style:a.merge({
                position:'fixed',
                left:'0px',
                top:'0px',
                right:'0px',
                bottom:'0px',
                zIndex: a.zIndex()
            },coverStyle),
            parent:this.dom
        })
        if(typeof toaskArgs.append == 'function') {
            var nextElement = toaskArgs.append.call(this);
            if(nextElement) this.box.appendChild(nextElement);
        }
    },
    buildBox:function(args,defaultTitle){
        args = args || {};
        var size = args.size || a.computPX(244) + 'px';
        size = {width:size,height:size};
        args.title = args.title || defaultTitle || '';
        switch(args.icon){
            case 'loading':
                args.icon = '<i style="width:96px;height:96px;" class="loading"></i>';
                break;
            case 'none':
                args.icon = '';
                break;
            default:
                args.icon = args.icon || 'success_no_circle';
                args.icon = '<i style="font-size:96px;margin-bottom:96px;" class="icon-' + args.icon.replace(/_/g,'-') + '"></i>';
                break;
        }
        if(args.image) args.icon = '<image src="{image}" style="width:96px;height:96px;" />';
        var iconDisplay = 'auto';
        if(!args.icon){
            iconDisplay = 'none';
            size.height = 'auto';
        }
        var styles = a.merge({
            width:size.width,
            height:size.height,
            color:'#ffffff',
            textAlign:'center',
            position:'fixed',
            left:'50%',
            top:'50%',
            marginLeft:'-' + (size.width.replace('px','') / 2) + 'px',
            transform: 'translate(0, -50%)',
            background:'#000000',
            opacity:'0.8',
            borderRadius:a.computPX(10) + 'px',
            filter:'alpha(opacity=80)',
            zIndex:a.zIndex()
        },args.boxStyle || {})
        this.contentCover = a.creatElement('div',{
            parent:this.dom,
            style:styles
        });
        this.content = a.creatElement('div',{
            parent:this.dom,
            innerHTML:a.computStyle('<div style="height:96px;margin:16px;padding-top:32px;display:{iconDisplay}">{icon}</div><div style="padding:16px;">{title}</div>'._eval({
                icon:args.icon,
                title:args.title,
                image:args.image,
                iconDisplay:iconDisplay
            })),
            style:a.merge(styles,{
                background:'none',
                opacity:'1',
                filter:'alpha(opacity=100)',
                zIndex:a.zIndex()
            })
        });
        this.contentCover.style.height = a.getBoundingClientRect(this.content).height + 'px';
        return this.content;
    },
    open:function(args){
        args = a.merge(a.clone(a.Storage.get('Theme').Toask || {}),args || {});
        var _this = this;
        if(args.loading){
            args.icon = 'loading';
            this.buildCover(args.cover || {},args);
            this.buildBox(args,'加载中...');
        }else{
            this.buildCover(args.cover || {},args);
            this.buildBox(args);
            setTimeout(function(){
                _this.close(true);
            },args.duration || 3000)
        }
    },
    close:function(duration){
        if(this.cover) this.dom.removeChild(this.cover);
        this.cover = null;
        if(this.content) this.dom.removeChild(this.content);
        this.content = null;
        if(this.contentCover) this.dom.removeChild(this.contentCover);
        this.contentCover = null;
    }
}
//Toask end 
//Modal begin
a.Modal = {
    cover:null,
    content:null,
    item:new a.Item(),
    dom:a.body,
    itemNext:'',
    buildCover:function(coverStyle,toaskArgs){
        coverStyle = coverStyle || {};
        this.cover = a.creatElement('div',{
            style:a.merge({
                position:'fixed',
                left:'0px',
                top:'0px',
                right:'0px',
                bottom:'0px',
                background:'#000000',
                opacity:'0.6',
                filter:'alpha(opacity=60)',
                zIndex: a.zIndex()
            },coverStyle),
            parent:this.dom
        })
        if(typeof toaskArgs.append == 'function') {
            var nextElement = toaskArgs.append.call(this);
            if(nextElement) this.box.appendChild(nextElement);
        }
    },
    buildBox:function(args){
        var _this = this;
        args = args || {};
        args.showCancel = args.showCancel == undefined ? true : args.showCancel;
        args.content = args.content || '';
        var html = '',noTitle_content = 'padding-top:80px;';
        if(a.platform == 'Web'){
            a.Storage.set('pxScale',1);
            if(args.title) html += '<div id="modalTitle" style="height:40px;font-size:18px;font-weight:400;padding:8px 8px;text-align: left;">{title}</div>';
            html += '<div id="modalContent" style="flex:1;text-align: left;font-size: 14px;line-height: 1.3;word-wrap: break-word;word-break: break-all;color: #808080;padding:0px 8px 4px 8px;{noTitle_content}">{content}</div>';
            html += '<div id="modalBtn" style="margin-top:16px;border-top: 1px solid #D5D5D6;padding:8px 16px;text-align:right;">';
            if(args.btns) html += args.btns;
            if(args.showCancel) html += '<span id="modalCancel" style="font-size:16px;margin-right:16px;padding-right:16px;cursor: pointer;border-right: 1px solid #D5D5D6;color:{cancelColor};">{cancelText}</span>';
            html += '<span id="modalConfirm" style="font-size:16px;cursor: pointer;color:{confirmColor};">{confirmText}</span></div>'
            noTitle_content = 'padding-top:24px;'
            var styles = a.merge({
                width:'300px',
                minHeight:'100px',
                background:'#fff',
                color:'#353535',
                textAlign:'center',
                borderRadius:'10px',
                position:'fixed',
                left:'50%',
                top:'50%',
                zIndex:a.zIndex(),
                transform: 'translate(-50%, -50%)',
                display: 'flex',
                flexDirection: 'column'
            },args.boxStyle || {})
        }else{
            if(args.title) html += '<div id="modalTitle" style="height:114px;text-align:center;font-size:36px;font-weight:400;padding:42px 52px 16px 52px;">{title}</div>';
            html += '<div id="modalContent" style="flex:1;font-size: 30px;line-height: 1.3;word-wrap: break-word;word-break: break-all;color: #808080;padding:0px 48px 24px 48px;{noTitle_content}">{content}</div>';
            html += '<div id="modalBtn" style="border-top: 1px solid #D5D5D6;height:96px;display:flex;line-height:96px;">';
            if(args.btns) html += args.btns;
            if(args.showCancel) html += '<span id="modalCancel" style="border-right: 1px solid #D5D5D6;flex:1;color:{cancelColor};">{cancelText}</span>';
            html += '<span id="modalConfirm" style="flex:1;color:{confirmColor};">{confirmText}</span></div>'
            var styles = a.merge({
                width:a.computPX(600) + 'px',
                minHeight:'80px',
                background:'#fff',
                color:'#353535',
                textAlign:'center',
                borderRadius:a.computPX(10) + 'px',
                position:'fixed',
                left:'50%',
                top:'50%',
                zIndex:a.zIndex(),
                transform: 'translate(-50%, -50%)',
                display: 'flex',
                flexDirection: 'column'
            },args.boxStyle || {})
        }
        
        //styles.marginLeft = '-' + styles.width.replace('px','') / 2 + 'px';
        this.content = a.creatElement('div',{
            parent:this.dom,
            innerHTML:a.computStyle(html._eval(a.merge({
                cancelText:'取消',
                cancelColor:'#000000',
                confirmText:'确定',
                confirmColor:'#3cc51f',
                noTitle_content:args.title ? '' : noTitle_content
            },args))),
            style:styles
        })
        if(args.contentDom) document.getElementById('modalContent').appendChild(args.contentDom)
        if(args.showCancel){
            document.getElementById('modalCancel').onclick = function(){
              if(typeof args.success == 'function'){
                if(args.success({cancel:true}) !== false){
                  _this.close();
                }
              }else{
                _this.close();
              }
            }
        }
        document.getElementById('modalConfirm').onclick = function(){
          if(typeof args.success == 'function'){
            if(args.success({confirm:true}) !== false){
              _this.close();
            }
          }else{
            _this.close();
          }
        }
        if(args.styles){
            for(var key in args.styles){
                var elem = document.getElementById(key);
                if(!elem) continue;
                var styles = typeof args.styles[key] == 'string' ? a.styleSheet(args.styles[key]) : args.styles[key];
                for(var k in styles) elem.style[k] = styles[k];
            }
        }
        return this.content;
    },
    modal:function(args){
        args = a.merge(a.clone(a.Storage.get('Theme').Modal || {}),args || {});
        var _this = this;
        this.item._push(function(next){
            _this.buildCover(args.cover || {},args);
            _this.buildBox(args);
            _this.itemNext = next;
        });
        if(!this.item.begined) this.item._do();
    },
    confirm:function(msg,resolve, reject){
        this.modal(a.merge({
            content:msg,
            title:'',
            success:function(ret){
                if(ret.confirm && typeof resolve == 'function') resolve();
                if(ret.cancel && typeof reject == 'function') reject();
            }
        },a.Storage.get('Theme').Modal_confirm || {}));
    },
    alert:function(msg,next){
        this.modal(a.merge({
            showCancel:false,
            content:msg,
            title:'',
            success:next
        },a.Storage.get('Theme').Modal_alert || {}));
    },
    close:function(duration){
        if(this.cover) this.dom.removeChild(this.cover);
        if(this.content) this.dom.removeChild(this.content);
        this.cover = null;
        this.content = null;
        if(this.itemNext) this.itemNext();
    }
}
//Modal end 
//ImgEdit begin
a.ImgEdit = function(args){
    args = args || {};
    var _this = this;
    this.width = args.width;
    this.height = args.height;
    this.maxWidth = args.maxWidth || a.computPX(1000);
    this.maxHeight = args.maxHeight || a.computPX(400);
    this.name = args.name;
    this.radius = args.radius || 0;
    this.id = a.zIndex();
    this.mimeType = args.mimeType || 'png';
    this.compress = args.compress || 0.92;
    this.canvas = '';
    this.ctx = '';
    this.img = new Image();
    this.left = 0;
    this.top = 0;
    this.scale = 1;
    this.fillStyle = args.fillStyle;
    this.fileSize = function(size){
        var unit = "B";
        if(size > 1024){
            size = Math.ceil(size / 1024);
            unit = "Kb";
            if(size > 1024){
                size = parseInt(size / 1024 * 100) / 100;
                unit = "Mb";
            }
        }
        return size + unit;
    }
    this.init = function(args){
        args =  args || {};
        a.merge(this,args);
    }
    this.recommend = function(){
        if(!this.width) {
            if(!this.height){
                this.width = this.img.width;
                this.height = this.img.height;
            }else{
                this.width = this.height / this.img.height * this.img.width;
            }
        }else{
            if(!this.height) this.height = this.width / this.img.width * this.img.height;
        }
        var imgSize = a.setImgSize({
            w:this.img.width,
            h:this.img.height,
            _w:this.width,
            _h:this.height
        })
        this.left = imgSize[3];
        this.top = imgSize[2];
        this.scale = imgSize[4];
    }
    this.comput = function(){
        var imgSize = a.setImgSize({w:this.width,h:this.height,_w:this.maxWidth,_h:this.maxHeight});
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        this.canvas.style.transform = 'scale(' + imgSize[4] + ',' + imgSize[4] + ')';
        this.canvas.style.top = imgSize[2] + 'px';
        this.canvas.style.left = imgSize[3] + 'px';
        this.canvas.style.background = 'url(data:image/jpg;base64,/9j/4QAYRXhpZgAASUkqAAgAAAAAAAAAAAAAAP/sABFEdWNreQABAAQAAABkAAD/4QN3aHR0cDovL25zLmFkb2JlLmNvbS94YXAvMS4wLwA8P3hwYWNrZXQgYmVnaW49Iu+7vyIgaWQ9Ilc1TTBNcENlaGlIenJlU3pOVGN6a2M5ZCI/PiA8eDp4bXBtZXRhIHhtbG5zOng9ImFkb2JlOm5zOm1ldGEvIiB4OnhtcHRrPSJBZG9iZSBYTVAgQ29yZSA1LjMtYzAxMSA2Ni4xNDU2NjEsIDIwMTIvMDIvMDYtMTQ6NTY6MjcgICAgICAgICI+IDxyZGY6UkRGIHhtbG5zOnJkZj0iaHR0cDovL3d3dy53My5vcmcvMTk5OS8wMi8yMi1yZGYtc3ludGF4LW5zIyI+IDxyZGY6RGVzY3JpcHRpb24gcmRmOmFib3V0PSIiIHhtbG5zOnhtcE1NPSJodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvbW0vIiB4bWxuczpzdFJlZj0iaHR0cDovL25zLmFkb2JlLmNvbS94YXAvMS4wL3NUeXBlL1Jlc291cmNlUmVmIyIgeG1sbnM6eG1wPSJodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvIiB4bXBNTTpPcmlnaW5hbERvY3VtZW50SUQ9InhtcC5kaWQ6NjUyOGEzOGUtODJkNy00ZjRlLWFmZjQtOTk5NjQyOGVlMjkwIiB4bXBNTTpEb2N1bWVudElEPSJ4bXAuZGlkOkM2MkVBNUIwN0Q3QjExRTY4MTRERjgyNjdFOUI5MUI4IiB4bXBNTTpJbnN0YW5jZUlEPSJ4bXAuaWlkOkM2MkVBNUFGN0Q3QjExRTY4MTRERjgyNjdFOUI5MUI4IiB4bXA6Q3JlYXRvclRvb2w9IkFkb2JlIFBob3Rvc2hvcCBDUzYgKFdpbmRvd3MpIj4gPHhtcE1NOkRlcml2ZWRGcm9tIHN0UmVmOmluc3RhbmNlSUQ9InhtcC5paWQ6MUQ1RTczRDI3NDdERTYxMThBMEY5NkJFOTFFMjYyNUUiIHN0UmVmOmRvY3VtZW50SUQ9InhtcC5kaWQ6NjUyOGEzOGUtODJkNy00ZjRlLWFmZjQtOTk5NjQyOGVlMjkwIi8+IDwvcmRmOkRlc2NyaXB0aW9uPiA8L3JkZjpSREY+IDwveDp4bXBtZXRhPiA8P3hwYWNrZXQgZW5kPSJyIj8+/+4ADkFkb2JlAGTAAAAAAf/bAIQAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQICAgICAgICAgICAwMDAwMDAwMDAwEBAQEBAQECAQECAgIBAgIDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMD/8AAEQgACAAIAwERAAIRAQMRAf/EAFUAAQAAAAAAAAAAAAAAAAAAAAoBAQAAAAAAAAAAAAAAAAAAAAAQAAADCQAAAAAAAAAAAAAAABITFREhQWIUZYWVNxEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8Achyq/L2LpEvYnnqMgQRa4P/Z)';
        
        if(this.fillStyle){
            this.ctx.fillStyle = this.fillStyle;
            this.ctx.fillRect(0,0,this.width,this.height);
        }

        //圆角
        if(this.radius){
            //左上
            var site = [[this.radius,0],[0,0],[0,this.radius]];
            this.ctx.moveTo(site[0][0],site[0][1]);
            this.ctx.arcTo(site[1][0],site[1][1],site[2][0],site[2][1],this.radius);
            //左下
            site = [[0,this.height - this.radius],[0,this.height],[this.radius,this.height]];
            this.ctx.lineTo(site[0][0],site[0][1]);
            this.ctx.arcTo(site[1][0],site[1][1],site[2][0], site[2][1],this.radius);
            //右下
            site = [[this.width - this.radius,this.height],[this.width,this.height],[this.width,this.height - this.radius]];
            this.ctx.lineTo(site[0][0],site[0][1]);
            this.ctx.arcTo(site[1][0],site[1][1],site[2][0], site[2][1],this.radius);
            //右上
            site = [[this.width,this.radius],[this.width,0],[this.width - this.radius,0]];
            this.ctx.lineTo(site[0][0],site[0][1]);
            this.ctx.arcTo(site[1][0],site[1][1],site[2][0], site[2][1],this.radius);
            this.ctx.closePath();
            this.ctx.clip();
        }
        this.ctx.translate(this.left,this.top);
        this.ctx.drawImage(this.img,0,0,this.img.width * this.scale,this.img.height * this.scale);
    }
    this.show = function(){
        this.recommend();
        var canvasBox = document.getElementById('canvasBox' + this.id);
        canvasBox.style.height = this.maxHeight + 'px';
        this.canvas = a.creatElement('canvas',{
            width:300,
            height:300,
            style:{
                position:'relative',
                transformOrigin: 'left top',
                cursor:'move'
            },
            parent:canvasBox
        });
        function scrollFunc(e){
            e.preventDefault();
            if((e.wheelDelta && e.wheelDelta > 0) || (e.detail && e.detail < 0)){
                _this.scale += 0.02;
            }else{
                _this.scale -= 0.02;
            }
            _this.comput();
            _this.getData();
        }
        a.on(this.canvas,'mousewheel',scrollFunc);
        a.on(this.canvas,'DOMMouseScroll',scrollFunc);
        a.on(this.canvas,'move',function(e){
            _this.left = e.xyz._x;
            _this.top = e.xyz._y;
            _this.comput();
        },{
            start:function(){
                return [_this.left,_this.top];
            },
            end:function(){
                _this.getData();
            }
        });

        this.ctx = this.canvas.getContext("2d");
        this.comput();
        if(args.unEditable) return false;
        var editBox = document.getElementById('editBox' + this.id);
        var inputStyle = {
            border:'1px solid #e4e4e4',
            height:'20px',
            width:'100px',
            margin:'8px',
            padding:'3px 8px',
            fontSize:'14px'
        }
        var widthInput = a.creatElement('input',{
            type:'number',
            attr:{
                placeholder:'宽'
            },
            style:inputStyle,
            value:this.width,
            parent:editBox,
            onblur:function(){
                if(this.value > 0){
                    _this.width = this.value;
                    _this.comput();
                    _this.getData();
                }else{
                    this.value = _this.width;
                }
            }
        })
        var heihtInput = a.creatElement('input',{
            type:'number',
            attr:{
                placeholder:'高'
            },
            style:inputStyle,
            value:this.height,
            parent:editBox,
            onblur:function(){
                if(this.value > 0){
                    _this.height = this.value;
                    _this.comput();
                    _this.getData();
                }else{
                    this.value = _this.height;
                }
            }
        })
        var radiusInput = a.creatElement('input',{
            type:'number',
            attr:{
                placeholder:'圆角'
            },
            style:inputStyle,
            value:this.radius,
            parent:editBox,
            onblur:function(){
                if(this.value >= 0){
                    _this.radius = this.value;
                    _this.comput();
                    _this.getData();
                }else{
                    this.value = _this.radius;
                }
            }
        })
        var radiusInput = a.creatElement('button',{
            innerHTML:'推荐',
            style:'width:60px;height:24px;overflow:hidden;text-align:center;line-height:24px;border:1px solid #ccc;background:none;font-size:14px;',
            parent:editBox,
            onclick:function(){
                _this.recommend();
                _this.comput();
                _this.getData();
            }
        })
    }
    this.getData = function(){
        var url = this.canvas.toDataURL("image/" + this.mimeType,this.compress);
        var blob = a.UrlToBlob(url);
        this.canvas.title = '大小:' + this.fileSize(blob.size) + ',原图比例:' + parseInt(this.scale * 10000) / 100 + '%';
        return {
            url:url,
            blob:a.UrlToBlob(url),
            name:this.name.replace(/\.\w+$/,'') + '.' + this.mimeType
        }
    }
    this.open = function(imgUrl,next,_args){
        if(_args) a.merge(this,_args);
        a.Modal.modal({
            title:'编辑' + (this.name || '图片'),
            content:'<div id="canvasBox' + this.id + '" style="background:#000;text-align:left;"></div><div style="text-align:left;" id="editBox' + this.id + '"></div>',
            boxStyle:{
                width:this.maxWidth + 'px'
            },
            styles:{
                modalContent:'padding:0px;'
            },
            success:function(ret){
                next(ret.confirm ? _this.getData() : {errorMsg:'用户取消'});
            }
        })
        this.img.onload = function(){
            if(!(_this.width > 0)) _this.width = this.width;
            if(!(_this.height > 0)) _this.height = this.height;
            _this.recommend();
            _this.show();
            if(typeof args.afterOpen == 'function') args.afterOpen.call(_this);
        }
        this.img.src = imgUrl;
    }
}
//ImgEdit end
//mouseOverShow begin
a.mouseOverShow = function(mouseoverObj,showObj,args){
    args = args || {};
    var id = a.zIndex(),timer = 0;
    a.on(mouseoverObj,'mouseover',function(){
        if(timer) {
            clearTimeout(timer);
        }else{
            var rect = a.getBoundingClientRect(mouseoverObj);
            if(args.string) {
                var top = rect.top + rect.height + 8;
                var left = rect.left;
                showObj = a.creatElement('div',{
                    id:'mouseOverShow' + id,
                    className:'mouseOverShow',
                    style:'position:fixed;left:' + left + 'px;top:' + top + 'px;border-radius:5px;width:180px;padding:16px 0px 16px 16px;background:#000;color:#fff;line-height:24px;background:#000;color:#fff;z-index:{zIndex}'._eval({zIndex:a.zIndex(4)}) + (args.style || ''),
                    innerHTML:args.string,
                    parent:true
                })
                if(args.init) args.init(id);
                rect = mouseoverObj.getBoundingClientRect();
                if(rect.height + top > a.body.clientWidth) {
                    showObj.style.top = 'auto';
                    showObj.style.bottom = '0px';
                }
                if(rect.height + left > a.body.clientHeight) {
                    showObj.style.left = 'auto';
                    showObj.style.right = '0px';
                }
                showObjBind();
            }else{
                showObj.style.display = 'block';
            }
            if(args.showFun) args.showFun.call(null,mouseoverObj,showObj,rect);
        }
    })
    a.on(mouseoverObj,'mouseout',function(){
        timer = setTimeout(function(){
            if(args.string) {
                showObj.parentNode.removeChild(showObj);
                showObj = null;
            }else{
                showObj.style.display = 'none';
            }
            if(args.hideFun) args.hideFun.call(null,mouseoverObj,showObj);
            timer = 0;
        },300)
    })
    if(showObj) showObjBind();
    function showObjBind(){
        a.on(showObj,'mouseover',function(){
            clearTimeout(timer);
        })
        a.on(showObj,'mouseout',function(){
            timer = setTimeout(function(){
                if(args.string) {
                    showObj.parentNode.removeChild(showObj);
                    showObj = null;
                }else{
                    showObj.style.display = 'none';
                }
                if(args.hideFun) args.hideFun.call(null,mouseoverObj,showObj);
                timer = 0;
            },300)
        })
    }
}
//mouseOverShow enda.$ = function(selector,_dom){
    var events = ['click','change','mouseover','mouseout','mousedown','mousemove','mouseup','keydown','keypress','keyup'];
    function $extend(dom){
        var $ = [dom];
        if(dom){
            $.attr = function(key,value){
                if(value == undefined){
                    return dom.getAttribute(key);
                }else{
                    dom.setAttribute(key,value);
                }
            }
            $.removeAttr = function(key){
                dom.removeAttribute(key);
            }
            var classes = (dom.className || '').split(' ');
            $.classes = {};
            for(var i = 0; i < classes.length; i ++) $.classes[classes[i]] = true;
            function useClasses(){
                var classes = '';
                for(var key in $.classes) if($.classes[key]) classes += ' ' + key;
                dom.className = classes.replace(' ','');
            }
            $.addClass = function(classes){
                classes = classes.split(' ');
                for(var i = 0; i < classes.length; i ++) $.classes[classes[i]] = true;
                useClasses();
            }
            $.removeClass = function(className){
                $.classes[className] = false;
                useClasses();
            }
            $.css = function(_key,value){
                var csses = _key && typeof _key == 'object' ? _key : a.styleSheet(value ? _key + ':' + value : _key);
                for(var key in csses) {
                    dom.style[key] = csses[key];
                    if(key === 'opacity') dom.style.filter = 'alpha(opacity=' + (csses[key] * 100) + ')';
                }
            }
            $.width = function(width){
                if(width == undefined){
                    return a.getBoundingClientRect(dom).width;
                }else{
                    dom.style.width = width + 'px';
                }
            }
            $.height = function(height){
                if(width == undefined){
                    return a.getBoundingClientRect(dom).height;
                }else{
                    dom.style.height = height + 'px';
                }
            }
            $.offset = function(){
                return {
                    left:dom.offsetLeft,
                    top:dom.offsetTop
                }
            }
            $.scrollTop = function(n){
                if(n == undefined){
                    return dom.scrollTop;
                }else{
                    dom.scrollTop = n;
                }
            }
            $.scrollLeft = function(n){
                if(n == undefined){
                    return dom.scrollLeft;
                }else{
                    dom.scrollLeft = n;
                }
            }
            $.size = function(){
                return 1;
            }
            $.hide = function(){
                dom.style.display = 'none';
            }
            $.show = function(){
                dom.style.display = 'block';
            }
            $.parent = function(){
                return dom.parentNode;
            }
            $.prev = function(){
                function prev(dom){
                    if(!dom.previousSibling){
                        return null;
                    }else if(dom.previousSibling.nodeType == 1 || dom.previousSibling.nodeType == 3){
                        return a.$(dom.previousSibling);
                    }else{
                        prev(dom.previousSibling);
                    }
                }
                return prev(dom);
            }
            $.prevAll = function(){
                var prevs = [];
                function prev(dom){
                    if(dom.previousSibling && (dom.previousSibling.nodeType == 1 || dom.previousSibling.nodeType == 3)){
                        prevs.push(dom.previousSibling);
                        if(dom.previousSibling.previousSibling) prev(dom.previousSibling);
                    }
                }
                return $elems(prevs);
            }
            $.next = function(){
                function next(dom){
                    if(!dom.nextSibling){
                        return null;
                    }else if(dom.nextSibling.nodeType == 1 || dom.nextSibling.nodeType == 3){
                        return a.$(dom.nextSibling);
                    }else{
                        next(dom.nextSibling);
                    }
                }
                return next(dom);
            }
            $.nextAll = function(){
                var nexts = [];
                function prev(dom){
                    if(dom.nextSibling && (dom.nextSibling.nodeType == 1 || dom.nextSibling.nodeType == 3)){
                        prevs.push(dom.nextSibling);
                        if(dom.nextSibling.nextSibling) prev(dom.nextSibling);
                    }
                }
                return $elems(nexts);
            }
            $.children = function(){
                return $elems(dom.childNodes);
            }
            $.find = function(selector){
                return a.$(selector,dom);
            }
            $.remove = function(){
                if(dom.parentNode) dom.parentNode.removeChild(dom);
            }
            $.append = function(children){
                if(typeof children == 'string'){
                    children = a.creatElement('div',{innerHTML:children}).childNodes;
                }else{
                    if(!children.sort) children = [children];
                }
                var nodes = [];
                for(var i = 0; i < children.length; i ++) nodes.push(children[i]);
                for(var i = 0; i < nodes.length; i ++){
                    if(nodes[i].nodeType == 1 || nodes[i].nodeType == 3) dom.appendChild(nodes[i]);
                }
            }
            $.html = function(innerHTML){
                if(innerHTML != undefined){
                    dom.innerHTML = '';
                    $.append(innerHTML);
                }else{
                    return dom.innerHTML;
                }
            }
            $.val = function(value){
                if(value == undefined){
                    return dom.value;
                }else{
                    dom.value = value;
                }
            }
            for(var i = 0; i < events.length; i ++){
                (function(eventType){
                    $[eventType] = function(fun){
                        if(typeof fun == 'function'){
                            dom['on' + eventType] = fun;
                        }else{
                            dom[eventType]();
                        }
                    }
                })(events[i])
            }
            $.bind = function(eventType,fun,bool){
                if(dom.addEventListener){
                    dom.addEventListener(eventType,fun,bool);
                }else if(dom.attachEvent){
                    dom.attachEvent('on' + eventType,fun,bool);
                }
            }
            $.unbind = function(eventType,fun){
                if(dom.removeEventListener){
                    dom.removeEventListener(eventType,fun,bool);
                }else if(dom.detachEvent){
                    dom.detachEvent('on' + eventType,fun);
                }
            }
        }else{
            $.size = function(){
                return 0;
            }
        }
        return $;
    }
    function $elems(elems){
        var nodes = [];
        for(var i = 0; i < elems.length; i ++) {
            nodes.push($extend(elems[i]));
        }
        var exts = ['removeAttr','addClass','removeClass','html','width','height','scrollTop','scrollLeft','css','show','hide','remove','append'];
        for(var i = 0; i < exts.length; i ++){
            (function(i){
                nodes[exts[i]] = function(){
                    for(var j = 0; j < nodes.length; j ++) nodes[j][exts[i]].apply(null,arguments);
                }
            })(i)
        }
        nodes.each = function(fun){
            for(var i = 0; i < nodes.length; i ++) (function(i){fun.call(nodes[i][0],i)})(i)
        }
        nodes.eq = function(i){
            return nodes[i];
        }
        nodes.size = function(){
            return nodes.length;
        }
        for(var i = 0; i < events.length; i ++){
            (function(eventType){
                nodes[eventType] = function(fun){
                    for(var i = 0; i < nodes.length; i ++) {
                        nodes[i][eventType](fun);
                    }
                } 
            })(events[i])
        }
        return nodes;
    }
    function $id(id,dom){
        dom = dom && dom.getElementById ? dom : document;
        return $extend(dom.getElementById(id));
    }
    function $tagName(tagName,dom){
        dom = dom && dom.getElementsByTagName ? dom : document;
        return $elems(dom.getElementsByTagName(tagName));
    }
    function $class(className,dom){
        var elems = $tagName('*',dom),rc = [],reg = new RegExp(className + '\\s');
        for(var i = 0; i < elems.length; i ++) if(reg.test(elems[i][0].className + ' ')) rc.push(elems[i][0]);
        return $elems(rc);
    }
    if(typeof selector == 'string'){
        if(selector.charAt(0) == '#'){
            return $id(selector.replace('#',''),_dom);
        }else if(selector.charAt(0) == '.'){
            return $class(selector.replace('.',''),_dom);
        }else{
            return $tagName(selector,_dom);
        }
    }else if(selector.tagName){
        return $extend(selector);
    }else if(selector.sort){
        return $elems(selector);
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
}a.Bdv = function(options){
    for (let key in options) this[key] = options[key]
    let Item = new a.Item()
    this.fetch = async function(url, options){
        options = options || {}
        options.headers = options.headers || {}
        if(this.PageLoading && this.PageLoading.open) {
            if(this.PageLoading.timers) {
                clearTimeout(this.PageLoading.timers)
            }else{
                this.PageLoading.open()
            }
        }
        options.headers.token = await this.getToken()
        // let rc = await (new a.Ajax(null,null,{ storage:{
        //     name:a.MD5(url + JSON.stringify({ ...options.body, _:'' } )),
        //     type:1
        // }, xhr:this.xhr,timeout:10 * 60 * 1000 })).fetch(url,options)
        let rc = await (new a.Ajax(null,null,{ xhr:this.xhr,timeout:10 * 60 * 1000 })).fetch(url,options)
        if(this.PageLoading && this.PageLoading.close) {
            this.PageLoading.timers = setTimeout(()=>{
                this.PageLoading.close()
            } ,300)
        }
        return typeof rc == 'string' ? JSON.parse(rc) : rc
    }
    let base64 = new a.Base64()
    this.getToken = async function() {
        if (this.token) return this.token
        this.token = a.Storage.get('token',1)
        if (this.token) return this.token
    }
    this.init = async function(dom){
        let iframes = (dom || document).querySelectorAll('iframe')
        for (let i = 0; i < iframes.length; i++) {
            let viewid = iframes[i].getAttribute('viewid')
            let params = iframes[i].getAttribute('params') || ''
            params = params.replace('token=','client_token=')
            if(viewid) {
                iframes[i].removeAttribute('viewid')
                iframes[i].removeAttribute('params')
                iframes[i].setAttribute('src', `${this.APIURL}/dataview?id=${viewid}&token=${await this.getToken()}&${params}`)
            }
        }
    }
    Item._push(async next => {
        await this.getToken()
        this.init()
        next()
    })
    Item._do()
    this.dataset = async function (id,params) {
        return new Promise(_next => {
            Item._push(async next => {
                next()
                _next(await this.fetch(`${this.APIURL}/v1/dataset`, { body:{ id,...params }}))
            })
        })
    }
    this.dataview = async function(id,params){
        return new Promise(_next => {
            Item._push(async next => {
                next()
                _next(await this.fetch(`${this.APIURL}/v1/dataview`, { body:{ id,...params }}))
            })
        })
    }
}//流式获取接口数据，只支持post方法
a.FetchReader = async function (args) {
    //url 请求地址
    //method 请求方式
    //headers 请求头
    //body 请求体
    //read 读取中，返回本次内容及当前内容
    //done 读取完成，返回完整内容
    args = args || {}
    let headers = args.headers || {}
    headers['Content-Type'] = headers['Content-Type'] || 'application/json'

    const response = await fetch(args.url, {
        method: args.method || 'POST',
        headers,
        body: JSON.stringify(args.body)
    })

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let text = ''
    while (true) {
        const { done, value } = await reader.read()
        if (!done) {
            const chunk = decoder.decode(value)
            text += chunk
            args.read(chunk,text)
        }else{
            if(args.done) args.done(text)
            return text
        }
    }
}
a.Version = {"createTime":1769394523509,"authorize":0};

//定义属性不可编辑/枚举/配置
if(Object.defineProperties){
    var b = {};
    for(var key in a){
    	b[key] = {value:a[key],writable:false,enumerable:false,configurable:false};
    }
    a = Object.defineProperties({},b);
}
})(Y)