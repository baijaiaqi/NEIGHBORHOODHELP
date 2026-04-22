const db = wx.cloud.database();

Page({
  data: {
    userInfo: {
      nickName: '',
      avatarUrl: ''
    },
    unreadCount: 0,
    isAuth: false,
    
    // 信用算法返回的数据
    creditScore: 5.0, // 默认满分
    evalCount: 0,     // 收到的评价总数
    topTags: []       // 出现频率最高的两个标签
  },

  onShow() {
    const user = wx.getStorageSync('myUserInfo') || {};
    const openid = wx.getStorageSync('myOpenid');
    
    this.setData({ 
      userInfo: user,
      isAuth: !!openid 
    });
    
    if (openid) {
      this.checkUnread();
      this.calculateCredit(openid); 
    }
  },

  // 核心：双向信用星级聚合算法
  calculateCredit(myOpenid) {
    db.collection('evaluations').where({
      targetOpenid: myOpenid
    }).get({
      success: res => {
        const evals = res.data;
        if (evals.length === 0) return; // 没有评价就用默认满分

        let totalStar = 0;
        let tagMap = {};

        // 1. 遍历所有评价，累加星级并统计标签词频
        evals.forEach(item => {
          totalStar += item.star || 5;
          if (item.tags && item.tags.length > 0) {
            item.tags.forEach(tag => {
              tagMap[tag] = (tagMap[tag] || 0) + 1;
            });
          }
        });

        // 2. 计算平均分 (保留一位小数)
        const avgScore = (totalStar / evals.length).toFixed(1);

        // 3. 找出词频最高的前 2 个标签作为“高光人设”
        const sortedTags = Object.keys(tagMap).sort((a, b) => tagMap[b] - tagMap[a]);
        const top2Tags = sortedTags.slice(0, 2);

        this.setData({
          creditScore: avgScore,
          evalCount: evals.length,
          topTags: top2Tags
        });
      }
    });
  },

  // 🌟 核心修复：更强壮的静默授权逻辑
  async doAuth() {
    if (this.data.isAuth) {
      wx.showToast({ title: '您已完成实名认证', icon: 'success' });
      return;
    }
    wx.showLoading({ title: '安全认证中...' });
    
    try {
      // 调用云端实际存在的获取 openid 函数
      const res = await wx.cloud.callFunction({ 
        name: 'getOpenId' 
      });

      // 兼容各种云函数模板的返回格式
      const finalOpenid = res.result?.openid || res.result?.userInfo?.openId || res.result?.openId;

      if (finalOpenid) {
        wx.setStorageSync('myOpenid', finalOpenid);
        this.setData({ isAuth: true });
        this.checkUnread();
        this.calculateCredit(finalOpenid); // 认证完顺便算一下信用分
        wx.hideLoading();
        wx.showToast({ title: '微信认证成功！', icon: 'success' });
      } else {
        throw new Error('云函数调用成功，但未返回 OpenID，请检查云函数 getOpenId 的返回值');
      }
    } catch(e) {
      wx.hideLoading();
      wx.showToast({ title: '认证失败，请查看控制台', icon: 'none' });
      // 真实报错照妖镜，如果体验版还报错，vConsole 里的这个红色日志就是绝对线索
      console.error('【认证失败真实死因】:', e);
    }
  },

  async onChooseAvatar(e) {
    const { avatarUrl } = e.detail; 
    wx.showLoading({ title: '同步头像中...' });

    try {
      const suffix = avatarUrl.match(/\.[^.]+?$/)[0]; 
      const cloudPath = `avatars/${Date.now()}_${Math.floor(Math.random() * 1000)}${suffix}`;
      const uploadRes = await wx.cloud.uploadFile({ cloudPath, filePath: avatarUrl });

      const fileID = uploadRes.fileID;
      let newUserInfo = this.data.userInfo;
      newUserInfo.avatarUrl = fileID;
      
      this.setData({ userInfo: newUserInfo });
      wx.setStorageSync('myUserInfo', newUserInfo);
      
      wx.hideLoading();
      wx.showToast({ title: '头像已同步', icon: 'success' });
    } catch (err) {
      wx.hideLoading();
      wx.showToast({ title: '同步失败', icon: 'none' });
    }
  },

  onNicknameBlur(e) {
    const nickName = e.detail.value;
    let newUserInfo = this.data.userInfo;
    newUserInfo.nickName = nickName;
    this.setData({ userInfo: newUserInfo });
    wx.setStorageSync('myUserInfo', newUserInfo);
    wx.showToast({ title: '昵称已更新', icon: 'success' });
  },

  checkUnread() {
    const myOpenid = wx.getStorageSync('myOpenid');
    if (!myOpenid) return;
    db.collection('comments').where({ targetUserId: myOpenid, isRead: false }).count({
      success: res => this.setData({ unreadCount: res.total })
    });
  },

  goToNotify() { wx.navigateTo({ url: '/pages/message/message' }); },
  myPosts() { wx.navigateTo({ url: '/pages/myList/myList' }); },
  aboutUs() { 
    wx.showModal({ title: '关于', content: '邻里帮 v1.2.0 - 打造温暖的社区互助生态', showCancel: false });
  }

  
});