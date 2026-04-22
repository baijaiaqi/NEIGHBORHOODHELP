const db = wx.cloud.database();

Page({
  data: {
    messageList: [],
    isLoading: true
  },

  onShow() {
    this.getMessages();
  },

  // 🌟 核心视觉优化：当你退出这个页面，或者点击帖子去看详情时，系统会在后台悄悄把红点擦除
  onHide() {
    this.clearUnreadBadges();
  },

  onUnload() {
    this.clearUnreadBadges();
  },

  // 获取发给我的所有消息
  getMessages() {
    const myOpenid = wx.getStorageSync('myOpenid');
    if (!myOpenid) {
      this.setData({ isLoading: false });
      return;
    }

    // 查 targetUserId 是我的留言
    db.collection('comments').where({
      targetUserId: myOpenid
    }).orderBy('createTime', 'desc').get({
      success: res => {
        const now = new Date().getTime();
        let formattedList = res.data.map(item => {
          if (item.createTime) {
            const timeMs = new Date(item.createTime).getTime();
            const diffMins = Math.floor((now - timeMs) / 60000);
            const diffHours = Math.floor(diffMins / 60);
            const diffDays = Math.floor(diffHours / 24);
            
            if (diffMins < 5) item.timeText = '刚刚';
            else if (diffHours < 1) item.timeText = `${diffMins}分钟前`;
            else if (diffDays < 1) item.timeText = `${diffHours}小时前`;
            else item.timeText = `${diffDays}天前`;
          }
          return item;
        });

        this.setData({ 
          messageList: formattedList,
          isLoading: false
        });
      },
      fail: err => {
        console.error('获取消息失败', err);
        this.setData({ isLoading: false });
      }
    });
  },

  // 🌟 核心红点消除器：修复了纯前端无法批量更新的限制，采用循环单点擦除法
  async clearUnreadBadges() {
    const myOpenid = wx.getStorageSync('myOpenid');
    if (!myOpenid) return;

    try {
      // 1. 先查出到底有哪几条是发给我、且未读的
      const res = await db.collection('comments').where({
        targetUserId: myOpenid,
        isRead: false
      }).get();

      // 2. 必须用 for 循环挨个击破！
      for (let msg of res.data) {
        await db.collection('comments').doc(msg._id).update({
          data: { isRead: true }
        });
      }
      
      console.log('所有未读消息已成功标记为已读！');
    } catch (err) {
      console.error('清除红点异常:', err);
    }
  },

  // 🌟 点击卡片，跳转到具体帖子
  goToDetail(e) {
    const postId = e.currentTarget.dataset.postid;
    if (postId) {
      wx.navigateTo({ url: `/pages/detail/detail?id=${postId}` });
    }
  },

  // 🌟 如果有人发了图片，支持点击放大查看
  previewImg(e) {
    const url = e.currentTarget.dataset.src;
    wx.previewImage({ urls: [url] });
  }
});