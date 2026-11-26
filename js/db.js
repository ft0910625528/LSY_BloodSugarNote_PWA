/* ═══════════════════════════════
   db.js — Firebase Firestore 資料存取層
   多使用者，每位用戶資料獨立儲存於 /users/{uid}/...
═══════════════════════════════ */
const DB = (() => {
  let _auth = null;
  let _db   = null;

  function uid() {
    const u = _auth && _auth.currentUser;
    if (!u) throw new Error('尚未登入');
    return u.uid;
  }

  function userCol(store) {
    return _db.collection('users').doc(uid()).collection(store);
  }

  function open() {
    return Promise.resolve(); // Firestore 由 Firebase SDK 管理連線
  }

  /* 將 IDBKeyRange 轉換為 Firestore 查詢條件 */
  function _applyRange(query, field, range) {
    if (!range) return query;
    if (range.lower === range.upper) {
      return query.where(field, '==', range.lower);
    }
    if (range.lower !== undefined) query = query.where(field, '>=', range.lower);
    if (range.upper !== undefined) query = query.where(field, '<=', range.upper);
    return query;
  }

  async function getAll(store, indexName, range) {
    if (store === 'profile') {
      const doc = await _db.collection('users').doc(uid()).get();
      const p = doc.exists && doc.data() && doc.data().profile;
      return p ? [{ ...p, id: 'main' }] : [];
    }

    let q = userCol(store);
    if (indexName && range !== undefined) {
      q = _applyRange(q, indexName, range);
    }

    const snap = await q.get();
    return snap.docs.map(d => ({ ...d.data(), id: d.id }));
  }

  async function get(store, id) {
    if (store === 'profile') {
      const doc = await _db.collection('users').doc(uid()).get();
      const p = doc.exists && doc.data() && doc.data().profile;
      return p ? { ...p, id: 'main' } : null;
    }

    const docRef = userCol(store).doc(String(id));
    const doc = await docRef.get();
    return doc.exists ? { ...doc.data(), id: doc.id } : null;
  }

  async function save(store, record) {
    const now = Date.now();

    if (store === 'profile') {
      const { id: _id, ...data } = record;
      await _db.collection('users').doc(uid()).set({ profile: data }, { merge: true });
      return { ...record, id: 'main' };
    }

    const { id, ...data } = record;
    data.updated = now;
    if (!data.created) data.created = now;

    const col = userCol(store);
    if (id) {
      await col.doc(String(id)).set(data);
      return { ...data, id };
    } else {
      const ref = await col.add(data);
      return { ...data, id: ref.id };
    }
  }

  async function remove(store, id) {
    if (store === 'profile') return;
    await userCol(store).doc(String(id)).delete();
  }

  /* 由 auth.js 在 Firebase 初始化後呼叫 */
  function init(auth, firestore) {
    _auth = auth;
    _db   = firestore;
    _db.enablePersistence({ synchronizeTabs: true })
      .catch(err => {
        if (err.code !== 'failed-precondition' && err.code !== 'unimplemented') {
          console.warn('Firestore offline persistence unavailable:', err.code);
        }
      });
  }

  return { init, open, getAll, get, save, remove };
})();
