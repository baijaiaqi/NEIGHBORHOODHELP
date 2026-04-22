const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async (event, context) => {
  try {
    if (event.type === 'text') {
      const res = await cloud.openapi.security.msgSecCheck({
        content: event.content
      })
      return res; 
    }
    
    if (event.type === 'image') {
      const fileRes = await cloud.downloadFile({
        fileID: event.fileID
      })
      const res = await cloud.openapi.security.imgSecCheck({
        media: {
          contentType: 'image/png',
          value: fileRes.fileContent
        }
      })
      return res;
    }
  } catch (err) {
    // 🌟 核心修复：微信直接 return err 时前端可能会收到空对象
    // 我们强制把它包装成带有违规标号 (87014) 的标准 JSON 返回给前端
    return {
      errCode: err.errCode || 87014,
      errMsg: err.errMsg || '内容涉嫌违规'
    }
  }
}