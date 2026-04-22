// 云函数入口文件
const cloud = require('wx-server-sdk')

// 初始化云开发环境
cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV // 自动使用你当前的云环境
})

// 云函数入口函数
exports.main = async (event, context) => {
  // 获取微信上下文（这里面就藏着用户的 OpenID）
  const wxContext = cloud.getWXContext()

  return {
    openid: wxContext.OPENID,
    appid: wxContext.APPID
  }
}