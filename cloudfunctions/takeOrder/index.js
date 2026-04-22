// 云函数：处理接单逻辑
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const { postId, category } = event // 接收前端传来的帖子ID和类别

  // 动态决定去哪个集合修改数据
  const collectionName = category === 'service' ? 'services' : 'items'

  try {
    // 突破前端权限，强行将帖子的状态更新为 2（进行中），并记录接单人的身份证号
    return await db.collection(collectionName).doc(postId).update({
      data: {
        status: 2, 
        takerId: wxContext.OPENID, // 记录是谁接了单
        updateTime: db.serverDate()
      }
    })
  } catch (e) {
    console.error(e)
    return { error: e }
  }
}