/* Baú de Vocabulário V2.7 — aplicativo 100% client-side, sem bibliotecas e sem rede. */
(() => {
  'use strict';
  const TIER_LABEL = { common: 'Comum', intermediate: 'Intermediária', rare: 'Avançada' };
  const POS_LABEL = { adjective: 'Adjetivo', adverb: 'Advérbio', noun:'Substantivo', phrasal:'Phrasal verb' };
  const POS_PLURAL = { adjective:'Adjetivos', adverb:'Advérbios', noun:'Substantivos', phrasal:'Phrasal Verbs' };
  const phrasals = window.BauPhrasals;
  const phrasalWords = phrasals?.words || [];
  const TOPICS = [...(window.BAU_NOUN_TOPICS || []).map(({id,label,tier})=>({id,label,tier,pos:'noun'})), ...(window.BAU_MODIFIER_TOPICS || []).map(({id,label,pos})=>({id,label,pos})), ...(phrasals?.topics || [])];
  const topicById = new Map(TOPICS.map(t=>[t.id,t]));
  const TIER_ORDER = ['common', 'intermediate', 'rare'];
  const LEGACY_POS = ['adjective', 'adverb', 'noun'];
  const POS_ORDER = [...LEGACY_POS, ...(phrasalWords.length?['phrasal']:[])];
  const STORE_KEY = 'bau-de-vocabulario-v2-state';
  const LEGACY_STORE_KEY = 'bau-de-vocabulario-v1-state';
  const DAY = 86_400_000;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const escapeHTML = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normalize = (s) => String(s ?? '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[–—-]/g, ' ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const simpleDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const fmt = v => Number(v || 0).toLocaleString('pt-BR');
  const visual = window.BauVisual;
  const sentenceModel = window.BauSentences;
  const imageMode = type => visual?.isMode(type) || false;
  const imageOf = (w, topics=[],logic='any') => visual?.imageFor(w,topics,logic) || null;
  const imagePercent = n => n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
  const imageIcon = '<svg class="coverage-image-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m4 17 5-5 4 4 3-3 5 5"/></svg>';
  const imageProgress = (c,label) => `<div class="image-coverage-bar" role="progressbar" aria-label="${escapeHTML(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${c.percent}" aria-valuetext="${fmt(c.approved)} de ${fmt(c.total)} · ${imagePercent(c.percent)}"><span style="width:${c.percent}%"></span></div>`;

  // Um banco por classe e por faixa; preserva a ocorrência de menor dificuldade.
  const excluded = new Set([
    'adjective:certainly-not','adjective:latecomer','adjective:ashamed-looking',
    'adjective:unlikely-looking','adjective:accurate-looking','adjective:shy-looking',
    'adjective:ordinary-looking','adjective:professional-looking','adjective:expensive-looking',
    'adjective:sustainable-looking','adjective:sturdy-looking','adjective:resilient-looking',
    'adjective:secluded-looking','adjective:lenient-looking','adjective:leniently-worded',
    'adjective:weak-minded','adjective:brightly-colored','adjective:roughly-made','adjective:averse-to-change','adjective:wryly-humored','adjective:beleaguered-looking','adjective:lackadaisical-looking','adjective:underrated-looking',
    'adverb:nimblely','adverb:seldomly','adverb:everyday','adverb:makeshiftly','adverb:miserly','adverb:muffledly','adverb:distraughtly','adverb:anguishedly',
    'adverb:such','adverb:long-term','adverb:without doubt','adverb:several times',
    'adverb:for example','adverb:at least','adverb:at most','adverb:in general','adverb:in addition'
  ]);
  const words = [];
  const wordMap = new Map();
  for (const pos of LEGACY_POS) for (const tier of TIER_ORDER) {
    const block = window.BAU_RAW?.[pos]?.[tier] || '';
    for (const rawLine of block.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || !line.includes('|')) continue;
      const [rawEn, ...ptPieces] = line.split('|');
      const en = rawEn.trim().toLowerCase();
      const id = `${pos}:${en}`;
      if (!en || excluded.has(id)) continue;
      const pts = ptPieces.join('|').split(';').map(x => x.trim()).filter(Boolean);
      if (!pts.length) continue;
      if (wordMap.has(id)) {
        const original = wordMap.get(id);
        const seen = new Set(original.pt.map(normalize));
        for (const t of pts) if (!seen.has(normalize(t))) { original.pt.push(t); seen.add(normalize(t)); }
      } else {
        const word = { id, en, pt: [...new Set(pts)], pos, tier };
        words.push(word); wordMap.set(id, word);
      }
    }
  }
  // Substantivos temáticos: cada entrada é única pelo inglês e pode estar em vários assuntos.
  // A faixa mais comum prevalece quando uma palavra se repete em temas diferentes.
  for (const topic of window.BAU_NOUN_TOPICS || []) {
    if (!topicById.has(topic.id)) continue;
    for (const rawLine of topic.data.split(/\r?\n/)) {
      const line = rawLine.trim(); if (!line.includes('|')) continue;
      const [rawEn, ...ptPieces] = line.split('|');
      const en = rawEn.trim().toLowerCase(), pts = ptPieces.join('|').split(';').map(x=>x.trim()).filter(Boolean);
      if (!en || !pts.length) continue;
      const id = `noun:${en}`;
      if (wordMap.has(id)) {
        const w = wordMap.get(id);
        if (!w.topics.includes(topic.id)) w.topics.push(topic.id);
        if (TIER_ORDER.indexOf(topic.tier) < TIER_ORDER.indexOf(w.tier)) w.tier=topic.tier;
        const seen = new Set(w.pt.map(normalize));
        for (const pt of pts) if (!seen.has(normalize(pt))) {w.pt.push(pt);seen.add(normalize(pt));}
      } else {
        const w = {id,en,pt:pts,pos:'noun',tier:topic.tier,topics:[topic.id]};
        words.push(w); wordMap.set(id,w);
      }
    }
  }
  words.forEach(w=>{if(!w.topics) w.topics=[];});
  for(const t of window.BAU_MODIFIER_TOPICS || []) for(const en of t.words){
    const w=wordMap.get(`${t.pos}:${en}`); if(w&&!w.topics.includes(t.id))w.topics.push(t.id);
  }
  for (const word of phrasalWords) {
    words.push(word);
    wordMap.set(word.id, word);
  }
  const topicWords = new Map(TOPICS.map(t=>[t.id,words.filter(w=>w.topics.includes(t.id))]));
  // Ordenação global: todas as comuns, depois intermediárias, depois avançadas;
  // dentro de cada faixa, classe gramatical e ordem alfabética.
  words.sort((a,b) => TIER_ORDER.indexOf(a.tier)-TIER_ORDER.indexOf(b.tier) || POS_ORDER.indexOf(a.pos)-POS_ORDER.indexOf(b.pos) || a.en.localeCompare(b.en,'en'));
  const normalizedPT = new Map(words.map(w => [w.id, new Set(w.pt.map(normalize))]));
  // Algumas palavras têm usos adjetivais e adverbiais fora desta seleção;
  // não são apropriadas para a pergunta de classe sem uma frase de contexto.
  const ambiguousForClassify = new Set(['last','long','high','low','only','just','still','enough','better','worse','most','least','much','more','less','far','nearby','back','around','left','short','cold','free','wrong','right','pretty','little','half','next','fair','early','late','first','second','well','hard','fast','straight','daily','weekly','monthly','yearly','justly']);
  const ambiguity = new Map();
  words.forEach(w => { const key = normalize(w.en); if (!ambiguity.has(key)) ambiguity.set(key, new Set()); ambiguity.get(key).add(w.pos); });
  const byPTAny = new Map();
  words.forEach(w => { for (const t of w.pt) { const k = `${w.pos}:${normalize(t)}`; if (!byPTAny.has(k)) byPTAny.set(k, new Set()); byPTAny.get(k).add(w.en); } });

  const ORDER_PUZZLES = [
    { noun: 'house', adjectives: ['beautiful', 'small', 'old', 'French', 'wooden'] },
    { noun: 'car', adjectives: ['lovely', 'little', 'red', 'Italian'] },
    { noun: 'table', adjectives: ['nice', 'large', 'round', 'wooden'] },
    { noun: 'jacket', adjectives: ['expensive', 'new', 'black', 'leather'] },
    { noun: 'puppy', adjectives: ['cute', 'tiny', 'brown'] },
    { noun: 'dress', adjectives: ['elegant', 'long', 'white', 'cotton'] },
    { noun: 'castle', adjectives: ['huge', 'ancient', 'gray', 'stone'] },
    { noun: 'vase', adjectives: ['pretty', 'small', 'blue', 'Japanese'] },
    { noun: 'insect', adjectives: ['strange', 'tiny', 'green'] },
    { noun: 'painting', adjectives: ['wonderful', 'old', 'French'] },
    { noun: 'watch', adjectives: ['beautiful', 'new', 'silver'] },
    { noun: 'bag', adjectives: ['nice', 'old', 'black', 'leather'] },
    { noun: 'building', adjectives: ['amazing', 'large', 'modern', 'American'] },
    { noun: 'musician', adjectives: ['lovely', 'young', 'Brazilian'] },
    { noun: 'hair', adjectives: ['beautiful', 'long', 'straight', 'black'] },
    { noun: 'shoes', adjectives: ['ugly', 'small', 'brown'] },
    { noun: 'cake', adjectives: ['great', 'big', 'round'] },
    { noun: 'dog', adjectives: ['cute', 'small', 'old', 'brown'] },
    { noun: 'cabin', adjectives: ['cozy', 'little', 'wooden'] },
    { noun: 'scarf', adjectives: ['elegant', 'long', 'blue', 'silk'] },
    { noun: 'teapot', adjectives: ['tiny', 'old', 'Chinese'] },
    { noun: 'box', adjectives: ['new', 'small', 'round', 'wooden'] },
    { noun: 'palace', adjectives: ['wonderful', 'huge', 'ancient', 'Italian'] },
    { noun: 'mirror', adjectives: ['beautiful', 'large', 'oval', 'glass'] },
    { noun: 'shirt', adjectives: ['simple', 'small', 'white', 'cotton'] },
    { noun: 'lamp', adjectives: ['modern', 'large', 'black', 'metallic'] },
    { noun: 'sofa', adjectives: ['comfortable', 'big', 'new', 'brown'] },
    { noun: 'chair', adjectives: ['lovely', 'small', 'wooden'] },
    { noun: 'notebook', adjectives: ['beautiful', 'small', 'purple'] },
    { noun: 'bicycle', adjectives: ['great', 'new', 'blue'] },
    { noun: 'garden', adjectives: ['beautiful', 'large', 'green'] },
    { noun: 'ball', adjectives: ['small', 'old', 'round', 'red'] },
    { noun: 'door', adjectives: ['large', 'old', 'brown', 'wooden'] },
    { noun: 'coat', adjectives: ['nice', 'long', 'black', 'woolen'] },
    { noun: 'cup', adjectives: ['pretty', 'little', 'pink', 'glass'] }
  ];
  // Adjetivos seguem a convenção aproximada: opinião → tamanho → idade → formato
  // → cor → origem → material → finalidade. Existem exceções reais e variações naturais.
  const validPuzzles = ORDER_PUZZLES.filter(p => p.adjectives.every(a => wordMap.has(`adjective:${a.toLowerCase()}`)));

  const defaultState = () => ({ overrides:{},stats:{},cards:{},daily:{},history:[],filters:{quizTopics:[],flashTopics:[],libraryTopics:[],quizTopicLogic:'any',flashTopicLogic:'any',libraryTopicLogic:'any',quizScope:'active',quizTier:'all',flashTier:'all'},theme:'dark',lastQuizAudit:null,sentences:sentenceModel.defaults() });
  function readState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || localStorage.getItem(LEGACY_STORE_KEY));
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) return {
        overrides: raw.overrides && typeof raw.overrides === 'object' ? raw.overrides : {},
        stats: raw.stats && typeof raw.stats === 'object' ? raw.stats : {},
        cards: raw.cards && typeof raw.cards === 'object' ? raw.cards : {},
        daily: raw.daily && typeof raw.daily === 'object' ? raw.daily : {},
        history: Array.isArray(raw.history) ? raw.history.slice(-5000) : [],
        filters: {...defaultState().filters,...(raw.filters && typeof raw.filters==='object' ? raw.filters : {})},
        theme: raw.theme === 'light' ? 'light' : 'dark',
        lastQuizAudit: raw.lastQuizAudit && Array.isArray(raw.lastQuizAudit.records) ? raw.lastQuizAudit : null,
        sentences: sentenceModel.restore(raw.sentences)
      };
    } catch (e) { /* Sessão nova se dados locais estiverem corrompidos. */ }
    return defaultState();
  }
  let state = readState();
  let currentPage = 'home';
  let listLimit = 70;
  let rankLimit = 65;
  let session = null;
  let flashQueue = [];
  let flashIndex = 0;
  let currentFlash = null;
  let toastTimer = null;
  let modalOnConfirm = null;
  let skipChipClickUntil = 0;
  const trackingQuiz = () => session && (session.exhaustive || session.types.some(imageMode));

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      toast('Não foi possível salvar no armazenamento local. Faça um backup.', true);
      return false;
    }
  }
  function replaceState(next) {
    const previous = state;
    state = next;
    if (save()) return true;
    state = previous;
    return false;
  }
  const active = w => Object.hasOwn(state.overrides, w.id) ? state.overrides[w.id] === true : w.tier === 'common';
  const activeWords = (pos = 'all') => words.filter(w => active(w) && (pos === 'all' || w.pos === pos));
  const statOf = id => state.stats[id] || { correct: 0, wrong: 0 };
  const totalAttempts = () => Object.values(state.stats).reduce((sum, s) => sum + (Number(s.correct)||0) + (Number(s.wrong)||0), 0);
  const totalCorrect = () => Object.values(state.stats).reduce((sum, s) => sum + (Number(s.correct)||0), 0);
  const accuracy = () => totalAttempts() ? Math.round(100 * totalCorrect() / totalAttempts()) : 0;
  function masteryOf(id) {
    const s=statOf(id), c=Number(s.correct)||0, e=Number(s.wrong)||0, n=c+e, pct=n?c/n:0;
    if (c>=12 && pct>=.90) return {key:'mastered',label:'Dominada',pct:Math.round(pct*100)};
    if (c>=6 && pct>=.80) return {key:'strong',label:'Quase dominada',pct:Math.round(pct*100)};
    if (n>0) return {key:'learning',label:'Em aprendizagem',pct:Math.round(pct*100)};
    return {key:'new',label:'Não estudada',pct:0};
  }
  const mastered = () => words.filter(w=>masteryOf(w.id).key==='mastered').length;
  const topicMatch = (w, ids, logic='any') => !ids?.length || (logic==='all' ? ids.every(id=>w.topics.includes(id)) : ids.some(id=>w.topics.includes(id)));
  const selectedTopics = key => Array.isArray(state.filters[key+'Topics']) ? state.filters[key+'Topics'].filter(id=>topicById.has(id)) : [];
  const sectionPos = key => $('#'+({quiz:'quizPos',flash:'flashPos',library:'wordPos'}[key])).value;
  const visibleTopics = key => {const pos=sectionPos(key),classify=key==='quiz'&&$('#quizMode').value==='classify';return TOPICS.filter(t=>(t.pos===pos || (pos==='all'&&(key==='library'||t.pos!=='phrasal'))) && !(classify&&t.pos==='noun'));};
  const effectiveTopics = key => {const visible=new Set(visibleTopics(key).map(t=>t.id));return selectedTopics(key).filter(id=>visible.has(id));};
  const sessionTier = key => TIER_ORDER.includes(state.filters[key+'Tier'])?state.filters[key+'Tier']:'all';
  const topicLogic = key => state.filters[key+'TopicLogic']==='all' ? 'all' : 'any';
  // Só a tela Praticar usa o escopo temporário. Não modifica ativações individuais.
  const quizScope = () => state.filters.quizScope === 'all' ? 'all' : 'active';
  const filteredActiveWords = (pos,section) => {
    const pool = section === 'quiz' && quizScope() === 'all' ? words : activeWords();
    const ids=effectiveTopics(section), tier=sessionTier(section);
    return pool.filter(w => (w.pos===pos || (pos==='all'&&w.pos!=='phrasal')) && (tier==='all'||w.tier===tier) && topicMatch(w,ids,topicLogic(section)));
  };
  function sortByScore(a,b,method) {
    const A=statOf(a.id),B=statOf(b.id), nA=(A.correct||0)+(A.wrong||0),nB=(B.correct||0)+(B.wrong||0);
    const accA=nA?A.correct/nA:0,accB=nB?B.correct/nB:0;
    if(method==='most')return (B.correct||0)-(A.correct||0) || accB-accA || a.en.localeCompare(b.en);
    if(method==='least')return (A.correct||0)-(B.correct||0) || a.en.localeCompare(b.en);
    if(method==='accuracy')return accB-accA || (B.correct||0)-(A.correct||0) || a.en.localeCompare(b.en);
    if(method==='recent')return (B.lastAttempt||0)-(A.lastAttempt||0) || (B.correct||0)-(A.correct||0);
    if(method==='alpha')return a.en.localeCompare(b.en,'en');
    return TIER_ORDER.indexOf(a.tier)-TIER_ORDER.indexOf(b.tier) || POS_ORDER.indexOf(a.pos)-POS_ORDER.indexOf(b.pos) || a.en.localeCompare(b.en,'en');
  }
  function streak() {
    let d = new Date();
    if (!(state.daily[simpleDate(d)] > 0)) d.setDate(d.getDate() - 1);
    let count = 0;
    while (state.daily[simpleDate(d)] > 0) { count++; d.setDate(d.getDate() - 1); if (count > 3650) break; }
    return count;
  }
  function noteAnswer(question, correct, creditedWord = question.word) {
    const ids = question.type === 'order' ? question.puzzle.adjectives.map(a=>`adjective:${a.toLowerCase()}`) : [creditedWord.id];
    const timestamp=Date.now();
    for(const id of ids) {
      const old=state.stats[id]||{correct:0,wrong:0};
      const st={...old};
      st[correct?'correct':'wrong']=(Number(st[correct?'correct':'wrong'])||0)+1;
      st.currentStreak=correct?(Number(st.currentStreak)||0)+1:0;
      st.bestStreak=Math.max(Number(st.bestStreak)||0,st.currentStreak);
      st.lastAttempt=timestamp;
      if (imageMode(question.type)) {
        const field=correct?'visualCorrect':'visualWrong';
        st[field]=(Number(st[field])||0)+1;
        const modeField=question.type==='image-write'?'visualWrite':'visualChoice';
        st[modeField+(correct?'Correct':'Wrong')]=(Number(st[modeField+(correct?'Correct':'Wrong')])||0)+1;
        st.lastVisual=timestamp;
      }
      if(correct)st.lastCorrect=timestamp;else st.lastWrong=timestamp;
      state.stats[id]=st;
      state.history.push({id,correct,type:question.type,time:timestamp,...(imageMode(question.type)?{presentedId:question.word.id,response:session?.selectedResponse||'',creditedId:correct?creditedWord.id:null,sense:question.image.sense}: {})});
    }
    if(state.history.length>5000)state.history=state.history.slice(-5000);
    const today=simpleDate();state.daily[today]=(Number(state.daily[today])||0)+1;
    save();
  }
  function toast(message, isBad = false) {
    const t = $('#toast'); t.textContent = message; t.classList.toggle('bad', isBad); t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3100);
  }
  function confirmAction(title, message, callback) {
    $('#modalTitle').textContent = title; $('#modalText').textContent = message;
    modalOnConfirm = callback; $('#confirmModal').classList.remove('hidden'); $('#modalCancel').focus();
  }
  const group = (pos, tier) => words.filter(w => w.pos === pos && w.tier === tier);
  function setGroup(pos, tier, enabled) {
    group(pos, tier).forEach(w => { state.overrides[w.id] = enabled; });
    save(); renderGlobal(); renderSettings(); renderLibrary();
    if (currentPage === 'flash') startFlash();
    if (currentPage === 'ranking') renderRanking();
    renderQuizAvailability();
    toast(`${POS_PLURAL[pos]} ${TIER_LABEL[tier].toLowerCase()}s: ${enabled ? 'ativados' : 'desativados'}.`);
  }
  function setSingle(id, on) {
    const w = wordMap.get(id); if (!w) return;
    state.overrides[id] = on; save();
    renderGlobal(); renderSettings(); renderLibrary();
    if (currentPage === 'flash') startFlash();
    if (currentPage === 'ranking') renderRanking();
    renderQuizAvailability();
  }
  const labels = { home: 'Visão geral', quiz: 'Praticar', flash: 'Flashcards', library: 'Meu vocabulário', ranking:'Placar de palavras', stats: 'Estatísticas', settings: 'Configurações', images:'Imagens e créditos',
    sentences: 'Sentence Chest', 'sentence-settings': 'Configurar frases', 'sentence-stats': 'Estatísticas de frases' };
  const sentenceView = sentenceModel.mount({
    getState: () => state.sentences,
    update: sentences => replaceState({ ...state, sentences }),
    shuffle, fmt, escapeHTML, normalize, confirmAction
  });
  function openPage(page) {
    if (!labels[page]) return;
    currentPage = page;
    $$('.page').forEach(el => el.classList.toggle('active', el.id === `page-${page}`));
    $$('.nav-btn').forEach(el => el.classList.toggle('active', el.dataset.pageGo === page));
    $('#crumb').textContent = labels[page];
    $('#sidebar').classList.remove('open'); document.body.classList.remove('menu-open');
    if (page === 'home') renderHome();
    else if (page === 'quiz') renderQuizAvailability();
    else if (page === 'library') renderLibrary();
    else if (page === 'settings') renderSettings();
    else if (page === 'stats') renderStats();
    else if (page === 'ranking') renderRanking();
    else if (page === 'flash') startFlash();
    else if (page === 'images') visual.renderCoverage();
    else if (page === 'sentences') sentenceView.renderPractice();
    else if (page === 'sentence-settings') sentenceView.renderSettings();
    else if (page === 'sentence-stats') sentenceView.renderStats();
    if (page.startsWith('sentence')) {
      const heading = $(`#page-${page} h1`);
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function renderGlobal() {
    const a = activeWords().length;
    $('#sidebarActive').textContent = fmt(a);
    $('#sidebarBar').style.width = `${Math.round(100 * a / (words.length || 1))}%`;
  }
  function statCard(iconName, color, label, value, foot) {
    return `<div class="stat-card"><div class="stat-icon ${color}">${icon(iconName)}</div><div class="stat-label">${label}</div><div class="stat-number">${value}</div><div class="stat-foot">${foot}</div></div>`;
  }
  function renderHome() {
    const count = activeWords().length;
    $('#homeStats').innerHTML = [
      statCard('book', '', 'Palavras no baú', fmt(words.length), `${fmt(words.filter(w=>w.pos==='noun').length)} substantivos · ${fmt(words.filter(w=>w.pos==='adjective').length)} adjetivos · ${fmt(words.filter(w=>w.pos==='adverb').length)} advérbios${phrasalWords.length?` · ${fmt(phrasalWords.length)} sentidos de phrasal verbs`:''}`),
      statCard('spark', 'mint', 'Ativas para estudar', fmt(count), 'Você decide o que aparece'),
      statCard('target', 'peach', 'Precisão nos treinos', `${accuracy()}%`, `${fmt(totalAttempts())} respostas registradas`),
      statCard('flame', 'blue', 'Sequência de estudo', `${streak()} dia${streak()===1?'':'s'}`, 'Dias seguidos com prática')
    ].join('');
    $('#homeLevels').innerHTML = TIER_ORDER.map(tier => {
      const a = words.filter(w => w.tier === tier && active(w)).length;
      const total = words.filter(w => w.tier === tier).length;
      return `<div><div class="tier-row-top"><strong>${TIER_LABEL[tier]}</strong><span>${fmt(a)} / ${fmt(total)} ativas</span></div><div class="tier-bar ${tier}"><span style="width:${total?100*a/total:0}%"></span></div></div>`;
    }).join('');
  }
  const scoreChip = w => { const m=masteryOf(w.id);return `<span class="mastery-badge ${m.key}">${m.label}</span>`; };
  const topicShort = w => w.topics.length ? `<span class="word-topics">${w.topics.slice(0,2).map(t=>escapeHTML(topicById.get(t)?.label||t)).join(' · ')}${w.topics.length>2?' +'+(w.topics.length-2):''}</span>` : '';
  function topicPicker(target) {
    const place=$('#'+target+'TopicPicker');if(!place)return;
    const old=place.querySelector('details'),wasOpen=old?.open||false, search=old?.querySelector('input')?.value||'', scroll=old?.querySelector('.topic-grid')?.scrollTop||0;
    const chosen=effectiveTopics(target), available=visibleTopics(target), tier=target==='library'?$('#wordTier').value:sessionTier(target);
    const visibility=$('#wordState').value,allQuiz=quizScope()==='all';
    const count=t=>(topicWords.get(t.id)||[]).filter(w=>(tier==='all'||w.tier===tier)&&(target==='quiz'?allQuiz||active(w):target==='flash'?active(w):visibility==='all'||active(w)===(visibility==='on'))).length;
    const sections=POS_ORDER.map(pos=>{const ts=available.filter(t=>t.pos===pos);if(!ts.length)return '';return `<div class="topic-class-heading">${POS_PLURAL[pos]} · ${ts.length} assuntos</div>${ts.map(t=>`<button class="topic-chip ${chosen.includes(t.id)?'selected':''}" type="button" aria-pressed="${chosen.includes(t.id)}" data-topic-toggle="${target}" data-topic="${t.id}"><span>${escapeHTML(t.label)}</span><small>${fmt(count(t))}</small></button>`).join('')}`;}).join('');
    place.innerHTML=`<details class="topic-picker" ${wasOpen?'open':''}><summary><span>▦ &nbsp; ${chosen.length?`${chosen.length} assunto${chosen.length!==1?'s':''} selecionado${chosen.length!==1?'s':''}`:'Todos os assuntos'} </span><span class="topic-picker-chevron">⌄</span></summary><div class="topic-picker-inner"><div class="topic-picker-tools"><input class="topic-search" data-topic-search="${target}" placeholder="Pesquisar entre ${available.length} assuntos..." aria-label="Pesquisar assuntos" type="search" value="${escapeHTML(search)}"><button type="button" class="mini-btn" data-topic-clear="${target}">Limpar seleção</button></div><div class="topic-grid">${sections}</div><small class="topic-hint">Os números mostram as palavras elegíveis por assunto. OU reúne temas; E exige todos os temas na mesma palavra (classes diferentes não têm interseção).</small></div></details>`;
    if(search)refreshPickerFilter(place.querySelector('input'));place.querySelector('.topic-grid').scrollTop=scroll;
  }
  function renderAllPickers(){['quiz','library','flash'].forEach(topicPicker);}
  function refreshPickerFilter(input) {
    const terms=normalize(input.value),container=input.closest('.topic-picker');
    container?.querySelectorAll('.topic-chip').forEach(el=>{el.classList.toggle('hidden',!normalize(topicById.get(el.dataset.topic)?.label).includes(terms));});
  }
  function renderLibrary() {
    topicPicker('library');
    const count=activeWords().length;
    $('#libraryTotals').innerHTML=`<div class="library-pill"><strong>${fmt(words.length)}</strong> palavras no banco</div><div class="library-pill"><strong>${fmt(count)}</strong> ativas</div><div class="library-pill"><strong>${fmt(words.filter(w=>w.pos==='noun').length)}</strong> substantivos</div><div class="library-pill"><strong>${fmt(mastered())}</strong> dominadas</div>`;
    const query=normalize($('#wordSearch').value);
    const pos=$('#wordPos').value,tier=$('#wordTier').value,visibility=$('#wordState').value;
    const imageFilter=$('#wordImage').value,masteryFilter=$('#wordMastery').value,topics=effectiveTopics('library'),logic=topicLogic('library');
    const listImage=w=>imageOf(w,topics,logic);
    const match=words.filter(w=>(imageFilter==='all'||(imageFilter==='with'?!!listImage(w):(w.pos==='noun'||w.pos==='phrasal')&&!listImage(w)))&&(pos==='all'||w.pos===pos)&&(tier==='all'||w.tier===tier)&&(visibility==='all'||active(w)===(visibility==='on'))&&(!query||normalize(w.en).includes(query)||w.pt.some(t=>normalize(t).includes(query)))&&topicMatch(w,topics,logic)&&(masteryFilter==='all'||masteryOf(w.id).key===masteryFilter));
    const sort=$('#wordSort').value;
    if(sort!=='frequency')match.sort((a,b)=>sortByScore(a,b,sort));
    const shown=match.slice(0,listLimit);
    let lastTier=null;
    $('#wordRows').innerHTML=shown.length?shown.map(w=>{
      const header=sort==='frequency'&&lastTier!==w.tier?`<div class="word-group-heading"><span>✦ &nbsp; ${TIER_LABEL[w.tier].toUpperCase()}</span><small>Faixa pedagógica aproximada</small></div>`:'';
      lastTier=w.tier;
      const st=statOf(w.id);
      const hasImage=!!listImage(w), imageLabel=hasImage?'Com imagem disponível':'Sem imagem disponível';
      const badge=w.pos!=='noun'&&w.pos!=='phrasal'?'':hasImage?`<button type="button" class="visual-badge word-image-state" data-word-detail="${escapeHTML(w.id)}" title="${imageLabel}" aria-label="${imageLabel}: ${escapeHTML(w.en)}. Ver imagem e histórico">${imageIcon}</button>`:`<span class="word-image-state no-image" role="img" title="${imageLabel}" aria-label="${imageLabel}: ${escapeHTML(w.en)}">${imageIcon}<span aria-hidden="true">−</span></span>`;
      return header+`<div class="word-row v2-word-row"><div><div class="word-main"><strong class="word-name">${escapeHTML(w.en)}</strong>${badge}<button type="button" class="word-sound" data-speak="${escapeHTML(w.id)}" aria-label="Ouvir ${escapeHTML(w.en)}">${icon('sound')}</button></div><div class="word-translation" title="${escapeHTML(w.pt.join('; '))}">${escapeHTML(w.pt.slice(0,3).join(' · '))}</div>${topicShort(w)}</div><div class="word-class"><span class="pill ${w.pos}">${POS_LABEL[w.pos]}</span></div><span class="pill ${w.tier}">${TIER_LABEL[w.tier]}</span><button class="score-cell" data-word-detail="${escapeHTML(w.id)}" title="Ver histórico detalhado"><strong class="correct-count">✓ ${fmt(st.correct)}</strong><span class="wrong-count">✕ ${fmt(st.wrong)}</span>${scoreChip(w)}</button><button class="toggle ${active(w)?'on':''}" type="button" data-word-toggle="${escapeHTML(w.id)}" role="switch" aria-checked="${active(w)}" aria-label="${active(w)?'Desativar':'Ativar'} ${escapeHTML(w.en)}${w.pos==='phrasal'?' · '+escapeHTML(w.pt[0]):''}"></button></div>`;
    }).join(''):`<div class="empty-state"><h3>Nenhuma palavra encontrada</h3><p>Ajuste os filtros, a combinação de temas ou suas palavras ativas.</p></div>`;
    $('#wordListingCount').textContent=`Exibindo ${fmt(shown.length)} de ${fmt(match.length)} palavras`;
    $('#loadMoreWords').classList.toggle('hidden',match.length<=listLimit);
  }
  const settingsMembers = topicId => {const tier=$('#settingsTopicTier').value;return (topicWords.get(topicId)||[]).filter(w=>tier==='all'||w.tier===tier);};
  function setTopicGroup(topicId,enabled) {
    const topic=topicById.get(topicId);if(!topic)return;
    const members=settingsMembers(topicId);members.forEach(w=>{state.overrides[w.id]=enabled;});
    save();renderGlobal();renderHome();renderSettings();renderLibrary();renderQuizAvailability();
    if(currentPage==='flash')startFlash();if(currentPage==='ranking')renderRanking();
    toast(`${topic.label}: ${enabled?'ativadas':'desativadas'} ${fmt(members.length)} palavras.`);
  }
  function renderTopicSettings(){
    const needle=normalize($('#settingsTopicSearch').value),tier=$('#settingsTopicTier').value,pos=$('#settingsTopicPos').value;
    const available=TOPICS.filter(t=>(pos==='all'||t.pos===pos)&&settingsMembers(t.id).length&&normalize(t.label).includes(needle));
    const coverage=visual.coverageFor(words,TOPICS), byTopic=new Map(coverage.categories.map(t=>[t.id,t]));
    const summary=`<section class="noun-visual-summary" aria-label="Cobertura visual dos substantivos"><div class="noun-visual-summary-top"><h3>${imageIcon} Cobertura visual dos substantivos</h3><strong>${imagePercent(coverage.percent)}</strong></div><p><b>${fmt(coverage.approved)}</b> com imagem · <b>${fmt(coverage.missing)}</b> sem imagem · <b>${fmt(coverage.total)}</b> substantivos no total</p>${imageProgress(coverage,'Cobertura visual global dos substantivos')}<div class="noun-visual-summary-stats"><span><b>${fmt(coverage.categoriesWithImages)}/${fmt(coverage.categories.length)}</b> categorias com imagens</span><span><b>${fmt(coverage.categoriesAt85)}</b> com pelo menos 85%</span><span><b>${fmt(coverage.categoriesComplete)}</b> com cobertura integral</span></div></section>`;
    $('#topicSettings').innerHTML=available.length?POS_ORDER.map(p=>{const ts=available.filter(t=>t.pos===p);if(!ts.length)return '';return `<div class="topic-settings-heading"><strong>${POS_PLURAL[p]}</strong><span>${ts.length} assuntos</span></div>`+(p==='noun'?summary:'')+ts.map(t=>{
      const a=settingsMembers(t.id),on=a.filter(active).length;
      const c=byTopic.get(t.id),coverageHTML=c?`<div class="topic-image-coverage"><div class="topic-image-label"><span>${imageIcon} Cobertura visual</span><strong>${fmt(c.approved)}/${fmt(c.total)} (${imagePercent(c.percent)})</strong></div>${imageProgress(c,'Cobertura visual: '+t.label)}${tier==='all'?'':'<small>Todas as frequências da categoria</small>'}</div>`:'';
      return `<div class="topic-setting-card" data-topic-card="${t.id}"><div class="topic-setting-top"><div><span class="tiny-topic">${POS_LABEL[t.pos].toUpperCase()} · ${tier==='all'?'TODAS AS FAIXAS':TIER_LABEL[tier].toUpperCase()}</span><h4>${escapeHTML(t.label)}</h4></div><span class="topic-count" aria-label="Palavras ativadas">${fmt(on)} / ${fmt(a.length)} ativas</span></div><div class="topic-progress"><span style="width:${a.length?on/a.length*100:0}%"></span></div>${coverageHTML}<div class="topic-setting-actions"><button type="button" class="mini-btn" data-topic-group="${t.id}|on">+ Ativar grupo</button><button type="button" class="mini-btn" data-topic-group="${t.id}|off">− Desativar</button><button type="button" class="mini-btn" data-topic-view="${t.id}">Ver palavras →</button></div></div>`;
    }).join('');}).join(''):`<div class="empty-state"><h3>Nenhum assunto encontrado</h3><p>Tente outra busca ou faixa.</p></div>`;
  }
  function renderSettings(){
    $('#settingTotal').innerHTML=`<strong>${fmt(activeWords().length)}</strong> de ${fmt(words.length)} ativas`;
    $('#groupSettings').innerHTML=POS_ORDER.map(pos=>`<div class="group-panel"><div class="group-title"><div class="group-icon ${pos==='adverb'?'adv':pos==='noun'?'noun':''}">${pos==='adjective'?'Aa':pos==='adverb'?'↗':'▦'}</div><div><h3>${POS_PLURAL[pos]}</h3><small>${fmt(words.filter(w=>w.pos===pos).length)} palavras no banco</small></div></div>${TIER_ORDER.map(tier=>{const a=group(pos,tier),on=a.filter(active).length;return `<div class="group-tier"><div><div class="group-tier-title">${TIER_LABEL[tier]}</div><div class="group-tier-note">${fmt(on)} de ${fmt(a.length)} ativas</div></div><div class="group-tier-controls"><button class="mini-btn" type="button" data-group="${pos}|${tier}|on">Ativar tudo</button><button class="mini-btn" type="button" data-group="${pos}|${tier}|off">Desativar</button></div></div>`;}).join('')}</div>`).join('');
    renderTopicSettings();
  }
  function rankingWords() {
    const q=normalize($('#rankSearch').value),pos=$('#rankPos').value,tier=$('#rankTier').value;
    const mode=$('#rankVisual').value,method=$('#rankSort').value;
    const topic = pos==='phrasal' ? $('#rankTopic').value : 'all';
    const visualClass=w=>w.pos==='noun'||w.pos==='phrasal';
    const matches=w=>mode==='with'?!!imageOf(w):mode==='without'?visualClass(w)&&!imageOf(w):mode==='never'?visualClass(w)&&!visual.visualStats(statOf(w.id)).attempts:mode==='difficult'?visual.visualStats(statOf(w.id)).wrong>0:mode==='visual'?visualClass(w):true;
    return words.filter(w=>matches(w)&&(pos==='all'||pos===w.pos)&&(topic==='all'||w.topics.includes(topic))&&(tier==='all'||tier===w.tier)&&(!q||normalize(w.en).includes(q)||w.pt.some(t=>normalize(t).includes(q)))).sort((a,b)=>{
      if(mode==='difficult')return visual.visualStats(statOf(b.id)).wrong-visual.visualStats(statOf(a.id)).wrong||a.en.localeCompare(b.en);
      if(mode==='visual'){
        const A=visual.visualStats(statOf(a.id)),B=visual.visualStats(statOf(b.id)),sort=method;
        return (sort==='recent'?B.last-A.last:sort==='least'?A.correct-B.correct:sort==='accuracy'?(B.attempts?B.correct/B.attempts:0)-(A.attempts?A.correct/A.attempts:0):B.correct-A.correct)||a.en.localeCompare(b.en);
      }
      return sortByScore(a,b,method);
    });
  }
  function renderRanking(){
    const phrasalRank = $('#rankPos').value==='phrasal';
    const topicSelect = $('#rankTopic');
    topicSelect.hidden = !phrasalRank;
    const rankTopic = topicSelect.value;
    const collection = phrasalRank ? phrasalWords.filter(w=>rankTopic==='all'||w.topics.includes(rankTopic)) : words;
    const stats = collection.map(w=>statOf(w.id));
    const attempted = stats.filter(s=>(s.correct||0)+(s.wrong||0)>0).length;
    const correct = phrasalRank ? stats.reduce((sum,s)=>sum+(Number(s.correct)||0),0) : totalCorrect();
    const attempts = phrasalRank ? stats.reduce((sum,s)=>sum+(Number(s.correct)||0)+(Number(s.wrong)||0),0) : totalAttempts();
    $('#rankSummary').innerHTML=[
      statCard('target','','Palavras praticadas',fmt(attempted),`de ${fmt(collection.length)} ${phrasalRank?'nesta seleção':'no banco'}`),
      statCard('check','mint','Dominadas',fmt(collection.filter(w=>masteryOf(w.id).key==='mastered').length),'12+ acertos · 90%+ precisão'),
      statCard('spark','peach','Quase dominadas',fmt(collection.filter(w=>masteryOf(w.id).key==='strong').length),'6+ acertos · 80%+ precisão'),
      statCard('chart','blue','Acertos nos quizzes',fmt(correct),`${fmt(attempts)} tentativas totais`)
    ].join('');
    const visualTotals=(phrasalRank?stats:Object.values(state.stats)).reduce((sum,s)=>{const v=visual.visualStats(s);sum.correct+=v.correct;sum.wrong+=v.wrong;return sum;},{correct:0,wrong:0});
    $('#rankSummary').insertAdjacentHTML('beforeend',statCard('grid','mint','Reconhecimento visual',`${visualTotals.correct+visualTotals.wrong?Math.round(100*visualTotals.correct/(visualTotals.correct+visualTotals.wrong)):0}%`,`${fmt(visualTotals.correct)} acertos · ${fmt(visualTotals.wrong)} erros por imagem`));
    const all=rankingWords(),shown=all.slice(0,rankLimit);
    $('#rankRows').innerHTML=shown.map((w,i)=>{
      const st=['visual','difficult','never'].includes($('#rankVisual').value)?visual.visualStats(statOf(w.id)):statOf(w.id),n=(st.correct||0)+(st.wrong||0),pct=n?Math.round(100*(st.correct||0)/n):0;
      return `<div class="rank-row"><span class="rank-index">${fmt(i+1).padStart(2,'0')}</span><div class="rank-word"><button type="button" data-word-detail="${escapeHTML(w.id)}" class="rank-word-name">${escapeHTML(w.en)}</button><span>${escapeHTML(w.pt.slice(0,2).join(' · '))} ${w.topics.length?' · '+escapeHTML((topicById.get(w.topics[0])||{}).label||''):''}</span></div><div class="rank-numbers"><strong>✓ ${fmt(st.correct)}</strong><span>✕ ${fmt(st.wrong)} · ${pct}%</span></div><div class="rank-mastery">${['visual','never','difficult'].includes($('#rankVisual').value)?`<span class="mastery-badge">${n?`Visual: ${pct}%`:'Nunca praticada visualmente'}</span>`:scoreChip(w)}</div><button class="toggle ${active(w)?'on':''}" type="button" data-word-toggle="${escapeHTML(w.id)}" role="switch" aria-checked="${active(w)}" aria-label="${active(w)?'Desativar':'Ativar'} ${escapeHTML(w.en)}${w.pos==='phrasal'?' · '+escapeHTML(w.pt[0]):''}"></button></div>`;
    }).join('')||`<div class="empty-state"><h3>Nenhuma palavra encontrada</h3><p>Altere a pesquisa ou os filtros.</p></div>`;
    $('#rankCount').textContent=`Exibindo ${fmt(shown.length)} de ${fmt(all.length)} palavras`;
    $('#moreRanks').classList.toggle('hidden',shown.length>=all.length);
  }
  function openWordDetail(id) {
    const w=wordMap.get(id);if(!w)return;
    const st=statOf(id),m=masteryOf(id),n=(st.correct||0)+(st.wrong||0),history=state.history.filter(e=>e.id===id).slice(-24).reverse();
    const fdate=x=>Number(x)?new Date(x).toLocaleString('pt-BR'):'Ainda não registrado';
    $('#wordDetailContent').innerHTML=`<span class="eyebrow small">HISTÓRICO INDIVIDUAL</span><h2 id="wordDetailTitle">${escapeHTML(w.en)}</h2><p>${escapeHTML(w.pt.join(' · '))}</p><div class="detail-tags"><span class="pill ${w.pos}">${POS_LABEL[w.pos]}</span><span class="pill ${w.tier}">${TIER_LABEL[w.tier]}</span>${scoreChip(w)}</div>${w.topics.length?`<p class="detail-topics">Assuntos: ${w.topics.map(t=>escapeHTML(topicById.get(t)?.label||t)).join(' · ')}</p>`:''}<div class="detail-numbers"><div><strong>${fmt(st.correct)}</strong><span>Acertos no quiz</span></div><div><strong>${fmt(st.wrong)}</strong><span>Erros no quiz</span></div><div><strong>${n?Math.round(100*st.correct/n):0}%</strong><span>Precisão</span></div><div><strong>${fmt(st.flashKnown)}</strong><span>Lembrado nos cards</span></div></div><div class="detail-metadata"><p><b>Sequência atual:</b> ${fmt(st.currentStreak)} · <b>Melhor sequência:</b> ${fmt(st.bestStreak)}</p><p><b>Última tentativa:</b> ${fdate(st.lastAttempt)}</p><p><b>Último acerto:</b> ${fdate(st.lastCorrect)}</p><p><b>Flashcards marcados difíceis:</b> ${fmt(st.flashHard)}</p></div><h3>Últimas tentativas</h3><div class="detail-history">${history.length?history.map(x=>`<div><span class="history-mark ${x.correct?'yes':'no'}">${x.correct?'✓':'✕'}</span><span>${escapeHTML({'write-en':'Digitação PT → EN','write-pt':'Digitação EN → PT','choice-en':'Alternativas PT → EN','choice-pt':'Alternativas EN → PT','image-write':'Imagem → Digitar','image-choice':'Imagem → Múltipla escolha','classify':'Classe gramatical','order':'Ordem de adjetivos'}[x.type]||x.type)}</span><time>${fdate(x.time)}</time></div>`).join(''):'<p>Sem eventos individuais nesta versão. Acertos importados da V1 continuam no placar, mesmo sem data.</p>'}</div><div class="detail-bottom"><button class="btn btn-outline" data-word-toggle="${escapeHTML(w.id)}" aria-checked="${active(w)}">${active(w)?'Desativar palavra':'Ativar palavra'}</button><button class="btn btn-primary" data-speak="${escapeHTML(w.id)}">Ouvir pronúncia ${icon('sound')}</button></div>`;
    $('#wordDetailModal').classList.remove('hidden');$('#wordDetailClose').focus();
    if(w.pos==='phrasal') $('#wordDetailContent .detail-tags').insertAdjacentHTML('afterend', phrasalStudy(w));
    if(w.pos==='noun'||w.pos==='phrasal'){
      const v=visual.visualStats(st),context=currentPage==='library'?effectiveTopics('library'):[],logic=currentPage==='library'?topicLogic('library'):'any';
      const images=visual.imagesFor(w,context,logic);
      const block=document.createElement('section');block.className='visual-detail';
      block.innerHTML=`<h3>Reconhecimento visual</h3><p>${fmt(v.correct)} acertos · ${fmt(v.wrong)} erros · ${v.attempts?Math.round(100*v.correct/v.attempts):0}% de precisão</p><p>Acertos digitando: ${fmt(v.writeCorrect)} · Acertos por alternativas: ${fmt(v.choiceCorrect)}</p><p>Última prática visual: ${fdate(v.last)}</p>${images.length?images.map(image=>`<img loading="lazy" src="${escapeHTML(image.path)}" alt="${escapeHTML(image.translation)}"><p>Sentido: ${escapeHTML(image.translation)}</p>${visual.creditHTML(w.id,image)}`).join(''):'<p>Esta palavra ainda não possui uma imagem aprovada neste contexto.</p>'}`;
      $('#wordDetailContent .detail-bottom').before(block);
    }
  }
  function renderStats(){
    const attempts=totalAttempts();
    $('#statsCards').innerHTML=[
      statCard('target','','Respostas corretas',fmt(totalCorrect()),`${fmt(attempts)} tentativas`),
      statCard('spark','mint','Precisão geral',`${accuracy()}%`,'Somente quizzes'),
      statCard('check','peach','Palavras dominadas',fmt(mastered()),'12+ acertos e ≥90% de precisão'),
      statCard('card','blue','Cartões revisados',fmt(Object.keys(state.cards).length),'Palavras com revisão registrada')
    ].join('');
    const week=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);week.push({label:d.toLocaleDateString('pt-BR',{weekday:'short'}).replace('.',''),date:simpleDate(d),value:Number(state.daily[simpleDate(d)])||0});}
    const max=Math.max(1,...week.map(x=>x.value));
    $('#weeklyBars').innerHTML=week.map(x=>`<div class="week-col"><span class="week-value">${fmt(x.value)}</span><div class="week-bar-wrap"><span class="week-bar" style="height:${100*x.value/max}%"></span></div><span class="week-label" title="${x.date}">${escapeHTML(x.label)}</span></div>`).join('');
    const weak=words.filter(w=>(statOf(w.id).wrong||0)>0).sort((a,b)=>(statOf(b.id).wrong||0)-(statOf(a.id).wrong||0)).slice(0,7);
    $('#weakWords').innerHTML=weak.length?weak.map(w=>`<div class="weak-row"><div><strong>${escapeHTML(w.en)}</strong><small>${escapeHTML(w.pt[0])} · ${POS_LABEL[w.pos]}</small></div><span>${fmt(statOf(w.id).wrong)} erros</span></div>`).join(''):`<p style="font-size:12px;line-height:1.8">Seus erros aparecerão aqui para orientar revisões.</p>`;
    const top=words.filter(w=>(statOf(w.id).correct||0)>0).sort((a,b)=>(statOf(b.id).correct||0)-(statOf(a.id).correct||0)).slice(0,8);
    $('#statsTopWords').innerHTML=top.length?top.map(w=>`<button type="button" class="top-word-card" data-word-detail="${escapeHTML(w.id)}"><span><strong>${escapeHTML(w.en)}</strong><small>${escapeHTML(w.pt[0])}</small></span><b>✓ ${fmt(statOf(w.id).correct)}</b></button>`).join(''):'<p>Após seus primeiros quizzes, suas palavras mais acertadas aparecerão aqui.</p>';
  }
  function phrasalStudy(word) {
    return `<section class="phrasal-study"><h3>Sentido e uso</h3><p>${escapeHTML(word.meaning)}</p><p>${escapeHTML(word.construction)} · ${escapeHTML(word.transitivity)} · ${escapeHTML(word.separability)} · ${word.level} estimado</p><p>${escapeHTML(word.pronouns)}</p><ul>${word.examples.map(example=>`<li><span lang="en-US">${escapeHTML(example.en)}</span><br>${escapeHTML(example.pt)}</li>`).join('')}</ul></section>`;
  }
  // --- Quizzes ------------------------------------------------------------
  function eligiblePuzzles(){const targets=new Set(filteredActiveWords('adjective','quiz').map(w=>w.id));return validPuzzles.filter(p=>{const ws=p.adjectives.map(en=>wordMap.get(`adjective:${en.toLowerCase()}`));return ws.every(w=>quizScope()==='all'||active(w))&&ws.some(w=>targets.has(w.id));});}
  const quizVisualOptions = (word,image) => visual.options(word,image,word.pos==='phrasal'?phrasalWords:words,shuffle);
  function quizCandidates(type,pos){
    if(imageMode(type)){const topics=effectiveTopics('quiz'),logic=topicLogic('quiz');return filteredActiveWords(pos==='phrasal'?'phrasal':'noun','quiz').filter(w=>visual.imagesFor(w,topics,logic).some(image=>type!=='image-choice'||quizVisualOptions(w,image).length>1));}
    if(type==='order')return pos==='adverb'||pos==='noun'||pos==='phrasal'||($('#quizMode').value==='mixed'&&(effectiveTopics('quiz').length||sessionTier('quiz')!=='all'))?[]:eligiblePuzzles();
    if(type==='classify')return pos!=='all'?[]:filteredActiveWords('all','quiz').filter(w=>(w.pos==='adjective'||w.pos==='adverb')&&ambiguity.get(normalize(w.en)).size===1&&!ambiguousForClassify.has(normalize(w.en)));
    return filteredActiveWords(pos,'quiz');
  }
  // Cada grafia inglesa selecionada gera uma questão BASE obrigatória.
  // Homógrafos entre classes são consolidados, mas palavras com o mesmo
  // significado (father/dad) continuam entradas diferentes e nunca se substituem.
  // Phrasal verbs usam o ID do sentido para preservar cartões homógrafos.
  const quizWordKey = word => word.pos==='phrasal' ? word.id : normalize(word.en);
  function exhaustiveUniquePool(mode, pos) {
    const candidates = mode === 'classify' || imageMode(mode) ? quizCandidates(mode, pos) : filteredActiveWords(pos, 'quiz');
    const unique = new Map();
    for (const word of candidates) {
      const key = quizWordKey(word);
      if (key && !unique.has(key)) unique.set(key, word);
    }
    return [...unique.values()];
  }
  // Reforço ADICIONAL para equivalências que compartilham traduções PT:
  // cada reforço conta como pergunta EXTRA, nunca consome uma pergunta-base.
  // Os sinônimos precisam pertencer ao próprio conjunto elegível (incluindo
  // filtro de assunto e escopo só ativos/todos), sem puxar palavras excluídas.
  function synonymExtras(pool, mode) {
    if (mode !== 'write-en' && mode !== 'choice-en' && mode !== 'mixed') return [];
    const meanings = new Map();
    for (const w of pool.filter(word=>word.pos!=='phrasal')) for (const pt of w.pt) {
      const key = `${w.pos}:${normalize(pt)}`;
      if (!normalize(pt)) continue;
      if (!meanings.has(key)) meanings.set(key, {pt,words:new Map()});
      meanings.get(key).words.set(normalize(w.en),w);
    }
    const extras = [];
    for (const [key, group] of meanings) {
      if (group.words.size < 2) continue;
      // Uma revisão contextual por equivalência compartilhada. As demais
      // traduções já têm suas próprias perguntas-base obrigatórias.
      const alternatives = [...group.words.values()].sort((a,b)=>a.en.localeCompare(b.en,'en'));
      const target = alternatives[1];
      extras.push({type:mode==='choice-en'?'choice-en':'write-en',word:target,kind:'synonym-extra',extraKey:key,ptCue:group.pt,variantCount:alternatives.length});
    }
    return extras;
  }
  const auditKey = item => item.type === 'order'
    ? `ordem:${item.puzzle.noun}|${item.puzzle.adjectives.join(',')}`
    : item.kind === 'synonym-extra' ? `extra:${item.extraKey}` : `base:${quizWordKey(item.word)}`;
  function availableTypes(pos,mode){
    const formats = pos==='phrasal'?['image-write','image-choice']:['classify','order'];
    const possible=mode==='mixed'?['write-en','write-pt','choice-en','choice-pt',...formats]:[mode];
    return possible.filter(type=>quizCandidates(type,pos).length>0);
  }
  function renderQuizAvailability() {
    const mode = $('#quizMode').value;
    const posSel = $('#quizPos');
    for (const option of posSel.options) option.disabled = imageMode(mode) && !['noun','phrasal'].includes(option.value);
    if (imageMode(mode)) {
      if (posSel.value!=='phrasal') posSel.value = 'noun';
      posSel.disabled = !phrasalWords.length;
    }
    else if (mode === 'order') { posSel.value = 'adjective'; posSel.disabled = true; }
    else if (mode === 'classify') { posSel.value = 'all'; posSel.disabled = true; }
    else posSel.disabled = false;
    const types = availableTypes(posSel.value, mode);
    const pool = filteredActiveWords(posSel.value,'quiz');
    const basic = pool.length;
    const orderCount = eligiblePuzzles().length;
    const classCount = quizCandidates('classify','all').length;
    const scopeLabel = quizScope()==='all' ? 'da coleção (ativas e inativas)' : 'ativas';
    topicPicker('quiz');
    $('#quizTopicNote').textContent=mode==='order'?'A ordenação usa frases com pelo menos um adjetivo do tema/faixa, acompanhado de outros adjetivos elegíveis pelo escopo.':'Escolha temas da classe selecionada. Sem seleção, todos os assuntos dessa classe entram.';
    const exhaustive = $('#quizLimit').value === 'all';
    const baseCount = mode === 'order' ? orderCount : exhaustiveUniquePool(mode, posSel.value).length;
    const extraCount = exhaustive && mode!=='order' ? synonymExtras(exhaustiveUniquePool(mode,posSel.value),mode).length : 0;
    const removedSameSpelling = mode === 'order' || mode === 'classify' ? 0 : Math.max(0,basic-baseCount);
    const info = mode === 'order' ? `${fmt(orderCount)} combinações disponíveis (${scopeLabel})` : mode === 'classify' ? `${fmt(classCount)} palavras classificáveis (${scopeLabel})` : `${fmt(basic)} palavras ${scopeLabel}`;
    $('#quizAvailable').textContent = exhaustive
      ? `${info} · ${fmt(baseCount)} palavras/desafios obrigatórios + ${fmt(extraCount)} ${extraCount===1?'revisão extra':'revisões extras'} = ${fmt(baseCount+extraCount)} perguntas.`
      : info;
    if(imageMode(mode)) {
      const eligible=quizCandidates(mode,posSel.value).length;
      $('#quizAvailable').textContent=`${fmt(eligible)} de ${fmt(basic)} palavras desta seleção possuem imagens disponíveis${mode==='image-choice'?' e alternativas seguras':''}. ${exhaustive?`${fmt(eligible)} perguntas · sem repetir.`:''}${eligible?'':' Nenhuma sessão visual disponível. Ajuste os filtros ou use um modo textual.'}`;
    }
    $('#quizLimitHelp').textContent = !exhaustive ? 'Escolha quantas perguntas quer responder.'
      : mode === 'order' ? 'Todas as combinações de ordem elegíveis são exibidas uma vez.'
      : `Cobertura integral: nenhuma palavra selecionada perde sua pergunta. Equivalências PT → EN podem gerar revisões extras, sem consumir vagas de outras palavras.${removedSameSpelling ? ` ${removedSameSpelling} homógrafo(s) entre classes consolidados.` : ''}`;
    if(posSel.value==='phrasal'&&exhaustive&&!imageMode(mode)) $('#quizLimitHelp').textContent='Uma pergunta por sentido elegível, sem repetir.';
    if(imageMode(mode)&&exhaustive)$('#quizLimitHelp').textContent='Todas as palavras elegíveis com imagem · sem repetir. Uma pergunta por palavra; falhas técnicas aparecem na auditoria.';
    $('#quizScopeHelp').textContent = quizScope()==='all'
      ? 'Ignora a ativação das palavras apenas neste treino; mantém os assuntos selecionados e seu histórico intactos.'
      : 'Treina apenas palavras ativadas nas Configurações e nos assuntos selecionados.';
    $('#startQuiz').disabled = types.length === 0 || (exhaustive && baseCount === 0);
  }
  function startQuiz(preset) {
    if (preset) { $('#quizMode').value = preset; $('#quizPos').value = preset === 'order' ? 'adjective' : 'all'; }
    renderQuizAvailability();
    const mode = $('#quizMode').value, pos = $('#quizPos').value;
    const types = availableTypes(pos, mode);
    if (!types.length) { toast('Não há palavras neste escopo. Ajuste os assuntos ou a opção Só os ativos/Todos da coleção.', true); return; }
    const exhaustive = $('#quizLimit').value === 'all';
    const queue = exhaustive ? buildExhaustiveQueue(mode, pos, types) : [];
    if (exhaustive && !queue.length) { toast('Não há palavras nesta seleção.', true); return; }
    const baseCount = exhaustive ? queue.filter(q=>q.kind!=='synonym-extra').length : 0;
    const extraCount = exhaustive ? queue.length-baseCount : 0;
    const rawCount = mode === 'order' ? eligiblePuzzles().length : (mode === 'classify' ? quizCandidates('classify',pos).length : filteredActiveWords(pos,'quiz').length);
    session = { mode, pos, scope:quizScope(), exhaustive, queue, baseCount, extraCount,
      limit: exhaustive ? queue.length : Number($('#quizLimit').value), types,
      used: new Set(), usedPuzzles: new Set(), seen: new Set(), usedPortugueseCues:new Set(),
      trail: [], rawCount, technical:[], answeredCount:0, typeBag: [], current: null, number: 0, correct: 0, answered: false, selected: null, missed: [] };
    $('#quizConfig').classList.add('hidden'); $('#quizResults').classList.add('hidden'); $('#quizStage').classList.remove('hidden');
    nextQuestion();
  }
  // A fila é congelada no início: perguntas-base + revisões EXTRA.
  // Nenhum sinônimo pode roubar o espaço de uma palavra obrigatória.
  function buildExhaustiveQueue(mode, pos, types) {
    if (mode === 'order') {
      return shuffle(quizCandidates('order', pos).map(puzzle => ({type:'order', puzzle,kind:'base'})));
    }
    const pool = exhaustiveUniquePool(mode, pos);
    const classifiable = new Set(types.includes('classify') ? quizCandidates('classify', 'all').map(w => w.id) : []);
    const visualCandidates = new Map(types.filter(imageMode).map(type=>[type,new Set(quizCandidates(type,pos).map(word=>word.id))]));
    const base = pool.map(word => {
      const compatible = mode === 'mixed'
        ? types.filter(type => type !== 'order' && (type !== 'classify' || classifiable.has(word.id)) && (!imageMode(type) || visualCandidates.get(type).has(word.id)))
        : [mode];
      return {type:pick(compatible), word,kind:'base'};
    });
    return shuffle([...base,...synonymExtras(pool,mode)]);
  }
  function pickQuestion() {
    if (session.exhaustive) {
      // Defesa extra, mesmo se uma mudança futura inserir duplicatas na fila.
      while (session.queue.length) {
        const item = session.queue.pop();
        const key = auditKey(item);
        if (session.seen.has(key)) continue;
        session.seen.add(key);
        return item.type === 'order'
          ? {...item, orderAnswer: [], orderBank: shuffle(item.puzzle.adjectives)}
          : item;
      }
      return null;
    }
    if (!session.typeBag.length) session.typeBag = shuffle(session.types);
    const type = session.typeBag.pop();
    const pool = quizCandidates(type, session.pos);
    if (!pool.length) return null;
    const used = type === 'order' ? session.usedPuzzles : session.used;
    const remaining = pool.filter(item => !used.has(type === 'order' ? item.noun+'|'+item.adjectives.join(',') : item.id));
    const item = pick(remaining.length ? remaining : pool);
    used.add(type === 'order' ? item.noun+'|'+item.adjectives.join(',') : item.id);
    if (type === 'order') return { type, puzzle: item, orderAnswer: [], orderBank: shuffle(item.adjectives) };
    return { type, word: item };
  }
  // A mesma tradução portuguesa pode corresponder a vários termos EN.
  // Primeiro preferimos um sinônimo PT ainda não usado; na colisão,
  // esclarecemos que o alvo inglês é diferente com uma pista parcial.
  function portugueseCue(question) {
    const word=question.word;
    if (word.pos==='phrasal' || !session.exhaustive) return {text:word.pt[0],hint:'',exact:false};
    const cue = question.kind==='synonym-extra' ? question.ptCue
      : (word.pt.find(pt=>!session.usedPortugueseCues.has(`${word.pos}:${normalize(pt)}`)) || word.pt[0]);
    const key = `${word.pos}:${normalize(cue)}`;
    const repeated = session.usedPortugueseCues.has(key);
    session.usedPortugueseCues.add(key);
    // A pista incentiva variedade, mas não restringe respostas PT → EN.
    const equivalents = byPTAny.get(key) || new Set();
    const exact = equivalents.size>1 || question.kind==='synonym-extra';
    const clue = exact ? ` Dica opcional: experimente a forma com ${word.en.replace(/\s/g,'').length} letras que começa com “${word.en[0].toUpperCase()}”.` : '';
    const intro = question.kind==='synonym-extra' ? 'Revisão extra de sinônimos. ' : repeated ? 'Tradução já vista; tente outra forma se quiser. ' : '';
    return {text:cue,hint:intro+clue,exact};
  }
  function nextQuestion() {
    if (!session) return;
    clearTimeout(session.current?.loadTimer);
    if (session.limit && session.number >= session.limit) { finishQuiz(); return; }
    session.current = pickQuestion();
    if (!session.current) { finishQuiz(); return; }
    session.number++;
    if (trackingQuiz()) session.trail.push({ number:session.number, key:auditKey(session.current), kind:session.current.kind||'base', ptCue:session.current.ptCue||'', en:session.current.type==='order'?session.current.puzzle.adjectives.join(' + '):session.current.word.en, pos:session.current.type==='order'?'order':session.current.word.pos, type:session.current.type, ...(session.current.word?.pos==='phrasal'?{id:session.current.word.id}:{}), correct:null, presented:!imageMode(session.current.type), technicalFailure:false });
    session.answered = false; session.selected = null;
    $('#feedback').classList.add('hidden');
    $('#feedback').classList.remove('error');
    $('#checkAnswer').classList.remove('hidden'); $('#nextQuestion').classList.add('hidden');
    $('#checkAnswer').disabled = false;
    $('#quizCount').textContent = session.limit ? `Pergunta ${session.number} de ${session.limit}` : `Pergunta ${session.number} · modo livre`;
    $('#quizScore').textContent = `${session.correct} acerto${session.correct===1?'':'s'}`;
    $('#quizProgress').style.width = `${session.limit ? (session.number-1)/session.limit*100 : 0}%`;
    const q = session.current;
    $('#questionTier').textContent = q.type === 'order' ? 'ORDEM GRAMATICAL' : q.kind==='synonym-extra' ? 'REVISÃO EXTRA' : TIER_LABEL[q.word.tier].toUpperCase();
    const titleByType = { 'write-en':'DIGITE EM INGLÊS','write-pt':'DIGITE EM PORTUGUÊS','choice-en':'ESCOLHA EM INGLÊS','choice-pt':'ESCOLHA EM PORTUGUÊS','classify':'CLASSE GRAMATICAL','order':'ARRASTE E ORDENE' };
    $('#questionType').textContent = titleByType[q.type];
    $('#questionBody').innerHTML = '';
    const w = q.word;
    if(imageMode(q.type)) { renderVisualQuestion(q); return; }
    if (w && (q.type==='write-en' || q.type==='choice-en')) { const cue=portugueseCue(q); q.ptCue=cue.text; q.ptHint=cue.hint; q.exactTarget=cue.exact; if(session.exhaustive)session.trail[session.trail.length-1].ptCue=cue.text; }
    const phrasalCue = w?.pos==='phrasal' ? (q.type.endsWith('-en')?w.meaning:w.examples[0].en) : '';
    if (q.type === 'write-en') {
      $('#questionPrompt').textContent = q.kind==='synonym-extra' ? `Revisão extra: como se diz “${q.ptCue}” em inglês?` : `Como se diz “${q.ptCue}” em inglês?`;
      $('#questionHelp').textContent = `Digite a tradução do ${POS_LABEL[w.pos].toLowerCase()}. Todas as traduções cadastradas para este significado são aceitas. ${q.ptHint} ${phrasalCue}`;
      $('#questionBody').innerHTML = `<input id="answerInput" type="text" class="write-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Sua resposta em inglês..." aria-label="Resposta em inglês" />`;
      $('#answerInput').focus();
    } else if (q.type === 'write-pt') {
      $('#questionPrompt').textContent = `O que significa “${w.en}”?`;
      $('#questionHelp').textContent = `Escreva em português. Sinônimos cadastrados são aceitos (acentos são opcionais). ${phrasalCue}`;
      $('#questionBody').innerHTML = `<input id="answerInput" type="text" class="write-input" autocomplete="off" placeholder="Sua resposta em português..." aria-label="Resposta em português" />`;
      $('#answerInput').focus();
    } else if (q.type === 'choice-en' || q.type === 'choice-pt') {
      const toEN = q.type === 'choice-en';
      $('#questionPrompt').textContent = toEN ? `Qual é a versão em inglês de “${q.ptCue}”?` : `Qual é o significado de “${w.en}”?`;
      $('#questionHelp').textContent = `Selecione a alternativa correta. ${toEN?q.ptHint:''} ${phrasalCue}`;
      if (w.pos==='phrasal') {
        q.options = phrasals.choices(w, phrasalWords, toEN, normalize, shuffle);
      } else {
        const others = shuffle(words.filter(x => x.pos === w.pos && x.id !== w.id && x.tier === w.tier && (toEN ? normalize(x.en) !== normalize(w.en) : normalize(x.pt[0]) !== normalize(w.pt[0]))));
        const options = [w], usedLabels = new Set([normalize(toEN?w.en:w.pt[0])]);
        for (const other of [...others, ...shuffle(words.filter(x=>x.pos===w.pos && x.tier!==w.tier && x.id !== w.id))]) {
          if (options.length >= 4) break;
          const label = normalize(toEN?other.en:other.pt[0]);
          if (usedLabels.has(label)) continue;
          // Evite alternativas que compartilhem um significado cadastrado.
          if (toEN && normalizedPT.get(other.id).has(normalize(q.ptCue))) continue;
          if (!toEN && normalizedPT.get(w.id).has(normalize(other.pt[0]))) continue;
          usedLabels.add(label); options.push(other);
        }
        q.options = shuffle(options);
      }
      $('#questionBody').innerHTML = `<div class="answer-options">${q.options.map((x,idx)=>`<button type="button" class="option-btn" data-choice="${escapeHTML(x.id)}"><span class="option-letter">${'ABCD'[idx]}</span>${escapeHTML(toEN?x.en:x.pt[0])}</button>`).join('')}</div>`;
    } else if (q.type === 'classify') {
      $('#questionPrompt').textContent = `“${w.en}” é um adjetivo ou um advérbio?`;
      $('#questionHelp').textContent = 'Identifique a classe gramatical mais adequada para a palavra exibida.';
      $('#questionBody').innerHTML = `<div class="answer-options"><button class="option-btn" data-choice="adjective" type="button"><span class="option-letter">A</span>Adjetivo</button><button class="option-btn" data-choice="adverb" type="button"><span class="option-letter">B</span>Advérbio</button></div>`;
    } else if (q.type === 'order') {
      $('#questionPrompt').textContent = `Organize os adjetivos antes de “${q.puzzle.noun}”.`;
      $('#questionHelp').textContent = 'Arraste os cartões da área inferior para a linha de resposta, da esquerda para a direita. Também funciona por toque ou clique.';
      renderOrder();
    }
  }
  function selectQuestionImage(q) {
    const eligible=visual.imagesFor(q.word,effectiveTopics('quiz'),topicLogic('quiz')).filter(image=>q.type!=='image-choice'||quizVisualOptions(q.word,image).length>1);
    return pick(eligible)||null;
  }
  function renderVisualQuestion(q) {
    q.image=q.image||selectQuestionImage(q);
    if(q.image&&trackingQuiz())session.trail[session.trail.length-1].ptCue=q.image.sense;
    q.imageReady=false;
    $('#questionType').textContent=q.type==='image-write'?'IMAGEM · DIGITAR':'IMAGEM · ESCOLHER';
    $('#questionPrompt').textContent=q.word.pos==='phrasal'?'Qual phrasal verb em inglês descreve a cena?':'Qual substantivo em inglês esta imagem representa?';
    $('#questionHelp').textContent=q.type==='image-write'?'Digite em inglês e pressione Enter para verificar.':'Selecione uma alternativa e verifique sua resposta.';
    $('#checkAnswer').disabled=true;
    let answers='<input id="answerInput" class="write-input" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Sua resposta em inglês" aria-label="Resposta em inglês">';
    if(q.type==='image-choice') {
      q.options=q.image?quizVisualOptions(q.word,q.image):[];
      answers=`<div class="answer-options">${q.options.map((w,i)=>`<button type="button" class="option-btn" data-choice="${escapeHTML(w.id)}"><span class="option-letter">${'ABCD'[i]}</span>${escapeHTML(w.en)}</button>`).join('')}</div>`;
      if(q.options.length<4)$('#questionHelp').textContent+=` ${q.options.length} alternativas seguras disponíveis.`;
    }
    $('#questionBody').innerHTML=`<div class="visual-frame"><span class="visual-status" role="status">Carregando imagem…</span><img id="visualQuestionImage" hidden alt="Imagem do desafio visual; identifique o substantivo em inglês" decoding="async"></div><div class="visual-tools"><button type="button" class="btn btn-outline btn-compact" id="zoomQuestionImage" disabled>Ampliar imagem</button><button type="button" class="btn btn-outline btn-compact" id="useTextMode">Usar prática textual acessível</button></div>${answers}`;
    const img=$('#visualQuestionImage');
    const status=$('.visual-status');
    let retries=0;
    img.onload=()=>{
      if(session?.current!==q||q.technicalFailure)return;
      clearTimeout(q.loadTimer);
      q.imageReady=true;img.hidden=false;status.hidden=true;
      $('#checkAnswer').disabled=false;$('#zoomQuestionImage').disabled=false;
      if(trackingQuiz())session.trail[session.trail.length-1].presented=true;
      $('#answerInput')?.focus();
      // Only the next two assets; no API calls, HEAD requests or bulk downloads.
      for(const next of session.queue.slice(-2)) {
        const image=next.word&&(next.image=next.image||selectQuestionImage(next));
        if(image){const preload=new Image();preload.src=image.path;}
      }
    };
    const fail=()=>{
      if(session?.current!==q||q.technicalFailure)return;
      clearTimeout(q.loadTimer);
      if(q.image&&retries++<1){img.src=q.image.path+'?retry=1';q.loadTimer=setTimeout(fail,12000);return;}
      q.technicalFailure=true;
      img.hidden=true;status.hidden=false;
      status.textContent='Não foi possível carregar esta imagem. A palavra ficará como pendência técnica, sem contar como erro.';
      session.technical.push({id:q.word.id,en:q.word.en,reason:'image-load-failed'});
      if(trackingQuiz()){const r=session.trail[session.trail.length-1];r.technicalFailure=true;r.presented=false;}
      session.answered=true;
      $('#checkAnswer').classList.add('hidden');$('#nextQuestion').classList.remove('hidden');$('#nextQuestion').textContent='Continuar sessão';$('#nextQuestion').focus();
    };
    img.onerror=fail;
    if(q.image){img.src=q.image.path;q.loadTimer=setTimeout(fail,12000);}else fail();
    $('#zoomQuestionImage').onclick=()=>{if(!q.imageReady)return;$('#zoomedImage').src=q.image.path;$('#zoomedImage').alt=session.answered?q.image.translation:'Imagem ampliada do desafio visual';$('#imageZoom').showModal();};
    $('#useTextMode').onclick=()=>{
      if(!q.image)return;
      clearTimeout(q.loadTimer);img.onload=null;img.onerror=null;
      q.visualSenseFallback=true;q.type='write-en';q.ptCue=q.image.sense;session.answered=false;
      if(trackingQuiz()){const r=session.trail[session.trail.length-1];r.type='write-en';r.ptCue=q.ptCue;r.presented=true;}
      $('#questionType').textContent='PRÁTICA TEXTUAL ACESSÍVEL';
      $('#questionPrompt').textContent=`Como se diz “${q.ptCue}” em inglês?`;
      $('#questionHelp').textContent='Digite a palavra para este sentido. Esta resposta conta como prática textual.';
      $('#questionBody').innerHTML='<input id="answerInput" class="write-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Sua resposta em inglês" aria-label="Resposta em inglês">';
      $('#checkAnswer').classList.remove('hidden');$('#checkAnswer').disabled=false;$('#nextQuestion').classList.add('hidden');$('#answerInput').focus();
    };
  }
  function renderOrder() {
    const q = session?.current;
    if (!q || q.type !== 'order') return;
    const disabled = session.answered ? 'disabled' : '';
    const chip = (word, zone) => `<button type="button" ${disabled} draggable="${!session.answered}" class="word-chip ${zone==='answer'?'answer-chip':''}" data-chip="${escapeHTML(word)}" data-origin="${zone}" aria-label="${zone==='bank'?'Adicionar':'Retirar'} ${escapeHTML(word)}">${escapeHTML(word)}</button>`;
    $('#questionBody').innerHTML = `<p class="order-note">PADRÃO: opinião → tamanho → idade → formato → cor → origem → material → finalidade</p><div class="order-label">SUA FRASE · ${escapeHTML(q.puzzle.noun)}</div><div class="order-answer" data-zone="answer">${q.orderAnswer.map(x=>chip(x,'answer')).join('') || '<span style="color:#7b87a7;font-size:12px;pointer-events:none">Solte ou clique nas palavras para montar a sequência...</span>'}</div><div class="order-label">PALAVRAS DISPONÍVEIS</div><div class="order-bank" data-zone="bank">${q.orderBank.map(x=>chip(x,'bank')).join('') || '<span style="color:#78b9a5;font-size:12px;pointer-events:none">Todas as palavras foram posicionadas ✓</span>'}</div><div class="order-tiny">Para ajustar, clique em uma palavra na frase e escolha novamente; ou arraste para outra posição.</div>`;
  }
  function moveChip(word, from, to, targetWord=null) {
    const q = session?.current;
    if (!q || q.type !== 'order' || session.answered) return;
    const src = from === 'bank' ? q.orderBank : q.orderAnswer;
    const dst = to === 'bank' ? q.orderBank : q.orderAnswer;
    const idx = src.indexOf(word); if (idx < 0) return;
    src.splice(idx,1);
    if (targetWord && dst.includes(targetWord)) dst.splice(dst.indexOf(targetWord),0,word);
    else dst.push(word);
    renderOrder();
  }
  function selectedResponse() {
    const q = session.current;
    if(q.type==='image-write')return $('#answerInput')?.value.trim()||'';
    if (q.type.startsWith('write-')) return $('#answerInput')?.value.trim() || '';
    if (q.type === 'order') return q.orderAnswer.join('|');
    return session.selected;
  }
  function checkAnswer() {
    if (!session || session.answered) return;
    const q = session.current;
    if(imageMode(q.type)&&!q.imageReady)return;
    const answer = selectedResponse();
    if (!answer) { toast('Responda primeiro para verificar.', true); return; }
    if (q.type === 'order' && q.orderAnswer.length !== q.puzzle.adjectives.length) { toast('Posicione todas as palavras antes de verificar.', true); return; }
    let correct = false, expected = '', detail = '', alternatives = [], creditedWord = q.word;
    if(imageMode(q.type)||q.visualSenseFallback) {
      const forms=visual.forms(q.word,q.image);
      const typed=q.type==='image-choice'?normalize(wordMap.get(answer)?.en||''):normalize(answer);
      correct=forms.includes(typed);
      expected=q.word.en;
      alternatives=(q.image.acceptedAnswers||[]).filter(en=>normalize(en)!==(correct?typed:normalize(q.word.en)));
      if(correct && q.word.pos==='noun') creditedWord=words.find(w=>w.pos==='noun'&&normalize(w.en)===typed)||q.word;
      detail=`Sentido da imagem: ${q.image.translation}. Palavra apresentada: ${q.word.en}.${correct&&creditedWord.id!==q.word.id?` Acerto registrado para ${creditedWord.en}.`:''}`;
      session.selectedResponse=q.type==='image-choice'?(wordMap.get(answer)?.en||''):answer;
    } else if (q.type === 'write-en' && q.word.pos==='phrasal') {
      expected=q.word.en;
      correct=q.word.acceptedEnglish.some(form=>normalize(form)===normalize(answer));
    } else if (q.type === 'write-en') {
      // Aceita toda equivalência cadastrada para a pista PT exibida e a
      // classe da questão, inclusive palavras inativas ou fora do assunto.
      const forms = new Map();
      for (const en of [q.word.en, ...(byPTAny.get(`${q.word.pos}:${normalize(q.ptCue||q.word.pt[0])}`)||[])]) {
        const key = normalize(en);
        if (key && !forms.has(key)) forms.set(key,en);
      }
      const typed = normalize(answer);
      correct = forms.has(typed);
      expected = q.word.en;
      const reference = correct ? typed : normalize(expected);
      alternatives = [...forms].filter(([key])=>key!==reference).map(([,en])=>en).sort((a,b)=>a.localeCompare(b,'en'));
      if (correct) {
        const actual = forms.get(typed);
        creditedWord = wordMap.get(`${q.word.pos}:${actual}`) || q.word;
        if (creditedWord.id !== q.word.id) detail = `“${creditedWord.en}” é uma tradução válida. A dica sugeria “${q.word.en}”, mas não era obrigatória. O acerto foi registrado para “${creditedWord.en}”.`;
      }
    } else if (q.type === 'write-pt') {
      correct = normalizedPT.get(q.word.id).has(normalize(answer));
      expected = q.word.pt.join(' · ');
    } else if (q.type === 'choice-en' || q.type === 'choice-pt') {
      correct = answer === q.word.id;
      expected = q.type === 'choice-en' ? q.word.en : q.word.pt.join(' · ');
    } else if (q.type === 'classify') {
      correct = answer === q.word.pos;
      expected = POS_LABEL[q.word.pos];
      detail = `${q.word.en} — ${q.word.pt.slice(0,3).join(' · ')}.`;
    } else if (q.type === 'order') {
      correct = q.orderAnswer.join('|') === q.puzzle.adjectives.join('|');
      expected = q.puzzle.adjectives.join(' ') + ' ' + q.puzzle.noun;
      detail = 'Essa é a ordem didática preferida; o uso real admite algumas variações conforme o contexto e o sentido.';
    }
    noteAnswer(q, correct, creditedWord);
    session.answeredCount++;
    session.correct += correct ? 1 : 0;
    if (trackingQuiz() && session.trail.length) {
      const record = session.trail[session.trail.length-1];
      record.correct = correct;
      if (q.type === 'write-en' || imageMode(q.type)) {
        record.response = imageMode(q.type)?session.selectedResponse:answer;
        record.creditedEn = correct ? creditedWord.en : '';
      }
    }
    session.answered = true;
    const feedback = $('#feedback');
    feedback.classList.toggle('error', !correct);
    const yourAnswer = q.type === 'order' ? q.orderAnswer.join(' ') : (q.type.includes('choice') && q.options ? (q.options.find(x=>x.id===answer)?.[q.type==='choice-en'||q.type==='image-choice'?'en':'pt'] ?? '') : answer);
    const yourAnswerStr = Array.isArray(yourAnswer)?yourAnswer[0]:yourAnswer;
    feedback.innerHTML = `<strong>${correct?'✓ Resposta correta!':'✕ Vamos reforçar essa palavra.'}</strong>${correct?'Excelente! Você recuperou a resposta.':`Resposta esperada: <b>${escapeHTML(expected)}</b>.`}${!correct&&yourAnswerStr?`<div class="example">Sua resposta: ${escapeHTML(yourAnswerStr)}</div>`:''}${detail?`<div class="example">${escapeHTML(detail)}</div>`:''}${creditedWord?`<div class="example">${escapeHTML(creditedWord.en)} = ${escapeHTML(q.image?q.image.sense:creditedWord.pt.slice(0,4).join('; '))}</div>`:''}`;
    if (alternatives.length) {
      const block = document.createElement('div');
      block.className = 'feedback-alternatives';
      const title = document.createElement('div');
      title.className = 'feedback-alternatives-title';
      title.textContent = imageMode(q.type)||q.visualSenseFallback?'Também válidos para este sentido visual':'Também válidos para esta tradução';
      const terms = document.createElement('div');
      terms.className = 'feedback-alternatives-terms';
      for (const en of alternatives) {
        const chip = document.createElement('span');
        chip.textContent = en;
        terms.append(chip);
      }
      const help = document.createElement('div');
      help.className = 'feedback-alternatives-note';
      help.textContent = q.word.pos==='phrasal' ? 'Equivalências aceitas neste sentido. A tentativa fica no cartão apresentado.' : 'Equivalências aceitas pelo banco. O uso de cada termo pode variar conforme o contexto. O acerto é registrado para a palavra digitada.';
      block.append(title,terms,help);
      feedback.append(block);
    }
    if (q.word?.pos==='phrasal') feedback.insertAdjacentHTML('beforeend', phrasalStudy(q.word));
    feedback.classList.remove('hidden');
    if(imageMode(q.type)) {
      feedback.insertAdjacentHTML('beforeend',`<p>Resposta principal: <b>${escapeHTML(q.word.en)}</b> · ${escapeHTML(q.image.translation)}</p><button type="button" class="btn btn-outline btn-compact" data-speak="${escapeHTML(q.word.id)}">Ouvir pronúncia</button>${visual.creditHTML(q.word.id,q.image)}`);
      const img=$('#visualQuestionImage');if(img)img.alt=q.image.translation;
    }
    if (q.type === 'order') renderOrder();
    else {
      $$('.option-btn', $('#questionBody')).forEach(el => {
        el.disabled = true;
        const choice = el.dataset.choice;
        if (choice === (q.type === 'classify' ? q.word.pos : q.word.id)) el.classList.add('correct');
        else if (choice === answer) el.classList.add('wrong');
      });
      const input = $('#answerInput'); if (input) input.disabled = true;
    }
    if (!correct) session.missed.push(q.type === 'order' ? q.puzzle.adjectives.join(' + ') : q.word.en);
    $('#quizScore').textContent = `${session.correct} acerto${session.correct===1?'':'s'}`;
    if (session.limit) $('#quizProgress').style.width = `${Math.min(100, session.number / session.limit * 100)}%`;
    $('#checkAnswer').classList.add('hidden'); $('#nextQuestion').classList.remove('hidden');
    $('#nextQuestion').textContent = session.limit && session.number >= session.limit ? 'Ver resultado →' : 'Próxima pergunta →';
    $('#nextQuestion').focus();
  }
  // Auditoria: separa palavras-base obrigatórias dos reforços extras.
  function exportQuizAudit() {
    const report = state.lastQuizAudit;
    if (!report || !Array.isArray(report.records) || !report.records.length) {
      toast('Conclua uma sessão completa para gerar o relatório.', true); return;
    }
    const csvCell = value => `"${String(value ?? '').replace(/"/g,'""')}"`;
    const rows = [
      [`Baú de Vocabulário V2.5 — ${report.exhaustive===false?'auditoria de sessão visual':'auditoria de cobertura completa'}`],
      ['Concluída em',report.finishedAt], ['Modo',report.mode], ['Classe',report.pos], ['Escopo',report.scope||'active'],
      ['Total apresentado',report.total], ['Palavras/desafios obrigatórios',report.baseCount ?? report.unique],
      ['Palavras-base diferentes apresentadas',report.unique], ['Revisões extras',report.extraCount||0],
      ['Repetições de alvos (indevidas somente na sessão completa)',report.repeated],
      ['Sessão completa sem repetir',report.exhaustive===false?'Não':'Sim'],
      ['Homógrafos consolidados entre classes',report.duplicatesConsolidated],
      ['Pendências técnicas',(report.technicalFailures||[]).length],
      [], ['Número','Tipo de participação','Palavra-alvo em inglês','Tradução perguntada','Classe','Tipo de questão','Resultado','Resposta enviada','Palavra que recebeu o acerto', 'ID do sentido']
    ];
    for (const item of report.records) rows.push([item.number,item.kind==='synonym-extra'?'Revisão extra':'Palavra obrigatória',item.en,item.ptCue||'',POS_LABEL[item.pos]||item.pos,item.type,item.technicalFailure?'Pendência técnica':item.correct===true?'Acerto':item.correct===false?'Erro':'Não respondida',item.response||'',item.creditedEn||'',item.id||'']);
    const csv = '\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n');
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    link.href=url; link.download=`bau-vocabulario-v25-auditoria-${simpleDate()}.csv`;
    document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast('Relatório de cobertura exportado.');
  }
  function finishQuiz() {
    if (!session) return;
    const n = session.answeredCount, c = session.correct, pct = n ? Math.round(c/n*100) : 0;
    const missed = session.missed;
    const comprehensive = session.exhaustive;
    const mandatory = trackingQuiz() ? session.trail.filter(x=>x.kind!=='synonym-extra' && x.presented!==false) : [];
    const unique = trackingQuiz() ? new Set(mandatory.map(x=>x.key)).size : 0;
    const repeated = trackingQuiz() ? mandatory.length-unique : 0;
    const extraCount = comprehensive ? session.trail.filter(x=>x.kind==='synonym-extra').length : 0;
    const duplicatesConsolidated = comprehensive && session.mode!=='order' && !imageMode(session.mode) ? Math.max(0,session.rawCount-session.baseCount) : 0;
    if (trackingQuiz()) {
      state.lastQuizAudit = {
        finishedAt:new Date().toISOString(),mode:session.mode,pos:session.pos,scope:session.scope,
        total:n,unique,repeated,baseCount:comprehensive?session.baseCount:session.number,extraCount,duplicatesConsolidated,exhaustive:comprehensive,
        technicalFailures:session.technical, planned:comprehensive?session.baseCount:(session.limit||session.number),
        records:session.trail.map(({number,en,ptCue,pos,type,kind,correct,response,creditedEn,presented,technicalFailure,id})=>({number,en,ptCue,pos,type,kind,correct,response,creditedEn,presented,technicalFailure,...(id?{id}:{})}))
      };
      save();
    }
    const coverage = comprehensive
      ? `<div class="coverage-finish"><strong>${unique===session.baseCount&&repeated===0?'✓':'⚠'} ${fmt(unique)} de ${fmt(session.baseCount)} palavras/desafios obrigatórios apresentados</strong><span>${fmt(extraCount)} ${extraCount===1?'revisão extra':'revisões extras'} · ${fmt(n)} perguntas totais · ${repeated===0?'nenhuma palavra-base repetida':`${fmt(repeated)} repetição(ões) indevidas`}</span>${duplicatesConsolidated?`<span>${fmt(duplicatesConsolidated)} homógrafo(s) entre classes consolidados.</span>`:''}</div>`
      : '';
    const review = missed.length ? `<div class="session-review"><strong>Vale revisar ${fmt(missed.length)} ${session.mode==='order'?'desafio(s)':'palavra(s)'}</strong><p>${missed.slice(0,15).map(escapeHTML).join(' · ')}${missed.length>15?` · e mais ${fmt(missed.length-15)}...`:''}</p></div>` : '';
    const technical=session.technical.length?`<div class="coverage-finish"><strong>Pendências técnicas: ${session.technical.length}</strong><p>${session.technical.map(x=>escapeHTML(x.en)).join(' · ')}. Nenhum erro de conhecimento foi registrado. A cobertura está incompleta.</p></div>`:'';
    $('#quizStage').classList.add('hidden'); $('#quizResults').classList.remove('hidden');
    $('#quizResults').innerHTML = `<div class="results-symbol">${pct>=85?'✧':pct>=60?'✳':'↗'}</div><span class="eyebrow small">SESSÃO CONCLUÍDA</span><h2>${pct>=85?'Muito bem!':pct>=60?'Bom progresso!':'Continue praticando!'}</h2><div class="results-big">${pct}%</div><p>Você acertou <strong>${fmt(c)}</strong> de <strong>${fmt(n)}</strong> questões. Cada tentativa ajuda a identificar as palavras que merecem atenção.</p>${coverage}${review}<div class="results-actions">${comprehensive?`<button type="button" class="btn btn-outline" data-export-session>Baixar auditoria das ${fmt(n)} questões (CSV) ↓</button>`:''}<button type="button" class="btn btn-primary" data-result="again">Praticar novamente ${icon('refresh')}</button><button type="button" class="btn btn-outline" data-page-go="stats">Ver minha evolução ${icon('chart')}</button><button type="button" class="btn btn-outline" data-result="config">Alterar desafio</button></div>`;
    $('#quizResults').insertAdjacentHTML('beforeend',technical);
    session = null;
    renderGlobal();
  }
  function leaveQuiz() {
    clearTimeout(session?.current?.loadTimer);
    if (session?.number && !session.answered) { /* Sem pontuar pergunta não respondida. */ }
    session = null;
    $('#quizStage').classList.add('hidden'); $('#quizResults').classList.add('hidden'); $('#quizConfig').classList.remove('hidden');
    renderQuizAvailability();
  }
  // --- Flashcards / spaced repetition ------------------------------------
  function due(w) {
    const card = state.cards[w.id];
    return !card || !Number(card.due) || Number(card.due) <= Date.now();
  }
  function startFlash() {
    topicPicker('flash');
    const pos = $('#flashPos').value, scope = $('#flashScope').value;
    const candidates = filteredActiveWords(pos,'flash').filter(w => scope === 'all' || due(w));
    if (scope === 'due') {
      const seen = candidates.filter(w=>state.cards[w.id]);
      const fresh = shuffle(candidates.filter(w=>!state.cards[w.id]));
      seen.sort((a,b)=>(Number(state.cards[a.id]?.due)||0)-(Number(state.cards[b.id]?.due)||0));
      flashQueue = [...seen, ...fresh];
    } else flashQueue = shuffle(candidates);
    flashIndex = 0;
    showFlash();
  }
  function showFlash() {
    currentFlash = flashQueue[flashIndex] || null;
    $('#flashApp').classList.toggle('hidden', !currentFlash);
    $('#flashEmpty').classList.toggle('hidden', !!currentFlash);
    if (!currentFlash) {
      const all = filteredActiveWords($('#flashPos').value,'flash');
      $('#flashEmpty').innerHTML = `<div class="empty-spark">${all.length?'✧':'◇'}</div><h3>${all.length?'Revisões em dia!':'Nenhuma palavra ativa'}</h3><p>${all.length?'Você concluiu a seleção de cartões. Quando chegar o momento de revisá-los, eles voltarão a aparecer aqui. Você também pode estudar todas as palavras ativas.':'Ative algumas palavras em Configurações ou na lista do baú para iniciar sua revisão.'}</p><button type="button" class="btn btn-outline" data-page-go="${all.length?'flash':'settings'}">${all.length?'Rever cartões':'Ativar palavras'} ${icon('arrow')}</button>`;
      if (all.length) {
        const button = $('#flashEmpty button');
        button.onclick = () => { $('#flashScope').value = 'all'; startFlash(); };
      }
      return;
    }
    $('#flashCard').classList.remove('flipped');
    $('#flashFront').textContent = currentFlash.en;
    const context = $('#flashContext');
    if (context) context.textContent = currentFlash.examples?.[0].en || '';
    $('#flashBack').textContent = currentFlash.pt.slice(0,4).join(' · ');
    $('#flashBackEn').textContent = currentFlash.en;
    $('#flashFrontTag').textContent = `${POS_LABEL[currentFlash.pos].toUpperCase()} · ${TIER_LABEL[currentFlash.tier].toUpperCase()}`;
    $('#flashCounter').textContent = `Cartão ${fmt(flashIndex+1)} / ${fmt(flashQueue.length)}`;
    const nDue = filteredActiveWords($('#flashPos').value,'flash').filter(due).length;
    $('#flashDueCount').textContent = `${fmt(nDue)} pendente${nDue===1?'':'s'} na seleção ativa`;
  }
  function reviewFlash(feeling) {
    if (!currentFlash) return;
    const id = currentFlash.id;
    const before = state.cards[id] || { reps: 0, ease: 2.5, interval: 0, lapses: 0 };
    const card = {
      reps: Math.max(0, Number(before.reps)||0),
      ease: Math.min(3.2,Math.max(1.3,Number(before.ease)||2.5)),
      interval: Math.max(0,Number(before.interval)||0),
      lapses: Math.max(0,Number(before.lapses)||0),
      due:0, last:Date.now()
    };
    if (feeling === 'hard') {
      card.reps = 0; card.lapses++; card.ease = Math.max(1.3,card.ease-0.2); card.interval = 0;
      card.due = Date.now() + 10*60*1000; // Rever em ~10 minutos.
    } else if (feeling === 'good') {
      card.reps++;
      card.interval = card.reps === 1 ? 1 : card.reps === 2 ? 6 : Math.max(7,Math.round(card.interval*card.ease));
      card.due = Date.now() + card.interval*DAY;
    } else if (feeling === 'easy') {
      card.reps++; card.ease = Math.min(3.2,card.ease+.15);
      card.interval = card.reps === 1 ? 4 : card.reps === 2 ? 10 : Math.max(11,Math.round(card.interval*card.ease*1.3));
      card.due = Date.now() + card.interval*DAY;
    } else return;
    state.cards[id] = card;
    const score=state.stats[id]||{correct:0,wrong:0};
    score[feeling==='hard'?'flashHard':'flashKnown']=(Number(score[feeling==='hard'?'flashHard':'flashKnown'])||0)+1;
    state.stats[id]=score;
    const today = simpleDate(); state.daily[today] = (Number(state.daily[today])||0) + 1;
    save(); flashIndex++; showFlash();
  }
  function pronounce(en) {
    if (!('speechSynthesis' in window)) { toast('Seu navegador não oferece síntese de voz.', true); return; }
    try {
      speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(en); utter.lang = 'en-US'; utter.rate = .85;
      const voices = speechSynthesis.getVoices();
      const usVoice = voices.find(v=>v.lang.toLowerCase()==='en-us') || voices.find(v=>v.lang.toLowerCase().startsWith('en-'));
      if (usVoice) utter.voice = usVoice;
      speechSynthesis.speak(utter);
    } catch (e) { toast('Não foi possível reproduzir o áudio neste navegador.', true); }
  }

  // --- JSON backup / restore ---------------------------------------------
  function exportBackup() {
    const data = { app: 'bau-de-vocabulario', version: 4, appVersion:phrasalWords.length?'2.7':'2.6', exportedAt: new Date().toISOString(), state };
    const blob = new Blob([JSON.stringify(data)], {type:'application/json'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href=url; link.download=`bau-vocabulario-v${phrasalWords.length?'27':'26'}-backup-${simpleDate()}.json`;
    document.body.appendChild(link); link.click(); link.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast('Backup exportado em formato JSON.');
  }
  function parseBackup(obj) {
    if (!obj || obj.app !== 'bau-de-vocabulario' || ![1,2,3,4].includes(obj.version) || !obj.state || typeof obj.state !== 'object') throw new Error('Arquivo não é um backup compatível com o Baú de Vocabulário.');
    const data = obj.state;
    if (!data.overrides || typeof data.overrides !== 'object' || Array.isArray(data.overrides)) throw new Error('O backup não contém as configurações de palavras esperadas.');
    const next = defaultState();
    if (obj.version === 4 && (!data.sentences || typeof data.sentences !== 'object' ||
        Array.isArray(data.sentences) || !Array.isArray(data.sentences.attempts))) throw new Error('O backup V2.6 não contém um histórico de frases válido.');
    next.sentences = obj.version === 4 ? sentenceModel.restore(data.sentences) : state.sentences;
    for (const [id, value] of Object.entries(data.overrides)) if (wordMap.has(id) && typeof value === 'boolean') next.overrides[id] = value;
    if (data.stats && typeof data.stats === 'object') for (const [id,s] of Object.entries(data.stats)) {
      if (!wordMap.has(id) || !s || typeof s !== 'object') continue;
      const correct = Number(s.correct), wrong = Number(s.wrong);
      if (Number.isInteger(correct) && Number.isInteger(wrong) && correct>=0 && wrong>=0 && correct<1e8 && wrong<1e8) {
        const safe={correct,wrong};
        for(const field of ['currentStreak','bestStreak','flashKnown','flashHard','visualCorrect','visualWrong','visualWriteCorrect','visualWriteWrong','visualChoiceCorrect','visualChoiceWrong']){const x=Number(s[field]||0);if(Number.isInteger(x)&&x>=0&&x<1e9)safe[field]=x;}
        for(const field of ['lastAttempt','lastCorrect','lastWrong','lastVisual']){const x=Number(s[field]||0);if(Number.isInteger(x)&&x>=0&&x<1e16)safe[field]=x;}
        next.stats[id]=safe;
      }
    }
    if (data.cards && typeof data.cards === 'object') for (const [id,c] of Object.entries(data.cards)) {
      if (!wordMap.has(id) || !c || typeof c !== 'object') continue;
      const due = Number(c.due), last = Number(c.last), interval = Number(c.interval), reps = Number(c.reps), lapses = Number(c.lapses), ease=Number(c.ease);
      if ([due,last,interval,reps,lapses,ease].every(Number.isFinite) && due>=0 && due<1e16 && last>=0 && last<1e16 && reps>=0 && lapses>=0 && interval>=0 && ease>=1) next.cards[id]={due,last,interval,reps,lapses,ease};
    }
    if (data.daily && typeof data.daily === 'object') for (const [date,n] of Object.entries(data.daily)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isInteger(n) && n>=0 && n<1e9) next.daily[date] = n;
    }
    if(Array.isArray(data.history)) next.history=data.history.filter(e=>e && wordMap.has(e.id) && typeof e.correct==='boolean' && typeof e.type==='string' && typeof e.time==='number' && e.time>=0 && e.time<1e16).slice(-5000).map(e=>({id:e.id,correct:e.correct,type:e.type.slice(0,24),time:e.time,...(imageMode(e.type)?{presentedId:wordMap.has(e.presentedId)?e.presentedId:e.id,creditedId:wordMap.has(e.creditedId)?e.creditedId:null,response:String(e.response||'').slice(0,500),sense:String(e.sense||'').slice(0,200)}:{})}));
    if(data.filters && typeof data.filters==='object'){
      next.filters.quizScope=data.filters.quizScope==='all'?'all':'active';
      for(const key of ['quiz','flash'])next.filters[key+'Tier']=TIER_ORDER.includes(data.filters[key+'Tier'])?data.filters[key+'Tier']:'all';
      for(const key of ['quiz','flash','library']){
        const ids=data.filters[key+'Topics'];
        next.filters[key+'Topics']=Array.isArray(ids)?[...new Set(ids.filter(id=>typeof id==='string'&&topicById.has(id)))].slice(0,TOPICS.length):[];
        next.filters[key+'TopicLogic']=data.filters[key+'TopicLogic']==='all'?'all':'any';
      }
    }
    if (data.lastQuizAudit && Array.isArray(data.lastQuizAudit.records)) {
      const r = data.lastQuizAudit;
      const records = r.records.slice(0,Math.min(30000,words.length*4)).filter(x=>x && Number.isInteger(x.number) && x.number>0 && typeof x.en==='string' && x.en.length<130 && typeof x.pos==='string' && typeof x.type==='string' && (x.correct===true||x.correct===false||x.correct===null))
        .map(x=>({number:x.number,en:x.en,...(wordMap.get(x.id)?.pos==='phrasal'?{id:x.id}:{}),pos:x.pos,type:x.type,correct:x.correct,presented:x.presented!==false,technicalFailure:x.technicalFailure===true,kind:x.kind==='synonym-extra'?'synonym-extra':'base',ptCue:typeof x.ptCue==='string'?x.ptCue.slice(0,150):'',response:typeof x.response==='string'?x.response.slice(0,500):undefined,creditedEn:typeof x.creditedEn==='string'?x.creditedEn.slice(0,130):undefined}));
      next.lastQuizAudit={finishedAt:String(r.finishedAt||''),mode:String(r.mode||''),pos:String(r.pos||''),scope:r.scope==='all'?'all':'active',total:records.length,unique:Number(r.unique)||0,repeated:Number(r.repeated)||0,baseCount:Number(r.baseCount)||Number(r.unique)||0,extraCount:Number(r.extraCount)||0,duplicatesConsolidated:Number(r.duplicatesConsolidated)||0,records};
    }
    if(next.lastQuizAudit){next.lastQuizAudit.technicalFailures=next.lastQuizAudit.records.filter(r=>r.technicalFailure).map(r=>({en:r.en,reason:'image-load-failed'}));next.lastQuizAudit.planned=Number(data.lastQuizAudit.planned)||next.lastQuizAudit.baseCount;next.lastQuizAudit.exhaustive=data.lastQuizAudit.exhaustive!==false;}
    next.theme = data.theme === 'light' ? 'light' : 'dark';
    return next;
  }
  function applyTheme() {
    document.body.classList.toggle('light', state.theme === 'light');
    $('#themeBtn').innerHTML = icon(state.theme === 'light' ? 'sun':'moon');
    document.querySelector('meta[name="theme-color"]').content = state.theme === 'light' ? '#f1f3fa' : '#0d1020';
  }

  // --- Drag and drop: desktop native + touch pointer drag -----------------
  let dragging = null;
  function chipTarget(target, fallbackZone) {
    const chip = target?.closest?.('[data-chip]');
    const zone = target?.closest?.('[data-zone]');
    return { zone: zone?.dataset.zone || fallbackZone, before:chip?.dataset.chip || null };
  }
  function performChipDrop(sourceWord, sourceZone, target) {
    const {zone,before} = chipTarget(target, null);
    if (!zone) return;
    if (sourceZone === zone && (!before || before === sourceWord)) return;
    moveChip(sourceWord, sourceZone,zone,before);
  }
  function pointerDragStart(e) {
    if (e.pointerType === 'mouse' || session?.answered) return;
    const chip = e.target.closest('[data-chip]');
    if (!chip) return;
    dragging = { word: chip.dataset.chip, from:chip.dataset.origin, x:e.clientX, y:e.clientY, ghost:null, pointerId:e.pointerId };
  }
  function pointerDragMove(e) {
    if (!dragging || dragging.pointerId !== e.pointerId) return;
    if (!dragging.ghost && Math.hypot(e.clientX-dragging.x,e.clientY-dragging.y)>9) {
      const el = document.createElement('div'); el.className = 'word-chip drag-ghost'; el.textContent=dragging.word; document.body.appendChild(el); dragging.ghost=el;
    }
    if (dragging.ghost) {
      dragging.ghost.style.left=e.clientX+'px'; dragging.ghost.style.top=e.clientY+'px';
      $$('.drag-over').forEach(el=>el.classList.remove('drag-over'));
      document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-zone]')?.classList.add('drag-over');
      e.preventDefault();
    }
  }
  function pointerDragEnd(e) {
    if (!dragging || dragging.pointerId !== e.pointerId) return;
    if (dragging.ghost) {
      const target = document.elementFromPoint(e.clientX,e.clientY);
      performChipDrop(dragging.word, dragging.from, target);
      dragging.ghost.remove(); skipChipClickUntil = Date.now()+450;
    }
    $$('.drag-over').forEach(el=>el.classList.remove('drag-over'));
    dragging=null;
  }

  function applyFiltersToUI(){
    const scopeInput=$(`input[name="quizScope"][value="${quizScope()}"]`); if(scopeInput)scopeInput.checked=true;
    for(const key of ['quiz','flash','library'])$('#'+key+'TopicLogic').value=topicLogic(key);
    for(const key of ['quiz','flash'])$('#'+key+'Tier').value=sessionTier(key);
    renderAllPickers();
  }
  function changeTopicSelection(section,id){
    const current=selectedTopics(section),selected=current.includes(id)?current.filter(x=>x!==id):[...current,id];
    state.filters[section+'Topics']=selected;
    save();topicPicker(section);
    if(section==='quiz')renderQuizAvailability();
    if(section==='library'){listLimit=70;renderLibrary();}
    if(section==='flash')startFlash();
  }
  // --- Interaction bindings ----------------------------------------------
  function bindEvents() {
    document.addEventListener('click', e => {
      const nav = e.target.closest('[data-page-go]');
      if (nav) { openPage(nav.dataset.pageGo); return; }
      const launch = e.target.closest('[data-launch]');
      if (launch) { openPage('quiz'); leaveQuiz(); startQuiz(launch.dataset.launch); return; }
      const selectedTopic=e.target.closest('[data-topic-toggle]');
      if(selectedTopic){changeTopicSelection(selectedTopic.dataset.topicToggle,selectedTopic.dataset.topic);return;}
      const clearTopic=e.target.closest('[data-topic-clear]');
      if(clearTopic){const key=clearTopic.dataset.topicClear;state.filters[key+'Topics']=selectedTopics(key).filter(id=>!visibleTopics(key).some(t=>t.id===id));save();topicPicker(key);if(key==='quiz')renderQuizAvailability();if(key==='library'){listLimit=70;renderLibrary();}if(key==='flash')startFlash();return;}
      const topicView=e.target.closest('[data-topic-view]');
      if(topicView){const t=topicById.get(topicView.dataset.topicView);$('#wordPos').value=t.pos;$('#wordTier').value=$('#settingsTopicTier').value;$('#wordState').value='all';$('#wordSearch').value='';$('#wordMastery').value='all';state.filters.libraryTopics=[t.id];state.filters.libraryTopicLogic='any';$('#libraryTopicLogic').value='any';listLimit=70;save();openPage('library');return;}
      const topicGroup=e.target.closest('[data-topic-group]');
      if(topicGroup){const [t,flag]=topicGroup.dataset.topicGroup.split('|');setTopicGroup(t,flag==='on');return;}
      const wordDetail=e.target.closest('[data-word-detail]');
      if(wordDetail){openWordDetail(wordDetail.dataset.wordDetail);return;}
      const groupBtn = e.target.closest('[data-group]');
      if (groupBtn) { const [pos,tier,action]=groupBtn.dataset.group.split('|'); setGroup(pos,tier,action==='on'); return; }
      const toggle = e.target.closest('[data-word-toggle]');
      if (toggle) {const id=toggle.dataset.wordToggle;setSingle(id,toggle.getAttribute('aria-checked') !== 'true');if(!$('#wordDetailModal').classList.contains('hidden'))openWordDetail(id);return; }
      const sound = e.target.closest('[data-speak]');
      if (sound) { const w=wordMap.get(sound.dataset.speak); if (w) pronounce(w.en); return; }
      const chip = e.target.closest('.word-chip[data-chip]');
      if (chip && session?.current?.type==='order' && !session.answered && Date.now() > skipChipClickUntil) { moveChip(chip.dataset.chip,chip.dataset.origin,chip.dataset.origin==='bank'?'answer':'bank'); return; }
      const choice = e.target.closest('[data-choice]');
      if (choice && session && !session.answered) {
        session.selected=choice.dataset.choice;
        $$('.option-btn',$('#questionBody')).forEach(el=>el.classList.toggle('selected',el===choice));
        return;
      }
      const review = e.target.closest('[data-review]');
      if (review) { reviewFlash(review.dataset.review); return; }
      if (e.target.closest('[data-export-session]')) { exportQuizAudit(); return; }
      const result = e.target.closest('[data-result]');
      if (result) { if (result.dataset.result==='again') startQuiz(); else leaveQuiz(); return; }
    });
    $('#mobileMenu').addEventListener('click',()=>{$('#sidebar').classList.toggle('open');document.body.classList.toggle('menu-open');});
    document.body.addEventListener('click',e=>{if(document.body.classList.contains('menu-open')&&!e.target.closest('.sidebar')&&!e.target.closest('#mobileMenu')) {$('#sidebar').classList.remove('open');document.body.classList.remove('menu-open');}});
    $('#themeBtn').addEventListener('click',()=>{state.theme=state.theme==='dark'?'light':'dark';applyTheme();save();});
    document.addEventListener('input',e=>{if(e.target.matches('[data-topic-search]'))refreshPickerFilter(e.target);});
    for(const key of ['quiz','flash','library'])$('#'+key+'TopicLogic').addEventListener('change',e=>{state.filters[key+'TopicLogic']=e.target.value==='all'?'all':'any';save();if(key==='quiz')renderQuizAvailability();if(key==='flash')startFlash();if(key==='library'){listLimit=70;renderLibrary();}});
    $('#settingsTopicSearch').addEventListener('input',renderTopicSettings);
    $('#settingsTopicTier').addEventListener('change',renderTopicSettings);
    $('#settingsTopicPos').addEventListener('change',renderTopicSettings);
    for(const key of ['quiz','flash'])$('#'+key+'Tier').addEventListener('change',e=>{state.filters[key+'Tier']=e.target.value;save();if(key==='quiz')renderQuizAvailability();else startFlash();});
    $('#wordSort').addEventListener('change',()=>{listLimit=70;renderLibrary();});
    $('#wordMastery').addEventListener('change',()=>{listLimit=70;renderLibrary();});
    for (const topic of phrasals?.topics || []) $('#rankTopic').add(new Option(topic.label,topic.id));
    ['rankPos','rankTopic','rankTier','rankSort','rankVisual'].forEach(id=>$('#'+id).addEventListener('change',()=>{rankLimit=65;renderRanking();}));
    $('#rankSearch').addEventListener('input',()=>{rankLimit=65;renderRanking();});
    $('#moreRanks').addEventListener('click',()=>{rankLimit+=65;renderRanking();});
    $('#disableMastered').addEventListener('click',()=>{
      const done=words.filter(w=>active(w)&&masteryOf(w.id).key==='mastered');
      if(!done.length){toast('Ainda não há palavras ativas dominadas para desativar.');return;}
      confirmAction('Desativar palavras dominadas',`Desativar ${fmt(done.length)} palavra(s) dominada(s), mantendo todos os acertos, erros e históricos?`,()=>{done.forEach(w=>{state.overrides[w.id]=false;});save();renderGlobal();renderHome();renderLibrary();renderRanking();renderSettings();renderQuizAvailability();toast(`${fmt(done.length)} palavras desativadas. Histórico preservado.`);});
    });
    $('#wordDetailClose').addEventListener('click',()=>$('#wordDetailModal').classList.add('hidden'));
    $('#wordDetailModal').addEventListener('click',e=>{if(e.target.id==='wordDetailModal')$('#wordDetailModal').classList.add('hidden');});
    ['quizMode','quizPos','quizLimit'].forEach(id=>$('#'+id).addEventListener('change',renderQuizAvailability));
    $$('input[name="quizScope"]').forEach(input=>input.addEventListener('change',()=>{
      if(!input.checked)return;
      state.filters.quizScope=input.value==='all'?'all':'active';
      save();renderQuizAvailability();
    }));
    $('#exportLastQuizAudit').addEventListener('click',exportQuizAudit);
    $('#startQuiz').addEventListener('click',()=>startQuiz());
    $('#quitQuiz').addEventListener('click',leaveQuiz);
    $('#checkAnswer').addEventListener('click',checkAnswer);
    $('#nextQuestion').addEventListener('click',nextQuestion);
    $('#quizResults').addEventListener('click',e=>{if(e.target.closest('[data-result="again"]')){} });
    $('#questionBody').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&e.target.id==='answerInput') {e.preventDefault();checkAnswer();}});
    ['wordPos','wordTier','wordState','wordImage'].forEach(id=>$('#'+id).addEventListener('change',()=>{listLimit=70;renderLibrary();}));
    $('#wordSearch').addEventListener('input',()=>{listLimit=70;renderLibrary();});
    $('#loadMoreWords').addEventListener('click',()=>{listLimit+=70;renderLibrary();});
    $('#flashPos').addEventListener('change',startFlash);
    $('#flashScope').addEventListener('change',startFlash);
    $('#reshuffleFlash').addEventListener('click',()=>{startFlash();toast('Cartões reorganizados.');});
    $('#flashCard').addEventListener('click',()=>$('#flashCard').classList.toggle('flipped'));
    $('#speakFlash').addEventListener('click',()=>{if(currentFlash) pronounce(currentFlash.en);});
    $('#settingsImageWords').addEventListener('click',()=>{$('#wordPos').value='noun';$('#wordImage').value='all';openPage('library');});
    $('#exportBtn').addEventListener('click',exportBackup);
    $('#importBtn').addEventListener('click',()=>$('#importInput').click());
    $('#importInput').addEventListener('change',async e=>{
      const file = e.target.files?.[0]; e.target.value=''; if (!file) return;
      if(file.size>12_000_000) {toast('O backup ultrapassa o tamanho máximo de 12 MB.',true);return;}
      try {
        const parsed = parseBackup(JSON.parse(await file.text()));
        confirmAction('Importar backup','Isso substituirá o progresso de vocabulário pelo do arquivo. Backups da V2.6 também substituem o progresso de frases. Deseja continuar?',()=>{
          if (!replaceState(parsed)) return;
          sentenceView.resetSession();applyTheme();applyFiltersToUI();renderGlobal();renderHome();renderLibrary();renderSettings();renderStats();renderRanking();leaveQuiz();toast('Backup importado com sucesso.');
        });
      } catch (err) { toast(err.message||'Backup inválido ou corrompido.', true); }
    });
    $('#resetProgressBtn').addEventListener('click',()=>confirmAction('Zerar desempenho','Apagar respostas e estatísticas de vocabulário e frases, além das revisões de flashcards? As ativações serão mantidas.',()=>{
      if (!replaceState({...state,stats:{},cards:{},daily:{},history:[],sentences:{...state.sentences,attempts:[]}})) return;
      sentenceView.resetSession();renderHome();renderStats();renderLibrary();renderRanking();toast('Histórico de desempenho zerado.');
    }));
    $('#resetAllBtn').addEventListener('click',()=>confirmAction('Restaurar padrão','As palavras comuns voltarão a ficar ativas, todas as frases serão desativadas e o histórico de estudo será apagado. Continuar?',()=>{
      if (!replaceState(defaultState())) return;
      sentenceView.resetSession();applyTheme();applyFiltersToUI();renderGlobal();renderHome();renderSettings();renderLibrary();renderStats();renderRanking();leaveQuiz();toast('Configurações restauradas.');
    }));
    $('#modalCancel').addEventListener('click',()=>{$('#confirmModal').classList.add('hidden');modalOnConfirm=null;});
    $('#modalConfirm').addEventListener('click',()=>{const cb=modalOnConfirm;modalOnConfirm=null;$('#confirmModal').classList.add('hidden');cb?.();});
    $('#confirmModal').addEventListener('click',e=>{if(e.target.id==='confirmModal') {$('#confirmModal').classList.add('hidden');modalOnConfirm=null;}});
    document.addEventListener('keydown',e=>{if(e.key==='Escape') {$('#confirmModal').classList.add('hidden');$('#wordDetailModal').classList.add('hidden');modalOnConfirm=null;}});
    const body = $('#questionBody');
    body.addEventListener('dragstart',e=>{
      const chip=e.target.closest('[data-chip]');
      if(!chip || session?.answered) return;
      e.dataTransfer.setData('text/plain',`${chip.dataset.origin}|${chip.dataset.chip}`); e.dataTransfer.effectAllowed='move';
      chip.classList.add('dragging');
    });
    body.addEventListener('dragend',()=>{$$('.dragging').forEach(el=>el.classList.remove('dragging'));$$('.drag-over').forEach(el=>el.classList.remove('drag-over'));});
    body.addEventListener('dragover',e=>{const zone=e.target.closest('[data-zone]');if(zone){e.preventDefault();e.dataTransfer.dropEffect='move';zone.classList.add('drag-over');}});
    body.addEventListener('dragleave',e=>{const zone=e.target.closest('[data-zone]');if(zone&&!zone.contains(e.relatedTarget))zone.classList.remove('drag-over');});
    body.addEventListener('drop',e=>{
      e.preventDefault(); const text=e.dataTransfer.getData('text/plain'); const sep=text.indexOf('|');
      if(sep<0)return; performChipDrop(text.slice(sep+1),text.slice(0,sep),e.target);
      $$('.drag-over').forEach(el=>el.classList.remove('drag-over'));
    });
    body.addEventListener('pointerdown',pointerDragStart);
    body.addEventListener('pointermove',pointerDragMove);
    body.addEventListener('pointerup',pointerDragEnd);
    body.addEventListener('pointercancel',pointerDragEnd);
  }

  // For debugging offline: visible only in DevTools, no third-party data transfer.
  window.BauVocabulario = Object.freeze({ getTotal:()=>words.length,getWords:()=>words.map(w=>({...w,pt:[...w.pt],topics:[...w.topics],...(w.pos==='phrasal'?{examples:w.examples.map(e=>({...e})),acceptedEnglish:[...w.acceptedEnglish]}:{})})),getActiveCount:()=>activeWords().length,getOrderPuzzles:()=>validPuzzles.length,getState:()=>structuredClone(state),getTopics:()=>TOPICS.map(t=>({...t})),getMastery:id=>masteryOf(id),previewQuizPlan:()=>{const mode=$('#quizMode').value,pos=$('#quizPos').value;return buildExhaustiveQueue(mode,pos,availableTypes(pos,mode)).map(q=>({en:q.word?.en||q.puzzle?.noun,...(q.word?.pos==='phrasal'?{id:q.word.id}:{}),kind:q.kind,type:q.type,extraKey:q.extraKey||null}));} });
  applyTheme();applyFiltersToUI();bindEvents();renderGlobal();renderHome();renderQuizAvailability();
})();
