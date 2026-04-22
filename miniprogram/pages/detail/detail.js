const db = wx.cloud.database();
const _ = db.command;

Page({
  data: {
    id: '',
    category: 'service', // service 或 item
    detail: {},
    comments: [],
    commentContent: '',
    myOpenid: '',
    
    // 🌟 评价弹窗相关数据
    showEvalModal: false,
    evalStar: 5,
    evalText: '',
    evalTags: [
      { name: '热情友善', selected: false },
      { name: '响应迅速', selected: false },
      { name: '技能靠谱', selected: false },
      { name: '物品很棒', selected: false },
      { name: '准时到达', selected: false },
      { name: '强烈推荐', selected: false }
    ],

    // 🌟 单人结算临时数据
    currentEvalTakerId: '',
    currentEvalTakerName: '',

    // 🌟 留言配图功能数据
    commentImgPath: '',
    
    // 🌟 判断当前用户是否已经接过这个单子
    hasTaken: false 
  },

  onLoad(options) {
    const myOpenid = wx.getStorageSync('myOpenid');
    this.setData({ 
      id: options.id,
      category: options.category || 'service',
      myOpenid: myOpenid
    });
    this.getDetail();
    this.getComments();
  },

  // 获取帖子详情
  getDetail() {
    wx.showLoading({ title: '加载中...' });
    const collectionName = this.data.category === 'service' ? 'services' : 'items';
    
    db.collection(collectionName).doc(this.data.id).get({
      success: res => {
        let data = res.data;
        if (data.createTime) {
          const date = new Date(data.createTime);
          data.createTimeFormatted = `${date.getMonth()+1}月${date.getDate()}日 ${date.getHours()}:${date.getMinutes().toString().padStart(2, '0')}`;
        }
        
        // 核心判断：当前用户是否已经在接单人(takers)数组里了
        const hasTaken = data.takers && data.takers.includes(this.data.myOpenid);

        this.setData({ detail: data, hasTaken: hasTaken });
        wx.hideLoading();
      },
      fail: err => {
        wx.hideLoading();
        wx.showToast({ title: '帖子不见啦', icon: 'none' });
      }
    });
  },

  // 获取留言互动
  getComments() {
    db.collection('comments').where({
      postId: this.data.id
    }).orderBy('createTime', 'desc').get({
      success: res => {
        let list = res.data.map(item => {
          if (item.createTime) {
            const date = new Date(item.createTime);
            item.createTimeFormatted = `${date.getMonth()+1}-${date.getDate()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
          }
          return item;
        });
        this.setData({ comments: list });
      }
    });
  },

  // 查看主图大图
  previewPostImg() {
    if (this.data.detail.cloudImgId) {
      wx.previewImage({ urls: [this.data.detail.cloudImgId] });
    }
  },

  // 查看留言区大图
  previewCommentImg(e) {
    const url = e.currentTarget.dataset.src;
    wx.previewImage({ urls: [url] });
  },

  // 选择留言配图
  chooseCommentImage() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'],
      success: res => { this.setData({ commentImgPath: res.tempFiles[0].tempFilePath }); }
    });
  },

  // 取消已选留言配图
  removeCommentImage() {
    this.setData({ commentImgPath: '' });
  },

  // 发送留言
  async sendComment() {
    if (!this.data.myOpenid) {
      wx.showToast({ title: '请先在个人中心完成认证', icon: 'none' });
      return;
    }
    if (!this.data.commentContent.trim() && !this.data.commentImgPath) {
      wx.showToast({ title: '说点什么或发张图吧', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '安全审核中...', mask: true });
    const userInfo = wx.getStorageSync('myUserInfo') || {};

    try {
      if (this.data.commentContent.trim()) {
        const textCheck = await wx.cloud.callFunction({
          name: 'secCheck',
          data: { type: 'text', content: this.data.commentContent }
        });
        if (textCheck.result && textCheck.result.errCode !== 0) {
          wx.hideLoading();
          return wx.showModal({ title: '警告', content: '留言包含违规敏感信息', showCancel: false });
        }
      }

      let cloudCommentImgId = '';
      if (this.data.commentImgPath) {
        const suffix = this.data.commentImgPath.match(/\.[^.]+?$/)[0];
        const cloudPath = `comment_images/${Date.now()}_${Math.floor(Math.random() * 1000)}${suffix}`;
        const uploadRes = await wx.cloud.uploadFile({ cloudPath, filePath: this.data.commentImgPath });
        cloudCommentImgId = uploadRes.fileID;

        const imgCheck = await wx.cloud.callFunction({
          name: 'secCheck',
          data: { type: 'image', fileID: cloudCommentImgId }
        });
        if (imgCheck.result && imgCheck.result.errCode !== 0) {
          wx.hideLoading();
          wx.cloud.deleteFile({ fileList: [cloudCommentImgId] }); 
          return wx.showModal({ title: '警告', content: '图片存在违规风险', showCancel: false });
        }
      }

      wx.showLoading({ title: '发送中...' });

      await db.collection('comments').add({
        data: {
          postId: this.data.id,
          content: this.data.commentContent,
          commentImgId: cloudCommentImgId,
          nickName: userInfo.nickName || '热心邻居',
          avatarUrl: userInfo.avatarUrl || '',
          targetUserId: this.data.detail._openid,
          isRead: false,
          createTime: db.serverDate()
        }
      });
      
      wx.hideLoading();
      wx.showToast({ title: '留言成功', icon: 'success' });
      this.setData({ commentContent: '', commentImgPath: '' });
      this.getComments(); 
    } catch (err) {
      wx.hideLoading();
      wx.showToast({ title: '发送失败', icon: 'none' });
      console.error(err);
    }
  },

  // 一键联系发帖人功能
  contactPublisher() {
    const { contact, contactType } = this.data.detail;
    if (!contact) return wx.showToast({ title: '对方未提供联系方式', icon: 'none' });

    wx.showActionSheet({
      itemList: ['复制号码/账号', '一键拨打电话'],
      success: (res) => {
        if (res.tapIndex === 0) {
          wx.setClipboardData({
            data: contact,
            success: () => wx.showToast({ title: '已复制到剪贴板' })
          });
        } else if (res.tapIndex === 1) {
          wx.makePhoneCall({
            phoneNumber: contact,
            fail: () => wx.showToast({ title: '无法拨打，请使用复制功能', icon: 'none' })
          });
        }
      }
    });
  },

  // 接单逻辑
  takeOrder() {
    if (!this.data.myOpenid) {
      wx.showToast({ title: '请先完成认证', icon: 'none' });
      return;
    }
    if (this.data.myOpenid === this.data.detail._openid) {
      wx.showToast({ title: '不能接自己的单哦', icon: 'none' });
      return;
    }
    if (this.data.hasTaken) {
      wx.showToast({ title: '您已经接过该单啦', icon: 'none' });
      return;
    }

    wx.showModal({
      title: '确认接单', content: '接单后请尽快与TA联系，确定要接单吗？',
      success: res => {
        if (res.confirm) {
          wx.showLoading({ title: '处理中...' });
          const collectionName = this.data.category === 'service' ? 'services' : 'items';
          
          let updateData = {};
          if (this.data.detail.isMultiOrder) {
            updateData = { takers: _.addToSet(this.data.myOpenid) };
          } else {
            updateData = { status: 1, takerOpenid: this.data.myOpenid, takers: _.addToSet(this.data.myOpenid) };
          }

          db.collection(collectionName).doc(this.data.id).update({
            data: updateData,
            success: () => {
              wx.hideLoading();
              wx.showToast({ title: '接单成功！', icon: 'success' });
              this.getDetail(); 
              this.setData({ commentContent: '我接下了你的互助单！' });
              this.sendComment();
            }
          });
        }
      }
    });
  },

  // 🌟 全局结束招募
  finishOrder() {
    wx.showModal({
      title: '完成互助', 
      content: this.data.detail.isMultiOrder ? '确认结束本次招募吗？' : '确认结束并完成互助吗？',
      success: res => {
        if (res.confirm) {
          wx.showLoading({ title: '处理中...' });
          const collectionName = this.data.category === 'service' ? 'services' : 'items';
          db.collection(collectionName).doc(this.data.id).update({
            data: { status: 2 }, 
            success: () => {
              wx.hideLoading();
              this.getDetail();
              // 如果是单人模式，弹出全局评价；多人模式直接结束招募
              if (!this.data.detail.isMultiOrder) {
                this.openEval(); 
              } else {
                wx.showToast({ title: '已结束招募', icon: 'success' });
              }
            }
          });
        }
      }
    });
  },

  // 🌟 全局评价弹窗
  openEval() { this.setData({ showEvalModal: true }); },
  
  // 🌟 单人专属评价弹窗
  openSingleEval(e) {
    const { takerid, takername } = e.currentTarget.dataset;
    this.setData({ 
      showEvalModal: true,
      currentEvalTakerId: takerid,
      currentEvalTakerName: takername
    });
  },

  // 🌟 关闭时清空单人数据
  closeEval() { 
    this.setData({ 
      showEvalModal: false,
      currentEvalTakerId: '',
      currentEvalTakerName: ''
    }); 
  },

  chooseStar(e) { this.setData({ evalStar: e.currentTarget.dataset.star }); },
  toggleEvalTag(e) {
    const index = e.currentTarget.dataset.index;
    const tags = this.data.evalTags;
    tags[index].selected = !tags[index].selected;
    this.setData({ evalTags: tags });
  },

  // 🌟 提交评价（兼容全局和单人，加入防重复结算逻辑）
  async submitEval() {
    wx.showLoading({ title: '提交中...' });
    const selectedTags = this.data.evalTags.filter(t => t.selected).map(t => t.name);
    const targetOpenid = this.data.currentEvalTakerId || this.data.detail.takerOpenid || this.data.detail._openid;

    try {
      // 1. 存入评价表
      await db.collection('evaluations').add({
        data: {
          postId: this.data.id,
          fromOpenid: this.data.myOpenid,
          targetOpenid: targetOpenid, 
          star: this.data.evalStar,
          tags: selectedTags,
          content: this.data.evalText,
          createTime: db.serverDate()
        }
      });

      // 2. 🌟 核心修复：如果是单人结算，把他记入“已结算黑名单”
      if (this.data.currentEvalTakerId) {
        const collectionName = this.data.category === 'service' ? 'services' : 'items';
        await db.collection(collectionName).doc(this.data.id).update({
          data: {
            settledTakers: _.addToSet(targetOpenid) // 利用 addToSet 防止重复记录
          }
        });
      }

      wx.hideLoading();
      wx.showToast({ title: '评价成功！', icon: 'success' });
      this.closeEval();
      this.getDetail(); // 🌟 重新获取详情，刷新按钮的置灰状态
    } catch (err) {
      wx.hideLoading();
      wx.showToast({ title: '提交失败', icon: 'none' });
    }
  }
});