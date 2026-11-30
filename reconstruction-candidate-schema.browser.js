var ReconstructionCandidateSchema = (function() {
  "use strict";
  function getDefaultExportFromCjs(x) {
    return x && x.__esModule && Object.prototype.hasOwnProperty.call(x, "default") ? x["default"] : x;
  }
  var reconstructionCandidateSchema$1 = { exports: {} };
  var ucs2length = {};
  var hasRequiredUcs2length;
  function requireUcs2length() {
    if (hasRequiredUcs2length) return ucs2length;
    hasRequiredUcs2length = 1;
    Object.defineProperty(ucs2length, "__esModule", { value: true });
    function ucs2length$1(str) {
      const len = str.length;
      let length = 0;
      let pos = 0;
      let value;
      while (pos < len) {
        length++;
        value = str.charCodeAt(pos++);
        if (value >= 55296 && value <= 56319 && pos < len) {
          value = str.charCodeAt(pos);
          if ((value & 64512) === 56320)
            pos++;
        }
      }
      return length;
    }
    ucs2length.default = ucs2length$1;
    ucs2length$1.code = 'require("ajv/dist/runtime/ucs2length").default';
    return ucs2length;
  }
  var formats = {};
  var hasRequiredFormats;
  function requireFormats() {
    if (hasRequiredFormats) return formats;
    hasRequiredFormats = 1;
    (function(exports) {
      Object.defineProperty(exports, "__esModule", { value: true });
      exports.formatNames = exports.fastFormats = exports.fullFormats = void 0;
      function fmtDef(validate, compare) {
        return { validate, compare };
      }
      exports.fullFormats = {
        // date: http://tools.ietf.org/html/rfc3339#section-5.6
        date: fmtDef(date, compareDate),
        // date-time: http://tools.ietf.org/html/rfc3339#section-5.6
        time: fmtDef(getTime(true), compareTime),
        "date-time": fmtDef(getDateTime(true), compareDateTime),
        "iso-time": fmtDef(getTime(), compareIsoTime),
        "iso-date-time": fmtDef(getDateTime(), compareIsoDateTime),
        // duration: https://tools.ietf.org/html/rfc3339#appendix-A
        duration: /^P(?!$)((\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+S)?)?|(\d+W)?)$/,
        uri,
        "uri-reference": /^(?:[a-z][a-z0-9+\-.]*:)?(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'"()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?(?:\?(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i,
        // uri-template: https://tools.ietf.org/html/rfc6570
        "uri-template": /^(?:(?:[^\x00-\x20"'<>%\\^`{|}]|%[0-9a-f]{2})|\{[+#./;?&=,!@|]?(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?(?:,(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?)*\})*$/i,
        // For the source: https://gist.github.com/dperini/729294
        // For test cases: https://mathiasbynens.be/demo/url-regex
        url: /^(?:https?|ftp):\/\/(?:\S+(?::\S*)?@)?(?:(?!(?:10|127)(?:\.\d{1,3}){3})(?!(?:169\.254|192\.168)(?:\.\d{1,3}){2})(?!172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})(?:[1-9]\d?|1\d\d|2[01]\d|22[0-3])(?:\.(?:1?\d{1,2}|2[0-4]\d|25[0-5])){2}(?:\.(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-4]))|(?:(?:[a-z0-9\u{00a1}-\u{ffff}]+-)*[a-z0-9\u{00a1}-\u{ffff}]+)(?:\.(?:[a-z0-9\u{00a1}-\u{ffff}]+-)*[a-z0-9\u{00a1}-\u{ffff}]+)*(?:\.(?:[a-z\u{00a1}-\u{ffff}]{2,})))(?::\d{2,5})?(?:\/[^\s]*)?$/iu,
        email: /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i,
        hostname: /^(?=.{1,253}\.?$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[-0-9a-z]{0,61}[0-9a-z])?)*\.?$/i,
        // optimized https://www.safaribooksonline.com/library/view/regular-expressions-cookbook/9780596802837/ch07s16.html
        ipv4: /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/,
        ipv6: /^((([0-9a-f]{1,4}:){7}([0-9a-f]{1,4}|:))|(([0-9a-f]{1,4}:){6}(:[0-9a-f]{1,4}|((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){5}(((:[0-9a-f]{1,4}){1,2})|:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){4}(((:[0-9a-f]{1,4}){1,3})|((:[0-9a-f]{1,4})?:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){3}(((:[0-9a-f]{1,4}){1,4})|((:[0-9a-f]{1,4}){0,2}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){2}(((:[0-9a-f]{1,4}){1,5})|((:[0-9a-f]{1,4}){0,3}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){1}(((:[0-9a-f]{1,4}){1,6})|((:[0-9a-f]{1,4}){0,4}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(:(((:[0-9a-f]{1,4}){1,7})|((:[0-9a-f]{1,4}){0,5}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:)))$/i,
        regex,
        // uuid: http://tools.ietf.org/html/rfc4122
        uuid: /^(?:urn:uuid:)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
        // JSON-pointer: https://tools.ietf.org/html/rfc6901
        // uri fragment: https://tools.ietf.org/html/rfc3986#appendix-A
        "json-pointer": /^(?:\/(?:[^~/]|~0|~1)*)*$/,
        "json-pointer-uri-fragment": /^#(?:\/(?:[a-z0-9_\-.!$&'()*+,;:=@]|%[0-9a-f]{2}|~0|~1)*)*$/i,
        // relative JSON-pointer: http://tools.ietf.org/html/draft-luff-relative-json-pointer-00
        "relative-json-pointer": /^(?:0|[1-9][0-9]*)(?:#|(?:\/(?:[^~/]|~0|~1)*)*)$/,
        // the following formats are used by the openapi specification: https://spec.openapis.org/oas/v3.0.0#data-types
        // byte: https://github.com/miguelmota/is-base64
        byte,
        // signed 32 bit integer
        int32: { type: "number", validate: validateInt32 },
        // signed 64 bit integer
        int64: { type: "number", validate: validateInt64 },
        // C-type float
        float: { type: "number", validate: validateNumber },
        // C-type double
        double: { type: "number", validate: validateNumber },
        // hint to the UI to hide input strings
        password: true,
        // unchecked string payload
        binary: true
      };
      exports.fastFormats = {
        ...exports.fullFormats,
        date: fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\d$/, compareDate),
        time: fmtDef(/^(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i, compareTime),
        "date-time": fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\dt(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i, compareDateTime),
        "iso-time": fmtDef(/^(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)?$/i, compareIsoTime),
        "iso-date-time": fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\d[t\s](?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)?$/i, compareIsoDateTime),
        // uri: https://github.com/mafintosh/is-my-json-valid/blob/master/formats.js
        uri: /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/)?[^\s]*$/i,
        "uri-reference": /^(?:(?:[a-z][a-z0-9+\-.]*:)?\/?\/)?(?:[^\\\s#][^\s#]*)?(?:#[^\\\s]*)?$/i,
        // email (sources from jsen validator):
        // http://stackoverflow.com/questions/201323/using-a-regular-expression-to-validate-an-email-address#answer-8829363
        // http://www.w3.org/TR/html5/forms.html#valid-e-mail-address (search for 'wilful violation')
        email: /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i
      };
      exports.formatNames = Object.keys(exports.fullFormats);
      function isLeapYear(year) {
        return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
      }
      const DATE = /^(\d\d\d\d)-(\d\d)-(\d\d)$/;
      const DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      function date(str) {
        const matches = DATE.exec(str);
        if (!matches)
          return false;
        const year = +matches[1];
        const month = +matches[2];
        const day = +matches[3];
        return month >= 1 && month <= 12 && day >= 1 && day <= (month === 2 && isLeapYear(year) ? 29 : DAYS[month]);
      }
      function compareDate(d1, d2) {
        if (!(d1 && d2))
          return void 0;
        if (d1 > d2)
          return 1;
        if (d1 < d2)
          return -1;
        return 0;
      }
      const TIME = /^(\d\d):(\d\d):(\d\d(?:\.\d+)?)(z|([+-])(\d\d)(?::?(\d\d))?)?$/i;
      function getTime(strictTimeZone) {
        return function time(str) {
          const matches = TIME.exec(str);
          if (!matches)
            return false;
          const hr = +matches[1];
          const min = +matches[2];
          const sec = +matches[3];
          const tz = matches[4];
          const tzSign = matches[5] === "-" ? -1 : 1;
          const tzH = +(matches[6] || 0);
          const tzM = +(matches[7] || 0);
          if (tzH > 23 || tzM > 59 || strictTimeZone && !tz)
            return false;
          if (hr <= 23 && min <= 59 && sec < 60)
            return true;
          const utcMin = min - tzM * tzSign;
          const utcHr = hr - tzH * tzSign - (utcMin < 0 ? 1 : 0);
          return (utcHr === 23 || utcHr === -1) && (utcMin === 59 || utcMin === -1) && sec < 61;
        };
      }
      function compareTime(s1, s2) {
        if (!(s1 && s2))
          return void 0;
        const t1 = (/* @__PURE__ */ new Date("2020-01-01T" + s1)).valueOf();
        const t2 = (/* @__PURE__ */ new Date("2020-01-01T" + s2)).valueOf();
        if (!(t1 && t2))
          return void 0;
        return t1 - t2;
      }
      function compareIsoTime(t1, t2) {
        if (!(t1 && t2))
          return void 0;
        const a1 = TIME.exec(t1);
        const a2 = TIME.exec(t2);
        if (!(a1 && a2))
          return void 0;
        t1 = a1[1] + a1[2] + a1[3];
        t2 = a2[1] + a2[2] + a2[3];
        if (t1 > t2)
          return 1;
        if (t1 < t2)
          return -1;
        return 0;
      }
      const DATE_TIME_SEPARATOR = /t|\s/i;
      function getDateTime(strictTimeZone) {
        const time = getTime(strictTimeZone);
        return function date_time(str) {
          const dateTime = str.split(DATE_TIME_SEPARATOR);
          return dateTime.length === 2 && date(dateTime[0]) && time(dateTime[1]);
        };
      }
      function compareDateTime(dt1, dt2) {
        if (!(dt1 && dt2))
          return void 0;
        const d1 = new Date(dt1).valueOf();
        const d2 = new Date(dt2).valueOf();
        if (!(d1 && d2))
          return void 0;
        return d1 - d2;
      }
      function compareIsoDateTime(dt1, dt2) {
        if (!(dt1 && dt2))
          return void 0;
        const [d1, t1] = dt1.split(DATE_TIME_SEPARATOR);
        const [d2, t2] = dt2.split(DATE_TIME_SEPARATOR);
        const res = compareDate(d1, d2);
        if (res === void 0)
          return void 0;
        return res || compareTime(t1, t2);
      }
      const NOT_URI_FRAGMENT = /\/|:/;
      const URI = /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)(?:\?(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i;
      function uri(str) {
        return NOT_URI_FRAGMENT.test(str) && URI.test(str);
      }
      const BYTE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/gm;
      function byte(str) {
        BYTE.lastIndex = 0;
        return BYTE.test(str);
      }
      const MIN_INT32 = -2147483648;
      const MAX_INT32 = 2 ** 31 - 1;
      function validateInt32(value) {
        return Number.isInteger(value) && value <= MAX_INT32 && value >= MIN_INT32;
      }
      function validateInt64(value) {
        return Number.isInteger(value);
      }
      function validateNumber() {
        return true;
      }
      const Z_ANCHOR = /[^\\]\\Z/;
      function regex(str) {
        if (Z_ANCHOR.test(str))
          return false;
        try {
          new RegExp(str);
          return true;
        } catch (e) {
          return false;
        }
      }
    })(formats);
    return formats;
  }
  var hasRequiredReconstructionCandidateSchema;
  function requireReconstructionCandidateSchema() {
    if (hasRequiredReconstructionCandidateSchema) return reconstructionCandidateSchema$1.exports;
    hasRequiredReconstructionCandidateSchema = 1;
    (function(module) {
      const schema31 = { "properties": { "candidateVersion": { "enum": ["1.0.0", "1.1.0"] }, "datasetStatus": { "enum": ["CANDIDATE", "SYNTHETIC_FIXTURE"] } } };
      const schema32 = { "properties": { "stateSchema": { "enum": ["backup-portability-v1.2", "legacy-civ5-compatible"] }, "configSchema": { "enum": ["backup-portability-v1.2", "legacy-civ5-cfg-compatible"] } } };
      const func1 = requireUcs2length().default;
      const formats0 = requireFormats().fullFormats["date-time"];
      const pattern4 = new RegExp("^[a-f0-9]{64}$", "u");
      function validate21(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
        let vErrors = null;
        let errors = 0;
        const evaluated0 = validate21.evaluated;
        if (evaluated0.dynamicProps) {
          evaluated0.props = void 0;
        }
        if (evaluated0.dynamicItems) {
          evaluated0.items = void 0;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.format === void 0) {
            const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "format" }, message: "must have required property 'format'" };
            if (vErrors === null) {
              vErrors = [err0];
            } else {
              vErrors.push(err0);
            }
            errors++;
          }
          if (data.backupVersion === void 0) {
            const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "backupVersion" }, message: "must have required property 'backupVersion'" };
            if (vErrors === null) {
              vErrors = [err1];
            } else {
              vErrors.push(err1);
            }
            errors++;
          }
          if (data.stateSchema === void 0) {
            const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "stateSchema" }, message: "must have required property 'stateSchema'" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
          if (data.configSchema === void 0) {
            const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "configSchema" }, message: "must have required property 'configSchema'" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if (data.operationId === void 0) {
            const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "operationId" }, message: "must have required property 'operationId'" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if (data.createdAt === void 0) {
            const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "createdAt" }, message: "must have required property 'createdAt'" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
          if (data.exportMode === void 0) {
            const err6 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "exportMode" }, message: "must have required property 'exportMode'" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
          for (const key0 in data) {
            if (!(key0 === "format" || key0 === "backupVersion" || key0 === "stateSchema" || key0 === "configSchema" || key0 === "operationId" || key0 === "createdAt" || key0 === "exportMode" || key0 === "sourceArtifactSha256")) {
              const err7 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
          }
          if (data.format !== void 0) {
            if ("carteira-investimentos-backup" !== data.format) {
              const err8 = { instancePath: instancePath + "/format", schemaPath: "#/properties/format/const", keyword: "const", params: { allowedValue: "carteira-investimentos-backup" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
          }
          if (data.backupVersion !== void 0) {
            if ("1.2" !== data.backupVersion) {
              const err9 = { instancePath: instancePath + "/backupVersion", schemaPath: "#/properties/backupVersion/const", keyword: "const", params: { allowedValue: "1.2" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
          }
          if (data.stateSchema !== void 0) {
            let data2 = data.stateSchema;
            if (!(data2 === "backup-portability-v1.2" || data2 === "legacy-civ5-compatible")) {
              const err10 = { instancePath: instancePath + "/stateSchema", schemaPath: "#/properties/stateSchema/enum", keyword: "enum", params: { allowedValues: schema32.properties.stateSchema.enum }, message: "must be equal to one of the allowed values" };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
          }
          if (data.configSchema !== void 0) {
            let data3 = data.configSchema;
            if (!(data3 === "backup-portability-v1.2" || data3 === "legacy-civ5-cfg-compatible")) {
              const err11 = { instancePath: instancePath + "/configSchema", schemaPath: "#/properties/configSchema/enum", keyword: "enum", params: { allowedValues: schema32.properties.configSchema.enum }, message: "must be equal to one of the allowed values" };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
          }
          if (data.operationId !== void 0) {
            let data4 = data.operationId;
            if (typeof data4 === "string") {
              if (func1(data4) < 1) {
                const err12 = { instancePath: instancePath + "/operationId", schemaPath: "#/properties/operationId/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                if (vErrors === null) {
                  vErrors = [err12];
                } else {
                  vErrors.push(err12);
                }
                errors++;
              }
            } else {
              const err13 = { instancePath: instancePath + "/operationId", schemaPath: "#/properties/operationId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
          }
          if (data.createdAt !== void 0) {
            let data5 = data.createdAt;
            if (typeof data5 === "string") {
              if (!formats0.validate(data5)) {
                const err14 = { instancePath: instancePath + "/createdAt", schemaPath: "#/properties/createdAt/format", keyword: "format", params: { format: "date-time" }, message: 'must match format "date-time"' };
                if (vErrors === null) {
                  vErrors = [err14];
                } else {
                  vErrors.push(err14);
                }
                errors++;
              }
            } else {
              const err15 = { instancePath: instancePath + "/createdAt", schemaPath: "#/properties/createdAt/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err15];
              } else {
                vErrors.push(err15);
              }
              errors++;
            }
          }
          if (data.exportMode !== void 0) {
            if ("LOCAL_ONLY" !== data.exportMode) {
              const err16 = { instancePath: instancePath + "/exportMode", schemaPath: "#/properties/exportMode/const", keyword: "const", params: { allowedValue: "LOCAL_ONLY" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err16];
              } else {
                vErrors.push(err16);
              }
              errors++;
            }
          }
          if (data.sourceArtifactSha256 !== void 0) {
            let data7 = data.sourceArtifactSha256;
            const _errs12 = errors;
            let valid1 = false;
            let passing0 = null;
            const _errs13 = errors;
            if (typeof data7 === "string") {
              if (!pattern4.test(data7)) {
                const err17 = { instancePath: instancePath + "/sourceArtifactSha256", schemaPath: "#/$defs/sha256/pattern", keyword: "pattern", params: { pattern: "^[a-f0-9]{64}$" }, message: 'must match pattern "^[a-f0-9]{64}$"' };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
            } else {
              const err18 = { instancePath: instancePath + "/sourceArtifactSha256", schemaPath: "#/$defs/sha256/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err18];
              } else {
                vErrors.push(err18);
              }
              errors++;
            }
            var _valid0 = _errs13 === errors;
            if (_valid0) {
              valid1 = true;
              passing0 = 0;
            }
            const _errs16 = errors;
            if (data7 !== null) {
              const err19 = { instancePath: instancePath + "/sourceArtifactSha256", schemaPath: "#/properties/sourceArtifactSha256/oneOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
            var _valid0 = _errs16 === errors;
            if (_valid0 && valid1) {
              valid1 = false;
              passing0 = [passing0, 1];
            } else {
              if (_valid0) {
                valid1 = true;
                passing0 = 1;
              }
            }
            if (!valid1) {
              const err20 = { instancePath: instancePath + "/sourceArtifactSha256", schemaPath: "#/properties/sourceArtifactSha256/oneOf", keyword: "oneOf", params: { passingSchemas: passing0 }, message: "must match exactly one schema in oneOf" };
              if (vErrors === null) {
                vErrors = [err20];
              } else {
                vErrors.push(err20);
              }
              errors++;
            } else {
              errors = _errs12;
              if (vErrors !== null) {
                if (_errs12) {
                  vErrors.length = _errs12;
                } else {
                  vErrors = null;
                }
              }
            }
          }
        } else {
          const err21 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err21];
          } else {
            vErrors.push(err21);
          }
          errors++;
        }
        validate21.errors = vErrors;
        return errors === 0;
      }
      validate21.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
      function validate23(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
        let vErrors = null;
        let errors = 0;
        const evaluated0 = validate23.evaluated;
        if (evaluated0.dynamicProps) {
          evaluated0.props = void 0;
        }
        if (evaluated0.dynamicItems) {
          evaluated0.items = void 0;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.algorithm === void 0) {
            const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "algorithm" }, message: "must have required property 'algorithm'" };
            if (vErrors === null) {
              vErrors = [err0];
            } else {
              vErrors.push(err0);
            }
            errors++;
          }
          if (data.scope === void 0) {
            const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "scope" }, message: "must have required property 'scope'" };
            if (vErrors === null) {
              vErrors = [err1];
            } else {
              vErrors.push(err1);
            }
            errors++;
          }
          if (data.canonicalization === void 0) {
            const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "canonicalization" }, message: "must have required property 'canonicalization'" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
          if (data.digest === void 0) {
            const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "digest" }, message: "must have required property 'digest'" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          for (const key0 in data) {
            if (!(key0 === "algorithm" || key0 === "scope" || key0 === "canonicalization" || key0 === "digest")) {
              const err4 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
          }
          if (data.algorithm !== void 0) {
            if ("SHA-256" !== data.algorithm) {
              const err5 = { instancePath: instancePath + "/algorithm", schemaPath: "#/properties/algorithm/const", keyword: "const", params: { allowedValue: "SHA-256" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
          }
          if (data.scope !== void 0) {
            if ("source+content" !== data.scope) {
              const err6 = { instancePath: instancePath + "/scope", schemaPath: "#/properties/scope/const", keyword: "const", params: { allowedValue: "source+content" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
          }
          if (data.canonicalization !== void 0) {
            if ("SM189-CANONICAL-JSON-V1" !== data.canonicalization) {
              const err7 = { instancePath: instancePath + "/canonicalization", schemaPath: "#/properties/canonicalization/const", keyword: "const", params: { allowedValue: "SM189-CANONICAL-JSON-V1" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
          }
          if (data.digest !== void 0) {
            let data3 = data.digest;
            if (typeof data3 === "string") {
              if (!pattern4.test(data3)) {
                const err8 = { instancePath: instancePath + "/digest", schemaPath: "#/$defs/sha256/pattern", keyword: "pattern", params: { pattern: "^[a-f0-9]{64}$" }, message: 'must match pattern "^[a-f0-9]{64}$"' };
                if (vErrors === null) {
                  vErrors = [err8];
                } else {
                  vErrors.push(err8);
                }
                errors++;
              }
            } else {
              const err9 = { instancePath: instancePath + "/digest", schemaPath: "#/$defs/sha256/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
          }
        } else {
          const err10 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err10];
          } else {
            vErrors.push(err10);
          }
          errors++;
        }
        validate23.errors = vErrors;
        return errors === 0;
      }
      validate23.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
      const schema36 = { "properties": { "portfolio": { "allOf": [{ "$ref": "#/$defs/domainHeader" }, { "type": "object", "required": ["value"], "properties": { "value": { "type": "object", "additionalProperties": false, "required": ["wallets", "activeWalletId"], "properties": { "wallets": { "type": "array", "items": { "type": "object" } }, "activeWalletId": { "type": "string" } } } } }], "unevaluatedProperties": false }, "currentPositions": { "$ref": "#/$defs/recordDomain" }, "transactionHistory": { "$ref": "#/$defs/recordDomain" }, "incomeHistory": { "$ref": "#/$defs/recordDomain" }, "fixedIncomeEvents": { "$ref": "#/$defs/recordDomain" }, "goals": { "$ref": "#/$defs/objectDomain" }, "settings": { "allOf": [{ "$ref": "#/$defs/domainHeader" }, { "type": "object", "required": ["value"], "properties": { "value": { "type": "object", "additionalProperties": false, "required": ["persistedState", "config"], "properties": { "persistedState": { "type": "object" }, "config": { "type": "object" } } } } }], "unevaluatedProperties": false }, "performance": { "allOf": [{ "$ref": "#/$defs/domainHeader" }, { "type": "object", "required": ["value"], "properties": { "value": { "type": "object", "required": ["schemaVersion", "valuationSnapshots", "externalCashFlows"], "properties": { "schemaVersion": { "const": 1 }, "valuationSnapshots": { "type": "object", "required": ["snapshots"], "properties": { "snapshots": { "type": "array", "items": { "type": "object" } } } }, "externalCashFlows": { "type": "object", "required": ["flows"], "properties": { "flows": { "type": "array", "items": { "type": "object" } } } } } } } }], "unevaluatedProperties": false }, "historicalArchive": { "$ref": "#/$defs/recordDomain" }, "custodyHistory": { "$ref": "#/$defs/recordDomain" }, "corporateEvents": { "$ref": "#/$defs/recordDomain" }, "importAudit": { "$ref": "#/$defs/recordDomain" }, "manualFixedIncomeArchive": { "$ref": "#/$defs/recordDomain" }, "manualOverrides": { "$ref": "#/$defs/recordDomain" }, "assetLineage": { "$ref": "#/$defs/recordDomain" }, "extensions": { "allOf": [{ "$ref": "#/$defs/domainHeader" }, { "type": "object", "required": ["value"], "properties": { "value": { "type": "object" } } }], "unevaluatedProperties": false } } };
      const func2 = Object.prototype.hasOwnProperty;
      const schema38 = { "enum": ["COMPLETE", "PARTIAL", "UNKNOWN", "NOT_APPLICABLE"] };
      function validate26(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
        let vErrors = null;
        let errors = 0;
        const evaluated0 = validate26.evaluated;
        if (evaluated0.dynamicProps) {
          evaluated0.props = void 0;
        }
        if (evaluated0.dynamicItems) {
          evaluated0.items = void 0;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.domainVersion === void 0) {
            const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "domainVersion" }, message: "must have required property 'domainVersion'" };
            if (vErrors === null) {
              vErrors = [err0];
            } else {
              vErrors.push(err0);
            }
            errors++;
          }
          if (data.completeness === void 0) {
            const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "completeness" }, message: "must have required property 'completeness'" };
            if (vErrors === null) {
              vErrors = [err1];
            } else {
              vErrors.push(err1);
            }
            errors++;
          }
          if (data.domainVersion !== void 0) {
            if (1 !== data.domainVersion) {
              const err2 = { instancePath: instancePath + "/domainVersion", schemaPath: "#/properties/domainVersion/const", keyword: "const", params: { allowedValue: 1 }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err2];
              } else {
                vErrors.push(err2);
              }
              errors++;
            }
          }
          if (data.completeness !== void 0) {
            let data1 = data.completeness;
            if (!(data1 === "COMPLETE" || data1 === "PARTIAL" || data1 === "UNKNOWN" || data1 === "NOT_APPLICABLE")) {
              const err3 = { instancePath: instancePath + "/completeness", schemaPath: "#/$defs/completeness/enum", keyword: "enum", params: { allowedValues: schema38.enum }, message: "must be equal to one of the allowed values" };
              if (vErrors === null) {
                vErrors = [err3];
              } else {
                vErrors.push(err3);
              }
              errors++;
            }
          }
        } else {
          const err4 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        validate26.errors = vErrors;
        return errors === 0;
      }
      validate26.evaluated = { "props": { "domainVersion": true, "completeness": true }, "dynamicProps": false, "dynamicItems": false };
      const schema54 = { "properties": { "status": { "enum": ["KNOWN", "UNKNOWN", "MISSING"] }, "observedType": { "enum": ["string", "number", "boolean", "object", "array", "null", "ABSENT"] }, "unit": { "enum": ["BRL", "BRL_PER_UNIT", "UNIT", "SHARE", "PERCENT", "DATE_ONLY", "TIMESTAMP", "INDEX_POINTS", "CURRENCY_CODE", "UNKNOWN", "NOT_APPLICABLE"] } } };
      function validate31(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
        let vErrors = null;
        let errors = 0;
        const evaluated0 = validate31.evaluated;
        if (evaluated0.dynamicProps) {
          evaluated0.props = void 0;
        }
        if (evaluated0.dynamicItems) {
          evaluated0.items = void 0;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.sourceDomain === void 0) {
            const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "sourceDomain" }, message: "must have required property 'sourceDomain'" };
            if (vErrors === null) {
              vErrors = [err0];
            } else {
              vErrors.push(err0);
            }
            errors++;
          }
          if (data.sourceRecordId === void 0) {
            const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "sourceRecordId" }, message: "must have required property 'sourceRecordId'" };
            if (vErrors === null) {
              vErrors = [err1];
            } else {
              vErrors.push(err1);
            }
            errors++;
          }
          if (data.sourceArtifactSha256 === void 0) {
            const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "sourceArtifactSha256" }, message: "must have required property 'sourceArtifactSha256'" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
          for (const key0 in data) {
            if (!(key0 === "sourceDomain" || key0 === "sourceRecordId" || key0 === "sourceArtifactSha256")) {
              const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err3];
              } else {
                vErrors.push(err3);
              }
              errors++;
            }
          }
          if (data.sourceDomain !== void 0) {
            let data0 = data.sourceDomain;
            if (typeof data0 === "string") {
              if (func1(data0) < 1) {
                const err4 = { instancePath: instancePath + "/sourceDomain", schemaPath: "#/properties/sourceDomain/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                if (vErrors === null) {
                  vErrors = [err4];
                } else {
                  vErrors.push(err4);
                }
                errors++;
              }
            } else {
              const err5 = { instancePath: instancePath + "/sourceDomain", schemaPath: "#/properties/sourceDomain/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
          }
          if (data.sourceRecordId !== void 0) {
            let data1 = data.sourceRecordId;
            const _errs5 = errors;
            let valid1 = false;
            let passing0 = null;
            const _errs6 = errors;
            if (typeof data1 === "string") {
              if (func1(data1) < 1) {
                const err6 = { instancePath: instancePath + "/sourceRecordId", schemaPath: "#/properties/sourceRecordId/oneOf/0/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                if (vErrors === null) {
                  vErrors = [err6];
                } else {
                  vErrors.push(err6);
                }
                errors++;
              }
            } else {
              const err7 = { instancePath: instancePath + "/sourceRecordId", schemaPath: "#/properties/sourceRecordId/oneOf/0/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
            var _valid0 = _errs6 === errors;
            if (_valid0) {
              valid1 = true;
              passing0 = 0;
            }
            const _errs8 = errors;
            if (data1 !== null) {
              const err8 = { instancePath: instancePath + "/sourceRecordId", schemaPath: "#/properties/sourceRecordId/oneOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
            var _valid0 = _errs8 === errors;
            if (_valid0 && valid1) {
              valid1 = false;
              passing0 = [passing0, 1];
            } else {
              if (_valid0) {
                valid1 = true;
                passing0 = 1;
              }
            }
            if (!valid1) {
              const err9 = { instancePath: instancePath + "/sourceRecordId", schemaPath: "#/properties/sourceRecordId/oneOf", keyword: "oneOf", params: { passingSchemas: passing0 }, message: "must match exactly one schema in oneOf" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            } else {
              errors = _errs5;
              if (vErrors !== null) {
                if (_errs5) {
                  vErrors.length = _errs5;
                } else {
                  vErrors = null;
                }
              }
            }
          }
          if (data.sourceArtifactSha256 !== void 0) {
            let data2 = data.sourceArtifactSha256;
            const _errs11 = errors;
            let valid2 = false;
            let passing1 = null;
            const _errs12 = errors;
            if (typeof data2 === "string") {
              if (!pattern4.test(data2)) {
                const err10 = { instancePath: instancePath + "/sourceArtifactSha256", schemaPath: "#/$defs/sha256/pattern", keyword: "pattern", params: { pattern: "^[a-f0-9]{64}$" }, message: 'must match pattern "^[a-f0-9]{64}$"' };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
            } else {
              const err11 = { instancePath: instancePath + "/sourceArtifactSha256", schemaPath: "#/$defs/sha256/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
            var _valid1 = _errs12 === errors;
            if (_valid1) {
              valid2 = true;
              passing1 = 0;
            }
            const _errs15 = errors;
            if (data2 !== null) {
              const err12 = { instancePath: instancePath + "/sourceArtifactSha256", schemaPath: "#/properties/sourceArtifactSha256/oneOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
            var _valid1 = _errs15 === errors;
            if (_valid1 && valid2) {
              valid2 = false;
              passing1 = [passing1, 1];
            } else {
              if (_valid1) {
                valid2 = true;
                passing1 = 1;
              }
            }
            if (!valid2) {
              const err13 = { instancePath: instancePath + "/sourceArtifactSha256", schemaPath: "#/properties/sourceArtifactSha256/oneOf", keyword: "oneOf", params: { passingSchemas: passing1 }, message: "must match exactly one schema in oneOf" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            } else {
              errors = _errs11;
              if (vErrors !== null) {
                if (_errs11) {
                  vErrors.length = _errs11;
                } else {
                  vErrors = null;
                }
              }
            }
          }
        } else {
          const err14 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err14];
          } else {
            vErrors.push(err14);
          }
          errors++;
        }
        validate31.errors = vErrors;
        return errors === 0;
      }
      validate31.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
      const schema44 = { "properties": { "sourceLabels": { "properties": { "institution": { "type": ["string", "null"] }, "broker": { "type": ["string", "null"] }, "brokerage": { "type": ["string", "null"] }, "custodian": { "type": ["string", "null"] } } }, "normalizedInstitutionKey": { "type": ["string", "null"] } } };
      function validate33(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
        let vErrors = null;
        let errors = 0;
        const evaluated0 = validate33.evaluated;
        if (evaluated0.dynamicProps) {
          evaluated0.props = void 0;
        }
        if (evaluated0.dynamicItems) {
          evaluated0.items = void 0;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          for (const key0 in data) {
            if (!(key0 === "sourceLabels" || key0 === "stableInstitutionIdentity" || key0 === "normalizedInstitutionKey" || key0 === "accountIdentity" || key0 === "custodyIdentity" || key0 === "displayGroup")) {
              const err0 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err0];
              } else {
                vErrors.push(err0);
              }
              errors++;
            }
          }
          if (data.sourceLabels !== void 0) {
            let data0 = data.sourceLabels;
            if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
              for (const key1 in data0) {
                if (!(key1 === "institution" || key1 === "broker" || key1 === "brokerage" || key1 === "custodian")) {
                  const err1 = { instancePath: instancePath + "/sourceLabels", schemaPath: "#/properties/sourceLabels/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err1];
                  } else {
                    vErrors.push(err1);
                  }
                  errors++;
                }
              }
              if (data0.institution !== void 0) {
                let data1 = data0.institution;
                if (typeof data1 !== "string" && data1 !== null) {
                  const err2 = { instancePath: instancePath + "/sourceLabels/institution", schemaPath: "#/properties/sourceLabels/properties/institution/type", keyword: "type", params: { type: schema44.properties.sourceLabels.properties.institution.type }, message: "must be string,null" };
                  if (vErrors === null) {
                    vErrors = [err2];
                  } else {
                    vErrors.push(err2);
                  }
                  errors++;
                }
              }
              if (data0.broker !== void 0) {
                let data2 = data0.broker;
                if (typeof data2 !== "string" && data2 !== null) {
                  const err3 = { instancePath: instancePath + "/sourceLabels/broker", schemaPath: "#/properties/sourceLabels/properties/broker/type", keyword: "type", params: { type: schema44.properties.sourceLabels.properties.broker.type }, message: "must be string,null" };
                  if (vErrors === null) {
                    vErrors = [err3];
                  } else {
                    vErrors.push(err3);
                  }
                  errors++;
                }
              }
              if (data0.brokerage !== void 0) {
                let data3 = data0.brokerage;
                if (typeof data3 !== "string" && data3 !== null) {
                  const err4 = { instancePath: instancePath + "/sourceLabels/brokerage", schemaPath: "#/properties/sourceLabels/properties/brokerage/type", keyword: "type", params: { type: schema44.properties.sourceLabels.properties.brokerage.type }, message: "must be string,null" };
                  if (vErrors === null) {
                    vErrors = [err4];
                  } else {
                    vErrors.push(err4);
                  }
                  errors++;
                }
              }
              if (data0.custodian !== void 0) {
                let data4 = data0.custodian;
                if (typeof data4 !== "string" && data4 !== null) {
                  const err5 = { instancePath: instancePath + "/sourceLabels/custodian", schemaPath: "#/properties/sourceLabels/properties/custodian/type", keyword: "type", params: { type: schema44.properties.sourceLabels.properties.custodian.type }, message: "must be string,null" };
                  if (vErrors === null) {
                    vErrors = [err5];
                  } else {
                    vErrors.push(err5);
                  }
                  errors++;
                }
              }
            } else {
              const err6 = { instancePath: instancePath + "/sourceLabels", schemaPath: "#/properties/sourceLabels/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
          }
          if (data.stableInstitutionIdentity !== void 0) {
            let data5 = data.stableInstitutionIdentity;
            const _errs15 = errors;
            let valid3 = false;
            let passing0 = null;
            const _errs16 = errors;
            if (data5 && typeof data5 == "object" && !Array.isArray(data5)) {
              if (data5.status === void 0) {
                const err7 = { instancePath: instancePath + "/stableInstitutionIdentity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err7];
                } else {
                  vErrors.push(err7);
                }
                errors++;
              }
              if (data5.scheme === void 0) {
                const err8 = { instancePath: instancePath + "/stableInstitutionIdentity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "scheme" }, message: "must have required property 'scheme'" };
                if (vErrors === null) {
                  vErrors = [err8];
                } else {
                  vErrors.push(err8);
                }
                errors++;
              }
              if (data5.value === void 0) {
                const err9 = { instancePath: instancePath + "/stableInstitutionIdentity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
              for (const key2 in data5) {
                if (!(key2 === "status" || key2 === "scheme" || key2 === "value")) {
                  const err10 = { instancePath: instancePath + "/stableInstitutionIdentity", schemaPath: "#/$defs/identity/oneOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
              }
              if (data5.status !== void 0) {
                if ("KNOWN" !== data5.status) {
                  const err11 = { instancePath: instancePath + "/stableInstitutionIdentity/status", schemaPath: "#/$defs/identity/oneOf/0/properties/status/const", keyword: "const", params: { allowedValue: "KNOWN" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err11];
                  } else {
                    vErrors.push(err11);
                  }
                  errors++;
                }
              }
              if (data5.scheme !== void 0) {
                let data7 = data5.scheme;
                if (typeof data7 === "string") {
                  if (func1(data7) < 1) {
                    const err12 = { instancePath: instancePath + "/stableInstitutionIdentity/scheme", schemaPath: "#/$defs/identity/oneOf/0/properties/scheme/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err12];
                    } else {
                      vErrors.push(err12);
                    }
                    errors++;
                  }
                } else {
                  const err13 = { instancePath: instancePath + "/stableInstitutionIdentity/scheme", schemaPath: "#/$defs/identity/oneOf/0/properties/scheme/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err13];
                  } else {
                    vErrors.push(err13);
                  }
                  errors++;
                }
              }
              if (data5.value !== void 0) {
                let data8 = data5.value;
                if (typeof data8 === "string") {
                  if (func1(data8) < 1) {
                    const err14 = { instancePath: instancePath + "/stableInstitutionIdentity/value", schemaPath: "#/$defs/identity/oneOf/0/properties/value/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err14];
                    } else {
                      vErrors.push(err14);
                    }
                    errors++;
                  }
                } else {
                  const err15 = { instancePath: instancePath + "/stableInstitutionIdentity/value", schemaPath: "#/$defs/identity/oneOf/0/properties/value/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err15];
                  } else {
                    vErrors.push(err15);
                  }
                  errors++;
                }
              }
            } else {
              const err16 = { instancePath: instancePath + "/stableInstitutionIdentity", schemaPath: "#/$defs/identity/oneOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err16];
              } else {
                vErrors.push(err16);
              }
              errors++;
            }
            var _valid0 = _errs16 === errors;
            if (_valid0) {
              valid3 = true;
              passing0 = 0;
            }
            const _errs24 = errors;
            if (data5 && typeof data5 == "object" && !Array.isArray(data5)) {
              if (data5.status === void 0) {
                const err17 = { instancePath: instancePath + "/stableInstitutionIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
              if (data5.scheme === void 0) {
                const err18 = { instancePath: instancePath + "/stableInstitutionIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "scheme" }, message: "must have required property 'scheme'" };
                if (vErrors === null) {
                  vErrors = [err18];
                } else {
                  vErrors.push(err18);
                }
                errors++;
              }
              if (data5.value === void 0) {
                const err19 = { instancePath: instancePath + "/stableInstitutionIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err19];
                } else {
                  vErrors.push(err19);
                }
                errors++;
              }
              if (data5.reason === void 0) {
                const err20 = { instancePath: instancePath + "/stableInstitutionIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                if (vErrors === null) {
                  vErrors = [err20];
                } else {
                  vErrors.push(err20);
                }
                errors++;
              }
              for (const key3 in data5) {
                if (!(key3 === "status" || key3 === "scheme" || key3 === "value" || key3 === "reason")) {
                  const err21 = { instancePath: instancePath + "/stableInstitutionIdentity", schemaPath: "#/$defs/identity/oneOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err21];
                  } else {
                    vErrors.push(err21);
                  }
                  errors++;
                }
              }
              if (data5.status !== void 0) {
                if ("UNKNOWN" !== data5.status) {
                  const err22 = { instancePath: instancePath + "/stableInstitutionIdentity/status", schemaPath: "#/$defs/identity/oneOf/1/properties/status/const", keyword: "const", params: { allowedValue: "UNKNOWN" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err22];
                  } else {
                    vErrors.push(err22);
                  }
                  errors++;
                }
              }
              if (data5.scheme !== void 0) {
                if (data5.scheme !== null) {
                  const err23 = { instancePath: instancePath + "/stableInstitutionIdentity/scheme", schemaPath: "#/$defs/identity/oneOf/1/properties/scheme/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                  if (vErrors === null) {
                    vErrors = [err23];
                  } else {
                    vErrors.push(err23);
                  }
                  errors++;
                }
              }
              if (data5.value !== void 0) {
                if (data5.value !== null) {
                  const err24 = { instancePath: instancePath + "/stableInstitutionIdentity/value", schemaPath: "#/$defs/identity/oneOf/1/properties/value/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                  if (vErrors === null) {
                    vErrors = [err24];
                  } else {
                    vErrors.push(err24);
                  }
                  errors++;
                }
              }
              if (data5.reason !== void 0) {
                let data12 = data5.reason;
                if (typeof data12 === "string") {
                  if (func1(data12) < 1) {
                    const err25 = { instancePath: instancePath + "/stableInstitutionIdentity/reason", schemaPath: "#/$defs/identity/oneOf/1/properties/reason/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err25];
                    } else {
                      vErrors.push(err25);
                    }
                    errors++;
                  }
                } else {
                  const err26 = { instancePath: instancePath + "/stableInstitutionIdentity/reason", schemaPath: "#/$defs/identity/oneOf/1/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err26];
                  } else {
                    vErrors.push(err26);
                  }
                  errors++;
                }
              }
            } else {
              const err27 = { instancePath: instancePath + "/stableInstitutionIdentity", schemaPath: "#/$defs/identity/oneOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err27];
              } else {
                vErrors.push(err27);
              }
              errors++;
            }
            var _valid0 = _errs24 === errors;
            if (_valid0 && valid3) {
              valid3 = false;
              passing0 = [passing0, 1];
            } else {
              if (_valid0) {
                valid3 = true;
                passing0 = 1;
              }
            }
            if (!valid3) {
              const err28 = { instancePath: instancePath + "/stableInstitutionIdentity", schemaPath: "#/$defs/identity/oneOf", keyword: "oneOf", params: { passingSchemas: passing0 }, message: "must match exactly one schema in oneOf" };
              if (vErrors === null) {
                vErrors = [err28];
              } else {
                vErrors.push(err28);
              }
              errors++;
            } else {
              errors = _errs15;
              if (vErrors !== null) {
                if (_errs15) {
                  vErrors.length = _errs15;
                } else {
                  vErrors = null;
                }
              }
            }
          }
          if (data.normalizedInstitutionKey !== void 0) {
            let data13 = data.normalizedInstitutionKey;
            if (typeof data13 !== "string" && data13 !== null) {
              const err29 = { instancePath: instancePath + "/normalizedInstitutionKey", schemaPath: "#/properties/normalizedInstitutionKey/type", keyword: "type", params: { type: schema44.properties.normalizedInstitutionKey.type }, message: "must be string,null" };
              if (vErrors === null) {
                vErrors = [err29];
              } else {
                vErrors.push(err29);
              }
              errors++;
            }
            if (typeof data13 === "string") {
              if (func1(data13) < 1) {
                const err30 = { instancePath: instancePath + "/normalizedInstitutionKey", schemaPath: "#/properties/normalizedInstitutionKey/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                if (vErrors === null) {
                  vErrors = [err30];
                } else {
                  vErrors.push(err30);
                }
                errors++;
              }
            }
          }
          if (data.accountIdentity !== void 0) {
            let data14 = data.accountIdentity;
            const _errs38 = errors;
            let valid7 = false;
            let passing1 = null;
            const _errs39 = errors;
            if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
              if (data14.status === void 0) {
                const err31 = { instancePath: instancePath + "/accountIdentity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err31];
                } else {
                  vErrors.push(err31);
                }
                errors++;
              }
              if (data14.scheme === void 0) {
                const err32 = { instancePath: instancePath + "/accountIdentity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "scheme" }, message: "must have required property 'scheme'" };
                if (vErrors === null) {
                  vErrors = [err32];
                } else {
                  vErrors.push(err32);
                }
                errors++;
              }
              if (data14.value === void 0) {
                const err33 = { instancePath: instancePath + "/accountIdentity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err33];
                } else {
                  vErrors.push(err33);
                }
                errors++;
              }
              for (const key4 in data14) {
                if (!(key4 === "status" || key4 === "scheme" || key4 === "value")) {
                  const err34 = { instancePath: instancePath + "/accountIdentity", schemaPath: "#/$defs/identity/oneOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err34];
                  } else {
                    vErrors.push(err34);
                  }
                  errors++;
                }
              }
              if (data14.status !== void 0) {
                if ("KNOWN" !== data14.status) {
                  const err35 = { instancePath: instancePath + "/accountIdentity/status", schemaPath: "#/$defs/identity/oneOf/0/properties/status/const", keyword: "const", params: { allowedValue: "KNOWN" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err35];
                  } else {
                    vErrors.push(err35);
                  }
                  errors++;
                }
              }
              if (data14.scheme !== void 0) {
                let data16 = data14.scheme;
                if (typeof data16 === "string") {
                  if (func1(data16) < 1) {
                    const err36 = { instancePath: instancePath + "/accountIdentity/scheme", schemaPath: "#/$defs/identity/oneOf/0/properties/scheme/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err36];
                    } else {
                      vErrors.push(err36);
                    }
                    errors++;
                  }
                } else {
                  const err37 = { instancePath: instancePath + "/accountIdentity/scheme", schemaPath: "#/$defs/identity/oneOf/0/properties/scheme/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err37];
                  } else {
                    vErrors.push(err37);
                  }
                  errors++;
                }
              }
              if (data14.value !== void 0) {
                let data17 = data14.value;
                if (typeof data17 === "string") {
                  if (func1(data17) < 1) {
                    const err38 = { instancePath: instancePath + "/accountIdentity/value", schemaPath: "#/$defs/identity/oneOf/0/properties/value/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err38];
                    } else {
                      vErrors.push(err38);
                    }
                    errors++;
                  }
                } else {
                  const err39 = { instancePath: instancePath + "/accountIdentity/value", schemaPath: "#/$defs/identity/oneOf/0/properties/value/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err39];
                  } else {
                    vErrors.push(err39);
                  }
                  errors++;
                }
              }
            } else {
              const err40 = { instancePath: instancePath + "/accountIdentity", schemaPath: "#/$defs/identity/oneOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err40];
              } else {
                vErrors.push(err40);
              }
              errors++;
            }
            var _valid1 = _errs39 === errors;
            if (_valid1) {
              valid7 = true;
              passing1 = 0;
            }
            const _errs47 = errors;
            if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
              if (data14.status === void 0) {
                const err41 = { instancePath: instancePath + "/accountIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err41];
                } else {
                  vErrors.push(err41);
                }
                errors++;
              }
              if (data14.scheme === void 0) {
                const err42 = { instancePath: instancePath + "/accountIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "scheme" }, message: "must have required property 'scheme'" };
                if (vErrors === null) {
                  vErrors = [err42];
                } else {
                  vErrors.push(err42);
                }
                errors++;
              }
              if (data14.value === void 0) {
                const err43 = { instancePath: instancePath + "/accountIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err43];
                } else {
                  vErrors.push(err43);
                }
                errors++;
              }
              if (data14.reason === void 0) {
                const err44 = { instancePath: instancePath + "/accountIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                if (vErrors === null) {
                  vErrors = [err44];
                } else {
                  vErrors.push(err44);
                }
                errors++;
              }
              for (const key5 in data14) {
                if (!(key5 === "status" || key5 === "scheme" || key5 === "value" || key5 === "reason")) {
                  const err45 = { instancePath: instancePath + "/accountIdentity", schemaPath: "#/$defs/identity/oneOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err45];
                  } else {
                    vErrors.push(err45);
                  }
                  errors++;
                }
              }
              if (data14.status !== void 0) {
                if ("UNKNOWN" !== data14.status) {
                  const err46 = { instancePath: instancePath + "/accountIdentity/status", schemaPath: "#/$defs/identity/oneOf/1/properties/status/const", keyword: "const", params: { allowedValue: "UNKNOWN" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err46];
                  } else {
                    vErrors.push(err46);
                  }
                  errors++;
                }
              }
              if (data14.scheme !== void 0) {
                if (data14.scheme !== null) {
                  const err47 = { instancePath: instancePath + "/accountIdentity/scheme", schemaPath: "#/$defs/identity/oneOf/1/properties/scheme/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                  if (vErrors === null) {
                    vErrors = [err47];
                  } else {
                    vErrors.push(err47);
                  }
                  errors++;
                }
              }
              if (data14.value !== void 0) {
                if (data14.value !== null) {
                  const err48 = { instancePath: instancePath + "/accountIdentity/value", schemaPath: "#/$defs/identity/oneOf/1/properties/value/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                  if (vErrors === null) {
                    vErrors = [err48];
                  } else {
                    vErrors.push(err48);
                  }
                  errors++;
                }
              }
              if (data14.reason !== void 0) {
                let data21 = data14.reason;
                if (typeof data21 === "string") {
                  if (func1(data21) < 1) {
                    const err49 = { instancePath: instancePath + "/accountIdentity/reason", schemaPath: "#/$defs/identity/oneOf/1/properties/reason/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err49];
                    } else {
                      vErrors.push(err49);
                    }
                    errors++;
                  }
                } else {
                  const err50 = { instancePath: instancePath + "/accountIdentity/reason", schemaPath: "#/$defs/identity/oneOf/1/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err50];
                  } else {
                    vErrors.push(err50);
                  }
                  errors++;
                }
              }
            } else {
              const err51 = { instancePath: instancePath + "/accountIdentity", schemaPath: "#/$defs/identity/oneOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err51];
              } else {
                vErrors.push(err51);
              }
              errors++;
            }
            var _valid1 = _errs47 === errors;
            if (_valid1 && valid7) {
              valid7 = false;
              passing1 = [passing1, 1];
            } else {
              if (_valid1) {
                valid7 = true;
                passing1 = 1;
              }
            }
            if (!valid7) {
              const err52 = { instancePath: instancePath + "/accountIdentity", schemaPath: "#/$defs/identity/oneOf", keyword: "oneOf", params: { passingSchemas: passing1 }, message: "must match exactly one schema in oneOf" };
              if (vErrors === null) {
                vErrors = [err52];
              } else {
                vErrors.push(err52);
              }
              errors++;
            } else {
              errors = _errs38;
              if (vErrors !== null) {
                if (_errs38) {
                  vErrors.length = _errs38;
                } else {
                  vErrors = null;
                }
              }
            }
          }
          if (data.custodyIdentity !== void 0) {
            let data22 = data.custodyIdentity;
            const _errs59 = errors;
            let valid11 = false;
            let passing2 = null;
            const _errs60 = errors;
            if (data22 && typeof data22 == "object" && !Array.isArray(data22)) {
              if (data22.status === void 0) {
                const err53 = { instancePath: instancePath + "/custodyIdentity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err53];
                } else {
                  vErrors.push(err53);
                }
                errors++;
              }
              if (data22.scheme === void 0) {
                const err54 = { instancePath: instancePath + "/custodyIdentity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "scheme" }, message: "must have required property 'scheme'" };
                if (vErrors === null) {
                  vErrors = [err54];
                } else {
                  vErrors.push(err54);
                }
                errors++;
              }
              if (data22.value === void 0) {
                const err55 = { instancePath: instancePath + "/custodyIdentity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err55];
                } else {
                  vErrors.push(err55);
                }
                errors++;
              }
              for (const key6 in data22) {
                if (!(key6 === "status" || key6 === "scheme" || key6 === "value")) {
                  const err56 = { instancePath: instancePath + "/custodyIdentity", schemaPath: "#/$defs/identity/oneOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err56];
                  } else {
                    vErrors.push(err56);
                  }
                  errors++;
                }
              }
              if (data22.status !== void 0) {
                if ("KNOWN" !== data22.status) {
                  const err57 = { instancePath: instancePath + "/custodyIdentity/status", schemaPath: "#/$defs/identity/oneOf/0/properties/status/const", keyword: "const", params: { allowedValue: "KNOWN" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err57];
                  } else {
                    vErrors.push(err57);
                  }
                  errors++;
                }
              }
              if (data22.scheme !== void 0) {
                let data24 = data22.scheme;
                if (typeof data24 === "string") {
                  if (func1(data24) < 1) {
                    const err58 = { instancePath: instancePath + "/custodyIdentity/scheme", schemaPath: "#/$defs/identity/oneOf/0/properties/scheme/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err58];
                    } else {
                      vErrors.push(err58);
                    }
                    errors++;
                  }
                } else {
                  const err59 = { instancePath: instancePath + "/custodyIdentity/scheme", schemaPath: "#/$defs/identity/oneOf/0/properties/scheme/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err59];
                  } else {
                    vErrors.push(err59);
                  }
                  errors++;
                }
              }
              if (data22.value !== void 0) {
                let data25 = data22.value;
                if (typeof data25 === "string") {
                  if (func1(data25) < 1) {
                    const err60 = { instancePath: instancePath + "/custodyIdentity/value", schemaPath: "#/$defs/identity/oneOf/0/properties/value/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err60];
                    } else {
                      vErrors.push(err60);
                    }
                    errors++;
                  }
                } else {
                  const err61 = { instancePath: instancePath + "/custodyIdentity/value", schemaPath: "#/$defs/identity/oneOf/0/properties/value/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err61];
                  } else {
                    vErrors.push(err61);
                  }
                  errors++;
                }
              }
            } else {
              const err62 = { instancePath: instancePath + "/custodyIdentity", schemaPath: "#/$defs/identity/oneOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err62];
              } else {
                vErrors.push(err62);
              }
              errors++;
            }
            var _valid2 = _errs60 === errors;
            if (_valid2) {
              valid11 = true;
              passing2 = 0;
            }
            const _errs68 = errors;
            if (data22 && typeof data22 == "object" && !Array.isArray(data22)) {
              if (data22.status === void 0) {
                const err63 = { instancePath: instancePath + "/custodyIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err63];
                } else {
                  vErrors.push(err63);
                }
                errors++;
              }
              if (data22.scheme === void 0) {
                const err64 = { instancePath: instancePath + "/custodyIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "scheme" }, message: "must have required property 'scheme'" };
                if (vErrors === null) {
                  vErrors = [err64];
                } else {
                  vErrors.push(err64);
                }
                errors++;
              }
              if (data22.value === void 0) {
                const err65 = { instancePath: instancePath + "/custodyIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err65];
                } else {
                  vErrors.push(err65);
                }
                errors++;
              }
              if (data22.reason === void 0) {
                const err66 = { instancePath: instancePath + "/custodyIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                if (vErrors === null) {
                  vErrors = [err66];
                } else {
                  vErrors.push(err66);
                }
                errors++;
              }
              for (const key7 in data22) {
                if (!(key7 === "status" || key7 === "scheme" || key7 === "value" || key7 === "reason")) {
                  const err67 = { instancePath: instancePath + "/custodyIdentity", schemaPath: "#/$defs/identity/oneOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key7 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err67];
                  } else {
                    vErrors.push(err67);
                  }
                  errors++;
                }
              }
              if (data22.status !== void 0) {
                if ("UNKNOWN" !== data22.status) {
                  const err68 = { instancePath: instancePath + "/custodyIdentity/status", schemaPath: "#/$defs/identity/oneOf/1/properties/status/const", keyword: "const", params: { allowedValue: "UNKNOWN" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err68];
                  } else {
                    vErrors.push(err68);
                  }
                  errors++;
                }
              }
              if (data22.scheme !== void 0) {
                if (data22.scheme !== null) {
                  const err69 = { instancePath: instancePath + "/custodyIdentity/scheme", schemaPath: "#/$defs/identity/oneOf/1/properties/scheme/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                  if (vErrors === null) {
                    vErrors = [err69];
                  } else {
                    vErrors.push(err69);
                  }
                  errors++;
                }
              }
              if (data22.value !== void 0) {
                if (data22.value !== null) {
                  const err70 = { instancePath: instancePath + "/custodyIdentity/value", schemaPath: "#/$defs/identity/oneOf/1/properties/value/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                  if (vErrors === null) {
                    vErrors = [err70];
                  } else {
                    vErrors.push(err70);
                  }
                  errors++;
                }
              }
              if (data22.reason !== void 0) {
                let data29 = data22.reason;
                if (typeof data29 === "string") {
                  if (func1(data29) < 1) {
                    const err71 = { instancePath: instancePath + "/custodyIdentity/reason", schemaPath: "#/$defs/identity/oneOf/1/properties/reason/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err71];
                    } else {
                      vErrors.push(err71);
                    }
                    errors++;
                  }
                } else {
                  const err72 = { instancePath: instancePath + "/custodyIdentity/reason", schemaPath: "#/$defs/identity/oneOf/1/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err72];
                  } else {
                    vErrors.push(err72);
                  }
                  errors++;
                }
              }
            } else {
              const err73 = { instancePath: instancePath + "/custodyIdentity", schemaPath: "#/$defs/identity/oneOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err73];
              } else {
                vErrors.push(err73);
              }
              errors++;
            }
            var _valid2 = _errs68 === errors;
            if (_valid2 && valid11) {
              valid11 = false;
              passing2 = [passing2, 1];
            } else {
              if (_valid2) {
                valid11 = true;
                passing2 = 1;
              }
            }
            if (!valid11) {
              const err74 = { instancePath: instancePath + "/custodyIdentity", schemaPath: "#/$defs/identity/oneOf", keyword: "oneOf", params: { passingSchemas: passing2 }, message: "must match exactly one schema in oneOf" };
              if (vErrors === null) {
                vErrors = [err74];
              } else {
                vErrors.push(err74);
              }
              errors++;
            } else {
              errors = _errs59;
              if (vErrors !== null) {
                if (_errs59) {
                  vErrors.length = _errs59;
                } else {
                  vErrors = null;
                }
              }
            }
          }
          if (data.displayGroup !== void 0) {
            let data30 = data.displayGroup;
            const _errs80 = errors;
            let valid15 = false;
            let passing3 = null;
            const _errs81 = errors;
            if (data30 && typeof data30 == "object" && !Array.isArray(data30)) {
              if (data30.status === void 0) {
                const err75 = { instancePath: instancePath + "/displayGroup", schemaPath: "#/$defs/labelState/oneOf/0/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err75];
                } else {
                  vErrors.push(err75);
                }
                errors++;
              }
              if (data30.value === void 0) {
                const err76 = { instancePath: instancePath + "/displayGroup", schemaPath: "#/$defs/labelState/oneOf/0/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err76];
                } else {
                  vErrors.push(err76);
                }
                errors++;
              }
              for (const key8 in data30) {
                if (!(key8 === "status" || key8 === "value")) {
                  const err77 = { instancePath: instancePath + "/displayGroup", schemaPath: "#/$defs/labelState/oneOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key8 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err77];
                  } else {
                    vErrors.push(err77);
                  }
                  errors++;
                }
              }
              if (data30.status !== void 0) {
                if ("KNOWN" !== data30.status) {
                  const err78 = { instancePath: instancePath + "/displayGroup/status", schemaPath: "#/$defs/labelState/oneOf/0/properties/status/const", keyword: "const", params: { allowedValue: "KNOWN" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err78];
                  } else {
                    vErrors.push(err78);
                  }
                  errors++;
                }
              }
              if (data30.value !== void 0) {
                let data32 = data30.value;
                if (typeof data32 === "string") {
                  if (func1(data32) < 1) {
                    const err79 = { instancePath: instancePath + "/displayGroup/value", schemaPath: "#/$defs/labelState/oneOf/0/properties/value/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err79];
                    } else {
                      vErrors.push(err79);
                    }
                    errors++;
                  }
                } else {
                  const err80 = { instancePath: instancePath + "/displayGroup/value", schemaPath: "#/$defs/labelState/oneOf/0/properties/value/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err80];
                  } else {
                    vErrors.push(err80);
                  }
                  errors++;
                }
              }
            } else {
              const err81 = { instancePath: instancePath + "/displayGroup", schemaPath: "#/$defs/labelState/oneOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err81];
              } else {
                vErrors.push(err81);
              }
              errors++;
            }
            var _valid3 = _errs81 === errors;
            if (_valid3) {
              valid15 = true;
              passing3 = 0;
            }
            const _errs87 = errors;
            if (data30 && typeof data30 == "object" && !Array.isArray(data30)) {
              if (data30.status === void 0) {
                const err82 = { instancePath: instancePath + "/displayGroup", schemaPath: "#/$defs/labelState/oneOf/1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err82];
                } else {
                  vErrors.push(err82);
                }
                errors++;
              }
              if (data30.value === void 0) {
                const err83 = { instancePath: instancePath + "/displayGroup", schemaPath: "#/$defs/labelState/oneOf/1/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err83];
                } else {
                  vErrors.push(err83);
                }
                errors++;
              }
              if (data30.reason === void 0) {
                const err84 = { instancePath: instancePath + "/displayGroup", schemaPath: "#/$defs/labelState/oneOf/1/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                if (vErrors === null) {
                  vErrors = [err84];
                } else {
                  vErrors.push(err84);
                }
                errors++;
              }
              for (const key9 in data30) {
                if (!(key9 === "status" || key9 === "value" || key9 === "reason")) {
                  const err85 = { instancePath: instancePath + "/displayGroup", schemaPath: "#/$defs/labelState/oneOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key9 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err85];
                  } else {
                    vErrors.push(err85);
                  }
                  errors++;
                }
              }
              if (data30.status !== void 0) {
                if ("UNKNOWN" !== data30.status) {
                  const err86 = { instancePath: instancePath + "/displayGroup/status", schemaPath: "#/$defs/labelState/oneOf/1/properties/status/const", keyword: "const", params: { allowedValue: "UNKNOWN" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err86];
                  } else {
                    vErrors.push(err86);
                  }
                  errors++;
                }
              }
              if (data30.value !== void 0) {
                if (data30.value !== null) {
                  const err87 = { instancePath: instancePath + "/displayGroup/value", schemaPath: "#/$defs/labelState/oneOf/1/properties/value/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                  if (vErrors === null) {
                    vErrors = [err87];
                  } else {
                    vErrors.push(err87);
                  }
                  errors++;
                }
              }
              if (data30.reason !== void 0) {
                let data35 = data30.reason;
                if (typeof data35 === "string") {
                  if (func1(data35) < 1) {
                    const err88 = { instancePath: instancePath + "/displayGroup/reason", schemaPath: "#/$defs/labelState/oneOf/1/properties/reason/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err88];
                    } else {
                      vErrors.push(err88);
                    }
                    errors++;
                  }
                } else {
                  const err89 = { instancePath: instancePath + "/displayGroup/reason", schemaPath: "#/$defs/labelState/oneOf/1/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err89];
                  } else {
                    vErrors.push(err89);
                  }
                  errors++;
                }
              }
            } else {
              const err90 = { instancePath: instancePath + "/displayGroup", schemaPath: "#/$defs/labelState/oneOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err90];
              } else {
                vErrors.push(err90);
              }
              errors++;
            }
            var _valid3 = _errs87 === errors;
            if (_valid3 && valid15) {
              valid15 = false;
              passing3 = [passing3, 1];
            } else {
              if (_valid3) {
                valid15 = true;
                passing3 = 1;
              }
            }
            if (!valid15) {
              const err91 = { instancePath: instancePath + "/displayGroup", schemaPath: "#/$defs/labelState/oneOf", keyword: "oneOf", params: { passingSchemas: passing3 }, message: "must match exactly one schema in oneOf" };
              if (vErrors === null) {
                vErrors = [err91];
              } else {
                vErrors.push(err91);
              }
              errors++;
            } else {
              errors = _errs80;
              if (vErrors !== null) {
                if (_errs80) {
                  vErrors.length = _errs80;
                } else {
                  vErrors = null;
                }
              }
            }
          }
        } else {
          const err92 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err92];
          } else {
            vErrors.push(err92);
          }
          errors++;
        }
        validate33.errors = vErrors;
        return errors === 0;
      }
      validate33.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
      const schema50 = { "properties": { "role": { "enum": ["SOURCE_OUT", "DESTINATION_IN"] }, "quantity": { "properties": { "status": { "enum": ["KNOWN", "UNKNOWN", "MISSING"] }, "value": { "type": ["number", "string", "null"] }, "unit": { "enum": ["SHARE", "UNIT", "UNKNOWN"] } } } } };
      function validate36(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
        let vErrors = null;
        let errors = 0;
        const evaluated0 = validate36.evaluated;
        if (evaluated0.dynamicProps) {
          evaluated0.props = void 0;
        }
        if (evaluated0.dynamicItems) {
          evaluated0.items = void 0;
        }
        const _errs0 = errors;
        let valid0 = false;
        let passing0 = null;
        const _errs1 = errors;
        if (typeof data === "string") {
          if (func1(data) < 1) {
            const err0 = { instancePath, schemaPath: "#/oneOf/0/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
            if (vErrors === null) {
              vErrors = [err0];
            } else {
              vErrors.push(err0);
            }
            errors++;
          }
        } else {
          const err1 = { instancePath, schemaPath: "#/oneOf/0/type", keyword: "type", params: { type: "string" }, message: "must be string" };
          if (vErrors === null) {
            vErrors = [err1];
          } else {
            vErrors.push(err1);
          }
          errors++;
        }
        var _valid0 = _errs1 === errors;
        if (_valid0) {
          valid0 = true;
          passing0 = 0;
        }
        const _errs3 = errors;
        const _errs5 = errors;
        let valid2 = false;
        let passing1 = null;
        const _errs6 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.status === void 0) {
            const err2 = { instancePath, schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
          if (data.scheme === void 0) {
            const err3 = { instancePath, schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "scheme" }, message: "must have required property 'scheme'" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if (data.value === void 0) {
            const err4 = { instancePath, schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          for (const key0 in data) {
            if (!(key0 === "status" || key0 === "scheme" || key0 === "value")) {
              const err5 = { instancePath, schemaPath: "#/$defs/identity/oneOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err5];
              } else {
                vErrors.push(err5);
              }
              errors++;
            }
          }
          if (data.status !== void 0) {
            if ("KNOWN" !== data.status) {
              const err6 = { instancePath: instancePath + "/status", schemaPath: "#/$defs/identity/oneOf/0/properties/status/const", keyword: "const", params: { allowedValue: "KNOWN" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
          }
          if (data.scheme !== void 0) {
            let data1 = data.scheme;
            if (typeof data1 === "string") {
              if (func1(data1) < 1) {
                const err7 = { instancePath: instancePath + "/scheme", schemaPath: "#/$defs/identity/oneOf/0/properties/scheme/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                if (vErrors === null) {
                  vErrors = [err7];
                } else {
                  vErrors.push(err7);
                }
                errors++;
              }
            } else {
              const err8 = { instancePath: instancePath + "/scheme", schemaPath: "#/$defs/identity/oneOf/0/properties/scheme/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err8];
              } else {
                vErrors.push(err8);
              }
              errors++;
            }
          }
          if (data.value !== void 0) {
            let data2 = data.value;
            if (typeof data2 === "string") {
              if (func1(data2) < 1) {
                const err9 = { instancePath: instancePath + "/value", schemaPath: "#/$defs/identity/oneOf/0/properties/value/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                if (vErrors === null) {
                  vErrors = [err9];
                } else {
                  vErrors.push(err9);
                }
                errors++;
              }
            } else {
              const err10 = { instancePath: instancePath + "/value", schemaPath: "#/$defs/identity/oneOf/0/properties/value/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err10];
              } else {
                vErrors.push(err10);
              }
              errors++;
            }
          }
        } else {
          const err11 = { instancePath, schemaPath: "#/$defs/identity/oneOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err11];
          } else {
            vErrors.push(err11);
          }
          errors++;
        }
        var _valid1 = _errs6 === errors;
        if (_valid1) {
          valid2 = true;
          passing1 = 0;
          var props0 = true;
        }
        const _errs14 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.status === void 0) {
            const err12 = { instancePath, schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
          if (data.scheme === void 0) {
            const err13 = { instancePath, schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "scheme" }, message: "must have required property 'scheme'" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
          if (data.value === void 0) {
            const err14 = { instancePath, schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
          if (data.reason === void 0) {
            const err15 = { instancePath, schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
          for (const key1 in data) {
            if (!(key1 === "status" || key1 === "scheme" || key1 === "value" || key1 === "reason")) {
              const err16 = { instancePath, schemaPath: "#/$defs/identity/oneOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err16];
              } else {
                vErrors.push(err16);
              }
              errors++;
            }
          }
          if (data.status !== void 0) {
            if ("UNKNOWN" !== data.status) {
              const err17 = { instancePath: instancePath + "/status", schemaPath: "#/$defs/identity/oneOf/1/properties/status/const", keyword: "const", params: { allowedValue: "UNKNOWN" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err17];
              } else {
                vErrors.push(err17);
              }
              errors++;
            }
          }
          if (data.scheme !== void 0) {
            if (data.scheme !== null) {
              const err18 = { instancePath: instancePath + "/scheme", schemaPath: "#/$defs/identity/oneOf/1/properties/scheme/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err18];
              } else {
                vErrors.push(err18);
              }
              errors++;
            }
          }
          if (data.value !== void 0) {
            if (data.value !== null) {
              const err19 = { instancePath: instancePath + "/value", schemaPath: "#/$defs/identity/oneOf/1/properties/value/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err19];
              } else {
                vErrors.push(err19);
              }
              errors++;
            }
          }
          if (data.reason !== void 0) {
            let data6 = data.reason;
            if (typeof data6 === "string") {
              if (func1(data6) < 1) {
                const err20 = { instancePath: instancePath + "/reason", schemaPath: "#/$defs/identity/oneOf/1/properties/reason/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                if (vErrors === null) {
                  vErrors = [err20];
                } else {
                  vErrors.push(err20);
                }
                errors++;
              }
            } else {
              const err21 = { instancePath: instancePath + "/reason", schemaPath: "#/$defs/identity/oneOf/1/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err21];
              } else {
                vErrors.push(err21);
              }
              errors++;
            }
          }
        } else {
          const err22 = { instancePath, schemaPath: "#/$defs/identity/oneOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err22];
          } else {
            vErrors.push(err22);
          }
          errors++;
        }
        var _valid1 = _errs14 === errors;
        if (_valid1 && valid2) {
          valid2 = false;
          passing1 = [passing1, 1];
        } else {
          if (_valid1) {
            valid2 = true;
            passing1 = 1;
            if (props0 !== true) {
              props0 = true;
            }
          }
        }
        if (!valid2) {
          const err23 = { instancePath, schemaPath: "#/$defs/identity/oneOf", keyword: "oneOf", params: { passingSchemas: passing1 }, message: "must match exactly one schema in oneOf" };
          if (vErrors === null) {
            vErrors = [err23];
          } else {
            vErrors.push(err23);
          }
          errors++;
        } else {
          errors = _errs5;
          if (vErrors !== null) {
            if (_errs5) {
              vErrors.length = _errs5;
            } else {
              vErrors = null;
            }
          }
        }
        var _valid0 = _errs3 === errors;
        if (_valid0 && valid0) {
          valid0 = false;
          passing0 = [passing0, 1];
        } else {
          if (_valid0) {
            valid0 = true;
            passing0 = 1;
          }
        }
        if (!valid0) {
          const err24 = { instancePath, schemaPath: "#/oneOf", keyword: "oneOf", params: { passingSchemas: passing0 }, message: "must match exactly one schema in oneOf" };
          if (vErrors === null) {
            vErrors = [err24];
          } else {
            vErrors.push(err24);
          }
          errors++;
        } else {
          errors = _errs0;
          if (vErrors !== null) {
            if (_errs0) {
              vErrors.length = _errs0;
            } else {
              vErrors = null;
            }
          }
        }
        validate36.errors = vErrors;
        evaluated0.props = props0;
        return errors === 0;
      }
      validate36.evaluated = { "dynamicProps": true, "dynamicItems": false };
      function validate35(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
        let vErrors = null;
        let errors = 0;
        const evaluated0 = validate35.evaluated;
        if (evaluated0.dynamicProps) {
          evaluated0.props = void 0;
        }
        if (evaluated0.dynamicItems) {
          evaluated0.items = void 0;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.transferId === void 0) {
            const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "transferId" }, message: "must have required property 'transferId'" };
            if (vErrors === null) {
              vErrors = [err0];
            } else {
              vErrors.push(err0);
            }
            errors++;
          }
          if (data.pairRecordId === void 0) {
            const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "pairRecordId" }, message: "must have required property 'pairRecordId'" };
            if (vErrors === null) {
              vErrors = [err1];
            } else {
              vErrors.push(err1);
            }
            errors++;
          }
          if (data.role === void 0) {
            const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "role" }, message: "must have required property 'role'" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
          if (data.sourceInstitutionId === void 0) {
            const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "sourceInstitutionId" }, message: "must have required property 'sourceInstitutionId'" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if (data.destinationInstitutionId === void 0) {
            const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "destinationInstitutionId" }, message: "must have required property 'destinationInstitutionId'" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if (data.assetIdentity === void 0) {
            const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "assetIdentity" }, message: "must have required property 'assetIdentity'" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
          if (data.quantity === void 0) {
            const err6 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "quantity" }, message: "must have required property 'quantity'" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
          for (const key0 in data) {
            if (!(key0 === "transferId" || key0 === "pairRecordId" || key0 === "role" || key0 === "sourceInstitutionId" || key0 === "destinationInstitutionId" || key0 === "assetIdentity" || key0 === "quantity")) {
              const err7 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err7];
              } else {
                vErrors.push(err7);
              }
              errors++;
            }
          }
          if (data.transferId !== void 0) {
            let data0 = data.transferId;
            if (typeof data0 === "string") {
              if (func1(data0) < 1) {
                const err8 = { instancePath: instancePath + "/transferId", schemaPath: "#/properties/transferId/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                if (vErrors === null) {
                  vErrors = [err8];
                } else {
                  vErrors.push(err8);
                }
                errors++;
              }
            } else {
              const err9 = { instancePath: instancePath + "/transferId", schemaPath: "#/properties/transferId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err9];
              } else {
                vErrors.push(err9);
              }
              errors++;
            }
          }
          if (data.pairRecordId !== void 0) {
            let data1 = data.pairRecordId;
            if (typeof data1 === "string") {
              if (func1(data1) < 1) {
                const err10 = { instancePath: instancePath + "/pairRecordId", schemaPath: "#/properties/pairRecordId/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                if (vErrors === null) {
                  vErrors = [err10];
                } else {
                  vErrors.push(err10);
                }
                errors++;
              }
            } else {
              const err11 = { instancePath: instancePath + "/pairRecordId", schemaPath: "#/properties/pairRecordId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
          }
          if (data.role !== void 0) {
            let data2 = data.role;
            if (!(data2 === "SOURCE_OUT" || data2 === "DESTINATION_IN")) {
              const err12 = { instancePath: instancePath + "/role", schemaPath: "#/properties/role/enum", keyword: "enum", params: { allowedValues: schema50.properties.role.enum }, message: "must be equal to one of the allowed values" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
          }
          if (data.sourceInstitutionId !== void 0) {
            if (!validate36(data.sourceInstitutionId, { instancePath: instancePath + "/sourceInstitutionId", parentData: data, parentDataProperty: "sourceInstitutionId", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate36.errors : vErrors.concat(validate36.errors);
              errors = vErrors.length;
            }
          }
          if (data.destinationInstitutionId !== void 0) {
            if (!validate36(data.destinationInstitutionId, { instancePath: instancePath + "/destinationInstitutionId", parentData: data, parentDataProperty: "destinationInstitutionId", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate36.errors : vErrors.concat(validate36.errors);
              errors = vErrors.length;
            }
          }
          if (data.assetIdentity !== void 0) {
            let data5 = data.assetIdentity;
            const _errs11 = errors;
            let valid2 = false;
            let passing0 = null;
            const _errs12 = errors;
            if (data5 && typeof data5 == "object" && !Array.isArray(data5)) {
              if (data5.status === void 0) {
                const err13 = { instancePath: instancePath + "/assetIdentity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err13];
                } else {
                  vErrors.push(err13);
                }
                errors++;
              }
              if (data5.scheme === void 0) {
                const err14 = { instancePath: instancePath + "/assetIdentity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "scheme" }, message: "must have required property 'scheme'" };
                if (vErrors === null) {
                  vErrors = [err14];
                } else {
                  vErrors.push(err14);
                }
                errors++;
              }
              if (data5.value === void 0) {
                const err15 = { instancePath: instancePath + "/assetIdentity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
              for (const key1 in data5) {
                if (!(key1 === "status" || key1 === "scheme" || key1 === "value")) {
                  const err16 = { instancePath: instancePath + "/assetIdentity", schemaPath: "#/$defs/identity/oneOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err16];
                  } else {
                    vErrors.push(err16);
                  }
                  errors++;
                }
              }
              if (data5.status !== void 0) {
                if ("KNOWN" !== data5.status) {
                  const err17 = { instancePath: instancePath + "/assetIdentity/status", schemaPath: "#/$defs/identity/oneOf/0/properties/status/const", keyword: "const", params: { allowedValue: "KNOWN" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err17];
                  } else {
                    vErrors.push(err17);
                  }
                  errors++;
                }
              }
              if (data5.scheme !== void 0) {
                let data7 = data5.scheme;
                if (typeof data7 === "string") {
                  if (func1(data7) < 1) {
                    const err18 = { instancePath: instancePath + "/assetIdentity/scheme", schemaPath: "#/$defs/identity/oneOf/0/properties/scheme/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                } else {
                  const err19 = { instancePath: instancePath + "/assetIdentity/scheme", schemaPath: "#/$defs/identity/oneOf/0/properties/scheme/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err19];
                  } else {
                    vErrors.push(err19);
                  }
                  errors++;
                }
              }
              if (data5.value !== void 0) {
                let data8 = data5.value;
                if (typeof data8 === "string") {
                  if (func1(data8) < 1) {
                    const err20 = { instancePath: instancePath + "/assetIdentity/value", schemaPath: "#/$defs/identity/oneOf/0/properties/value/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err20];
                    } else {
                      vErrors.push(err20);
                    }
                    errors++;
                  }
                } else {
                  const err21 = { instancePath: instancePath + "/assetIdentity/value", schemaPath: "#/$defs/identity/oneOf/0/properties/value/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err21];
                  } else {
                    vErrors.push(err21);
                  }
                  errors++;
                }
              }
            } else {
              const err22 = { instancePath: instancePath + "/assetIdentity", schemaPath: "#/$defs/identity/oneOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err22];
              } else {
                vErrors.push(err22);
              }
              errors++;
            }
            var _valid0 = _errs12 === errors;
            if (_valid0) {
              valid2 = true;
              passing0 = 0;
            }
            const _errs20 = errors;
            if (data5 && typeof data5 == "object" && !Array.isArray(data5)) {
              if (data5.status === void 0) {
                const err23 = { instancePath: instancePath + "/assetIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err23];
                } else {
                  vErrors.push(err23);
                }
                errors++;
              }
              if (data5.scheme === void 0) {
                const err24 = { instancePath: instancePath + "/assetIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "scheme" }, message: "must have required property 'scheme'" };
                if (vErrors === null) {
                  vErrors = [err24];
                } else {
                  vErrors.push(err24);
                }
                errors++;
              }
              if (data5.value === void 0) {
                const err25 = { instancePath: instancePath + "/assetIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err25];
                } else {
                  vErrors.push(err25);
                }
                errors++;
              }
              if (data5.reason === void 0) {
                const err26 = { instancePath: instancePath + "/assetIdentity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                if (vErrors === null) {
                  vErrors = [err26];
                } else {
                  vErrors.push(err26);
                }
                errors++;
              }
              for (const key2 in data5) {
                if (!(key2 === "status" || key2 === "scheme" || key2 === "value" || key2 === "reason")) {
                  const err27 = { instancePath: instancePath + "/assetIdentity", schemaPath: "#/$defs/identity/oneOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err27];
                  } else {
                    vErrors.push(err27);
                  }
                  errors++;
                }
              }
              if (data5.status !== void 0) {
                if ("UNKNOWN" !== data5.status) {
                  const err28 = { instancePath: instancePath + "/assetIdentity/status", schemaPath: "#/$defs/identity/oneOf/1/properties/status/const", keyword: "const", params: { allowedValue: "UNKNOWN" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err28];
                  } else {
                    vErrors.push(err28);
                  }
                  errors++;
                }
              }
              if (data5.scheme !== void 0) {
                if (data5.scheme !== null) {
                  const err29 = { instancePath: instancePath + "/assetIdentity/scheme", schemaPath: "#/$defs/identity/oneOf/1/properties/scheme/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                  if (vErrors === null) {
                    vErrors = [err29];
                  } else {
                    vErrors.push(err29);
                  }
                  errors++;
                }
              }
              if (data5.value !== void 0) {
                if (data5.value !== null) {
                  const err30 = { instancePath: instancePath + "/assetIdentity/value", schemaPath: "#/$defs/identity/oneOf/1/properties/value/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                  if (vErrors === null) {
                    vErrors = [err30];
                  } else {
                    vErrors.push(err30);
                  }
                  errors++;
                }
              }
              if (data5.reason !== void 0) {
                let data12 = data5.reason;
                if (typeof data12 === "string") {
                  if (func1(data12) < 1) {
                    const err31 = { instancePath: instancePath + "/assetIdentity/reason", schemaPath: "#/$defs/identity/oneOf/1/properties/reason/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err31];
                    } else {
                      vErrors.push(err31);
                    }
                    errors++;
                  }
                } else {
                  const err32 = { instancePath: instancePath + "/assetIdentity/reason", schemaPath: "#/$defs/identity/oneOf/1/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err32];
                  } else {
                    vErrors.push(err32);
                  }
                  errors++;
                }
              }
            } else {
              const err33 = { instancePath: instancePath + "/assetIdentity", schemaPath: "#/$defs/identity/oneOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err33];
              } else {
                vErrors.push(err33);
              }
              errors++;
            }
            var _valid0 = _errs20 === errors;
            if (_valid0 && valid2) {
              valid2 = false;
              passing0 = [passing0, 1];
            } else {
              if (_valid0) {
                valid2 = true;
                passing0 = 1;
              }
            }
            if (!valid2) {
              const err34 = { instancePath: instancePath + "/assetIdentity", schemaPath: "#/$defs/identity/oneOf", keyword: "oneOf", params: { passingSchemas: passing0 }, message: "must match exactly one schema in oneOf" };
              if (vErrors === null) {
                vErrors = [err34];
              } else {
                vErrors.push(err34);
              }
              errors++;
            } else {
              errors = _errs11;
              if (vErrors !== null) {
                if (_errs11) {
                  vErrors.length = _errs11;
                } else {
                  vErrors = null;
                }
              }
            }
          }
          if (data.quantity !== void 0) {
            let data13 = data.quantity;
            if (data13 && typeof data13 == "object" && !Array.isArray(data13)) {
              if (data13.status === void 0) {
                const err35 = { instancePath: instancePath + "/quantity", schemaPath: "#/properties/quantity/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err35];
                } else {
                  vErrors.push(err35);
                }
                errors++;
              }
              if (data13.value === void 0) {
                const err36 = { instancePath: instancePath + "/quantity", schemaPath: "#/properties/quantity/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err36];
                } else {
                  vErrors.push(err36);
                }
                errors++;
              }
              if (data13.unit === void 0) {
                const err37 = { instancePath: instancePath + "/quantity", schemaPath: "#/properties/quantity/required", keyword: "required", params: { missingProperty: "unit" }, message: "must have required property 'unit'" };
                if (vErrors === null) {
                  vErrors = [err37];
                } else {
                  vErrors.push(err37);
                }
                errors++;
              }
              for (const key3 in data13) {
                if (!(key3 === "status" || key3 === "value" || key3 === "unit")) {
                  const err38 = { instancePath: instancePath + "/quantity", schemaPath: "#/properties/quantity/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err38];
                  } else {
                    vErrors.push(err38);
                  }
                  errors++;
                }
              }
              if (data13.status !== void 0) {
                let data14 = data13.status;
                if (!(data14 === "KNOWN" || data14 === "UNKNOWN" || data14 === "MISSING")) {
                  const err39 = { instancePath: instancePath + "/quantity/status", schemaPath: "#/properties/quantity/properties/status/enum", keyword: "enum", params: { allowedValues: schema50.properties.quantity.properties.status.enum }, message: "must be equal to one of the allowed values" };
                  if (vErrors === null) {
                    vErrors = [err39];
                  } else {
                    vErrors.push(err39);
                  }
                  errors++;
                }
              }
              if (data13.value !== void 0) {
                let data15 = data13.value;
                if (!(typeof data15 == "number" && isFinite(data15)) && typeof data15 !== "string" && data15 !== null) {
                  const err40 = { instancePath: instancePath + "/quantity/value", schemaPath: "#/properties/quantity/properties/value/type", keyword: "type", params: { type: schema50.properties.quantity.properties.value.type }, message: "must be number,string,null" };
                  if (vErrors === null) {
                    vErrors = [err40];
                  } else {
                    vErrors.push(err40);
                  }
                  errors++;
                }
              }
              if (data13.unit !== void 0) {
                let data16 = data13.unit;
                if (!(data16 === "SHARE" || data16 === "UNIT" || data16 === "UNKNOWN")) {
                  const err41 = { instancePath: instancePath + "/quantity/unit", schemaPath: "#/properties/quantity/properties/unit/enum", keyword: "enum", params: { allowedValues: schema50.properties.quantity.properties.unit.enum }, message: "must be equal to one of the allowed values" };
                  if (vErrors === null) {
                    vErrors = [err41];
                  } else {
                    vErrors.push(err41);
                  }
                  errors++;
                }
              }
            } else {
              const err42 = { instancePath: instancePath + "/quantity", schemaPath: "#/properties/quantity/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err42];
              } else {
                vErrors.push(err42);
              }
              errors++;
            }
          }
        } else {
          const err43 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err43];
          } else {
            vErrors.push(err43);
          }
          errors++;
        }
        validate35.errors = vErrors;
        return errors === 0;
      }
      validate35.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
      const pattern7 = new RegExp("^/", "u");
      function validate30(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
        let vErrors = null;
        let errors = 0;
        const evaluated0 = validate30.evaluated;
        if (evaluated0.dynamicProps) {
          evaluated0.props = void 0;
        }
        if (evaluated0.dynamicItems) {
          evaluated0.items = void 0;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.identity === void 0) {
            const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "identity" }, message: "must have required property 'identity'" };
            if (vErrors === null) {
              vErrors = [err0];
            } else {
              vErrors.push(err0);
            }
            errors++;
          }
          if (data.provenance === void 0) {
            const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "provenance" }, message: "must have required property 'provenance'" };
            if (vErrors === null) {
              vErrors = [err1];
            } else {
              vErrors.push(err1);
            }
            errors++;
          }
          if (data.data === void 0) {
            const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "data" }, message: "must have required property 'data'" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
          for (const key0 in data) {
            if (!(key0 === "identity" || key0 === "provenance" || key0 === "institutionContext" || key0 === "reconciliationState" || key0 === "transferLink" || key0 === "fieldSemantics" || key0 === "data")) {
              const err3 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err3];
              } else {
                vErrors.push(err3);
              }
              errors++;
            }
          }
          if (data.identity !== void 0) {
            let data0 = data.identity;
            const _errs4 = errors;
            let valid2 = false;
            let passing0 = null;
            const _errs5 = errors;
            if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
              if (data0.status === void 0) {
                const err4 = { instancePath: instancePath + "/identity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err4];
                } else {
                  vErrors.push(err4);
                }
                errors++;
              }
              if (data0.scheme === void 0) {
                const err5 = { instancePath: instancePath + "/identity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "scheme" }, message: "must have required property 'scheme'" };
                if (vErrors === null) {
                  vErrors = [err5];
                } else {
                  vErrors.push(err5);
                }
                errors++;
              }
              if (data0.value === void 0) {
                const err6 = { instancePath: instancePath + "/identity", schemaPath: "#/$defs/identity/oneOf/0/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err6];
                } else {
                  vErrors.push(err6);
                }
                errors++;
              }
              for (const key1 in data0) {
                if (!(key1 === "status" || key1 === "scheme" || key1 === "value")) {
                  const err7 = { instancePath: instancePath + "/identity", schemaPath: "#/$defs/identity/oneOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err7];
                  } else {
                    vErrors.push(err7);
                  }
                  errors++;
                }
              }
              if (data0.status !== void 0) {
                if ("KNOWN" !== data0.status) {
                  const err8 = { instancePath: instancePath + "/identity/status", schemaPath: "#/$defs/identity/oneOf/0/properties/status/const", keyword: "const", params: { allowedValue: "KNOWN" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err8];
                  } else {
                    vErrors.push(err8);
                  }
                  errors++;
                }
              }
              if (data0.scheme !== void 0) {
                let data2 = data0.scheme;
                if (typeof data2 === "string") {
                  if (func1(data2) < 1) {
                    const err9 = { instancePath: instancePath + "/identity/scheme", schemaPath: "#/$defs/identity/oneOf/0/properties/scheme/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err9];
                    } else {
                      vErrors.push(err9);
                    }
                    errors++;
                  }
                } else {
                  const err10 = { instancePath: instancePath + "/identity/scheme", schemaPath: "#/$defs/identity/oneOf/0/properties/scheme/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err10];
                  } else {
                    vErrors.push(err10);
                  }
                  errors++;
                }
              }
              if (data0.value !== void 0) {
                let data3 = data0.value;
                if (typeof data3 === "string") {
                  if (func1(data3) < 1) {
                    const err11 = { instancePath: instancePath + "/identity/value", schemaPath: "#/$defs/identity/oneOf/0/properties/value/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err11];
                    } else {
                      vErrors.push(err11);
                    }
                    errors++;
                  }
                } else {
                  const err12 = { instancePath: instancePath + "/identity/value", schemaPath: "#/$defs/identity/oneOf/0/properties/value/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err12];
                  } else {
                    vErrors.push(err12);
                  }
                  errors++;
                }
              }
            } else {
              const err13 = { instancePath: instancePath + "/identity", schemaPath: "#/$defs/identity/oneOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
            var _valid0 = _errs5 === errors;
            if (_valid0) {
              valid2 = true;
              passing0 = 0;
            }
            const _errs13 = errors;
            if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
              if (data0.status === void 0) {
                const err14 = { instancePath: instancePath + "/identity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err14];
                } else {
                  vErrors.push(err14);
                }
                errors++;
              }
              if (data0.scheme === void 0) {
                const err15 = { instancePath: instancePath + "/identity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "scheme" }, message: "must have required property 'scheme'" };
                if (vErrors === null) {
                  vErrors = [err15];
                } else {
                  vErrors.push(err15);
                }
                errors++;
              }
              if (data0.value === void 0) {
                const err16 = { instancePath: instancePath + "/identity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err16];
                } else {
                  vErrors.push(err16);
                }
                errors++;
              }
              if (data0.reason === void 0) {
                const err17 = { instancePath: instancePath + "/identity", schemaPath: "#/$defs/identity/oneOf/1/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
              for (const key2 in data0) {
                if (!(key2 === "status" || key2 === "scheme" || key2 === "value" || key2 === "reason")) {
                  const err18 = { instancePath: instancePath + "/identity", schemaPath: "#/$defs/identity/oneOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err18];
                  } else {
                    vErrors.push(err18);
                  }
                  errors++;
                }
              }
              if (data0.status !== void 0) {
                if ("UNKNOWN" !== data0.status) {
                  const err19 = { instancePath: instancePath + "/identity/status", schemaPath: "#/$defs/identity/oneOf/1/properties/status/const", keyword: "const", params: { allowedValue: "UNKNOWN" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err19];
                  } else {
                    vErrors.push(err19);
                  }
                  errors++;
                }
              }
              if (data0.scheme !== void 0) {
                if (data0.scheme !== null) {
                  const err20 = { instancePath: instancePath + "/identity/scheme", schemaPath: "#/$defs/identity/oneOf/1/properties/scheme/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                  if (vErrors === null) {
                    vErrors = [err20];
                  } else {
                    vErrors.push(err20);
                  }
                  errors++;
                }
              }
              if (data0.value !== void 0) {
                if (data0.value !== null) {
                  const err21 = { instancePath: instancePath + "/identity/value", schemaPath: "#/$defs/identity/oneOf/1/properties/value/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                  if (vErrors === null) {
                    vErrors = [err21];
                  } else {
                    vErrors.push(err21);
                  }
                  errors++;
                }
              }
              if (data0.reason !== void 0) {
                let data7 = data0.reason;
                if (typeof data7 === "string") {
                  if (func1(data7) < 1) {
                    const err22 = { instancePath: instancePath + "/identity/reason", schemaPath: "#/$defs/identity/oneOf/1/properties/reason/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err22];
                    } else {
                      vErrors.push(err22);
                    }
                    errors++;
                  }
                } else {
                  const err23 = { instancePath: instancePath + "/identity/reason", schemaPath: "#/$defs/identity/oneOf/1/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err23];
                  } else {
                    vErrors.push(err23);
                  }
                  errors++;
                }
              }
            } else {
              const err24 = { instancePath: instancePath + "/identity", schemaPath: "#/$defs/identity/oneOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err24];
              } else {
                vErrors.push(err24);
              }
              errors++;
            }
            var _valid0 = _errs13 === errors;
            if (_valid0 && valid2) {
              valid2 = false;
              passing0 = [passing0, 1];
            } else {
              if (_valid0) {
                valid2 = true;
                passing0 = 1;
              }
            }
            if (!valid2) {
              const err25 = { instancePath: instancePath + "/identity", schemaPath: "#/$defs/identity/oneOf", keyword: "oneOf", params: { passingSchemas: passing0 }, message: "must match exactly one schema in oneOf" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            } else {
              errors = _errs4;
              if (vErrors !== null) {
                if (_errs4) {
                  vErrors.length = _errs4;
                } else {
                  vErrors = null;
                }
              }
            }
          }
          if (data.provenance !== void 0) {
            if (!validate31(data.provenance, { instancePath: instancePath + "/provenance", parentData: data, parentDataProperty: "provenance", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate31.errors : vErrors.concat(validate31.errors);
              errors = vErrors.length;
            }
          }
          if (data.institutionContext !== void 0) {
            if (!validate33(data.institutionContext, { instancePath: instancePath + "/institutionContext", parentData: data, parentDataProperty: "institutionContext", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate33.errors : vErrors.concat(validate33.errors);
              errors = vErrors.length;
            }
          }
          if (data.reconciliationState !== void 0) {
            let data10 = data.reconciliationState;
            const _errs27 = errors;
            let valid6 = false;
            let passing1 = null;
            const _errs28 = errors;
            if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
              if (data10.status === void 0) {
                const err26 = { instancePath: instancePath + "/reconciliationState", schemaPath: "#/$defs/reconciliationState/oneOf/0/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err26];
                } else {
                  vErrors.push(err26);
                }
                errors++;
              }
              if (data10.reason === void 0) {
                const err27 = { instancePath: instancePath + "/reconciliationState", schemaPath: "#/$defs/reconciliationState/oneOf/0/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                if (vErrors === null) {
                  vErrors = [err27];
                } else {
                  vErrors.push(err27);
                }
                errors++;
              }
              for (const key3 in data10) {
                if (!(key3 === "status" || key3 === "reason")) {
                  const err28 = { instancePath: instancePath + "/reconciliationState", schemaPath: "#/$defs/reconciliationState/oneOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err28];
                  } else {
                    vErrors.push(err28);
                  }
                  errors++;
                }
              }
              if (data10.status !== void 0) {
                if ("PENDING" !== data10.status) {
                  const err29 = { instancePath: instancePath + "/reconciliationState/status", schemaPath: "#/$defs/reconciliationState/oneOf/0/properties/status/const", keyword: "const", params: { allowedValue: "PENDING" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err29];
                  } else {
                    vErrors.push(err29);
                  }
                  errors++;
                }
              }
              if (data10.reason !== void 0) {
                let data12 = data10.reason;
                if (typeof data12 === "string") {
                  if (func1(data12) < 1) {
                    const err30 = { instancePath: instancePath + "/reconciliationState/reason", schemaPath: "#/$defs/reconciliationState/oneOf/0/properties/reason/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err30];
                    } else {
                      vErrors.push(err30);
                    }
                    errors++;
                  }
                } else {
                  const err31 = { instancePath: instancePath + "/reconciliationState/reason", schemaPath: "#/$defs/reconciliationState/oneOf/0/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err31];
                  } else {
                    vErrors.push(err31);
                  }
                  errors++;
                }
              }
            } else {
              const err32 = { instancePath: instancePath + "/reconciliationState", schemaPath: "#/$defs/reconciliationState/oneOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err32];
              } else {
                vErrors.push(err32);
              }
              errors++;
            }
            var _valid1 = _errs28 === errors;
            if (_valid1) {
              valid6 = true;
              passing1 = 0;
            }
            const _errs34 = errors;
            if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
              if (data10.status === void 0) {
                const err33 = { instancePath: instancePath + "/reconciliationState", schemaPath: "#/$defs/reconciliationState/oneOf/1/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                if (vErrors === null) {
                  vErrors = [err33];
                } else {
                  vErrors.push(err33);
                }
                errors++;
              }
              for (const key4 in data10) {
                if (!(key4 === "status")) {
                  const err34 = { instancePath: instancePath + "/reconciliationState", schemaPath: "#/$defs/reconciliationState/oneOf/1/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" };
                  if (vErrors === null) {
                    vErrors = [err34];
                  } else {
                    vErrors.push(err34);
                  }
                  errors++;
                }
              }
              if (data10.status !== void 0) {
                if ("RESOLVED" !== data10.status) {
                  const err35 = { instancePath: instancePath + "/reconciliationState/status", schemaPath: "#/$defs/reconciliationState/oneOf/1/properties/status/const", keyword: "const", params: { allowedValue: "RESOLVED" }, message: "must be equal to constant" };
                  if (vErrors === null) {
                    vErrors = [err35];
                  } else {
                    vErrors.push(err35);
                  }
                  errors++;
                }
              }
            } else {
              const err36 = { instancePath: instancePath + "/reconciliationState", schemaPath: "#/$defs/reconciliationState/oneOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err36];
              } else {
                vErrors.push(err36);
              }
              errors++;
            }
            var _valid1 = _errs34 === errors;
            if (_valid1 && valid6) {
              valid6 = false;
              passing1 = [passing1, 1];
            } else {
              if (_valid1) {
                valid6 = true;
                passing1 = 1;
              }
              const _errs38 = errors;
              if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                if (data10.status === void 0) {
                  const err37 = { instancePath: instancePath + "/reconciliationState", schemaPath: "#/$defs/reconciliationState/oneOf/2/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                  if (vErrors === null) {
                    vErrors = [err37];
                  } else {
                    vErrors.push(err37);
                  }
                  errors++;
                }
                if (data10.reason === void 0) {
                  const err38 = { instancePath: instancePath + "/reconciliationState", schemaPath: "#/$defs/reconciliationState/oneOf/2/required", keyword: "required", params: { missingProperty: "reason" }, message: "must have required property 'reason'" };
                  if (vErrors === null) {
                    vErrors = [err38];
                  } else {
                    vErrors.push(err38);
                  }
                  errors++;
                }
                for (const key5 in data10) {
                  if (!(key5 === "status" || key5 === "reason")) {
                    const err39 = { instancePath: instancePath + "/reconciliationState", schemaPath: "#/$defs/reconciliationState/oneOf/2/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key5 }, message: "must NOT have additional properties" };
                    if (vErrors === null) {
                      vErrors = [err39];
                    } else {
                      vErrors.push(err39);
                    }
                    errors++;
                  }
                }
                if (data10.status !== void 0) {
                  if ("UNKNOWN" !== data10.status) {
                    const err40 = { instancePath: instancePath + "/reconciliationState/status", schemaPath: "#/$defs/reconciliationState/oneOf/2/properties/status/const", keyword: "const", params: { allowedValue: "UNKNOWN" }, message: "must be equal to constant" };
                    if (vErrors === null) {
                      vErrors = [err40];
                    } else {
                      vErrors.push(err40);
                    }
                    errors++;
                  }
                }
                if (data10.reason !== void 0) {
                  let data15 = data10.reason;
                  if (typeof data15 === "string") {
                    if (func1(data15) < 1) {
                      const err41 = { instancePath: instancePath + "/reconciliationState/reason", schemaPath: "#/$defs/reconciliationState/oneOf/2/properties/reason/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                      if (vErrors === null) {
                        vErrors = [err41];
                      } else {
                        vErrors.push(err41);
                      }
                      errors++;
                    }
                  } else {
                    const err42 = { instancePath: instancePath + "/reconciliationState/reason", schemaPath: "#/$defs/reconciliationState/oneOf/2/properties/reason/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                    if (vErrors === null) {
                      vErrors = [err42];
                    } else {
                      vErrors.push(err42);
                    }
                    errors++;
                  }
                }
              } else {
                const err43 = { instancePath: instancePath + "/reconciliationState", schemaPath: "#/$defs/reconciliationState/oneOf/2/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                if (vErrors === null) {
                  vErrors = [err43];
                } else {
                  vErrors.push(err43);
                }
                errors++;
              }
              var _valid1 = _errs38 === errors;
              if (_valid1 && valid6) {
                valid6 = false;
                passing1 = [passing1, 2];
              } else {
                if (_valid1) {
                  valid6 = true;
                  passing1 = 2;
                }
              }
            }
            if (!valid6) {
              const err44 = { instancePath: instancePath + "/reconciliationState", schemaPath: "#/$defs/reconciliationState/oneOf", keyword: "oneOf", params: { passingSchemas: passing1 }, message: "must match exactly one schema in oneOf" };
              if (vErrors === null) {
                vErrors = [err44];
              } else {
                vErrors.push(err44);
              }
              errors++;
            } else {
              errors = _errs27;
              if (vErrors !== null) {
                if (_errs27) {
                  vErrors.length = _errs27;
                } else {
                  vErrors = null;
                }
              }
            }
          }
          if (data.transferLink !== void 0) {
            if (!validate35(data.transferLink, { instancePath: instancePath + "/transferLink", parentData: data, parentDataProperty: "transferLink", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate35.errors : vErrors.concat(validate35.errors);
              errors = vErrors.length;
            }
          }
          if (data.fieldSemantics !== void 0) {
            let data17 = data.fieldSemantics;
            if (Array.isArray(data17)) {
              const len0 = data17.length;
              for (let i0 = 0; i0 < len0; i0++) {
                let data18 = data17[i0];
                if (data18 && typeof data18 == "object" && !Array.isArray(data18)) {
                  if (data18.path === void 0) {
                    const err45 = { instancePath: instancePath + "/fieldSemantics/" + i0, schemaPath: "#/$defs/fieldSemantics/required", keyword: "required", params: { missingProperty: "path" }, message: "must have required property 'path'" };
                    if (vErrors === null) {
                      vErrors = [err45];
                    } else {
                      vErrors.push(err45);
                    }
                    errors++;
                  }
                  if (data18.status === void 0) {
                    const err46 = { instancePath: instancePath + "/fieldSemantics/" + i0, schemaPath: "#/$defs/fieldSemantics/required", keyword: "required", params: { missingProperty: "status" }, message: "must have required property 'status'" };
                    if (vErrors === null) {
                      vErrors = [err46];
                    } else {
                      vErrors.push(err46);
                    }
                    errors++;
                  }
                  if (data18.observedType === void 0) {
                    const err47 = { instancePath: instancePath + "/fieldSemantics/" + i0, schemaPath: "#/$defs/fieldSemantics/required", keyword: "required", params: { missingProperty: "observedType" }, message: "must have required property 'observedType'" };
                    if (vErrors === null) {
                      vErrors = [err47];
                    } else {
                      vErrors.push(err47);
                    }
                    errors++;
                  }
                  if (data18.unit === void 0) {
                    const err48 = { instancePath: instancePath + "/fieldSemantics/" + i0, schemaPath: "#/$defs/fieldSemantics/required", keyword: "required", params: { missingProperty: "unit" }, message: "must have required property 'unit'" };
                    if (vErrors === null) {
                      vErrors = [err48];
                    } else {
                      vErrors.push(err48);
                    }
                    errors++;
                  }
                  for (const key6 in data18) {
                    if (!(key6 === "path" || key6 === "status" || key6 === "observedType" || key6 === "unit" || key6 === "evidence")) {
                      const err49 = { instancePath: instancePath + "/fieldSemantics/" + i0, schemaPath: "#/$defs/fieldSemantics/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key6 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err49];
                      } else {
                        vErrors.push(err49);
                      }
                      errors++;
                    }
                  }
                  if (data18.path !== void 0) {
                    let data19 = data18.path;
                    if (typeof data19 === "string") {
                      if (!pattern7.test(data19)) {
                        const err50 = { instancePath: instancePath + "/fieldSemantics/" + i0 + "/path", schemaPath: "#/$defs/fieldSemantics/properties/path/pattern", keyword: "pattern", params: { pattern: "^/" }, message: 'must match pattern "^/"' };
                        if (vErrors === null) {
                          vErrors = [err50];
                        } else {
                          vErrors.push(err50);
                        }
                        errors++;
                      }
                    } else {
                      const err51 = { instancePath: instancePath + "/fieldSemantics/" + i0 + "/path", schemaPath: "#/$defs/fieldSemantics/properties/path/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err51];
                      } else {
                        vErrors.push(err51);
                      }
                      errors++;
                    }
                  }
                  if (data18.status !== void 0) {
                    let data20 = data18.status;
                    if (!(data20 === "KNOWN" || data20 === "UNKNOWN" || data20 === "MISSING")) {
                      const err52 = { instancePath: instancePath + "/fieldSemantics/" + i0 + "/status", schemaPath: "#/$defs/fieldSemantics/properties/status/enum", keyword: "enum", params: { allowedValues: schema54.properties.status.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err52];
                      } else {
                        vErrors.push(err52);
                      }
                      errors++;
                    }
                  }
                  if (data18.observedType !== void 0) {
                    let data21 = data18.observedType;
                    if (!(data21 === "string" || data21 === "number" || data21 === "boolean" || data21 === "object" || data21 === "array" || data21 === "null" || data21 === "ABSENT")) {
                      const err53 = { instancePath: instancePath + "/fieldSemantics/" + i0 + "/observedType", schemaPath: "#/$defs/fieldSemantics/properties/observedType/enum", keyword: "enum", params: { allowedValues: schema54.properties.observedType.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err53];
                      } else {
                        vErrors.push(err53);
                      }
                      errors++;
                    }
                  }
                  if (data18.unit !== void 0) {
                    let data22 = data18.unit;
                    if (!(data22 === "BRL" || data22 === "BRL_PER_UNIT" || data22 === "UNIT" || data22 === "SHARE" || data22 === "PERCENT" || data22 === "DATE_ONLY" || data22 === "TIMESTAMP" || data22 === "INDEX_POINTS" || data22 === "CURRENCY_CODE" || data22 === "UNKNOWN" || data22 === "NOT_APPLICABLE")) {
                      const err54 = { instancePath: instancePath + "/fieldSemantics/" + i0 + "/unit", schemaPath: "#/$defs/fieldSemantics/properties/unit/enum", keyword: "enum", params: { allowedValues: schema54.properties.unit.enum }, message: "must be equal to one of the allowed values" };
                      if (vErrors === null) {
                        vErrors = [err54];
                      } else {
                        vErrors.push(err54);
                      }
                      errors++;
                    }
                  }
                  if (data18.evidence !== void 0) {
                    let data23 = data18.evidence;
                    if (typeof data23 === "string") {
                      if (func1(data23) < 1) {
                        const err55 = { instancePath: instancePath + "/fieldSemantics/" + i0 + "/evidence", schemaPath: "#/$defs/fieldSemantics/properties/evidence/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                        if (vErrors === null) {
                          vErrors = [err55];
                        } else {
                          vErrors.push(err55);
                        }
                        errors++;
                      }
                    } else {
                      const err56 = { instancePath: instancePath + "/fieldSemantics/" + i0 + "/evidence", schemaPath: "#/$defs/fieldSemantics/properties/evidence/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err56];
                      } else {
                        vErrors.push(err56);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err57 = { instancePath: instancePath + "/fieldSemantics/" + i0, schemaPath: "#/$defs/fieldSemantics/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err57];
                  } else {
                    vErrors.push(err57);
                  }
                  errors++;
                }
              }
            } else {
              const err58 = { instancePath: instancePath + "/fieldSemantics", schemaPath: "#/properties/fieldSemantics/type", keyword: "type", params: { type: "array" }, message: "must be array" };
              if (vErrors === null) {
                vErrors = [err58];
              } else {
                vErrors.push(err58);
              }
              errors++;
            }
          }
          if (data.data !== void 0) {
            let data24 = data.data;
            if (!(data24 && typeof data24 == "object" && !Array.isArray(data24))) {
              const err59 = { instancePath: instancePath + "/data", schemaPath: "#/properties/data/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err59];
              } else {
                vErrors.push(err59);
              }
              errors++;
            }
          }
        } else {
          const err60 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err60];
          } else {
            vErrors.push(err60);
          }
          errors++;
        }
        validate30.errors = vErrors;
        return errors === 0;
      }
      validate30.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
      function validate28(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
        let vErrors = null;
        let errors = 0;
        const evaluated0 = validate28.evaluated;
        if (evaluated0.dynamicProps) {
          evaluated0.props = void 0;
        }
        if (evaluated0.dynamicItems) {
          evaluated0.items = void 0;
        }
        if (!validate26(data, { instancePath, parentData, parentDataProperty, rootData, dynamicAnchors })) {
          vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
          errors = vErrors.length;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.recordCount === void 0) {
            const err0 = { instancePath, schemaPath: "#/allOf/1/required", keyword: "required", params: { missingProperty: "recordCount" }, message: "must have required property 'recordCount'" };
            if (vErrors === null) {
              vErrors = [err0];
            } else {
              vErrors.push(err0);
            }
            errors++;
          }
          if (data.records === void 0) {
            const err1 = { instancePath, schemaPath: "#/allOf/1/required", keyword: "required", params: { missingProperty: "records" }, message: "must have required property 'records'" };
            if (vErrors === null) {
              vErrors = [err1];
            } else {
              vErrors.push(err1);
            }
            errors++;
          }
          if (data.recordCount !== void 0) {
            let data0 = data.recordCount;
            if (!(typeof data0 == "number" && (!(data0 % 1) && !isNaN(data0)) && isFinite(data0))) {
              const err2 = { instancePath: instancePath + "/recordCount", schemaPath: "#/allOf/1/properties/recordCount/type", keyword: "type", params: { type: "integer" }, message: "must be integer" };
              if (vErrors === null) {
                vErrors = [err2];
              } else {
                vErrors.push(err2);
              }
              errors++;
            }
            if (typeof data0 == "number" && isFinite(data0)) {
              if (data0 < 0 || isNaN(data0)) {
                const err3 = { instancePath: instancePath + "/recordCount", schemaPath: "#/allOf/1/properties/recordCount/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" };
                if (vErrors === null) {
                  vErrors = [err3];
                } else {
                  vErrors.push(err3);
                }
                errors++;
              }
            }
          }
          if (data.records !== void 0) {
            let data1 = data.records;
            if (Array.isArray(data1)) {
              const len0 = data1.length;
              for (let i0 = 0; i0 < len0; i0++) {
                if (!validate30(data1[i0], { instancePath: instancePath + "/records/" + i0, parentData: data1, parentDataProperty: i0, rootData, dynamicAnchors })) {
                  vErrors = vErrors === null ? validate30.errors : vErrors.concat(validate30.errors);
                  errors = vErrors.length;
                }
              }
            } else {
              const err4 = { instancePath: instancePath + "/records", schemaPath: "#/allOf/1/properties/records/type", keyword: "type", params: { type: "array" }, message: "must be array" };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
            }
          }
        } else {
          const err5 = { instancePath, schemaPath: "#/allOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err5];
          } else {
            vErrors.push(err5);
          }
          errors++;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          for (const key0 in data) {
            if (key0 !== "recordCount" && key0 !== "records" && key0 !== "domainVersion" && key0 !== "completeness") {
              const err6 = { instancePath, schemaPath: "#/unevaluatedProperties", keyword: "unevaluatedProperties", params: { unevaluatedProperty: key0 }, message: "must NOT have unevaluated properties" };
              if (vErrors === null) {
                vErrors = [err6];
              } else {
                vErrors.push(err6);
              }
              errors++;
            }
          }
        }
        validate28.errors = vErrors;
        return errors === 0;
      }
      validate28.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
      function validate45(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
        let vErrors = null;
        let errors = 0;
        const evaluated0 = validate45.evaluated;
        if (evaluated0.dynamicProps) {
          evaluated0.props = void 0;
        }
        if (evaluated0.dynamicItems) {
          evaluated0.items = void 0;
        }
        if (!validate26(data, { instancePath, parentData, parentDataProperty, rootData, dynamicAnchors })) {
          vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
          errors = vErrors.length;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.value === void 0) {
            const err0 = { instancePath, schemaPath: "#/allOf/1/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
            if (vErrors === null) {
              vErrors = [err0];
            } else {
              vErrors.push(err0);
            }
            errors++;
          }
          if (data.value !== void 0) {
            let data0 = data.value;
            if (!(data0 && typeof data0 == "object" && !Array.isArray(data0))) {
              const err1 = { instancePath: instancePath + "/value", schemaPath: "#/allOf/1/properties/value/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err1];
              } else {
                vErrors.push(err1);
              }
              errors++;
            }
          }
        } else {
          const err2 = { instancePath, schemaPath: "#/allOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          for (const key0 in data) {
            if (key0 !== "value" && key0 !== "domainVersion" && key0 !== "completeness") {
              const err3 = { instancePath, schemaPath: "#/unevaluatedProperties", keyword: "unevaluatedProperties", params: { unevaluatedProperty: key0 }, message: "must NOT have unevaluated properties" };
              if (vErrors === null) {
                vErrors = [err3];
              } else {
                vErrors.push(err3);
              }
              errors++;
            }
          }
        }
        validate45.errors = vErrors;
        return errors === 0;
      }
      validate45.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
      function validate25(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
        let vErrors = null;
        let errors = 0;
        const evaluated0 = validate25.evaluated;
        if (evaluated0.dynamicProps) {
          evaluated0.props = void 0;
        }
        if (evaluated0.dynamicItems) {
          evaluated0.items = void 0;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.portfolio === void 0) {
            const err0 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "portfolio" }, message: "must have required property 'portfolio'" };
            if (vErrors === null) {
              vErrors = [err0];
            } else {
              vErrors.push(err0);
            }
            errors++;
          }
          if (data.currentPositions === void 0) {
            const err1 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "currentPositions" }, message: "must have required property 'currentPositions'" };
            if (vErrors === null) {
              vErrors = [err1];
            } else {
              vErrors.push(err1);
            }
            errors++;
          }
          if (data.transactionHistory === void 0) {
            const err2 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "transactionHistory" }, message: "must have required property 'transactionHistory'" };
            if (vErrors === null) {
              vErrors = [err2];
            } else {
              vErrors.push(err2);
            }
            errors++;
          }
          if (data.incomeHistory === void 0) {
            const err3 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "incomeHistory" }, message: "must have required property 'incomeHistory'" };
            if (vErrors === null) {
              vErrors = [err3];
            } else {
              vErrors.push(err3);
            }
            errors++;
          }
          if (data.fixedIncomeEvents === void 0) {
            const err4 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "fixedIncomeEvents" }, message: "must have required property 'fixedIncomeEvents'" };
            if (vErrors === null) {
              vErrors = [err4];
            } else {
              vErrors.push(err4);
            }
            errors++;
          }
          if (data.goals === void 0) {
            const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "goals" }, message: "must have required property 'goals'" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
          if (data.settings === void 0) {
            const err6 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "settings" }, message: "must have required property 'settings'" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
          if (data.performance === void 0) {
            const err7 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "performance" }, message: "must have required property 'performance'" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if (data.historicalArchive === void 0) {
            const err8 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "historicalArchive" }, message: "must have required property 'historicalArchive'" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
          if (data.custodyHistory === void 0) {
            const err9 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "custodyHistory" }, message: "must have required property 'custodyHistory'" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
          if (data.corporateEvents === void 0) {
            const err10 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "corporateEvents" }, message: "must have required property 'corporateEvents'" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
          if (data.importAudit === void 0) {
            const err11 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "importAudit" }, message: "must have required property 'importAudit'" };
            if (vErrors === null) {
              vErrors = [err11];
            } else {
              vErrors.push(err11);
            }
            errors++;
          }
          if (data.manualFixedIncomeArchive === void 0) {
            const err12 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "manualFixedIncomeArchive" }, message: "must have required property 'manualFixedIncomeArchive'" };
            if (vErrors === null) {
              vErrors = [err12];
            } else {
              vErrors.push(err12);
            }
            errors++;
          }
          if (data.manualOverrides === void 0) {
            const err13 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "manualOverrides" }, message: "must have required property 'manualOverrides'" };
            if (vErrors === null) {
              vErrors = [err13];
            } else {
              vErrors.push(err13);
            }
            errors++;
          }
          if (data.assetLineage === void 0) {
            const err14 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "assetLineage" }, message: "must have required property 'assetLineage'" };
            if (vErrors === null) {
              vErrors = [err14];
            } else {
              vErrors.push(err14);
            }
            errors++;
          }
          if (data.extensions === void 0) {
            const err15 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "extensions" }, message: "must have required property 'extensions'" };
            if (vErrors === null) {
              vErrors = [err15];
            } else {
              vErrors.push(err15);
            }
            errors++;
          }
          for (const key0 in data) {
            if (!func2.call(schema36.properties, key0)) {
              const err16 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err16];
              } else {
                vErrors.push(err16);
              }
              errors++;
            }
          }
          if (data.portfolio !== void 0) {
            let data0 = data.portfolio;
            if (!validate26(data0, { instancePath: instancePath + "/portfolio", parentData: data, parentDataProperty: "portfolio", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
              errors = vErrors.length;
            }
            if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
              if (data0.value === void 0) {
                const err17 = { instancePath: instancePath + "/portfolio", schemaPath: "#/properties/portfolio/allOf/1/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err17];
                } else {
                  vErrors.push(err17);
                }
                errors++;
              }
              if (data0.value !== void 0) {
                let data1 = data0.value;
                if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                  if (data1.wallets === void 0) {
                    const err18 = { instancePath: instancePath + "/portfolio/value", schemaPath: "#/properties/portfolio/allOf/1/properties/value/required", keyword: "required", params: { missingProperty: "wallets" }, message: "must have required property 'wallets'" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                  }
                  if (data1.activeWalletId === void 0) {
                    const err19 = { instancePath: instancePath + "/portfolio/value", schemaPath: "#/properties/portfolio/allOf/1/properties/value/required", keyword: "required", params: { missingProperty: "activeWalletId" }, message: "must have required property 'activeWalletId'" };
                    if (vErrors === null) {
                      vErrors = [err19];
                    } else {
                      vErrors.push(err19);
                    }
                    errors++;
                  }
                  for (const key1 in data1) {
                    if (!(key1 === "wallets" || key1 === "activeWalletId")) {
                      const err20 = { instancePath: instancePath + "/portfolio/value", schemaPath: "#/properties/portfolio/allOf/1/properties/value/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err20];
                      } else {
                        vErrors.push(err20);
                      }
                      errors++;
                    }
                  }
                  if (data1.wallets !== void 0) {
                    let data2 = data1.wallets;
                    if (Array.isArray(data2)) {
                      const len0 = data2.length;
                      for (let i0 = 0; i0 < len0; i0++) {
                        let data3 = data2[i0];
                        if (!(data3 && typeof data3 == "object" && !Array.isArray(data3))) {
                          const err21 = { instancePath: instancePath + "/portfolio/value/wallets/" + i0, schemaPath: "#/properties/portfolio/allOf/1/properties/value/properties/wallets/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                          if (vErrors === null) {
                            vErrors = [err21];
                          } else {
                            vErrors.push(err21);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err22 = { instancePath: instancePath + "/portfolio/value/wallets", schemaPath: "#/properties/portfolio/allOf/1/properties/value/properties/wallets/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                      if (vErrors === null) {
                        vErrors = [err22];
                      } else {
                        vErrors.push(err22);
                      }
                      errors++;
                    }
                  }
                  if (data1.activeWalletId !== void 0) {
                    if (typeof data1.activeWalletId !== "string") {
                      const err23 = { instancePath: instancePath + "/portfolio/value/activeWalletId", schemaPath: "#/properties/portfolio/allOf/1/properties/value/properties/activeWalletId/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                      if (vErrors === null) {
                        vErrors = [err23];
                      } else {
                        vErrors.push(err23);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err24 = { instancePath: instancePath + "/portfolio/value", schemaPath: "#/properties/portfolio/allOf/1/properties/value/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err24];
                  } else {
                    vErrors.push(err24);
                  }
                  errors++;
                }
              }
            } else {
              const err25 = { instancePath: instancePath + "/portfolio", schemaPath: "#/properties/portfolio/allOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err25];
              } else {
                vErrors.push(err25);
              }
              errors++;
            }
            if (data0 && typeof data0 == "object" && !Array.isArray(data0)) {
              for (const key2 in data0) {
                if (key2 !== "value" && key2 !== "domainVersion" && key2 !== "completeness") {
                  const err26 = { instancePath: instancePath + "/portfolio", schemaPath: "#/properties/portfolio/unevaluatedProperties", keyword: "unevaluatedProperties", params: { unevaluatedProperty: key2 }, message: "must NOT have unevaluated properties" };
                  if (vErrors === null) {
                    vErrors = [err26];
                  } else {
                    vErrors.push(err26);
                  }
                  errors++;
                }
              }
            }
          }
          if (data.currentPositions !== void 0) {
            if (!validate28(data.currentPositions, { instancePath: instancePath + "/currentPositions", parentData: data, parentDataProperty: "currentPositions", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate28.errors : vErrors.concat(validate28.errors);
              errors = vErrors.length;
            }
          }
          if (data.transactionHistory !== void 0) {
            if (!validate28(data.transactionHistory, { instancePath: instancePath + "/transactionHistory", parentData: data, parentDataProperty: "transactionHistory", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate28.errors : vErrors.concat(validate28.errors);
              errors = vErrors.length;
            }
          }
          if (data.incomeHistory !== void 0) {
            if (!validate28(data.incomeHistory, { instancePath: instancePath + "/incomeHistory", parentData: data, parentDataProperty: "incomeHistory", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate28.errors : vErrors.concat(validate28.errors);
              errors = vErrors.length;
            }
          }
          if (data.fixedIncomeEvents !== void 0) {
            if (!validate28(data.fixedIncomeEvents, { instancePath: instancePath + "/fixedIncomeEvents", parentData: data, parentDataProperty: "fixedIncomeEvents", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate28.errors : vErrors.concat(validate28.errors);
              errors = vErrors.length;
            }
          }
          if (data.goals !== void 0) {
            if (!validate45(data.goals, { instancePath: instancePath + "/goals", parentData: data, parentDataProperty: "goals", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate45.errors : vErrors.concat(validate45.errors);
              errors = vErrors.length;
            }
          }
          if (data.settings !== void 0) {
            let data10 = data.settings;
            if (!validate26(data10, { instancePath: instancePath + "/settings", parentData: data, parentDataProperty: "settings", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
              errors = vErrors.length;
            }
            if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
              if (data10.value === void 0) {
                const err27 = { instancePath: instancePath + "/settings", schemaPath: "#/properties/settings/allOf/1/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err27];
                } else {
                  vErrors.push(err27);
                }
                errors++;
              }
              if (data10.value !== void 0) {
                let data11 = data10.value;
                if (data11 && typeof data11 == "object" && !Array.isArray(data11)) {
                  if (data11.persistedState === void 0) {
                    const err28 = { instancePath: instancePath + "/settings/value", schemaPath: "#/properties/settings/allOf/1/properties/value/required", keyword: "required", params: { missingProperty: "persistedState" }, message: "must have required property 'persistedState'" };
                    if (vErrors === null) {
                      vErrors = [err28];
                    } else {
                      vErrors.push(err28);
                    }
                    errors++;
                  }
                  if (data11.config === void 0) {
                    const err29 = { instancePath: instancePath + "/settings/value", schemaPath: "#/properties/settings/allOf/1/properties/value/required", keyword: "required", params: { missingProperty: "config" }, message: "must have required property 'config'" };
                    if (vErrors === null) {
                      vErrors = [err29];
                    } else {
                      vErrors.push(err29);
                    }
                    errors++;
                  }
                  for (const key3 in data11) {
                    if (!(key3 === "persistedState" || key3 === "config")) {
                      const err30 = { instancePath: instancePath + "/settings/value", schemaPath: "#/properties/settings/allOf/1/properties/value/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" };
                      if (vErrors === null) {
                        vErrors = [err30];
                      } else {
                        vErrors.push(err30);
                      }
                      errors++;
                    }
                  }
                  if (data11.persistedState !== void 0) {
                    let data12 = data11.persistedState;
                    if (!(data12 && typeof data12 == "object" && !Array.isArray(data12))) {
                      const err31 = { instancePath: instancePath + "/settings/value/persistedState", schemaPath: "#/properties/settings/allOf/1/properties/value/properties/persistedState/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err31];
                      } else {
                        vErrors.push(err31);
                      }
                      errors++;
                    }
                  }
                  if (data11.config !== void 0) {
                    let data13 = data11.config;
                    if (!(data13 && typeof data13 == "object" && !Array.isArray(data13))) {
                      const err32 = { instancePath: instancePath + "/settings/value/config", schemaPath: "#/properties/settings/allOf/1/properties/value/properties/config/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err32];
                      } else {
                        vErrors.push(err32);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err33 = { instancePath: instancePath + "/settings/value", schemaPath: "#/properties/settings/allOf/1/properties/value/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err33];
                  } else {
                    vErrors.push(err33);
                  }
                  errors++;
                }
              }
            } else {
              const err34 = { instancePath: instancePath + "/settings", schemaPath: "#/properties/settings/allOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err34];
              } else {
                vErrors.push(err34);
              }
              errors++;
            }
            if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
              for (const key4 in data10) {
                if (key4 !== "value" && key4 !== "domainVersion" && key4 !== "completeness") {
                  const err35 = { instancePath: instancePath + "/settings", schemaPath: "#/properties/settings/unevaluatedProperties", keyword: "unevaluatedProperties", params: { unevaluatedProperty: key4 }, message: "must NOT have unevaluated properties" };
                  if (vErrors === null) {
                    vErrors = [err35];
                  } else {
                    vErrors.push(err35);
                  }
                  errors++;
                }
              }
            }
          }
          if (data.performance !== void 0) {
            let data14 = data.performance;
            if (!validate26(data14, { instancePath: instancePath + "/performance", parentData: data, parentDataProperty: "performance", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
              errors = vErrors.length;
            }
            if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
              if (data14.value === void 0) {
                const err36 = { instancePath: instancePath + "/performance", schemaPath: "#/properties/performance/allOf/1/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err36];
                } else {
                  vErrors.push(err36);
                }
                errors++;
              }
              if (data14.value !== void 0) {
                let data15 = data14.value;
                if (data15 && typeof data15 == "object" && !Array.isArray(data15)) {
                  if (data15.schemaVersion === void 0) {
                    const err37 = { instancePath: instancePath + "/performance/value", schemaPath: "#/properties/performance/allOf/1/properties/value/required", keyword: "required", params: { missingProperty: "schemaVersion" }, message: "must have required property 'schemaVersion'" };
                    if (vErrors === null) {
                      vErrors = [err37];
                    } else {
                      vErrors.push(err37);
                    }
                    errors++;
                  }
                  if (data15.valuationSnapshots === void 0) {
                    const err38 = { instancePath: instancePath + "/performance/value", schemaPath: "#/properties/performance/allOf/1/properties/value/required", keyword: "required", params: { missingProperty: "valuationSnapshots" }, message: "must have required property 'valuationSnapshots'" };
                    if (vErrors === null) {
                      vErrors = [err38];
                    } else {
                      vErrors.push(err38);
                    }
                    errors++;
                  }
                  if (data15.externalCashFlows === void 0) {
                    const err39 = { instancePath: instancePath + "/performance/value", schemaPath: "#/properties/performance/allOf/1/properties/value/required", keyword: "required", params: { missingProperty: "externalCashFlows" }, message: "must have required property 'externalCashFlows'" };
                    if (vErrors === null) {
                      vErrors = [err39];
                    } else {
                      vErrors.push(err39);
                    }
                    errors++;
                  }
                  if (data15.schemaVersion !== void 0) {
                    if (1 !== data15.schemaVersion) {
                      const err40 = { instancePath: instancePath + "/performance/value/schemaVersion", schemaPath: "#/properties/performance/allOf/1/properties/value/properties/schemaVersion/const", keyword: "const", params: { allowedValue: 1 }, message: "must be equal to constant" };
                      if (vErrors === null) {
                        vErrors = [err40];
                      } else {
                        vErrors.push(err40);
                      }
                      errors++;
                    }
                  }
                  if (data15.valuationSnapshots !== void 0) {
                    let data17 = data15.valuationSnapshots;
                    if (data17 && typeof data17 == "object" && !Array.isArray(data17)) {
                      if (data17.snapshots === void 0) {
                        const err41 = { instancePath: instancePath + "/performance/value/valuationSnapshots", schemaPath: "#/properties/performance/allOf/1/properties/value/properties/valuationSnapshots/required", keyword: "required", params: { missingProperty: "snapshots" }, message: "must have required property 'snapshots'" };
                        if (vErrors === null) {
                          vErrors = [err41];
                        } else {
                          vErrors.push(err41);
                        }
                        errors++;
                      }
                      if (data17.snapshots !== void 0) {
                        let data18 = data17.snapshots;
                        if (Array.isArray(data18)) {
                          const len1 = data18.length;
                          for (let i1 = 0; i1 < len1; i1++) {
                            let data19 = data18[i1];
                            if (!(data19 && typeof data19 == "object" && !Array.isArray(data19))) {
                              const err42 = { instancePath: instancePath + "/performance/value/valuationSnapshots/snapshots/" + i1, schemaPath: "#/properties/performance/allOf/1/properties/value/properties/valuationSnapshots/properties/snapshots/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err42];
                              } else {
                                vErrors.push(err42);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err43 = { instancePath: instancePath + "/performance/value/valuationSnapshots/snapshots", schemaPath: "#/properties/performance/allOf/1/properties/value/properties/valuationSnapshots/properties/snapshots/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                          if (vErrors === null) {
                            vErrors = [err43];
                          } else {
                            vErrors.push(err43);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err44 = { instancePath: instancePath + "/performance/value/valuationSnapshots", schemaPath: "#/properties/performance/allOf/1/properties/value/properties/valuationSnapshots/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err44];
                      } else {
                        vErrors.push(err44);
                      }
                      errors++;
                    }
                  }
                  if (data15.externalCashFlows !== void 0) {
                    let data20 = data15.externalCashFlows;
                    if (data20 && typeof data20 == "object" && !Array.isArray(data20)) {
                      if (data20.flows === void 0) {
                        const err45 = { instancePath: instancePath + "/performance/value/externalCashFlows", schemaPath: "#/properties/performance/allOf/1/properties/value/properties/externalCashFlows/required", keyword: "required", params: { missingProperty: "flows" }, message: "must have required property 'flows'" };
                        if (vErrors === null) {
                          vErrors = [err45];
                        } else {
                          vErrors.push(err45);
                        }
                        errors++;
                      }
                      if (data20.flows !== void 0) {
                        let data21 = data20.flows;
                        if (Array.isArray(data21)) {
                          const len2 = data21.length;
                          for (let i2 = 0; i2 < len2; i2++) {
                            let data22 = data21[i2];
                            if (!(data22 && typeof data22 == "object" && !Array.isArray(data22))) {
                              const err46 = { instancePath: instancePath + "/performance/value/externalCashFlows/flows/" + i2, schemaPath: "#/properties/performance/allOf/1/properties/value/properties/externalCashFlows/properties/flows/items/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                              if (vErrors === null) {
                                vErrors = [err46];
                              } else {
                                vErrors.push(err46);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err47 = { instancePath: instancePath + "/performance/value/externalCashFlows/flows", schemaPath: "#/properties/performance/allOf/1/properties/value/properties/externalCashFlows/properties/flows/type", keyword: "type", params: { type: "array" }, message: "must be array" };
                          if (vErrors === null) {
                            vErrors = [err47];
                          } else {
                            vErrors.push(err47);
                          }
                          errors++;
                        }
                      }
                    } else {
                      const err48 = { instancePath: instancePath + "/performance/value/externalCashFlows", schemaPath: "#/properties/performance/allOf/1/properties/value/properties/externalCashFlows/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err48];
                      } else {
                        vErrors.push(err48);
                      }
                      errors++;
                    }
                  }
                } else {
                  const err49 = { instancePath: instancePath + "/performance/value", schemaPath: "#/properties/performance/allOf/1/properties/value/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err49];
                  } else {
                    vErrors.push(err49);
                  }
                  errors++;
                }
              }
            } else {
              const err50 = { instancePath: instancePath + "/performance", schemaPath: "#/properties/performance/allOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err50];
              } else {
                vErrors.push(err50);
              }
              errors++;
            }
            if (data14 && typeof data14 == "object" && !Array.isArray(data14)) {
              for (const key5 in data14) {
                if (key5 !== "value" && key5 !== "domainVersion" && key5 !== "completeness") {
                  const err51 = { instancePath: instancePath + "/performance", schemaPath: "#/properties/performance/unevaluatedProperties", keyword: "unevaluatedProperties", params: { unevaluatedProperty: key5 }, message: "must NOT have unevaluated properties" };
                  if (vErrors === null) {
                    vErrors = [err51];
                  } else {
                    vErrors.push(err51);
                  }
                  errors++;
                }
              }
            }
          }
          if (data.historicalArchive !== void 0) {
            if (!validate28(data.historicalArchive, { instancePath: instancePath + "/historicalArchive", parentData: data, parentDataProperty: "historicalArchive", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate28.errors : vErrors.concat(validate28.errors);
              errors = vErrors.length;
            }
          }
          if (data.custodyHistory !== void 0) {
            if (!validate28(data.custodyHistory, { instancePath: instancePath + "/custodyHistory", parentData: data, parentDataProperty: "custodyHistory", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate28.errors : vErrors.concat(validate28.errors);
              errors = vErrors.length;
            }
          }
          if (data.corporateEvents !== void 0) {
            if (!validate28(data.corporateEvents, { instancePath: instancePath + "/corporateEvents", parentData: data, parentDataProperty: "corporateEvents", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate28.errors : vErrors.concat(validate28.errors);
              errors = vErrors.length;
            }
          }
          if (data.importAudit !== void 0) {
            if (!validate28(data.importAudit, { instancePath: instancePath + "/importAudit", parentData: data, parentDataProperty: "importAudit", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate28.errors : vErrors.concat(validate28.errors);
              errors = vErrors.length;
            }
          }
          if (data.manualFixedIncomeArchive !== void 0) {
            if (!validate28(data.manualFixedIncomeArchive, { instancePath: instancePath + "/manualFixedIncomeArchive", parentData: data, parentDataProperty: "manualFixedIncomeArchive", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate28.errors : vErrors.concat(validate28.errors);
              errors = vErrors.length;
            }
          }
          if (data.manualOverrides !== void 0) {
            if (!validate28(data.manualOverrides, { instancePath: instancePath + "/manualOverrides", parentData: data, parentDataProperty: "manualOverrides", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate28.errors : vErrors.concat(validate28.errors);
              errors = vErrors.length;
            }
          }
          if (data.assetLineage !== void 0) {
            if (!validate28(data.assetLineage, { instancePath: instancePath + "/assetLineage", parentData: data, parentDataProperty: "assetLineage", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate28.errors : vErrors.concat(validate28.errors);
              errors = vErrors.length;
            }
          }
          if (data.extensions !== void 0) {
            let data30 = data.extensions;
            if (!validate26(data30, { instancePath: instancePath + "/extensions", parentData: data, parentDataProperty: "extensions", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate26.errors : vErrors.concat(validate26.errors);
              errors = vErrors.length;
            }
            if (data30 && typeof data30 == "object" && !Array.isArray(data30)) {
              if (data30.value === void 0) {
                const err52 = { instancePath: instancePath + "/extensions", schemaPath: "#/properties/extensions/allOf/1/required", keyword: "required", params: { missingProperty: "value" }, message: "must have required property 'value'" };
                if (vErrors === null) {
                  vErrors = [err52];
                } else {
                  vErrors.push(err52);
                }
                errors++;
              }
              if (data30.value !== void 0) {
                let data31 = data30.value;
                if (!(data31 && typeof data31 == "object" && !Array.isArray(data31))) {
                  const err53 = { instancePath: instancePath + "/extensions/value", schemaPath: "#/properties/extensions/allOf/1/properties/value/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                  if (vErrors === null) {
                    vErrors = [err53];
                  } else {
                    vErrors.push(err53);
                  }
                  errors++;
                }
              }
            } else {
              const err54 = { instancePath: instancePath + "/extensions", schemaPath: "#/properties/extensions/allOf/1/type", keyword: "type", params: { type: "object" }, message: "must be object" };
              if (vErrors === null) {
                vErrors = [err54];
              } else {
                vErrors.push(err54);
              }
              errors++;
            }
            if (data30 && typeof data30 == "object" && !Array.isArray(data30)) {
              for (const key6 in data30) {
                if (key6 !== "value" && key6 !== "domainVersion" && key6 !== "completeness") {
                  const err55 = { instancePath: instancePath + "/extensions", schemaPath: "#/properties/extensions/unevaluatedProperties", keyword: "unevaluatedProperties", params: { unevaluatedProperty: key6 }, message: "must NOT have unevaluated properties" };
                  if (vErrors === null) {
                    vErrors = [err55];
                  } else {
                    vErrors.push(err55);
                  }
                  errors++;
                }
              }
            }
          }
        } else {
          const err56 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err56];
          } else {
            vErrors.push(err56);
          }
          errors++;
        }
        validate25.errors = vErrors;
        return errors === 0;
      }
      validate25.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
      function validate20(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
        let vErrors = null;
        let errors = 0;
        const evaluated0 = validate20.evaluated;
        if (evaluated0.dynamicProps) {
          evaluated0.props = void 0;
        }
        if (evaluated0.dynamicItems) {
          evaluated0.items = void 0;
        }
        const _errs2 = errors;
        let valid1 = true;
        const _errs3 = errors;
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.candidateVersion === void 0 && "candidateVersion") {
            const err0 = {};
            if (vErrors === null) {
              vErrors = [err0];
            } else {
              vErrors.push(err0);
            }
            errors++;
          } else {
            if (data.candidateVersion !== void 0) {
              if ("1.1.0" !== data.candidateVersion) {
                const err1 = {};
                if (vErrors === null) {
                  vErrors = [err1];
                } else {
                  vErrors.push(err1);
                }
                errors++;
              }
            }
          }
        }
        var _valid0 = _errs3 === errors;
        errors = _errs2;
        if (vErrors !== null) {
          if (_errs2) {
            vErrors.length = _errs2;
          } else {
            vErrors = null;
          }
        }
        if (_valid0) {
          const _errs5 = errors;
          if (data && typeof data == "object" && !Array.isArray(data)) {
            if (data.content !== void 0) {
              let data1 = data.content;
              if (data1 && typeof data1 == "object" && !Array.isArray(data1)) {
                if (data1.transactionHistory !== void 0) {
                  let data2 = data1.transactionHistory;
                  if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                    if (data2.records !== void 0) {
                      let data3 = data2.records;
                      if (Array.isArray(data3)) {
                        const len0 = data3.length;
                        for (let i0 = 0; i0 < len0; i0++) {
                          let data4 = data3[i0];
                          if (data4 && typeof data4 == "object" && !Array.isArray(data4)) {
                            if (data4.institutionContext === void 0) {
                              const err2 = { instancePath: instancePath + "/content/transactionHistory/records/" + i0, schemaPath: "#/allOf/0/then/properties/content/properties/transactionHistory/properties/records/items/required", keyword: "required", params: { missingProperty: "institutionContext" }, message: "must have required property 'institutionContext'" };
                              if (vErrors === null) {
                                vErrors = [err2];
                              } else {
                                vErrors.push(err2);
                              }
                              errors++;
                            }
                            if (data4.institutionContext !== void 0) {
                              let data5 = data4.institutionContext;
                              if (data5 && typeof data5 == "object" && !Array.isArray(data5)) {
                                if (data5.stableInstitutionIdentity === void 0) {
                                  const err3 = { instancePath: instancePath + "/content/transactionHistory/records/" + i0 + "/institutionContext", schemaPath: "#/allOf/0/then/properties/content/properties/transactionHistory/properties/records/items/properties/institutionContext/required", keyword: "required", params: { missingProperty: "stableInstitutionIdentity" }, message: "must have required property 'stableInstitutionIdentity'" };
                                  if (vErrors === null) {
                                    vErrors = [err3];
                                  } else {
                                    vErrors.push(err3);
                                  }
                                  errors++;
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
          var _valid0 = _errs5 === errors;
          valid1 = _valid0;
          if (valid1) {
            var props0 = {};
            props0.content = true;
            props0.candidateVersion = true;
          }
        }
        if (!valid1) {
          const err4 = { instancePath, schemaPath: "#/allOf/0/if", keyword: "if", params: { failingKeyword: "then" }, message: 'must match "then" schema' };
          if (vErrors === null) {
            vErrors = [err4];
          } else {
            vErrors.push(err4);
          }
          errors++;
        }
        if (data && typeof data == "object" && !Array.isArray(data)) {
          if (data.candidateFormat === void 0) {
            const err5 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "candidateFormat" }, message: "must have required property 'candidateFormat'" };
            if (vErrors === null) {
              vErrors = [err5];
            } else {
              vErrors.push(err5);
            }
            errors++;
          }
          if (data.candidateVersion === void 0) {
            const err6 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "candidateVersion" }, message: "must have required property 'candidateVersion'" };
            if (vErrors === null) {
              vErrors = [err6];
            } else {
              vErrors.push(err6);
            }
            errors++;
          }
          if (data.datasetStatus === void 0) {
            const err7 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "datasetStatus" }, message: "must have required property 'datasetStatus'" };
            if (vErrors === null) {
              vErrors = [err7];
            } else {
              vErrors.push(err7);
            }
            errors++;
          }
          if (data.source === void 0) {
            const err8 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "source" }, message: "must have required property 'source'" };
            if (vErrors === null) {
              vErrors = [err8];
            } else {
              vErrors.push(err8);
            }
            errors++;
          }
          if (data.integrity === void 0) {
            const err9 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "integrity" }, message: "must have required property 'integrity'" };
            if (vErrors === null) {
              vErrors = [err9];
            } else {
              vErrors.push(err9);
            }
            errors++;
          }
          if (data.content === void 0) {
            const err10 = { instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: "content" }, message: "must have required property 'content'" };
            if (vErrors === null) {
              vErrors = [err10];
            } else {
              vErrors.push(err10);
            }
            errors++;
          }
          for (const key0 in data) {
            if (!(key0 === "candidateFormat" || key0 === "candidateVersion" || key0 === "datasetStatus" || key0 === "source" || key0 === "integrity" || key0 === "content")) {
              const err11 = { instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" };
              if (vErrors === null) {
                vErrors = [err11];
              } else {
                vErrors.push(err11);
              }
              errors++;
            }
          }
          if (data.candidateFormat !== void 0) {
            if ("carteira-investimentos-reconstruction-candidate" !== data.candidateFormat) {
              const err12 = { instancePath: instancePath + "/candidateFormat", schemaPath: "#/properties/candidateFormat/const", keyword: "const", params: { allowedValue: "carteira-investimentos-reconstruction-candidate" }, message: "must be equal to constant" };
              if (vErrors === null) {
                vErrors = [err12];
              } else {
                vErrors.push(err12);
              }
              errors++;
            }
          }
          if (data.candidateVersion !== void 0) {
            let data7 = data.candidateVersion;
            if (!(data7 === "1.0.0" || data7 === "1.1.0")) {
              const err13 = { instancePath: instancePath + "/candidateVersion", schemaPath: "#/properties/candidateVersion/enum", keyword: "enum", params: { allowedValues: schema31.properties.candidateVersion.enum }, message: "must be equal to one of the allowed values" };
              if (vErrors === null) {
                vErrors = [err13];
              } else {
                vErrors.push(err13);
              }
              errors++;
            }
          }
          if (data.datasetStatus !== void 0) {
            let data8 = data.datasetStatus;
            if (!(data8 === "CANDIDATE" || data8 === "SYNTHETIC_FIXTURE")) {
              const err14 = { instancePath: instancePath + "/datasetStatus", schemaPath: "#/properties/datasetStatus/enum", keyword: "enum", params: { allowedValues: schema31.properties.datasetStatus.enum }, message: "must be equal to one of the allowed values" };
              if (vErrors === null) {
                vErrors = [err14];
              } else {
                vErrors.push(err14);
              }
              errors++;
            }
          }
          if (data.source !== void 0) {
            if (!validate21(data.source, { instancePath: instancePath + "/source", parentData: data, parentDataProperty: "source", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate21.errors : vErrors.concat(validate21.errors);
              errors = vErrors.length;
            }
          }
          if (data.integrity !== void 0) {
            if (!validate23(data.integrity, { instancePath: instancePath + "/integrity", parentData: data, parentDataProperty: "integrity", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate23.errors : vErrors.concat(validate23.errors);
              errors = vErrors.length;
            }
          }
          if (data.content !== void 0) {
            if (!validate25(data.content, { instancePath: instancePath + "/content", parentData: data, parentDataProperty: "content", rootData, dynamicAnchors })) {
              vErrors = vErrors === null ? validate25.errors : vErrors.concat(validate25.errors);
              errors = vErrors.length;
            }
          }
        } else {
          const err15 = { instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" };
          if (vErrors === null) {
            vErrors = [err15];
          } else {
            vErrors.push(err15);
          }
          errors++;
        }
        validate20.errors = vErrors;
        return errors === 0;
      }
      validate20.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
      const metadata = { "schemaId": "https://carteira-investimentos.local/schemas/sm189-reconstruction-candidate-v1.schema.json", "schemaSha256": "8f93be472d26e0ec7ac2871d69a63ab0c6664710116884238ae089fa1338238e", "ajvVersion": "8.20.0", "formatsVersion": "3.0.1" };
      if (module.exports) {
        module.exports = { validate: validate20, metadata };
      } else if (typeof globalThis !== "undefined") {
        globalThis.ReconstructionCandidateSchema = { validate: validate20, metadata };
      }
    })(reconstructionCandidateSchema$1);
    return reconstructionCandidateSchema$1.exports;
  }
  var reconstructionCandidateSchemaExports = requireReconstructionCandidateSchema();
  const reconstructionCandidateSchema = /* @__PURE__ */ getDefaultExportFromCjs(reconstructionCandidateSchemaExports);
  return reconstructionCandidateSchema;
})();
