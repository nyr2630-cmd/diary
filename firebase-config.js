// ============================================================
// Firebase 프로젝트 설정
// ------------------------------------------------------------
// Firebase 콘솔(https://console.firebase.google.com)에서
// 프로젝트 생성 후 [프로젝트 설정 ⚙️ > 일반 > 내 앱 > SDK 설정 및 구성]
// 에서 나오는 값을 아래에 그대로 붙여넣으세요.
//
// 이 값들은 "비밀키"가 아니라 클라이언트 식별 정보라서
// GitHub에 공개되어도 괜찮습니다. 실제 보안은 Firestore/Storage
// 규칙(rules)에서 로그인한 본인만 접근 가능하도록 걸어줍니다.
// (firestore.rules, storage.rules 파일 참고)
// ============================================================
const firebaseConfig = {
  apiKey: "AIzaSyDFPUVOO8Scm8wC5pd34lHTzE8dXv_w1S4",
  authDomain: "diary-yerim.firebaseapp.com",
  projectId: "diary-yerim",
  storageBucket: "diary-yerim.firebasestorage.app",
  messagingSenderId: "145545867429",
  appId: "1:145545867429:web:e23947280ea47a12d49d4c"
};
