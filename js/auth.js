/* ═══════════════════════════════
   auth.js — Firebase 身份驗證
   帳號 = 英數名稱，內部轉為 帳號@bsnote.user 作為 Firebase Auth Email
═══════════════════════════════ */
const _EMAIL_DOMAIN = '@bsnote.user';

function _toEmail(username) {
  return username.toLowerCase().trim() + _EMAIL_DOMAIN;
}

function _validateInput(username, password) {
  if (!username) return '請輸入帳號';
  if (!/^[a-zA-Z0-9_.\-]{2,30}$/.test(username)) return '帳號僅限英文字母、數字、底線（2-30 字元）';
  if (!password) return '請輸入密碼';
  if (password.length < 6) return '密碼至少需要 6 個字元';
  return null;
}

function _showLoginError(msg) {
  const el = document.getElementById('login-error');
  if (!el) return;
  el.textContent = msg || '';
  el.style.display = msg ? 'block' : 'none';
}

function _setLoginBusy(busy) {
  const btnLogin = document.getElementById('btn-login');
  const btnReg   = document.getElementById('btn-register');
  if (btnLogin) {
    btnLogin.disabled    = busy;
    btnLogin.textContent = busy ? '處理中...' : '登入';
  }
  if (btnReg) btnReg.disabled = busy;
}

async function loginUser() {
  const username = (document.getElementById('login-username').value || '').trim();
  const password  = document.getElementById('login-password').value || '';
  const err = _validateInput(username, password);
  if (err) { _showLoginError(err); return; }
  _showLoginError('');
  _setLoginBusy(true);
  try {
    await firebase.auth().signInWithEmailAndPassword(_toEmail(username), password);
  } catch (e) {
    const msg =
      e.code === 'auth/user-not-found'     ? '帳號不存在，請點「建立帳號」' :
      e.code === 'auth/wrong-password' ||
      e.code === 'auth/invalid-credential' ? '帳號或密碼錯誤' :
      e.code === 'auth/too-many-requests'  ? '嘗試次數過多，請稍後再試' :
                                             '登入失敗：' + e.message;
    _showLoginError(msg);
  } finally {
    _setLoginBusy(false);
  }
}

async function registerUser() {
  const username = (document.getElementById('login-username').value || '').trim();
  const password  = document.getElementById('login-password').value || '';
  const err = _validateInput(username, password);
  if (err) { _showLoginError(err); return; }
  if (!confirm(`確定要建立帳號「${username}」嗎？\n請記住您的帳號和密碼。`)) return;
  _showLoginError('');
  _setLoginBusy(true);
  try {
    const cred = await firebase.auth().createUserWithEmailAndPassword(_toEmail(username), password);
    await cred.user.updateProfile({ displayName: username });
  } catch (e) {
    const msg =
      e.code === 'auth/email-already-in-use' ? '此帳號已存在，請直接登入' :
      e.code === 'auth/weak-password'         ? '密碼強度不足（至少 6 個字元）' :
                                                '建立帳號失敗：' + e.message;
    _showLoginError(msg);
  } finally {
    _setLoginBusy(false);
  }
}

async function logoutUser() {
  if (!confirm('確定要登出嗎？')) return;
  await firebase.auth().signOut();
  location.reload();
}

function _initFirebase() {
  const loginEl = document.getElementById('login-screen');
  const appEl   = document.getElementById('app');

  /* Firebase 尚未設定 */
  if (!window.FIREBASE_CONFIG || FIREBASE_CONFIG.apiKey === 'YOUR_API_KEY') {
    loginEl.style.display = 'flex';
    document.getElementById('login-setup-note').style.display = 'block';
    return;
  }

  try {
    const fbApp = firebase.initializeApp(FIREBASE_CONFIG);
    const auth  = firebase.auth(fbApp);
    const db    = firebase.firestore(fbApp);
    DB.init(auth, db);

    /* Enter 鍵快速登入 */
    document.getElementById('login-password').addEventListener('keydown', e => {
      if (e.key === 'Enter') loginUser();
    });
    document.getElementById('login-username').addEventListener('keydown', e => {
      if (e.key === 'Enter') document.getElementById('login-password').focus();
    });

    /* 監聽登入狀態 */
    auth.onAuthStateChanged(async user => {
      if (user) {
        loginEl.style.display = 'none';
        appEl.style.display   = 'flex';
        const navUser = document.getElementById('nav-user');
        if (navUser) {
          navUser.textContent = '';
          try {
            const p = await DB.get('profile', 'main');
            if (p && p.name) navUser.textContent = p.name;
          } catch(e) {}
        }
        const acctUser = document.getElementById('acct-username');
        if (acctUser) acctUser.value = user.displayName || user.email.split('@')[0];
        init(); // 啟動主 App
      } else {
        loginEl.style.display = 'flex';
        appEl.style.display   = 'none';
      }
    });
  } catch (e) {
    console.error('Firebase init failed:', e);
    loginEl.style.display = 'flex';
    _showLoginError('Firebase 初始化失敗，請確認 firebase-config.js 設定是否正確');
  }
}

document.addEventListener('DOMContentLoaded', _initFirebase);
