const db = wx.cloud.database();
const _ = db.command;

// 🌟 终极防弹引入：确保 SDK 放在当前目录下
let QQMapWX;
let qqmapsdk;
try {
  QQMapWX = require('./qqmap-wx-jssdk.min.js'); 
} catch (e) {
  console.error("【警告】找不到腾讯地图SDK，请确认它是否在 pages/index/ 目录下", e);
}

Page({
  data: {
    currentTab: 'service', 
    listData: [], 
    searchKey: '',
    weatherTemp: '',
    locationName: '', 
    nickName: '',     
    myLat: null,
    myLng: null,
    
    // 筛选状态
    filterType: 'all',  
    filterTime: 'desc', 
    
    // 🌟 附近社区微调底窗状态
    showLocPopup: false,
    isLocating: false,
    poiList: []
  },

  onLoad() {
    if (QQMapWX) {
      qqmapsdk = new QQMapWX({
        key: 'W46BZ-7XECH-RWLDR-WPC5J-5SUDH-PABSN' // 你的专属 Key
      });
    }
    this.getMyLocation(); 
  },

  onShow() {
    const userInfo = wx.getStorageSync('myUserInfo') || {};
    this.setData({ nickName: userInfo.nickName || '热心邻居' });
  },

  onPullDownRefresh() { 
    this.setData({ searchKey: '', filterType: 'all', filterTime: 'desc' }); 
    this.getMyLocation(); 
  },

  // --- 搜索与分类开关相关 ---
  onSearchInput(e) {
    const val = e.detail.value;
    this.setData({ searchKey: val });
    if (!val.trim()) this.getListData(); 
  },
  clearSearch() { this.setData({ searchKey: '' }); this.getListData(); },
  doSearch() { this.getListData(); },
  
  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (this.data.currentTab === tab) return; 
    this.setData({ currentTab: tab, searchKey: '', filterType: 'all', filterTime: 'desc', listData: [] });
    this.getListData();
  },
  setFilterType(e) {
    const val = e.currentTarget.dataset.val;
    if (this.data.filterType === val) return;
    this.setData({ filterType: val });
    this.getListData();
  },
  toggleFilterTime() {
    const newTime = this.data.filterTime === 'desc' ? 'asc' : 'desc';
    this.setData({ filterTime: newTime });
    this.getListData();
  },

  // --- 🌟 核心 1：静默逆地址解析，获取并锁定本社区 ---
  getMyLocation() {
    wx.getLocation({
      type: 'gcj02',
      isHighAccuracy: true,
      success: (res) => {
        this.setData({ myLat: res.latitude, myLng: res.longitude });
        this.getWeather(res.latitude, res.longitude);
        
        if (!qqmapsdk) {
           this.setData({ locationName: 'SDK未加载' });
           this.getListData();
           return;
        }

        qqmapsdk.reverseGeocoder({
          location: { latitude: res.latitude, longitude: res.longitude },
          get_poi: 1,
          poi_options: 'policy=2;radius=1000;page_size=10;page_index=1',
          success: (mapRes) => {
            const list = mapRes.result.pois;
            if (list && list.length > 0) {
              let targetCommunity = list.find(p => p.category.includes('住宅') || p.category.includes('教育') || p.category.includes('大厦'));
              if (!targetCommunity) targetCommunity = list[0]; 

              const realCommunityName = targetCommunity.title;
              this.setData({ locationName: realCommunityName });
              
              // 自动更新“地理围栏通行证”
              wx.setStorageSync('myCommunity', realCommunityName);
              this.getListData(); 
            }
          },
          fail: (err) => {
            this.setData({ locationName: '解析失败' });
            this.getListData();
          }
        });
      },
      fail: () => {
        this.setData({ locationName: '位置未授权' });
        this.getListData(); 
      }
    });
  },

  // --- 🌟 核心 2：打开附近社区微调底窗 ---
  openLocationPopup() {
    this.setData({ showLocPopup: true, isLocating: true, poiList: [] });
    
    wx.getLocation({
      type: 'gcj02',
      isHighAccuracy: true,
      success: (res) => {
        if (!qqmapsdk) { this.setData({ isLocating: false }); return; }

        qqmapsdk.reverseGeocoder({
          location: { latitude: res.latitude, longitude: res.longitude },
          get_poi: 1,
          poi_options: 'policy=2;radius=2000;page_size=15;page_index=1',
          success: (mapRes) => {
            let list = mapRes.result.pois;
            if (list && list.length > 0) {
              let filteredList = list.filter(p => p.category.includes('住宅') || p.category.includes('教育') || p.category.includes('大厦'));
              if (filteredList.length === 0) filteredList = list;
              this.setData({ poiList: filteredList, isLocating: false });
            }
          },
          fail: () => { this.setData({ isLocating: false }); }
        });
      },
      fail: () => {
        this.setData({ isLocating: false });
        wx.showToast({ title: '请授权位置信息', icon: 'none' });
      }
    });
  },

  closeLocationPopup() { this.setData({ showLocPopup: false }); },

  choosePoi(e) {
    const selectedName = e.currentTarget.dataset.name;
    this.setData({ locationName: selectedName, showLocPopup: false });
    // 🌟 用户手动选定，更新通行证并重新加载列表
    wx.setStorageSync('myCommunity', selectedName);
    this.getListData();
  },

  getWeather(lat, lng) {
    wx.request({
      url: `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current_weather=true`,
      success: (res) => {
        if (res.data && res.data.current_weather) this.setData({ weatherTemp: Math.round(res.data.current_weather.temperature) });
      }
    });
  },

  getDistance(lat1, lng1, lat2, lng2) {
    if (!lat1 || !lng1 || !lat2 || !lng2) return 9999999;
    const Rad = d => d * Math.PI / 180.0;
    const radLat1 = Rad(lat1), radLat2 = Rad(lat2);
    const a = radLat1 - radLat2, b = Rad(lng1) - Rad(lng2);
    let s = 2 * Math.asin(Math.sqrt(Math.pow(Math.sin(a / 2), 2) + Math.cos(radLat1) * Math.cos(radLat2) * Math.pow(Math.sin(b / 2), 2)));
    return Math.round(s * 6378.137 * 1000); 
  },

  // --- 🌟 核心 3：带地理围栏防御的数据请求 ---
  getListData() {
    wx.showLoading({ title: '加载中...' });
    const collectionName = this.data.currentTab === 'service' ? 'services' : 'items';
    const myCommunity = wx.getStorageSync('myCommunity');

    let queryConditions = [{ status: 0 }];

    // 地理围栏核心防线
    if (myCommunity) {
      queryConditions.push({ communityName: myCommunity });
    }

    if (this.data.currentTab === 'service' && this.data.filterType !== 'all') {
      queryConditions.push({ type: this.data.filterType });
    }

    if (this.data.searchKey.trim()) {
      const fuzzyRegExp = this.data.searchKey.trim().split('').join('.*'); 
      queryConditions.push(
        _.or([
          { title: db.RegExp({ regexp: fuzzyRegExp, options: 'i' }) },
          { description: db.RegExp({ regexp: fuzzyRegExp, options: 'i' }) }
        ])
      );
    }

    const finalQuery = _.and(queryConditions);

    db.collection(collectionName)
      .where(finalQuery)
      .orderBy('createTime', this.data.filterTime)
      .get({
        success: res => {
          const now = new Date().getTime(); 
          const { myLat, myLng } = this.data;

          let formattedList = res.data.map(item => {
            if (item.createTime) {
              const createTimeMs = new Date(item.createTime).getTime();
              if (!isNaN(createTimeMs)) {
                const diffMins = Math.floor((now - createTimeMs) / 60000);
                const diffHours = Math.floor(diffMins / 60);
                const diffDays = Math.floor(diffHours / 24);

                if (diffMins < 5) item.createTimeFormatted = '刚刚发布';
                else if (diffHours < 1) item.createTimeFormatted = `${diffMins}分钟前`;
                else if (diffDays < 1) item.createTimeFormatted = `${diffHours}小时前`;
                else item.createTimeFormatted = `${diffDays}天前`;

                const expireDays = item.expireDays || 7; 
                if (expireDays === 999) {
                  item.timeLeft = '长期有效'; item.isExpired = false;
                } else {
                  const expireMs = createTimeMs + expireDays * 24 * 60 * 60 * 1000; 
                  const leftMs = expireMs - now; 
                  if (leftMs > 0) {
                    const leftDays = Math.floor(leftMs / 86400000);
                    const leftHours = Math.floor((leftMs % 86400000) / 3600000);
                    item.timeLeft = leftDays > 0 ? `剩 ${leftDays} 天` : `剩 ${leftHours} 小时`;
                    item.isExpired = false;
                  } else { item.timeLeft = '已过期'; item.isExpired = true; }
                }
              } else { item.createTimeFormatted = '时间未知'; }
            } else { item.createTimeFormatted = '时间未知'; }

            if (myLat && myLng && item.latitude && item.longitude) {
              const distMeter = this.getDistance(myLat, myLng, item.latitude, item.longitude);
              if (distMeter < 100) item.distanceText = '距你 < 100m';
              else if (distMeter < 1000) item.distanceText = `距你 ${distMeter}m`;
              else item.distanceText = `距你 ${(distMeter / 1000).toFixed(1)}km`;
            } else { item.distanceText = ''; }
            
            return item;
          });
          
          this.setData({ listData: formattedList });
          wx.hideLoading();
          wx.stopPullDownRefresh(); 
        },
        fail: err => {
          wx.hideLoading(); 
          wx.showToast({ title: '加载失败', icon: 'none' });
          wx.stopPullDownRefresh(); 
        }
      });
  },

  goToDetail(e) {
    wx.navigateTo({ url: `/pages/detail/detail?id=${e.currentTarget.dataset.id}&category=${e.currentTarget.dataset.category}` });
  }
});