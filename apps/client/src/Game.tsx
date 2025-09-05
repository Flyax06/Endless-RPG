import React, { useEffect, useRef, useState } from 'react'
import { useGamePersistence } from './hooks/useGamePersistence'

// ===== Utils & Types
const clamp = (v:number,a:number,b:number)=> Math.max(a, Math.min(b,v))
const lerp = (a:number,b:number,t:number)=> a + (b-a)*t
const rand = (a:number,b:number)=> a + Math.random()*(b-a)

const RARITIES = [
  { key:'common', label:'Commun', class:'r-common', weight:58 },
  { key:'rare', label:'Rare', class:'r-rare', weight:24 },
  { key:'epic', label:'Épique', class:'r-epic', weight:12 },
  { key:'legendary', label:'Légendaire', class:'r-legendary', weight:5 },
  { key:'mythic', label:'Mythique', class:'r-mythic', weight:1 },
] as const

function rollRarity(){
  const total = RARITIES.reduce((s,r)=>s+r.weight,0)
  let r = Math.random()*total
  for(const ra of RARITIES){ r -= ra.weight; if(r<=0) return ra }
  return RARITIES[0]
}

// ===== Game data mirrors
type RarityKey = typeof RARITIES[number]['key']
type Item = (
  | { slot:'weapon'; name:string; rarity: {key:RarityKey, label:string, class:string}; dps:number }
  | { slot:'helm'|'chest'|'legs'|'boots'; name:string; rarity: {key:RarityKey, label:string, class:string}; att?:number; pv?:number; def?:number; vit?:number }
)

const EQUIP_TABLE = {
  weapon: {
    pool:[
      { name:'Bâton en bois', base:5 },
      { name:'Épée d\'acier', base:10 },
      { name:'Bâton d\'éther', base:20 },
      { name:'Arc divin', base:35 },
      { name:'Hache ancestrale', base:55 },
    ], scale:[1,1.05,1.15,1.3,1.55]
  },
  helm: { stat:'att' as const, values:[5,10,15,25,40] },
  chest: { stat:'pv' as const, values:[30,60,120,200,320] },
  legs: { stat:'def' as const, values:[5,10,15,25,40] },
  boots: { stat:'vit' as const, values:[5,10,15,25,40] },
}

function genItem(slot: Item['slot']): Item{
  const rarity = rollRarity()
  const idx = RARITIES.findIndex(r=>r.key===rarity.key)
  if(slot==='weapon'){
    const base = EQUIP_TABLE.weapon.pool[idx]
    const scale = EQUIP_TABLE.weapon.scale[idx]
    const dps = Math.round((base.base * scale) + Math.random()*2)
    return { slot, rarity, name: base.name, dps }
  } else {
    const val = (EQUIP_TABLE as any)[slot].values[idx] as number
    const stat = (EQUIP_TABLE as any)[slot].stat as 'att'|'pv'|'def'|'vit'
    return { slot, rarity, name: slotName(slot), [stat]: val } as any
  }
}

function slotName(s: Exclude<Item['slot'],'weapon'>){
  return ({helm:'Casque', chest:'Plastron', legs:'Jambières', boots:'Bottes'})[s] || s
}

// ===== Hero/Monster state (kept in refs to avoid rerenders per frame)
function computeAPS(vit:number){ const base=1; const bonus=clamp(vit*0.02,0, 1); return base*(1+bonus) }
function critChance(att:number){ return clamp(0.10 + 0.003*att, 0, 0.50) }
function rollCrit(att:number){ return Math.random() < critChance(att) }

function monsterForWave(w:number){
  const hp = Math.round(30 * Math.pow(1.115, w-1))
  const dps = +(4 * Math.pow(1.095, w-1)).toFixed(2)
  return { hpMax:hp, hp:hp, dps:dps, effects:[] as any[] }
}

// FX container
const FX = { shake:0, hitFlash:0, vignette:0, dmgTexts:[] as any[], particles:[] as any[], debug:false }

function Game(){
  const canvasRef = useRef<HTMLCanvasElement|null>(null)
  const [ui, setUi] = useState({ level:1, xp:0, xpNext:10, wave:1, hp:'50/50', dps:'5.0', def:'0', vit:'0%', crit:'10%', weaponLabel:'Bâton en bois', logs:[] as string[], points:0 })
  const [lootHtml, setLootHtml] = useState<string>('')
  const [lootHistory, setLootHistory] = useState<string[]>([])
  const [equipmentUpdate, setEquipmentUpdate] = useState(0) // Pour forcer la mise à jour de l'équipement
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'gameover'>('playing') // État du jeu - Démarre automatiquement
  const [gameOverData, setGameOverData] = useState<{wave: number, kills: number, level: number} | null>(null)
  const gameStateRef = useRef<'menu' | 'playing' | 'gameover'>('playing') // Référence pour accès dans gameTick
  const gameOverDataRef = useRef<{wave: number, kills: number, level: number} | null>(null) // Référence pour éviter les stale closures

  // Hook de persistance
  const { saveProgress, loadCharacter, saveCharacter, endGame, isAuthenticated } = useGamePersistence()

  // mutable game state refs
  const heroRef = useRef<any>(null)
  const equipRef = useRef<any>({ helm:null, chest:null, legs:null, boots:null })
  const waveRef = useRef(1)
  const monsterRef = useRef<any>(monsterForWave(1))
  const flagsRef = useRef({ speedMult:1, paused:false, betweenWaves:false, lootPending:false })
  const timersRef = useRef({ last: performance.now() })
  const pendingLoot = useRef<Item|null>(null)
  const lastSaveRef = useRef({ wave: 1, kills: 0 })
  const skillButtonsRef = useRef<Array<{x: number, y: number, width: number, height: number, skill: 'att'|'def'|'pv'|'vit', enabled: boolean}>>([])

  // init hero
  if(!heroRef.current){
    heroRef.current = {
      level:1, xp:0, xpNext:10, baseHP:50, hp:50,
      att:0, def:0, vit:0, baseAtt:0, baseDef:0, baseVit:0,
      weapon:{ name:'Bâton en bois', dps:5, rarity: RARITIES[0] },
      shield:0, attackTimer:0, noHitTimer:0, firstHitBonusPending:false,
      skillPoints: 0, totalKills: 0,
      get maxHP(){ return this.baseHP + (this.level-1)*10 + (equipRef.current.chest?.pv||0) },
      get totalAtt(){ return this.baseAtt + this.att },
      get totalDef(){ return this.baseDef + this.def },
      get totalVit(){ return this.baseVit + this.vit },
      get dps(){ return Math.max(0.1, (this.weapon.dps + this.totalAtt) * (1 + this.totalVit/100)) },
      get mitigation(){ return clamp(this.totalDef/100, 0, 0.8) },
      get shieldMax(){ const rk = equipRef.current.chest?.rarity?.key; return (rk==='legendary'||rk==='mythic')? Math.round(0.15*this.maxHP):0 }
    }
    heroRef.current.hp = heroRef.current.maxHP
  }

  // Charger le personnage sauvegardé au démarrage
  useEffect(() => {
    if (isAuthenticated) {
      loadCharacter().then(character => {
        if (character && heroRef.current) {
          console.log('📥 Chargement du personnage sauvegardé...')
          const h = heroRef.current
          h.level = character.level || 1
          h.xp = character.xp || 0
          h.xpNext = character.xpNext || 10
          h.baseHP = character.baseHP || 50
          h.baseAtt = character.baseAtt || 0
          h.baseDef = character.baseDef || 0
          h.baseVit = character.baseVit || 0
          h.skillPoints = character.skillPoints || 0
          h.totalKills = character.totalKills || 0
          h.hp = character.currentHP || h.maxHP
          waveRef.current = character.currentWave || 1
          monsterRef.current = monsterForWave(waveRef.current)
          
          // Charger l'équipement si disponible
          if (character.equipment) {
            equipRef.current = character.equipment
            // Recalculer les stats d'équipement
            h.att = equipRef.current.helm?.att || 0
            h.def = equipRef.current.legs?.def || 0
            h.vit = equipRef.current.boots?.vit || 0
            if (equipRef.current.weapon) {
              h.weapon = equipRef.current.weapon
            }
          }
          
          updateUI()
        }
      })
    }
  }, [isAuthenticated, loadCharacter])

  // UI updater
  function updateUI(){
    const h = heroRef.current, wv = waveRef.current
    setUi(u=>({ ...u,
      level: h.level, xp: h.xp, xpNext: h.xpNext, wave: wv,
      hp: `${Math.ceil(h.hp)}/${h.maxHP}`, dps: h.dps.toFixed(1), def: `${h.totalDef}`, vit:`${h.totalVit}%`,
      crit: `${Math.round(critChance(h.totalAtt)*100)}%`, weaponLabel: `${h.weapon.name}`,
      points: (u.points !== undefined ? h.skillPoints ?? u.points : (h.skillPoints ?? 0))
    }))
  }

  // Loot choice (minimal button-only HTML rendered in sidebar)
  function presentLootChoice(item: Item, baseMessage: string){
    pendingLoot.current = item
    flagsRef.current.lootPending = true
    flagsRef.current.paused = true

    const actions = `${baseMessage}<div style="margin-top:6px; display:flex; gap:8px;">
      <button id='btnEquip'>Équiper</button>
      <button id='btnIgnore'>Ignorer</button>
    </div>`
    setLootHtml(actions)

    // attach click after paint
    setTimeout(()=>{
      document.getElementById('btnEquip')?.addEventListener('click', ()=>{
        if(pendingLoot.current) applyItem(pendingLoot.current)
        const msg = baseMessage + ' → Équipé ✅'
        setLootHistory(h=>[msg, ...h].slice(0,100)); setLootHtml(msg)
        pendingLoot.current = null; flagsRef.current.lootPending=false; if(!flagsRef.current.betweenWaves) flagsRef.current.paused=false
      })
      document.getElementById('btnIgnore')?.addEventListener('click', ()=>{
        const msg = baseMessage + ' → Ignoré'
        setLootHistory(h=>[msg, ...h].slice(0,100)); setLootHtml(msg)
        pendingLoot.current = null; flagsRef.current.lootPending=false; if(!flagsRef.current.betweenWaves) flagsRef.current.paused=false
      })
    }, 0)
  }

  function tryAutoEquip(item: Item){
    const badge = `<span class='rarity r-${(item as any).rarity.key}'>${(item as any).rarity.label}</span>`
    if(item.slot==='weapon'){
      const baseMsg = `Vous trouvez une <b>${item.name}</b> ${badge} <span class='pill dps'>DPS ${(item as any).dps}</span>`
      presentLootChoice(item, baseMsg)
    } else {
      const stat = (['att','pv','def','vit'] as const).find(k=> (item as any)[k]!==undefined)!
      const val = (item as any)[stat] as number
      const label = {att:'ATT', pv:'PV', def:'DEF', vit:'VIT'}[stat]
      const cls = {att:'pill att', pv:'pill hp', def:'pill def', vit:'pill vit'}[stat]
      const baseMsg = `Vous trouvez un <b>${slotName(item.slot)}</b> ${badge} <span class='${cls}'>${label} +${val}${stat==='vit'?'%':''}</span>`
      presentLootChoice(item, baseMsg)
    }
  }

  // Equip
  function applyItem(item: Item){
    const h = heroRef.current, eq = equipRef.current
    if(item.slot==='weapon'){
      h.weapon = { name:item.name, dps:(item as any).dps, rarity:(item as any).rarity }
      const rk = (item as any).rarity?.key
      h.firstHitBonusPending = (rk==='legendary'||rk==='mythic')
    } else {
      (eq as any)[item.slot] = item
      h.att = eq.helm?.att||0; h.def = eq.legs?.def||0; h.vit = eq.boots?.vit||0
      h.hp = Math.min(h.hp, h.maxHP)
    }
    updateUI()
    setEquipmentUpdate(prev => prev + 1) // Force la mise à jour de l'interface d'équipement
  }

  // Investir des points de compétence
  function investSkillPoint(skillType: 'att' | 'def' | 'pv' | 'vit') {
    const h = heroRef.current
    if (!h.skillPoints || h.skillPoints <= 0) return

    h.skillPoints -= 1

    switch (skillType) {
      case 'att':
        h.baseAtt += 2
        break
      case 'def':
        h.baseDef += 2
        break
      case 'pv':
        h.baseHP += 5
        h.hp = Math.min(h.hp + 5, h.maxHP) // Ajouter les PV actuels aussi
        break
      case 'vit':
        h.baseVit += 1
        break
    }

    updateUI()

    // Sauvegarder après investissement
    if (isAuthenticated) {
      const characterData = {
        level: h.level,
        xp: h.xp,
        xpNext: h.xpNext,
        baseHP: h.baseHP,
        baseAtt: h.baseAtt,
        baseDef: h.baseDef,
        baseVit: h.baseVit,
        skillPoints: h.skillPoints || 0,
        currentHP: h.hp,
        currentWave: waveRef.current,
        equipment: { ...equipRef.current, weapon: h.weapon }
      }
      
      saveCharacter(characterData)
    }
  }

  // ====== Canvas rendering helpers ======
  function roundRect(ctx:CanvasRenderingContext2D, x:number,y:number,w:number,h:number,r:number, fill:boolean, stroke:boolean){
    const rr = {tl:r,tr:r,br:r,bl:r}
    ctx.beginPath()
    ctx.moveTo(x + rr.tl, y)
    ctx.lineTo(x + w - rr.tr, y)
    ctx.quadraticCurveTo(x+w, y, x+w, y+rr.tr)
    ctx.lineTo(x+w, y+h-rr.br)
    ctx.quadraticCurveTo(x+w, y+h, x+w-rr.br, y+h)
    ctx.lineTo(x+rr.bl, y+h)
    ctx.quadraticCurveTo(x, y+h, x, y+h-rr.bl)
    ctx.lineTo(x, y+rr.tl)
    ctx.quadraticCurveTo(x, y, x+rr.tl, y)
    ctx.closePath(); if(fill) ctx.fill(); if(stroke) ctx.stroke()
  }

  function drawBar(ctx:CanvasRenderingContext2D, x:number,y:number,w:number,h:number,perc:number,color:string){
    ctx.fillStyle = '#0b0f16'; roundRect(ctx,x,y,w,h,6,true,false)
    ctx.fillStyle = color; roundRect(ctx,x,y,Math.max(0, w*perc),h, 6,true,false)
    ctx.strokeStyle = '#1f2937'; roundRect(ctx,x,y,w,h,6,false,true)
  }

  function textCenter(ctx:CanvasRenderingContext2D, t:string, x:number, y:number, size=12, color='#e5e7eb'){
    ctx.fillStyle = color; ctx.font = `${size}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(t, x, y)
  }

  function shadowEllipse(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,a:number){
    ctx.save(); ctx.globalAlpha=a; ctx.fillStyle='#000'; ctx.beginPath(); ctx.ellipse(x,y,w/2,h/2,0,0,Math.PI*2); ctx.fill(); ctx.restore()
  }

  function drawHeroSprite(ctx:CanvasRenderingContext2D, x:number, y:number, t:number, weaponName:string, hasHelm:boolean){
    const bob = Math.sin(t*2.2)*2
    const w=42,h=62
    const grad = ctx.createLinearGradient(0,y-h+bob,0,y+bob)
    grad.addColorStop(0,'#7dd3fc'); grad.addColorStop(1,'#38bdf8')
    ctx.fillStyle=grad; roundRect(ctx,x-w/2,y-h+bob,w,h,12,true,false)
    ctx.strokeStyle='rgba(18,30,46,.9)'; ctx.lineWidth=2; roundRect(ctx,x-w/2,y-h+bob,w,h,12,false,true)
    ctx.fillStyle='#0b1220'; ctx.beginPath(); ctx.arc(x-8, y-38+bob, 3, 0, Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(x+8, y-38+bob, 3, 0, Math.PI*2); ctx.fill()
    if(hasHelm){ ctx.fillStyle='#94a3b8'; roundRect(ctx,x-w/2,y-h+bob,w,14, 10,true,false); ctx.fillStyle='#cbd5e1'; ctx.fillRect(x-12,y-h+2+bob,24,3) }
    const wn = (weaponName||'').toLowerCase();
    ctx.save(); ctx.translate(x + w/2 - 4, y - 40 + bob + Math.sin(t*8)*2); ctx.rotate(-0.15 + Math.sin(t*4)*0.06)
    if(wn.includes('épée')||wn.includes('epee')||wn.includes('hache')){
      ctx.fillStyle='#e5e7eb'; ctx.fillRect(-2,-20,4,28); ctx.fillStyle='#9ca3af'; ctx.fillRect(-6,6,12,4); ctx.fillStyle='#cbd5e1'; ctx.fillRect(-3,-24,6,6) }
    else if(wn.includes('arc')){ ctx.strokeStyle='#b45309'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(0,-4,16,-1.2,1.2); ctx.stroke(); ctx.lineWidth=1; ctx.strokeStyle='#e5e7eb'; ctx.beginPath(); ctx.moveTo(-15,-6); ctx.lineTo(15,-2); ctx.stroke() }
    else { ctx.fillStyle='#a16207'; ctx.fillRect(-2,-22,4,34); ctx.fillStyle='#f59e0b'; ctx.beginPath(); ctx.arc(0,-24,6,0,Math.PI*2); ctx.fill() }
    ctx.restore()
  }

  function drawMonsterSprite(ctx:CanvasRenderingContext2D, mon:any, x:number, y:number, t:number, hitFlash:number){
    const wob = Math.sin(t*2.0+1.3)*2.5
    const w=56,h=54
    if(hitFlash>0){ ctx.save(); ctx.globalCompositeOperation='screen'; ctx.fillStyle = `rgba(255,255,255,${hitFlash})`; ctx.fillRect(x-w/2-8, y-h-8+wob, w+16, h+16); ctx.restore() }
    const g = ctx.createLinearGradient(0, y-h+wob, 0, y+wob);
    g.addColorStop(0,'#fbbf24'); g.addColorStop(1,'#f59e0b')
    ctx.fillStyle=g; roundRect(ctx,x-w/2,y-h+wob,w,h,16,true,false)
    ctx.strokeStyle='rgba(60,30,0,.5)'; ctx.lineWidth=2; roundRect(ctx,x-w/2,y-h+wob,w,h,16,false,true)
    ctx.fillStyle='#0b1220'; ctx.beginPath(); ctx.arc(x-10, y-30+wob, 3, 0, Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(x+10, y-30+wob, 3, 0, Math.PI*2); ctx.fill(); ctx.fillRect(x-6, y-20+wob, 12, 3)
    if(mon && mon.effects){ if(mon.effects.find((e:any)=>e.type==='burn')){ ctx.fillStyle='rgba(239,68,68,0.10)'; roundRect(ctx,x-w/2,y-h+wob,w,h, 16,true,false) } if(mon.effects.find((e:any)=>e.type==='freeze')){ ctx.fillStyle='rgba(59,130,246,0.12)'; roundRect(ctx,x-w/2,y-h+wob,w,h, 16,true,false) } if(mon.effects.find((e:any)=>e.type==='shock')){ ctx.fillStyle='rgba(250,204,21,0.10)'; roundRect(ctx,x-w/2,y-h+wob,w,h, 16,true,false) } }
  }

  function drawChip(ctx:CanvasRenderingContext2D, text:string, x:number, y:number, colorBg:string, colorFg:string){
    ctx.font = '11px system-ui'; const padX = 6; const tw = ctx.measureText(text).width; const w = tw + padX*2, h = 16;
    ctx.fillStyle = colorBg; roundRect(ctx, x - w/2, y - h, w, h, 6, true, false); ctx.fillStyle = colorFg; ctx.textAlign = 'center'; ctx.fillText(text, x, y-4)
  }

  // statuses
  function addStatus(target:any, type:'burn'|'freeze'|'shock', data:any){
    const existing = target.effects?.find((e:any)=>e.type===type)
    if(existing){ existing.duration = data.duration; if(type==='burn'){ existing.tickTimer=0; existing.damagePerTick=data.damagePerTick } return }
    const eff:any = { type, duration:data.duration }
    if(type==='burn'){ eff.tickEvery=0.5; eff.tickTimer=0; eff.damagePerTick=data.damagePerTick }
    target.effects = target.effects || []; target.effects.push(eff)
  }

  function applyDamage(target:any, amount:number, options:any={}){
    const h = heroRef.current
    if(amount<=0) return
    if(target===h){
      if(h.shield>0){ const used = Math.min(h.shield, amount); h.shield-=used; amount-=used }
      if(amount>0){ h.hp -= amount; if(h.hp<0) h.hp=0; FX.vignette = Math.min(0.6, FX.vignette + (amount/Math.max(1,h.maxHP))*0.9) }
      h.noHitTimer=0
    } else {
      target.hp -= amount
      const c = canvasRef.current!
      const w = c.width, hgt = c.height
      const groundY = hgt*0.75
      const mX = w*0.72, mY = groundY - 50
      const isCrit = options.crit===true
      if(options.type!=='burn'){
        FX.shake += isCrit ? 3.5 : 1.8
        FX.hitFlash = Math.min(0.12, FX.hitFlash + (isCrit?0.08:0.05))
        FX.particles.push(...Array.from({length:isCrit?18:10}).map(()=>({
          x:mX, y:mY-26, vx: rand(-90,90), vy: rand(-140,-60), g:220, life: rand(0.35, 0.6), color: isCrit?'#fde047':'#f59e0b' })))
      }
      FX.dmgTexts.push({ x: mX + rand(-18,18), y: mY-28 + rand(-6,6), vy: rand(28,40), life:0.9, txt: Math.round(amount).toString(), crit:isCrit, color: options.type==='burn' ? '#fca5a5' : (isCrit?'#fde047':'#e5e7eb') })
    }
  }

  function applyStatuses(target:any, dt:number){
    if(!target.effects || target.effects.length===0) return { dmgTakenMult: 1, dpsMult:1 }
    let dmgTakenMult=1, dpsMult=1
    for(let i=target.effects.length-1;i>=0;i--){
      const e=target.effects[i]; e.duration -= dt
      if(e.type==='burn'){
        e.tickTimer += dt; while(e.tickTimer>=e.tickEvery && e.duration>0){
          e.tickTimer-=e.tickEvery; applyDamage(target, e.damagePerTick, {type:'burn'}) }
      } else if(e.type==='freeze'){ dpsMult = Math.min(dpsMult, 0.8) }
      else if(e.type==='shock'){ dmgTakenMult = Math.max(dmgTakenMult, 1.10) }
      if(e.duration<=0) target.effects.splice(i,1)
    }
    return { dmgTakenMult, dpsMult }
  }

  // ===== Game loop
  useEffect(()=>{
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!
    const resize=()=>{ canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight }
    const ro = new (window as any).ResizeObserver(resize);
    ro.observe(canvas); resize()

    const onKey = (e:KeyboardEvent)=>{
      const f = flagsRef.current
      if(e.code==='Space'){
        if (gameStateRef.current === 'gameover') {
          resetGame()
          return
        }
        if (gameStateRef.current === 'playing') {
          if (f.lootPending) return
          if (f.betweenWaves) {
            f.betweenWaves=false; f.paused=false; return 
          }
          f.paused=!f.paused
        }
      }
      if(e.key==='f'||e.key==='F'){ f.speedMult = f.speedMult===1?2:1 }
      if(e.key==='r'||e.key==='R'){ resetGame() }
      if(e.key==='d'||e.key==='D'){ FX.debug = !FX.debug }
    }
    
    const onCanvasClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      const w = canvas.width
      const h = canvas.height
      
      // Gestion des clics selon l'état du jeu
      if (gameStateRef.current === 'gameover') {
        // Bouton RECOMMENCER sur l'écran de game over
        const bw = 220, bh = 50
        const bx = (w - bw) / 2, by = h/2 + 100
        if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) {
          resetGame()
        }
      } else if (gameStateRef.current === 'playing') {
        // Vérifier les clics sur les boutons de compétences
        for (const button of skillButtonsRef.current) {
          if (button.enabled && 
              x >= button.x && x <= button.x + button.width &&
              y >= button.y && y <= button.y + button.height) {
            investSkillPoint(button.skill)
            break
          }
        }
      }
    }
    
    window.addEventListener('keydown', onKey)
    canvas.addEventListener('click', onCanvasClick)

    function resetGame(){
      const h = heroRef.current
      h.level=1; h.xp=0; h.xpNext=10; h.att=0; h.def=0; h.vit=0;
      h.baseHP=50; h.baseAtt=0; h.baseDef=0; h.baseVit=0; h.skillPoints=0
      h.totalKills=0; h.shield=0; h.noHitTimer=0; h.attackTimer=0;
      h.firstHitBonusPending=false; h.weapon={ name:'Bâton en bois', dps:5, rarity: RARITIES[0] }
      equipRef.current = { helm:null, chest:null, legs:null, boots:null }
      waveRef.current = 1; monsterRef.current = monsterForWave(1); h.hp = h.maxHP
      pendingLoot.current=null; lastSaveRef.current = { wave: 1, kills: 0 }
      setLootHtml(''); setLootHistory([])
      flagsRef.current = { speedMult:1, paused:false, betweenWaves:false, lootPending:false }
      setGameState('playing')
      gameStateRef.current = 'playing'
      setGameOverData(null)
      gameOverDataRef.current = null
      setEquipmentUpdate(prev => prev + 1)
      updateUI()
    }
    

    function draw(ctx:CanvasRenderingContext2D){
      const w = canvas.width, h = canvas.height
      const groundY = h*0.75
      const sx = (FX.shake>0)? rand(-FX.shake, FX.shake) : 0
      const sy = (FX.shake>0)? rand(-FX.shake, FX.shake) : 0
      ctx.clearRect(0,0,w,h); ctx.save(); ctx.translate(sx,sy)
      const bg = ctx.createLinearGradient(0,0,0,h); bg.addColorStop(0,'#0f172a'); bg.addColorStop(0.5,'#0b0e12'); bg.addColorStop(1,'#070a0f'); ctx.fillStyle=bg; ctx.fillRect(0,0,w,h)
      ctx.fillStyle='#0a1220'; ctx.fillRect(0, groundY, w, h-groundY)
      ctx.strokeStyle='#162033'; ctx.lineWidth=2; ctx.globalAlpha=.6; for(let i=0;i<6;i++){ ctx.beginPath(); ctx.moveTo(0, groundY - i*18); ctx.lineTo(w, groundY - i*18); ctx.stroke() } ctx.globalAlpha=1
      const heroX = w*0.22, heroY = groundY - 60
      const mX = w*0.72, mY = groundY - 50
      shadowEllipse(ctx, heroX, groundY-3, 64, 12, 0.28); shadowEllipse(ctx, mX, groundY-3, 72, 14, 0.26)
      const t = performance.now()/1000
      const hro = heroRef.current
      drawHeroSprite(ctx, heroX, heroY, t, hro.weapon.name, !!equipRef.current.helm)
      drawMonsterSprite(ctx, monsterRef.current, mX, mY, t, FX.hitFlash)
      // bars
      drawBar(ctx, heroX-60, heroY-80, 120, 10, hro.hp/hro.maxHP, '#22c55e')
      if(hro.shield>0){ const perc = Math.min(1, hro.shield/Math.max(1,hro.shieldMax)); drawBar(ctx, heroX-60, heroY-68, 120, 6, perc, '#60a5fa') }
      textCenter(ctx, `Héros — ${Math.ceil(hro.hp)}/${hro.maxHP} PV`, heroX, heroY-92, 12, '#cbd5e1')
      textCenter(ctx, `DPS ${hro.dps.toFixed(1)} | DEF ${Math.round(hro.mitigation*100)}% | VIT ${hro.totalVit}%`, heroX, heroY-104, 11, '#9ca3af')
      const mon = monsterRef.current
      drawBar(ctx, mX-60, mY-76, 120, 10, clamp(mon.hp/mon.hpMax,0,1), '#ef4444')
      textCenter(ctx, `Monstre — ${Math.max(0, Math.ceil(mon.hp))}/${mon.hpMax} PV`, mX, mY-88, 12, '#cbd5e1')
      textCenter(ctx, `DPS ${mon.dps.toFixed(1)}`, mX, mY-100, 11, '#9ca3af')
      // status chips
      if(mon.effects?.length){ const map:any = { burn:{icon:'🔥', bg:'#3b0a0a', fg:'#fca5a5'}, freeze:{icon:'❄️', bg:'#0b243b', fg:'#93c5fd'}, shock:{icon:'⚡', bg:'#3b2a0b', fg:'#facc15'} }; const count = mon.effects.length; const gap=8; let x = mX - ((count-1)*(80+gap))/2; for(const e of mon.effects){ const m = map[e.type]|| {icon:'•',bg:'#1f2937',fg:'#e5e7eb'}; const seconds = Math.max(0, e.duration||0).toFixed(1); const label = `${m.icon} ${seconds}s`; drawChip(ctx,label,x,mY-112,m.bg,m.fg); x += 80+gap } }
      // particles
      for(const p of FX.particles){ ctx.fillStyle=p.color; ctx.globalAlpha = Math.max(0, Math.min(1, p.life/0.6)); ctx.fillRect(p.x, p.y, 2, 2) } ctx.globalAlpha=1
      for(const tft of FX.dmgTexts){ ctx.font = tft.crit? 'bold 14px system-ui':'12px system-ui'; ctx.fillStyle = tft.color; ctx.textAlign='center'; ctx.globalAlpha = Math.max(0, tft.life/0.9); ctx.fillText(tft.txt, tft.x, tft.y) } ctx.globalAlpha=1
      textCenter(ctx, `Vague ${waveRef.current}`, w/2, 30, 16, '#e5e7eb')
      ctx.restore()
      if(FX.vignette>0){ const g = ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*0.25, w/2,h/2,Math.max(w,h)*0.7); g.addColorStop(0,'rgba(0,0,0,0)'); g.addColorStop(1,`rgba(124,29,29,${FX.vignette})`); ctx.fillStyle=g; ctx.fillRect(0,0,w,h) }
      // Interface selon l'état du jeu
      if (gameStateRef.current === 'gameover') {
        drawGameOverScreen(ctx)
      } else {
        // Skills panel pendant le jeu
        drawSkillsAndPlay(ctx)
      }
    }

    function drawGameOverScreen(ctx: CanvasRenderingContext2D) {
      const c = canvasRef.current!
      const w = c.width, h = c.height
      
      // Fond semi-transparent rouge
      ctx.fillStyle = 'rgba(50, 0, 0, 0.9)'
      ctx.fillRect(0, 0, w, h)
      
      // Titre Game Over
      textCenter(ctx, 'GAME OVER', w/2, h/2 - 100, 36, '#ef4444')
      textCenter(ctx, 'Votre héros est mort !', w/2, h/2 - 60, 18, '#fbbf24')
      
      // Statistiques de la partie
      const data = gameOverDataRef.current
      if (data) {
        textCenter(ctx, `Vague atteinte: ${data.wave}`, w/2, h/2 - 20, 16, '#93c5fd')
        textCenter(ctx, `Monstres tués: ${data.kills}`, w/2, h/2 + 10, 16, '#86efac')
        textCenter(ctx, `Niveau atteint: ${data.level}`, w/2, h/2 + 40, 16, '#d8b4fe')
      }
      
      // Instructions
      textCenter(ctx, 'Appuyez sur ESPACE pour recommencer', w/2, h/2 + 80, 14, '#e5e7eb')
      
      // Bouton Recommencer
      const bw = 220, bh = 50
      const bx = (w - bw) / 2, by = h/2 + 110
      ctx.fillStyle = '#dc2626'
      roundRect(ctx, bx, by, bw, bh, 10, true, false)
      ctx.strokeStyle = '#ef4444'
      roundRect(ctx, bx, by, bw, bh, 10, false, true)
      textCenter(ctx, 'RECOMMENCER', bx + bw/2, by + 32, 16, '#e5e7eb')
    }

    function drawSkillsAndPlay(ctx:CanvasRenderingContext2D){
      const c = canvasRef.current!; const w=c.width, h=c.height
      const hro = heroRef.current; const f = flagsRef.current
      const panelW = Math.min(360, Math.max(240, w*0.85 < 420 ? w*0.9 : w*0.35))
      const panelH = 48; const panelX = w/2 - panelW/2; const panelY = 44
      ctx.fillStyle='#0b0f16'; roundRect(ctx,panelX,panelY,panelW,panelH, 10,true,false)
      ctx.strokeStyle='#1f2937'; roundRect(ctx,panelX,panelY,panelW,panelH, 10,false,true)
      textCenter(ctx, `Compétences • Points: ${hro.skillPoints||0}`, w/2, panelY + 14, 12, '#cbd5e1')
      
      // Boutons de compétences cliquables
      const labels = [ ['ATT','+2','#fca5a5','att'], ['DEF','+2','#93c5fd','def'], ['PV','+5','#86efac','pv'], ['VIT','+1%','#d8b4fe','vit'] ] as const
      const btnW = (panelW - 20 - 3*8) / 4; const btnH=22; const btnY=panelY+22; let btnX=panelX+10
      
      // Mettre à jour les zones de boutons pour les clics
      skillButtonsRef.current = []
      
      for(let i=0;i<labels.length;i++){
        const canClick = (hro.skillPoints || 0) > 0
        ctx.fillStyle = canClick ? '#111827' : '#0a0e13'
        roundRect(ctx,btnX,btnY,btnW,btnH,6,true,false)
        ctx.strokeStyle = canClick ? '#1f2937' : '#0f1419'
        roundRect(ctx,btnX,btnY,btnW,btnH,6,false,true)
        
        const textColor = canClick ? labels[i][2] : '#4b5563'
        textCenter(ctx, `+${labels[i][0]} (${labels[i][1]})`, btnX+btnW/2, btnY+15, 11, textColor)
        
        // Stocker la zone cliquable
        skillButtonsRef.current.push({
          x: btnX,
          y: btnY,
          width: btnW,
          height: btnH,
          skill: labels[i][3] as 'att' | 'def' | 'pv' | 'vit',
          enabled: canClick
        })
        
        btnX += btnW+8
      }
      
      // Play button
      if(f.betweenWaves){ const isSmall = w<640; const bw = isSmall ? Math.min(420, Math.max(200, w*0.9)) : Math.min(300, Math.max(220, w*0.4)); const bh = isSmall?54:44; const bx=(w-bw)/2; const by=h-bh-(isSmall?16:24); textCenter(ctx, f.lootPending? 'Choisissez votre loot pour continuer' : '(Espace pour continuer)', w/2, by-10, 11, '#9ca3af'); ctx.fillStyle = f.lootPending ? '#374151' : '#065f46'; roundRect(ctx,bx,by,bw,bh, 10,true,false); ctx.strokeStyle = f.lootPending ? '#4b5563' : '#0f766e'; roundRect(ctx,bx,by,bw,bh,10,false,true); textCenter(ctx,'Jouer', bx+bw/2, by+(isSmall?34:28), 14, '#e5e7eb') }
    }

    function gameTick(now:number){
      const f = flagsRef.current
      const h = heroRef.current
      const m = monsterRef.current
      const dt = Math.min(0.05, (now - timersRef.current.last)/1000) * f.speedMult
      timersRef.current.last = now

      // FX decay (toujours actif pour les animations)
      FX.shake = Math.max(0, FX.shake - dt*6)
      FX.hitFlash = Math.max(0, FX.hitFlash - dt*2.5)
      FX.vignette = Math.max(0, FX.vignette - dt*1.6)
      
      // Animations toujours actives
      for(let i=FX.dmgTexts.length-1;i>=0;i--){ const t=FX.dmgTexts[i]; t.y -= t.vy*dt; t.vy = lerp(t.vy, 0, dt*2); t.life -= dt; if(t.life<=0) FX.dmgTexts.splice(i,1) }
      for(let i=FX.particles.length-1;i>=0;i--){ const p=FX.particles[i]; p.vy += p.g*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.life -= dt; if(p.life<=0) FX.particles.splice(i,1) }

      // Logique de jeu seulement si en train de jouer et pas en pause
      if (gameStateRef.current === 'playing' && !f.paused) {
        if(m.hp>0 && h.hp>0){
          const mods = applyStatuses(m, dt)
          const aps = computeAPS(h.totalVit), interval = 1/aps
          h.attackTimer += dt
          while(h.attackTimer>=interval && m.hp>0){
            h.attackTimer -= interval
            const rkW = h.weapon.rarity?.key
            let baseDps = h.weapon.dps
            let hit = (baseDps + h.totalAtt) / aps
            if((rkW==='legendary'||rkW==='mythic') && h.firstHitBonusPending) { hit += 100/aps; h.firstHitBonusPending=false }
            const isCrit = rollCrit(h.totalAtt); if(isCrit) hit *= 1.5
            hit *= mods.dmgTakenMult
            applyDamage(m, hit, {crit:isCrit})
            // procs
            const eq = equipRef.current
            const isLM = (rk?:string)=> rk==='legendary'||rk==='mythic'
            if(isLM(eq.helm?.rarity?.key) && Math.random()<0.12) addStatus(m,'burn',{duration:3,damagePerTick:(0.2*hit)/6})
            if(isLM(eq.boots?.rarity?.key) && Math.random()<0.08) addStatus(m,'freeze',{duration:2})
            if(isLM(eq.legs?.rarity?.key) && Math.random()<0.08) addStatus(m,'shock',{duration:2})
          }
          const dmgIn = (m.dps * mods.dpsMult) * (1 - h.mitigation)
          applyDamage(h, dmgIn*dt)
          h.noHitTimer += dt; if(h.noHitTimer>=5) h.shield = h.shieldMax;
          if(h.shield>h.shieldMax) h.shield=h.shieldMax
          if(h.hp<=0) {
            h.hp=0
            console.log('💀 Héros mort détecté! HP:', h.hp, 'État actuel:', gameStateRef.current)
            // Déclencher l'écran de game over
            const gameOverInfo = {
              wave: waveRef.current,
              kills: h.totalKills || 0,
              level: h.level
            }
            setGameOverData(gameOverInfo)
            gameOverDataRef.current = gameOverInfo
            setGameState('gameover')
            gameStateRef.current = 'gameover'
            
            // Sauvegarde et fin de partie quand le héros meurt
            if (isAuthenticated) {
              const characterData = {
                level: h.level,
                xp: h.xp,
                xpNext: h.xpNext,
                baseHP: h.baseHP,
                baseAtt: h.baseAtt,
                baseDef: h.baseDef,
                baseVit: h.baseVit,
                skillPoints: h.skillPoints || 0,
                currentHP: h.maxHP, // Réinitialiser les PV pour la prochaine partie
                currentWave: 1, // Remettre à la vague 1
                equipment: { ...equipRef.current, weapon: h.weapon }
              }
              
              saveProgress({
                maxWave: waveRef.current,
                kills: h.totalKills || 0,
                character: characterData
              })
              
              endGame()
            }
            
            // Ne pas arrêter la boucle - continuer pour le rendu
          }
          if(m.hp<=0){
            // victoire
            FX.particles.push(...Array.from({length:28}).map(()=>({
              x:canvas.width*0.72, y:canvas.height*0.75-70, vx: rand(-90,90), vy: rand(-140,-60), g:220, life: rand(0.35,0.6), color:'#fde047' })))
            h.xp += 1; (h as any).skillPoints = ((h as any).skillPoints||0) + 1
            h.totalKills = (h.totalKills || 0) + 1
            if(h.xp>=h.xpNext){ h.level++; h.xp=0;
              h.xpNext=Math.round(h.xpNext*1.35); h.baseAtt+=1; if(h.level%2===0) h.baseDef+=1; if(h.level%3===0) h.baseVit+=1; (h as any).skillPoints=((h as any).skillPoints||0)+5; h.hp=h.maxHP }
            // loot
            if(Math.random()<0.75){ const slots: Item['slot'][] = ['weapon','helm','chest','legs','boots']; const it = genItem(slots[Math.floor(Math.random()*slots.length)])
              const badge = `<span class='rarity r-${(it as any).rarity.key}'>${(it as any).rarity.label}</span>`
              if(it.slot==='weapon') presentLootChoice(it, `Vous trouvez une <b>${it.name}</b> ${badge} <span class='pill dps'>DPS ${(it as any).dps}</span>`)
              else { const stat = (['att','pv','def','vit'] as const).find(k=> (it as any)[k]!==undefined)!; const val=(it as any)[stat]; const label={att:'ATT',pv:'PV',def:'DEF',vit:'VIT'}[stat]; const cls={att:'pill att',pv:'pill hp',def:'pill def',vit:'pill vit'}[stat]; presentLootChoice(it, `Vous trouvez un <b>${slotName(it.slot as any)}</b> ${badge} <span class='${cls}'>${label} +${val}${stat==='vit'?'%':''}</span>`) }
            } else { setLootHtml('Pas de loot cette fois…') }
            // prochaine vague
            waveRef.current++; h.hp=h.maxHP; h.shield=h.shieldMax; h.noHitTimer=0; monsterRef.current = monsterForWave(waveRef.current); f.paused=true; f.betweenWaves=true
            
            // Sauvegarde automatique après chaque vague
            if (isAuthenticated && (waveRef.current - lastSaveRef.current.wave >= 1 || h.totalKills - lastSaveRef.current.kills >= 5)) {
              const characterData = {
                level: h.level,
                xp: h.xp,
                xpNext: h.xpNext,
                baseHP: h.baseHP,
                baseAtt: h.baseAtt,
                baseDef: h.baseDef,
                baseVit: h.baseVit,
                skillPoints: h.skillPoints || 0,
                currentHP: h.hp,
                currentWave: waveRef.current,
                equipment: { ...equipRef.current, weapon: h.weapon }
              }
              
              saveProgress({
                maxWave: waveRef.current,
                kills: h.totalKills || 0,
                character: characterData
              }).then(() => {
                lastSaveRef.current = { wave: waveRef.current, kills: h.totalKills || 0 }
              })
            }
          }
        }
      } // Fin de la condition gameState === 'playing'
      
      // Rendu toujours actif (même en menu/game over)
      draw(ctx)
      updateUI()
      requestAnimationFrame(gameTick)
    }

    requestAnimationFrame(gameTick)
    return ()=>{ 
      window.removeEventListener('keydown', onKey)
      canvas.removeEventListener('click', onCanvasClick)
      ro.disconnect() 
    }
  }, [])

  // Sidebar React UI
  return (
    <div className="wrap">
      <div className="stage"><canvas id="game" ref={canvasRef}/></div>
      <aside>
        <div className="equip">
          <h3>Héros</h3>
          <div className="stat"><span>Niveau</span><span>{ui.level}</span></div>
          <div className="stat"><span>XP</span><span>{ui.xp}/{ui.xpNext}</span></div>
          <div className="stat"><span>Vague</span><span>{ui.wave}</span></div>
          <div className="stat"><span>PV</span><span>{ui.hp}</span></div>
          <div className="stat"><span>DPS</span><span>{ui.dps}</span></div>
          <div className="stat"><span>DEF</span><span>{ui.def}</span></div>
          <div className="stat"><span>VIT</span><span>{ui.vit}</span></div>
          <div className="stat"><span>CRIT</span><span>{ui.crit}</span></div>
        </div>
        <div className="equip">
          <h3>Équipement Actuel</h3>
          <div className="equipment-grid">
            <div className="equipment-slot">
              <span className="slot-label">Arme:</span>
              <div className="item-display">
                {heroRef.current?.weapon ? (
                  <div className={`item-name rarity r-${heroRef.current.weapon.rarity?.key || 'common'}`}>
                    {heroRef.current.weapon.name}
                    <div className="item-stats">DPS: {heroRef.current.weapon.dps}</div>
                  </div>
                ) : (
                  <span className="no-item">Aucune arme</span>
                )}
              </div>
            </div>
            
            <div className="equipment-slot">
              <span className="slot-label">Casque:</span>
              <div className="item-display">
                {equipRef.current?.helm ? (
                  <div className={`item-name rarity r-${equipRef.current.helm.rarity?.key || 'common'}`}>
                    {equipRef.current.helm.name}
                    <div className="item-stats">ATT: +{equipRef.current.helm.att}</div>
                  </div>
                ) : (
                  <span className="no-item">Aucun casque</span>
                )}
              </div>
            </div>
            
            <div className="equipment-slot">
              <span className="slot-label">Plastron:</span>
              <div className="item-display">
                {equipRef.current?.chest ? (
                  <div className={`item-name rarity r-${equipRef.current.chest.rarity?.key || 'common'}`}>
                    {equipRef.current.chest.name}
                    <div className="item-stats">PV: +{equipRef.current.chest.pv}</div>
                  </div>
                ) : (
                  <span className="no-item">Aucun plastron</span>
                )}
              </div>
            </div>
            
            <div className="equipment-slot">
              <span className="slot-label">Jambières:</span>
              <div className="item-display">
                {equipRef.current?.legs ? (
                  <div className={`item-name rarity r-${equipRef.current.legs.rarity?.key || 'common'}`}>
                    {equipRef.current.legs.name}
                    <div className="item-stats">DEF: +{equipRef.current.legs.def}</div>
                  </div>
                ) : (
                  <span className="no-item">Aucunes jambières</span>
                )}
              </div>
            </div>
            
            <div className="equipment-slot">
              <span className="slot-label">Bottes:</span>
              <div className="item-display">
                {equipRef.current?.boots ? (
                  <div className={`item-name rarity r-${equipRef.current.boots.rarity?.key || 'common'}`}>
                    {equipRef.current.boots.name}
                    <div className="item-stats">VIT: +{equipRef.current.boots.vit}%</div>
                  </div>
                ) : (
                  <span className="no-item">Aucunes bottes</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="equip">
          <h3>Derniers loots</h3>
          <div className="log" dangerouslySetInnerHTML={{__html: lootHtml}} />
        </div>
        <div className="equip">
          <h3>Historique des loots</h3>
          <div className="log">{lootHistory.map((l,i)=>(<div key={i} dangerouslySetInnerHTML={{__html:l}}/>))}</div>
        </div>
      </aside>
    </div>
  )
}

export default Game
