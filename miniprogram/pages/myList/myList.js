const db = wx.cloud.database();

Page({
  data: {
    currentTab: 'publish',
    myList: [],
    myOpenId: '',
    
    showRateModal: false,
    rateScore: 5,
    rateText: '',
    targetOrderId: '',
    targetCategory: '',
    targetTakerId: '' 
  },

  onShow() {
    if (!this.data.myOpenId) {
      wx.cloud.callFunction({
        name: 'getOpenId',
        success: res => {
          this.setData({ myOpenId: res.result.openid });
          this.getMyData();
        }
      });
    } else {
      this.getMyData();
    }
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (this.data.currentTab === tab) return;
    this.setData({ currentTab: tab, myList: [] });
    this.getMyData();
  },

  async getMyData() {
    wx.showLoading({ title: '加载中...' });
    const condition = this.data.currentTab === 'publish' ? { _openid: this.data.myOpenId } : { takerId: this.data.myOpenId };

    try {
      const [servicesRes, itemsRes] = await Promise.all([
        db.collection('services').where(condition).orderBy('createTime', 'desc').get(),
        db.collection('items').where(condition).orderBy('createTime', 'desc').get()
      ]);

      let combinedList = [...servicesRes.data, ...itemsRes.data];
      
      // 给列表加上格式化时间，界面更好看
      combinedList = combinedList.map(item => {
        if(item.createTime){
          const d = new Date(item.createTime);
          item.createTimeFormatted = `${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${d.getMinutes() < 10 ? '0'+d.getMinutes() : d.getMinutes()}`;
        }
        return item;
      });

      combinedList.sort((a, b) => b.createTime - a.createTime);

      wx.hideLoading();
      this.setData({ myList: combinedList });
    } catch (err) {
      wx.hideLoading();
      wx.showToast({ title: '加载失败', icon: 'none' });
    }
  },

  goToDetail(e) {
    const { id, category } = e.currentTarget.dataset;
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}&category=${category || 'service'}` });
  },

  quickComplete(e) {
    const { id, category } = e.currentTarget.dataset;
    const collectionName = (category === 'item') ? 'items' : 'services';
    wx.showModal({
      title: '提前结单',
      content: '确认要结束该信息展示吗？',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '处理中...' });
          db.collection(collectionName).doc(id).update({
            data: { status: 1 },
            success: () => {
              wx.hideLoading();
              wx.showToast({ title: '已结单', icon: 'success' });
              this.getMyData();
            }
          });
        }
      }
    });
  },

  deletePost(e) {
    const { id, category } = e.currentTarget.dataset;
    const collectionName = (category === 'item') ? 'items' : 'services';
    wx.showModal({
      title: '危险操作',
      content: '确定要彻底删除吗？',
      confirmColor: '#ff4d4f',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '正在删除...' });
          db.collection(collectionName).doc(id).remove({
            success: () => {
              wx.hideLoading();
              wx.showToast({ title: '删除成功', icon: 'success' });
              this.getMyData();
            }
          });
        }
      }
    });
  },

  // === 核心：打开弹窗并做兼容处理 ===
  openRateModal(e) {
    let { id, category, taker } = e.currentTarget.dataset;
    // 兼容老数据：如果早期测试的数据没有分类，默认当作 service 处理
    if (!category) {
      category = 'service';
    }

    this.setData({
      showRateModal: true,
      targetOrderId: id,
      targetCategory: category,
      targetTakerId: taker || '',
      rateScore: 5, 
      rateText: ''  
    });
  },

  closeRateModal() {
    this.setData({ showRateModal: false });
  },

  setScore(e) {
    this.setData({ rateScore: e.currentTarget.dataset.score });
  },

  async submitRate() {
    wx.showLoading({ title: '提交中...', mask: true });
    
    const collectionName = this.data.targetCategory === 'service' ? 'services' : 'items';
    const userInfo = wx.getStorageSync('myUserInfo') || {};

    try {
      await db.collection(collectionName).doc(this.data.targetOrderId).update({
        data: { status: 1 }
      });

      // 往刚刚建好的 evaluations 表存入评价数据
      await db.collection('evaluations').add({
        data: {
          orderId: this.data.targetOrderId,
          targetUserId: this.data.targetTakerId, 
          evaluatorName: userInfo.nickName || '匿名邻居',
          evaluatorAvatar: userInfo.avatarUrl || '',
          score: this.data.rateScore,
          content: this.data.rateText || '默认好评',
          createTime: db.serverDate()
        }
      });

      wx.hideLoading();
      wx.showToast({ title: '互助圆满完成！', icon: 'success' });
      
      this.closeRateModal();
      this.getMyData(); 

    } catch (err) {
      wx.hideLoading();
      wx.showToast({ title: '提交失败，请确保已创建 evaluations 集合', icon: 'none' });
      console.error(err);
    }
  }
});