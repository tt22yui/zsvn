(function () {
  try {
    var theme = localStorage.getItem('zsvn.theme');
    if (theme === 'light' || theme === 'warm' || theme === 'dark') {
      document.documentElement.dataset.theme = theme;
    }
  } catch (_) {
    /* localStorage 不可用时保持 index.html 的默认暗色 */
  }
})();
