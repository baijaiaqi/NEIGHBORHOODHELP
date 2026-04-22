const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { openid } = event;
  try {
    // 把属于这个人的所有未读消息，强制改成已读
    return await db.collection('messages').where({
      targetUserId: openid,
      isRead: false
    }).update({
      data: { isRead: true }
    })
  } catch(e) { console.error(e) }
}