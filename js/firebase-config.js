/* ══════════════════════════════════════════════════════
   firebase-config.js — Firebase 專案設定

   【設定步驟】
   1. 前往 https://console.firebase.google.com/
   2. 建立新專案（免費）
   3. 點「新增應用程式」→ 選 Web（</> 圖示）
   4. 複製 firebaseConfig 物件內的值貼入下方
   5. 在 Firebase 主控台開啟：
      - Authentication → Sign-in method → 電子郵件/密碼 → 啟用
      - Firestore Database → 建立資料庫（測試模式）
   6. 在 Firestore 規則頁面貼入安全規則（見下方說明）

   【建議的 Firestore 安全規則】
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{userId}/{document=**} {
         allow read, write: if request.auth != null
                            && request.auth.uid == userId;
       }
     }
   }
══════════════════════════════════════════════════════ */

const FIREBASE_CONFIG = {
  apiKey:            "YOUR_API_KEY",
  authDomain:        "YOUR_PROJECT.firebaseapp.com",
  projectId:         "YOUR_PROJECT_ID",
  storageBucket:     "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId:             "YOUR_APP_ID"
};
