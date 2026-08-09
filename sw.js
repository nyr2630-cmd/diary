// 최소한의 서비스워커: 홈 화면 설치(PWA) 조건을 만족시키기 위한 용도입니다.
// 오프라인 캐싱은 하지 않고, 항상 네트워크에서 최신 파일을 가져옵니다
// (Firebase 데이터는 실시간으로 바뀌기 때문에 오래된 캐시를 보여주지 않기 위함).
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
