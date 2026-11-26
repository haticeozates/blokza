(function cleanOldBlokzaServiceWorker() {
  var resetKey = 'blokza-worker-stub-reset-20260628';
  if (sessionStorage.getItem(resetKey) === 'done') return;

  function reloadOnce() {
    sessionStorage.setItem(resetKey, 'done');
    window.location.reload();
  }

  if (!('serviceWorker' in navigator)) {
    sessionStorage.setItem(resetKey, 'done');
    return;
  }

  Promise.all([
    navigator.serviceWorker.getRegistrations().then(function (registrations) {
      return Promise.all(registrations.map(function (registration) {
        return registration.unregister();
      }));
    }),
    window.caches
      ? caches.keys().then(function (keys) {
          return Promise.all(keys.map(function (key) { return caches.delete(key); }));
        })
      : Promise.resolve()
  ]).then(reloadOnce).catch(function () {
    sessionStorage.setItem(resetKey, 'done');
  });
})();
