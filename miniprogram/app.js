// app.js
App({
  onLaunch: function () {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力');
    } else {
      // 初始化云开发环境
      wx.cloud.init({
        env: 'cloud1-7gsizvrvb26eeb61', 
        traceUser: true, // 是否将用户访问记录到用户管理中
      });
    }

    // 全局数据对象，用于存放整个小程序共享的数据（如用户信息等）
    this.globalData = {
      userInfo: null
    };
  },

  onShow: function (options) {
    // 小程序启动，或从后台进入前台显示时触发
    console.log('小程序[邻里帮]进入前台');
  },

  onHide: function () {
    // 小程序从前台进入后台时触发
    console.log('小程序[邻里帮]进入后台');
  },

  onError: function (msg) {
    // 小程序发生脚本错误或 API 调用报错时触发
    console.error('小程序报错：', msg);
  }
});