# 📚 독서 다이어리

책 기록, 일기, 아이디어, 좋은 문구, 적용할 점, 생각해볼 점, 질문을 저장하는 개인용 웹앱입니다.
Firebase(로그인 + 데이터베이스 + 사진 저장소)를 사용해서, **로그인만 하면 어떤 기기·브라우저에서든 같은 데이터**에 접근할 수 있습니다.

- 데이터 저장: Firebase Firestore (실시간 동기화)
- 로그인: Firebase Authentication (이메일/비밀번호)
- 사진 저장: Firebase Storage
- 배포: GitHub Pages (별도 서버/빌드 없이 정적 파일로 동작)

---

## 1. Firebase 프로젝트 만들기

1. https://console.firebase.google.com 접속 → 구글 계정으로 로그인
2. **프로젝트 추가** 클릭 → 이름 입력 (예: `reading-diary`) → 계속
3. Google Analytics는 꺼도 됩니다 → **프로젝트 만들기**

## 2. 웹앱 등록 & 설정값 받기

1. 프로젝트 생성 후 콘솔 홈에서 **`</>`(웹)** 아이콘 클릭
2. 앱 닉네임 입력 (예: `reading-diary-web`) → **앱 등록**
3. 화면에 나오는 `firebaseConfig` 객체를 복사
4. 이 프로젝트의 [firebase-config.js](firebase-config.js) 파일을 열어서, 안에 있는
   `여기에_...` 부분을 방금 복사한 값으로 교체하고 저장

## 3. 이메일/비밀번호 로그인 활성화

1. Firebase 콘솔 왼쪽 메뉴 → **Authentication** → **시작하기**
2. **Sign-in method** 탭 → **이메일/비밀번호** 선택 → 사용 설정 → 저장

## 4. Firestore 데이터베이스 만들기

1. 왼쪽 메뉴 → **Firestore Database** → **데이터베이스 만들기**
2. 위치는 `asia-northeast3(서울)` 추천 → **테스트 모드로 시작** 선택 후 만들기
3. 생성 후 **규칙(Rules)** 탭으로 이동 → 이 프로젝트의 [firestore.rules](firestore.rules) 내용을 그대로 복사해서 붙여넣고 **게시**

## 5. (선택, 나중에 해도 됨) Storage(사진 저장소) 만들기

Firebase Storage는 **Blaze(종량제) 요금제 + 카드 등록**이 있어야 켤 수 있습니다.
그래서 지금 버전은 **사진 업로드 기능을 꺼둔 상태**로 배포합니다 (책/일기/아이디어/문구 등 텍스트 기록은 전부 정상 동작).
나중에 사진 기능이 필요해지면:

1. Firebase 콘솔에서 카드 등록 후 Blaze로 업그레이드
2. **Storage** → **시작하기** → 기본 설정으로 완료
3. **규칙(Rules)** 탭 → 이 프로젝트의 [storage.rules](storage.rules) 내용을 그대로 복사해서 붙여넣고 **게시**
4. `index.html`에서 `📸 사진 업로드` 주석이 달린 `<div style="display:none;">` 3곳을 찾아 `style="display:none;"`을 지우기

## 6. 로컬에서 확인하기

`index.html`을 더블클릭해서 브라우저로 열면 바로 동작합니다 (별도 서버 불필요).
회원가입 → 로그인 → 책/일기 추가가 잘 되는지 확인하세요.

## 7. GitHub에 올려서 어디서든 접근하기 (GitHub Pages)

1. GitHub에서 새 저장소(Repository) 생성 (Public)
2. 이 폴더 내용을 그 저장소에 push
3. 저장소 **Settings → Pages** → Source를 `main` 브랜치 `/ (root)`로 설정 → 저장
4. 몇 분 후 `https://<아이디>.github.io/<저장소이름>/` 주소로 접속하면 어디서든 로그인해서 사용할 수 있습니다

---

## 폴더 구조

```
index.html        메인 페이지 (로그인 화면 + 앱 화면)
style.css         스타일
app.js            앱 로직 (Firebase 연동)
firebase-config.js  본인 Firebase 프로젝트 키 (직접 채워넣기)
firestore.rules    Firestore 보안 규칙 (콘솔에 붙여넣기용)
storage.rules      Storage 보안 규칙 (콘솔에 붙여넣기용)
```

## 데이터 구조 (Firestore)

- `books` : 책 기록 (제목/저자/상태/별점/감상평/사진 등, `ownerUid`로 소유자 구분)
- `diaries` : 일기
- `ideas` : 아이디어
- `details` : 좋은 문구/적용할 점/생각해볼 점/질문 (`type` 필드로 구분, `bookId`로 책과 연결)

모든 문서는 `ownerUid`가 로그인한 사용자와 같을 때만 읽기/쓰기가 허용됩니다 (firestore.rules 참고).
