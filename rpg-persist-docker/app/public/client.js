// === client.js: auth + persistence for Endless RPG-lite ===

// ---- API helpers ----
const API = {
  tokenKey: "rpg_token",
  get token() { return localStorage.getItem(this.tokenKey); },
  set token(v) { if(v) localStorage.setItem(this.tokenKey, v); else localStorage.removeItem(this.tokenKey); },
  async post(path, body) {
    const res = await fetch(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(this.token ? { "Authorization": "Bearer " + this.token } : {})
      },
      body: JSON.stringify(body || {}),
    });
    if(!res.ok) throw new Error((await res.json().catch(()=>({message:res.statusText}))).message || "Erreur " + res.status);
    return res.json().catch(()=> ({}));
  },
  async get(path) {
    const res = await fetch(path, { headers: this.token ? { "Authorization": "Bearer " + this.token } : {} });
    if(!res.ok) throw new Error((await res.json().catch(()=>({message:res.statusText}))).message || "Erreur " + res.status);
    return res.json().catch(()=> ({}));
  }
};

// ---- UI overlay logic ----
const overlay = document.getElementById("auth-overlay");
const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");
const formLogin = document.getElementById("form-login");
const formRegister = document.getElementById("form-register");
const authError = document.getElementById("auth-error");
const authControls = document.getElementById("auth-controls");
const userEmailSpan = document.getElementById("user-email");
const logoutBtn = document.getElementById("logout-btn");
const rulesBtn = document.getElementById("rules-btn");
const rulesModal = document.getElementById("rules-modal");
const rulesClose = document.getElementById("rules-close");
const rulesStart = document.getElementById("rules-start");

function showOverlay(){ if(overlay){ overlay.style.display = "flex"; } }
function hideOverlay(){ if(overlay){ overlay.style.display = "none"; } }
function showAuthControls(email){
  if(authControls){ authControls.style.display = "flex"; }
  if(userEmailSpan){ userEmailSpan.textContent = email || ""; }
}
function hideAuthControls(){
  if(authControls){ authControls.style.display = "none"; }
  if(userEmailSpan){ userEmailSpan.textContent = ""; }
}

// ---- Règles: helpers ----
function openRules(){ if(rulesModal){ rulesModal.style.display = "flex"; } }
function closeRules(){ if(rulesModal){ rulesModal.style.display = "none"; } }
function switchTab(which){
  if(which === "login"){
    formLogin.style.display = "block";
    formRegister.style.display = "none";
    tabLogin.style.opacity = "1";
    tabRegister.style.opacity = ".8";
  } else {
    formLogin.style.display = "none";
    formRegister.style.display = "block";
    tabLogin.style.opacity = ".8";
    tabRegister.style.opacity = "1";
  }
}
if(tabLogin && tabRegister){
  tabLogin.addEventListener("click", ()=> switchTab("login"));
  tabRegister.addEventListener("click", ()=> switchTab("register"));
}

// Bouton en-tête pour ouvrir les règles
if(rulesBtn){ rulesBtn.addEventListener("click", ()=> openRules()); }
if(rulesClose){ rulesClose.addEventListener("click", ()=> closeRules()); }
if(rulesModal){
  rulesModal.addEventListener("click", (e)=>{ if(e.target === rulesModal) closeRules(); });
}
if(rulesStart){
  rulesStart.addEventListener("click", ()=>{
    closeRules();
    try{
      if(typeof betweenWaves !== "undefined"){
        // Lancer si on est au tout début
        if(betweenWaves){ betweenWaves = false; }
      }
      if(typeof paused !== "undefined") paused = false;
    }catch(_){ }
  });
}

// ---- Auth submit handlers ----
if(formLogin){
  formLogin.addEventListener("submit", async (e)=>{
    e.preventDefault();
    authError.style.display = "none";
    const email = document.getElementById("login-email").value.trim();
    const pass  = document.getElementById("login-pass").value;
    try{
      const out = await API.post("/api/auth/login", { email, password: pass });
      API.token = out.token;
      hideOverlay();
      await afterLogin();
    }catch(err){
      authError.textContent = err.message || "Erreur de connexion";
      authError.style.display = "block";
    }
  });
}
if(formRegister){
  formRegister.addEventListener("submit", async (e)=>{
    e.preventDefault();
    authError.style.display = "none";
    const email = document.getElementById("reg-email").value.trim();
    const pass  = document.getElementById("reg-pass").value;
    try{
      const out = await API.post("/api/auth/register", { email, password: pass });
      API.token = out.token;
      hideOverlay();
      await afterLogin();
    }catch(err){
      authError.textContent = err.message || "Impossible de créer le compte";
      authError.style.display = "block";
    }
  });
}

// ---- Persistence helpers ----
function rarityFromKey(key){
  try{
    return (RARITIES || []).find(r => r.key === key) || RARITIES[0];
  }catch(_){ return null; }
}
function serializeItem(item){
  if(!item) return null;
  const out = { slot: item.slot || "", name: item.name || "", rarityKey: (item.rarity && item.rarity.key) || "common" };
  if(typeof item.dps === "number") out.dps = item.dps;
  if(typeof item.att === "number") out.att = item.att;
  if(typeof item.pv  === "number") out.pv  = item.pv;
  if(typeof item.def === "number") out.def = item.def;
  if(typeof item.vit === "number") out.vit = item.vit;
  return out;
}
function reviveItem(obj){
  if(!obj) return null;
  const rarity = rarityFromKey(obj.rarityKey || "common");
  const it = { slot: obj.slot, name: obj.name, rarity };
  if(typeof obj.dps === "number") it.dps = obj.dps;
  if(typeof obj.att === "number") it.att = obj.att;
  if(typeof obj.pv  === "number") it.pv  = obj.pv;
  if(typeof obj.def === "number") it.def = obj.def;
  if(typeof obj.vit === "number") it.vit = obj.vit;
  return it;
}

function serializeState(){
  try{
    return {
      version: 1,
      wave: (typeof wave !== "undefined") ? wave : 1,
      hero: {
        level: hero.level, xp: hero.xp, xpNext: hero.xpNext,
        baseHP: hero.baseHP, baseAtt: hero.baseAtt, baseDef: hero.baseDef, baseVit: hero.baseVit,
        skillPoints: hero.skillPoints, hp: hero.hp, shield: hero.shield,
        weapon: { name: hero.weapon?.name, dps: hero.weapon?.dps, rarityKey: hero.weapon?.rarity?.key || "common" }
      },
      equip: {
        helm: serializeItem(equip.helm),
        chest: serializeItem(equip.chest),
        legs: serializeItem(equip.legs),
        boots: serializeItem(equip.boots)
      }
    };
  }catch(_){ return null; }
}

function applyState(s){
  if(!s) return;
  try{
    // wave + monster
    if(typeof s.wave === "number" && s.wave >= 1){
      wave = s.wave;
    } else {
      wave = 1;
    }
    monster = monsterForWave(wave);

    // hero core
    hero.level = s.hero?.level ?? 1;
    hero.xp = s.hero?.xp ?? 0;
    hero.xpNext = s.hero?.xpNext ?? 10;
    hero.baseHP = s.hero?.baseHP ?? 50;
    hero.baseAtt = s.hero?.baseAtt ?? 0;
    hero.baseDef = s.hero?.baseDef ?? 0;
    hero.baseVit = s.hero?.baseVit ?? 0;
    hero.skillPoints = s.hero?.skillPoints ?? 0;
    hero.weapon = {
      name: s.hero?.weapon?.name || "Bâton en bois",
      dps:  s.hero?.weapon?.dps  ?? 5,
      rarity: rarityFromKey(s.hero?.weapon?.rarityKey || "common")
    };
    // equipment
    equip.helm  = reviveItem(s.equip?.helm);
    equip.chest = reviveItem(s.equip?.chest);
    equip.legs  = reviveItem(s.equip?.legs);
    equip.boots = reviveItem(s.equip?.boots);

    // HP / shield clamped
    hero.hp = Math.min(s.hero?.hp ?? hero.maxHP, hero.maxHP);
    hero.shield = Math.min(s.hero?.shield ?? 0, hero.shieldMax);

    // refresh UI
    updateUI();
  }catch(err){
    console.error("Failed to apply state:", err);
  }
}

// Save throttle
let lastSavedJSON = "";
async function saveIfChanged(){
  if(!API.token) return;
  const state = serializeState();
  if(!state) return;
  const dump = JSON.stringify(state);
  if(dump === lastSavedJSON) return;
  try{
    await API.post("/api/game/save", { state });
    lastSavedJSON = dump;
    // console.debug("Game saved at", new Date().toISOString());
  }catch(err){
    console.warn("Save failed:", err.message);
  }
}

// periodic autosave
setInterval(saveIfChanged, 7000);
window.addEventListener("beforeunload", ()=>{ saveIfChanged(); });

// After successful login or if token already present, load state
async function afterLogin(){
  try{
    const me = await API.get("/api/auth/me");
    if(me && me.email){
      // Laisser le jeu en pause après login (lancement manuel via bouton Jouer)
      try{ if(typeof paused !== "undefined") paused = true; }catch(_){ }
      const data = await API.get("/api/game/load");
      if(data && data.state){
        applyState(data.state);
      }
      showAuthControls(me.email);
      // Affichage automatique des règles au premier login de cet email
      try{
        const seenKey = `rpg_rules_seen_${(me.email||"").toLowerCase()}`;
        if(!localStorage.getItem(seenKey)){
          openRules();
          localStorage.setItem(seenKey, "1");
        }
      }catch(_){ }
    }
  }catch(err){
    console.warn("Auth check failed:", err.message);
    API.token = null;
    showOverlay();
    hideAuthControls();
    try{ if(typeof paused !== "undefined") paused = true; }catch(_){ }
  }
}

// Boot: if not logged in, show overlay & pause
(async function initAuth(){
  if(API.token){
    await afterLogin();
  } else {
    showOverlay();
    hideAuthControls();
    try{ if(typeof paused !== "undefined") paused = true; }catch(_){ }
  }
})();

// ---- Logout button ----
if(logoutBtn){
  logoutBtn.addEventListener("click", ()=>{
    API.token = null;
    hideAuthControls();
    showOverlay();
    try{ if(typeof paused !== "undefined") paused = true; }catch(_){ }
  });
}
