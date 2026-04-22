const db = wx.cloud.database();

Page({
  data: {
    category: 'service', 
    type: 'provide',      // 服务类型
    itemMode: 'free',     // 物品流转方式
    title: '', description: '', price: '', contact: '',
    tempImgPath: '', locationName: '', latitude: null, longitude: null,
    
    expireOptions: ['1天 (加急)', '3天 (短期)', '7天 (常规)', '15天 (较长)', '30天 (佛系)', '长期有效'],
    expireValues: [1, 3, 7, 15, 30, 999], 
    expireIndex: 2,
    
    isMultiOrder: false,   // 允许多人接单开关

    // 🌟 新增：联系方式下拉选择
    contactTypes: ['微信', 'QQ', '手机号'],
    contactTypeIndex: 0
  },

  // 各种表单的监听事件
  onCategoryChange(e) { this.setData({ category: e.detail.value }); },
  onTypeChange(e) { this.setData({ type: e.detail.value }); },
  onItemModeChange(e) { this.setData({ itemMode: e.detail.value }); },
  onExpireChange(e) { this.setData({ expireIndex: e.detail.value }); },
  onMultiOrderChange(e) { this.setData({ isMultiOrder: e.detail.value }); },
  onContactTypeChange(e) { this.setData({ contactTypeIndex: e.detail.value }); }, // 🌟 监听联系方式类型

  // 选择图片
  chooseImage() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'],
      success: res => { this.setData({ tempImgPath: res.tempFiles[0].tempFilePath }); }
    });
  },

  // 选择定位
  chooseLocation() {
    wx.chooseLocation({
      success: res => {
        this.setData({ locationName: res.name || res.address, latitude: res.latitude, longitude: res.longitude });
      }
    });
  },

  // 🌟 核心：提交发布
  async submitPost() {
    const { category, type, itemMode, title, description, price, contact, tempImgPath, locationName, expireIndex, expireValues, isMultiOrder } = this.data;
    
    if (!title || !title.trim()) return wx.showToast({ title: '请输入互助标题', icon: 'none' });
    if (!description || !description.trim()) return wx.showToast({ title: '请输入详细描述', icon: 'none' });
    if (!contact || !contact.trim()) return wx.showToast({ title: '请输入联系号码', icon: 'none' });

    const userInfo = wx.getStorageSync('myUserInfo') || {};
    
    let finalCommunity = wx.getStorageSync('myCommunity');
    if (!finalCommunity) { finalCommunity = locationName; }
    
    if (!finalCommunity || finalCommunity === '未知社区') {
      wx.showModal({ title: '提示', content: '请先在上方点击【选择定位】获取你的校区位置哦', showCancel: false });
      return;
    }

    wx.showLoading({ title: 'AI安全审核中...', mask: true });

    try {
      // 文本审核
      const textToCheck = `${title} ${description} ${contact}`;
      const textCheckRes = await wx.cloud.callFunction({
        name: 'secCheck',
        data: { type: 'text', content: textToCheck }
      });
      
      if (textCheckRes.result && textCheckRes.result.errCode !== 0) {
        wx.hideLoading();
        wx.showModal({ title: '警告', content: '您的文字包含违规敏感信息，请修改后发布', showCancel: false });
        return; 
      }

      // 图片审核
      let cloudImgId = '';
      if (tempImgPath) {
        const suffix = tempImgPath.match(/\.[^.]+?$/)[0];
        const cloudPath = `post_images/${Date.now()}_${Math.floor(Math.random() * 1000)}${suffix}`;
        const uploadRes = await wx.cloud.uploadFile({ cloudPath, filePath: tempImgPath });
        cloudImgId = uploadRes.fileID;

        const imgCheckRes = await wx.cloud.callFunction({
          name: 'secCheck',
          data: { type: 'image', fileID: cloudImgId }
        });

        if (imgCheckRes.result && imgCheckRes.result.errCode !== 0) {
          wx.hideLoading();
          wx.showModal({ title: '警告', content: '您的图片存在违规风险，已被拦截', showCancel: false });
          wx.cloud.deleteFile({ fileList: [cloudImgId] }); 
          return; 
        }
      }

      // 写入数据库
      wx.showLoading({ title: '发布中...', mask: true }); 
      
      const collectionName = category === 'service' ? 'services' : 'items';
      const postData = {
        category, title, description, price: Number(price) || 0, contact, cloudImgId, locationName,
        latitude: this.data.latitude, longitude: this.data.longitude,
        status: 0, 
        createTime: db.serverDate(),
        expireDays: expireValues[expireIndex],
        nickName: userInfo.nickName || '热心邻居',
        avatarUrl: userInfo.avatarUrl || '',
        isMultiOrder: isMultiOrder,
        takers: [],
        communityName: finalCommunity,
        
        // 🌟 存入用户选择的联系类型 (微信/QQ/手机)
        contactType: this.data.contactTypes[this.data.contactTypeIndex]
      };

      if (category === 'service') { 
        postData.type = type; 
      } else { 
        postData.itemMode = itemMode; 
      }

      await db.collection(collectionName).add({ data: postData });

      wx.hideLoading();
      wx.showToast({ title: '发布成功！', icon: 'success' });
      
      setTimeout(() => {
        wx.switchTab({ url: '/pages/index/index' });
        // 🌟 清空表单时，把下拉框也恢复到默认的“微信”
        this.setData({ 
          title: '', description: '', price: '', contact: '', 
          tempImgPath: '', locationName: '', expireIndex: 2, isMultiOrder: false, contactTypeIndex: 0
        });
      }, 1500);

    } catch (error) {
      wx.hideLoading();
      wx.showToast({ title: '发布失败，请重试', icon: 'none' });
      console.error('发布流程异常:', error);
    }
  }
});