import { initializeApp } from "https://www.gstatic.com/firebasejs/12.9.0/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/12.9.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  limit,
  startAfter,
  documentId,
  orderBy,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
  onSnapshot,
  addDoc
} from "https://www.gstatic.com/firebasejs/12.9.0/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/12.9.0/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyAukA1uFnJYLNkWYEtjStuamvMAxZOzF00",
  authDomain: "campus-match-f054d.firebaseapp.com",
  projectId: "campus-match-f054d",
  storageBucket: "campus-match-f054d.firebasestorage.app",
  messagingSenderId: "827436716791",
  appId: "1:827436716791:web:57e40f46ba8d729e7539f2"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

const state = {
  user: null,
  allowEnterAfterAuth: false,
  myProfile: null,
  likes: { liked: [], passed: [] },
  evaluated: new Set(),
  queue: [],
  history: [],
  lastAction: null,
  lastDocId: null,
  exhausted: false,
  candidate: null,
  matches: [],
  activeChatMatch: null,
  unsubChat: null
};

const els = {
  startupSection: document.getElementById("startupSection"),
  authSection: document.getElementById("authSection"),
  appSection: document.getElementById("appSection"),
  tabLogin: document.getElementById("tabLogin"),
  tabRegister: document.getElementById("tabRegister"),
  loginForm: document.getElementById("loginForm"),
  registerForm: document.getElementById("registerForm"),
  authMessage: document.getElementById("authMessage"),
  discoverSection: document.getElementById("discoverSection"),
  matchesSection: document.getElementById("matchesSection"),
  chatSection: document.getElementById("chatSection"),
  profileSection: document.getElementById("profileSection"),
  discoverCard: document.getElementById("discoverCard"),
  undoBtn: document.getElementById("undoBtn"),
  passBtn: document.getElementById("passBtn"),
  likeBtn: document.getElementById("likeBtn"),
  matchesList: document.getElementById("matchesList"),
  matchProfilePreview: document.getElementById("matchProfilePreview"),
  matchProfileCard: document.getElementById("matchProfileCard"),
  closeMatchProfileBtn: document.getElementById("closeMatchProfileBtn"),
  chatTitle: document.getElementById("chatTitle"),
  chatMessages: document.getElementById("chatMessages"),
  chatForm: document.getElementById("chatForm"),
  chatInput: document.getElementById("chatInput"),
  backToMatchesBtn: document.getElementById("backToMatchesBtn"),
  profileTabView: document.getElementById("profileTabView"),
  profileTabEdit: document.getElementById("profileTabEdit"),
  profileViewPane: document.getElementById("profileViewPane"),
  profileEditPane: document.getElementById("profileEditPane"),
  myProfileCard: document.getElementById("myProfileCard"),
  profileForm: document.getElementById("profileForm"),
  profileMessage: document.getElementById("profileMessage"),
  navDiscover: document.getElementById("navDiscover"),
  navMatches: document.getElementById("navMatches"),
  navChat: document.getElementById("navChat"),
  navProfile: document.getElementById("navProfile")
};

function institutional(email) {
  return typeof email === "string" && email.toLowerCase().endsWith("@souunit.com.br");
}

function msg(el, text, ok = false) {
  el.textContent = text || "";
  el.style.color = ok ? "#1f8757" : "#c42f2f";
}

function buildMatchId(a, b) {
  return [a, b].sort().join("_");
}

function showAuth(mode) {
  const isLogin = mode === "login";
  els.loginForm.classList.toggle("hidden", !isLogin);
  els.registerForm.classList.toggle("hidden", isLogin);
  els.tabLogin.classList.toggle("active", isLogin);
  els.tabRegister.classList.toggle("active", !isLogin);
  msg(els.authMessage, "");
}

function pages() {
  return {
    discover: els.discoverSection,
    matches: els.matchesSection,
    chat: els.chatSection,
    profile: els.profileSection
  };
}

function go(page) {
  Object.entries(pages()).forEach(([name, node]) => {
    const active = name === page;
    node.classList.toggle("hidden", !active);
    node.classList.toggle("active-page", active);
  });

  els.navDiscover.classList.toggle("active", page === "discover");
  els.navMatches.classList.toggle("active", page === "matches");
  els.navChat.classList.toggle("active", page === "chat");
  els.navProfile.classList.toggle("active", page === "profile");
}

function resetDiscover() {
  state.queue = [];
  state.history = [];
  state.lastDocId = null;
  state.exhausted = false;
  state.candidate = null;
}

function updateUndoButton() {
  const hasFallback = (state.likes.passed?.length || 0) > 0 || (state.likes.liked?.length || 0) > 0;
  els.undoBtn.disabled = state.history.length === 0 && !state.lastAction && !hasFallback;
}

function buildLastAction(entry) {
  if (!entry?.candidate?.id || !entry?.kind) return null;
  return {
    kind: entry.kind,
    targetId: entry.candidate.id,
    at: Date.now()
  };
}

function renderCard() {
  if (!state.candidate) {
    els.discoverCard.innerHTML = '<div class="card-overlay" style="position:static;background:none;color:#1b2c4f;padding:20px"><h3>Sem perfis disponíveis</h3><p>Volte depois para novos alunos.</p></div>';
    return;
  }

  const p = state.candidate;
  const photo = p.foto || "https://placehold.co/600x800/e2e8ff/102347?text=CampusMatch";
  els.discoverCard.innerHTML = `
    <img src="${photo}" alt="Foto de ${p.nome || "Aluno"}">
    <div class="card-overlay">
      <h3>${p.nome || "Aluno"}</h3>
      <p>${p.curso || "Curso não informado"} • ${p.semestre || "Semestre não informado"}</p>
      <p>${p.bio || ""}</p>
    </div>
  `;
}
function switchProfileTab(tab) {
  const view = tab === "view";
  els.profileViewPane.classList.toggle("hidden", !view);
  els.profileEditPane.classList.toggle("hidden", view);
  els.profileTabView.classList.toggle("active", view);
  els.profileTabEdit.classList.toggle("active", !view);
}

function renderMyProfileCard() {
  const p = state.myProfile;
  if (!p) {
    els.myProfileCard.innerHTML = '<div class="profile-empty"><h3>Perfil incompleto</h3><p>Vá em <strong>Alterar Perfil</strong> para preencher seus dados.</p></div>';
    return;
  }

  const photo = p.foto || "https://placehold.co/600x800/e2e8ff/102347?text=CampusMatch";
  els.myProfileCard.innerHTML = `
    <img src="${photo}" alt="Foto de ${p.nome || "Aluno"}">
    <div class="card-overlay">
      <h3>${p.nome || "Aluno"}</h3>
      <p>${p.curso || "Curso não informado"} • ${p.semestre || "Semestre não informado"}</p>
      <p>${p.bio || ""}</p>
    </div>
  `;
}


function renderMatches() {
  if (!state.matches.length) {
    els.matchesList.innerHTML = "<p>Sem matches por enquanto.</p>";
    els.matchProfilePreview.classList.add("hidden");
    return;
  }

  els.matchesList.innerHTML = state.matches.map((m) => `
    <article class="match-item">
      <div>
        <strong>${m.other.nome || "Match"}</strong>
        <p>${m.other.curso || "Curso não informado"}</p>
      </div>
      <div class="match-actions">
        <button class="secondary" data-view-profile="${m.id}" type="button">Ver perfil</button>
        <button class="primary" data-open-chat="${m.id}" type="button">Chat</button>
      </div>
    </article>
  `).join("");
}

function renderChat(messages) {
  if (!messages.length) {
    els.chatMessages.innerHTML = "<p>Nenhuma mensagem ainda.</p>";
    return;
  }
  els.chatMessages.innerHTML = messages.map((m) => {
    const cls = m.senderId === state.user.uid ? "sent" : "received";
    return `<div class="bubble ${cls}">${m.text}</div>`;
  }).join("");
  els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
}
function showMatchProfile(matchId) {
  const item = state.matches.find((m) => m.id === matchId);
  if (!item) return;

  const p = item.other || {};
  const photo = p.foto || "https://placehold.co/600x800/e2e8ff/102347?text=CampusMatch";
  els.matchProfileCard.innerHTML = `
    <img src="${photo}" alt="Foto de ${p.nome || "Match"}">
    <div class="card-overlay">
      <h3>${p.nome || "Match"}</h3>
      <p>${p.curso || "Curso não informado"} • ${p.semestre || "Semestre não informado"}</p>
      <p>${p.bio || ""}</p>
    </div>
  `;
  els.matchProfilePreview.classList.remove("hidden");
}

function hideMatchProfile() {
  els.matchProfilePreview.classList.add("hidden");
}


async function ensureLikesDoc() {
  const refLikes = doc(db, "likes", state.user.uid);
  const snap = await getDoc(refLikes);
  if (!snap.exists()) {
    await setDoc(refLikes, { liked: [], passed: [], lastAction: null });
    state.likes = { liked: [], passed: [] };
    state.lastAction = null;
  } else {
    state.likes = {
      liked: snap.data().liked || [],
      passed: snap.data().passed || []
    };
    const action = snap.data().lastAction;
    state.lastAction = action && action.targetId && action.kind ? action : null;
  }
  state.evaluated = new Set([...(state.likes.liked || []), ...(state.likes.passed || [])]);
  updateUndoButton();
}

async function loadDiscoverBatch() {
  if (state.exhausted) return;

  const q = state.lastDocId
    ? query(collection(db, "perfis"), orderBy(documentId()), startAfter(state.lastDocId), limit(20))
    : query(collection(db, "perfis"), orderBy(documentId()), limit(20));

  const snap = await getDocs(q);
  if (snap.empty) {
    state.exhausted = true;
    return;
  }

  state.lastDocId = snap.docs[snap.docs.length - 1].id;
  snap.forEach((d) => {
    if (d.id === state.user.uid) return;
    if (state.evaluated.has(d.id)) return;
    state.queue.push({ id: d.id, ...d.data() });
  });
}

async function nextCandidate() {
  while (!state.queue.length && !state.exhausted) {
    await loadDiscoverBatch();
  }
  state.candidate = state.queue.shift() || null;
  renderCard();
}

async function tryCreateOrOpenMatch(targetId) {
  const matchId = buildMatchId(state.user.uid, targetId);
  const matchRef = doc(db, "matches", matchId);

  // Evita getDoc direto em match inexistente (pode falhar com regras restritivas).
  await loadMatches();
  if (state.matches.some((m) => m.id === matchId)) {
    await openChat(matchId);
    return true;
  }

  try {
    await setDoc(matchRef, {
      users: [state.user.uid, targetId],
      createdAt: serverTimestamp()
    });

    await loadMatches();
    if (state.matches.some((m) => m.id === matchId)) {
      await openChat(matchId);
      return true;
    }
    return false;
  } catch (error) {
    // Se criação falhar por já existir/concorrência, tenta abrir o chat existente.
    await loadMatches();
    if (state.matches.some((m) => m.id === matchId)) {
      await loadMatches();
      await openChat(matchId);
      return true;
    }
    console.error("Falha ao criar/abrir match:", error);
    return false;
  }
}

async function hasReciprocalLike(targetId) {
  try {
    const targetLikesSnap = await getDoc(doc(db, "likes", targetId));
    if (!targetLikesSnap.exists()) return false;
    const targetLiked = targetLikesSnap.data().liked || [];
    return targetLiked.includes(state.user.uid);
  } catch (error) {
    console.error("Falha ao verificar reciprocidade de like:", error);
    return false;
  }
}

async function isMutualMatchWith(targetId) {
  const iLikedTarget = (state.likes.liked || []).includes(targetId);
  if (!iLikedTarget) return false;
  return hasReciprocalLike(targetId);
}

async function evaluate(kind) {
  if (!state.candidate) return;

  const snapshotCandidate = { ...state.candidate };
  const targetId = snapshotCandidate.id;
  const likesRef = doc(db, "likes", state.user.uid);
  const action = { kind, targetId, at: Date.now() };

  try {
    if (kind === "liked") {
      await updateDoc(likesRef, {
        liked: arrayUnion(targetId),
        lastAction: action
      });
      state.likes.liked = [...(state.likes.liked || []), targetId];
      state.history.push({ kind: "liked", candidate: snapshotCandidate });
      state.lastAction = action;
      updateUndoButton();
      const reciprocal = await hasReciprocalLike(targetId);
      if (reciprocal) {
        await tryCreateOrOpenMatch(targetId);
      }
    } else {
      await updateDoc(likesRef, {
        passed: arrayUnion(targetId),
        lastAction: action
      });
      state.likes.passed = [...(state.likes.passed || []), targetId];
      state.history.push({ kind: "passed", candidate: snapshotCandidate });
      state.lastAction = action;
      updateUndoButton();
    }

    state.evaluated.add(targetId);
    await nextCandidate();
  } catch (error) {
    console.error(error);
  }
}

async function undoLastEvaluation() {
  let last = null;
  let fromHistory = false;
  if (state.history.length) {
    last = state.history.pop();
    fromHistory = true;
  } else if (state.lastAction) {
    last = { kind: state.lastAction.kind, candidate: { id: state.lastAction.targetId } };
  } else if ((state.likes.passed || []).length) {
    const targetId = state.likes.passed[state.likes.passed.length - 1];
    last = { kind: "passed", candidate: { id: targetId } };
  } else if ((state.likes.liked || []).length) {
    const targetId = state.likes.liked[state.likes.liked.length - 1];
    last = { kind: "liked", candidate: { id: targetId } };
  }

  if (!last?.candidate?.id || !last?.kind) {
    updateUndoButton();
    return;
  }

  const targetId = last.candidate.id;
  const likesRef = doc(db, "likes", state.user.uid);

  try {
    if (last.kind === "liked") {
      await updateDoc(likesRef, { liked: arrayRemove(targetId) });
      state.likes.liked = (state.likes.liked || []).filter((id) => id !== targetId);
    } else {
      await updateDoc(likesRef, { passed: arrayRemove(targetId) });
      state.likes.passed = (state.likes.passed || []).filter((id) => id !== targetId);
    }

    state.evaluated.delete(targetId);
    if (state.candidate) {
      state.queue.unshift(state.candidate);
    }
    if (!last.candidate.nome) {
      const candidateSnap = await getDoc(doc(db, "perfis", targetId));
      last.candidate = candidateSnap.exists()
        ? { id: targetId, ...candidateSnap.data() }
        : { id: targetId };
    }
    state.candidate = last.candidate;
    const newLast = buildLastAction(state.history[state.history.length - 1]);
    await updateDoc(likesRef, { lastAction: newLast });
    state.lastAction = newLast;
    updateUndoButton();
    renderCard();
  } catch (error) {
    if (fromHistory) {
      state.history.push(last);
    }
    console.error("Falha ao desfazer avaliação:", error);
  }
}

async function loadMatches() {
  const q = query(collection(db, "matches"), where("users", "array-contains", state.user.uid), limit(100));
  const snap = await getDocs(q);

  const list = await Promise.all(snap.docs.map(async (d) => {
    const users = d.data().users || [];
    const otherId = users.find((id) => id !== state.user.uid);
    if (!otherId) return null;

    // Ignora matches antigos/inválidos: só mostra se o like for mútuo.
    const mutual = await isMutualMatchWith(otherId);
    if (!mutual) return null;

    const otherSnap = await getDoc(doc(db, "perfis", otherId));
    return {
      id: d.id,
      otherId,
      createdAt: d.data().createdAt,
      other: otherSnap.exists() ? otherSnap.data() : {}
    };
  }));

  state.matches = list.filter(Boolean).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  renderMatches();
}

function stopChat() {
  if (state.unsubChat) {
    state.unsubChat();
    state.unsubChat = null;
  }
}

async function openChat(matchId) {
  const item = state.matches.find((m) => m.id === matchId);
  if (!item) return;

  const mutual = await isMutualMatchWith(item.otherId);
  if (!mutual) {
    await loadMatches();
    go("matches");
    return;
  }

  state.activeChatMatch = item;
  els.chatTitle.textContent = `Chat com ${item.other.nome || "seu match"}`;
  go("chat");
  stopChat();

  const mRef = collection(db, "messages", matchId, "mensagens");
  const q = query(mRef, orderBy("createdAt", "asc"));
  state.unsubChat = onSnapshot(q, (snap) => {
    renderChat(snap.docs.map((d) => d.data()));
  });
}

async function sendMessage(e) {
  e.preventDefault();
  if (!state.activeChatMatch) return;
  const text = els.chatInput.value.trim();
  if (!text) return;

  await addDoc(collection(db, "messages", state.activeChatMatch.id, "mensagens"), {
    senderId: state.user.uid,
    text,
    createdAt: serverTimestamp()
  });

  els.chatInput.value = "";
}

async function uploadPhoto() {
  const file = document.getElementById("profilePhotoFile").files[0];
  if (!file) return null;
  const storageRef = ref(storage, `profilePhotos/${state.user.uid}_${Date.now()}_${file.name}`);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}

async function loadProfile() {
  const pRef = doc(db, "perfis", state.user.uid);
  const snap = await getDoc(pRef);
  if (!snap.exists()) {
    state.myProfile = null;
    els.profileForm.reset();
    renderMyProfileCard();
    return false;
  }

  const p = snap.data();
  state.myProfile = { id: state.user.uid, ...p };
  document.getElementById("profileName").value = p.nome || "";
  document.getElementById("profileCourse").value = p.curso || "";
  document.getElementById("profileSemester").value = p.semestre || "";
  document.getElementById("profileBio").value = p.bio || "";
  document.getElementById("profilePhotoUrl").value = p.foto || "";
  renderMyProfileCard();
  return true;
}

async function saveProfile(e) {
  e.preventDefault();
  msg(els.profileMessage, "Salvando...", true);

  const pRef = doc(db, "perfis", state.user.uid);
  const old = await getDoc(pRef);
  const uploaded = await uploadPhoto();
  const manual = document.getElementById("profilePhotoUrl").value.trim();
  const finalPhoto = uploaded || manual || (old.exists() ? old.data().foto || "" : "");

  const data = {
    nome: document.getElementById("profileName").value.trim(),
    curso: document.getElementById("profileCourse").value.trim(),
    semestre: document.getElementById("profileSemester").value.trim(),
    bio: document.getElementById("profileBio").value.trim(),
    foto: finalPhoto,
    email: state.user.email,
    updatedAt: serverTimestamp()
  };

  if (old.exists()) {
    await updateDoc(pRef, data);
  } else {
    await setDoc(pRef, { ...data, createdAt: serverTimestamp() });
  }

  state.myProfile = { id: state.user.uid, ...data };
  renderMyProfileCard();
  switchProfileTab("view");
  msg(els.profileMessage, "Perfil salvo com sucesso.", true);
  els.profileMessage.style.color = "#1f8757";
}

async function bootstrap() {
  els.authSection.classList.add("hidden");
  els.appSection.classList.remove("hidden");

  await ensureLikesDoc();
  resetDiscover();
  await nextCandidate();
  await loadMatches();

  const hasProfile = await loadProfile();
  go(hasProfile ? "discover" : "profile");
  switchProfileTab(hasProfile ? "view" : "edit");
}

async function onLogin(e) {
  e.preventDefault();
  state.allowEnterAfterAuth = true;
  const email = document.getElementById("loginEmail").value.trim();
  const pass = document.getElementById("loginPassword").value;
  if (!institutional(email)) {
    msg(els.authMessage, "Use e-mail @souunit.com.br");
    return;
  }
  try {
    await signInWithEmailAndPassword(auth, email, pass);
  } catch {
    state.allowEnterAfterAuth = false;
    msg(els.authMessage, "Falha no login.");
  }
}

async function onRegister(e) {
  e.preventDefault();
  state.allowEnterAfterAuth = true;
  const email = document.getElementById("registerEmail").value.trim();
  const pass = document.getElementById("registerPassword").value;
  const accepted = document.getElementById("termsCheck").checked;

  if (!institutional(email)) {
    msg(els.authMessage, "Cadastro somente @souunit.com.br");
    return;
  }
  if (!accepted) {
    msg(els.authMessage, "Aceite termos e política para continuar.");
    return;
  }

  try {
    await createUserWithEmailAndPassword(auth, email, pass);
    msg(els.authMessage, "Conta criada com sucesso.", true);
    els.authMessage.style.color = "#1f8757";
  } catch {
    state.allowEnterAfterAuth = false;
    msg(els.authMessage, "Não foi possível criar conta.");
  }
}

function bind() {
  els.tabLogin.addEventListener("click", () => showAuth("login"));
  els.tabRegister.addEventListener("click", () => showAuth("register"));
  els.loginForm.addEventListener("submit", onLogin);
  els.registerForm.addEventListener("submit", onRegister);

  els.passBtn.addEventListener("click", () => evaluate("passed"));
  els.likeBtn.addEventListener("click", () => evaluate("liked"));
  els.undoBtn.addEventListener("click", undoLastEvaluation);

  els.navDiscover.addEventListener("click", () => go("discover"));
  els.navMatches.addEventListener("click", async () => {
    await loadMatches();
    hideMatchProfile();
    go("matches");
  });
  els.navChat.addEventListener("click", async () => {
    await loadMatches();
    if (state.activeChatMatch) {
      await openChat(state.activeChatMatch.id);
      return;
    }
    if (state.matches[0]) {
      await openChat(state.matches[0].id);
      return;
    }
    go("matches");
  });
  els.navProfile.addEventListener("click", async () => {
    const hasProfile = await loadProfile();
    go("profile");
    switchProfileTab(hasProfile ? "view" : "edit");
  });

  els.matchesList.addEventListener("click", (e) => {
    const chatBtn = e.target.closest("button[data-open-chat]");
    if (chatBtn) {
      openChat(chatBtn.dataset.openChat);
      return;
    }

    const profileBtn = e.target.closest("button[data-view-profile]");
    if (profileBtn) {
      showMatchProfile(profileBtn.dataset.viewProfile);
    }
  });

  els.backToMatchesBtn.addEventListener("click", () => go("matches"));
  els.closeMatchProfileBtn.addEventListener("click", hideMatchProfile);
  els.chatForm.addEventListener("submit", sendMessage);
  els.profileForm.addEventListener("submit", saveProfile);
  els.profileTabView.addEventListener("click", () => switchProfileTab("view"));
  els.profileTabEdit.addEventListener("click", () => switchProfileTab("edit"));

  window.addEventListener("beforeunload", stopChat);
}

bind();

async function initAuthPersistence() {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (error) {
    console.error("Falha ao definir persistência local:", error);
  }
}

await initAuthPersistence();

onAuthStateChanged(auth, async (user) => {
  stopChat();
  if (els.startupSection) {
    els.startupSection.classList.add("hidden");
  }
  if (!user) {
    state.user = null;
    els.authSection.classList.remove("hidden");
    els.appSection.classList.add("hidden");
    showAuth("login");
    state.allowEnterAfterAuth = false;
    return;
  }

  if (!state.allowEnterAfterAuth) {
    await signOut(auth);
    return;
  }

  if (!institutional(user.email || "")) {
    await signOut(auth);
    msg(els.authMessage, "Acesso permitido apenas ao domínio institucional.");
    return;
  }

  state.user = user;
  await bootstrap();
  state.allowEnterAfterAuth = false;
});
