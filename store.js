// Notes storage. Uses Firebase (Google sign-in + Firestore) when firebase-config.js
// has a config; otherwise keeps notes in this browser's localStorage.
const LS_KEY = "bb.notes.v1";
const FB = "https://www.gstatic.com/firebasejs/10.12.2/";

function loadLocal() {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || "[]"); } catch { return []; }
}
function saveLocal(list) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(list)); } catch {}
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export async function createStore(onChange) {
  let notes = loadLocal();
  let user = null;
  let fb = null; // { auth, db, mods }
  let unsub = null;
  const listeners = { auth: () => {} };

  const emit = () => onChange([...notes]);

  const cfg = window.FIREBASE_CONFIG;
  if (cfg && cfg.apiKey) {
    try {
      const [app, authM, fsM] = await Promise.all([
        import(FB + "firebase-app.js"),
        import(FB + "firebase-auth.js"),
        import(FB + "firebase-firestore.js"),
      ]);
      const fapp = app.initializeApp(cfg);
      let db;
      try {
        db = fsM.initializeFirestore(fapp, { localCache: fsM.persistentLocalCache() });
      } catch { db = fsM.getFirestore(fapp); }
      fb = { auth: authM.getAuth(fapp), db, authM, fsM };
      authM.onAuthStateChanged(fb.auth, (u) => {
        user = u;
        if (unsub) { unsub(); unsub = null; }
        if (u) {
          const col = fsM.collection(db, "users", u.uid, "notes");
          unsub = fsM.onSnapshot(col, (snap) => {
            notes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            emit();
          });
          migrateLocal();
        } else {
          notes = [];
          emit();
        }
        listeners.auth(u);
      });
    } catch (e) {
      console.warn("Firebase unavailable, using local notes", e);
      fb = null;
    }
  }

  async function migrateLocal() {
    const local = loadLocal();
    if (!local.length || !user) return;
    const { fsM, db } = fb;
    for (const n of local) await fsM.setDoc(fsM.doc(db, "users", user.uid, "notes", n.id), strip(n));
    saveLocal([]);
  }
  const strip = (n) => { const { id, ...rest } = n; return rest; };

  emit();

  return {
    get cloud() { return !!fb; },
    get user() { return user; },
    onAuth(fn) { listeners.auth = fn; },
    async signIn() {
      if (!fb) return;
      const { authM, auth } = fb;
      const provider = new authM.GoogleAuthProvider();
      try { await authM.signInWithPopup(auth, provider); }
      catch (e) {
        if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") {
          await authM.signInWithRedirect(auth, provider);
        } else throw e;
      }
    },
    async signOut() { if (fb) await fb.authM.signOut(fb.auth); },
    async save(note) {
      const now = new Date().toISOString();
      const n = { ...note, id: note.id || newId(), updated: now, created: note.created || now };
      if (fb && user) {
        await fb.fsM.setDoc(fb.fsM.doc(fb.db, "users", user.uid, "notes", n.id), strip(n));
      } else if (fb) {
        throw new Error("Please sign in with Google first");
      } else {
        notes = notes.filter((x) => x.id !== n.id).concat(n);
        saveLocal(notes);
        emit();
      }
      return n;
    },
    async remove(id) {
      if (fb && user) {
        await fb.fsM.deleteDoc(fb.fsM.doc(fb.db, "users", user.uid, "notes", id));
      } else {
        notes = notes.filter((x) => x.id !== id);
        saveLocal(notes);
        emit();
      }
    },
    all: () => [...notes],
  };
}
