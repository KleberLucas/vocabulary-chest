/* Baú de Vocabulário — aplicativo 100% client-side, sem bibliotecas e sem rede. */
(() => {
  'use strict';
  const TIER_LABEL = { common: 'Comum', intermediate: 'Intermediária', rare: 'Avançada' };
  const POS_LABEL = { adjective: 'Adjetivo', adverb: 'Advérbio' };
  const TIER_ORDER = ['common', 'intermediate', 'rare'];
  const POS_ORDER = ['adjective', 'adverb'];
  const STORE_KEY = 'bau-de-vocabulario-v1-state';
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
  for (const pos of POS_ORDER) for (const tier of TIER_ORDER) {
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

  const defaultState = () => ({ overrides: {}, stats: {}, cards: {}, daily: {}, theme: 'dark' });
  function readState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY));
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) return {
        overrides: raw.overrides && typeof raw.overrides === 'object' ? raw.overrides : {},
        stats: raw.stats && typeof raw.stats === 'object' ? raw.stats : {},
        cards: raw.cards && typeof raw.cards === 'object' ? raw.cards : {},
        daily: raw.daily && typeof raw.daily === 'object' ? raw.daily : {},
        theme: raw.theme === 'light' ? 'light' : 'dark'
      };
    } catch (e) { /* Sessão nova se dados locais estiverem corrompidos. */ }
    return defaultState();
  }
  let state = readState();
  let currentPage = 'home';
  let listLimit = 70;
  let session = null;
  let flashQueue = [];
  let flashIndex = 0;
  let currentFlash = null;
  let toastTimer = null;
  let modalOnConfirm = null;
  let skipChipClickUntil = 0;

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    catch (e) { toast('Não foi possível salvar no armazenamento local. Faça um backup.', true); }
  }
  const active = w => Object.hasOwn(state.overrides, w.id) ? state.overrides[w.id] === true : w.tier === 'common';
  const activeWords = (pos = 'all') => words.filter(w => active(w) && (pos === 'all' || w.pos === pos));
  const statOf = id => state.stats[id] || { correct: 0, wrong: 0 };
  const totalAttempts = () => Object.values(state.stats).reduce((sum, s) => sum + (Number(s.correct)||0) + (Number(s.wrong)||0), 0);
  const totalCorrect = () => Object.values(state.stats).reduce((sum, s) => sum + (Number(s.correct)||0), 0);
  const accuracy = () => totalAttempts() ? Math.round(100 * totalCorrect() / totalAttempts()) : 0;
  const mastered = () => words.filter(w => { const st = statOf(w.id); const n = (st.correct || 0) + (st.wrong || 0); return st.correct >= 3 && n > 0 && st.correct / n >= .8; }).length;
  function streak() {
    let d = new Date();
    if (!(state.daily[simpleDate(d)] > 0)) d.setDate(d.getDate() - 1);
    let count = 0;
    while (state.daily[simpleDate(d)] > 0) { count++; d.setDate(d.getDate() - 1); if (count > 3650) break; }
    return count;
  }
  function noteAnswer(question, correct) {
    const ids = question.type === 'order' ? question.puzzle.adjectives.map(a => `adjective:${a.toLowerCase()}`) : [question.word.id];
    for (const id of ids) {
      const s = state.stats[id] || { correct: 0, wrong: 0 };
      s[correct ? 'correct' : 'wrong'] = (Number(s[correct ? 'correct' : 'wrong']) || 0) + 1;
      state.stats[id] = s;
    }
    const today = simpleDate(); state.daily[today] = (Number(state.daily[today]) || 0) + 1;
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
    toast(`${POS_LABEL[pos]}s ${TIER_LABEL[tier].toLowerCase()}s: ${enabled ? 'ativados' : 'desativados'}.`);
  }
  function setSingle(id, on) {
    const w = wordMap.get(id); if (!w) return;
    state.overrides[id] = on; save();
    renderGlobal(); renderSettings(); renderLibrary();
    if (currentPage === 'flash') startFlash();
  }
  const labels = { home: 'Visão geral', quiz: 'Praticar', flash: 'Flashcards', library: 'Meu vocabulário', stats: 'Estatísticas', settings: 'Configurações' };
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
    else if (page === 'flash') startFlash();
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
      statCard('book', '', 'Palavras no baú', fmt(words.length), `${fmt(words.filter(w=>w.pos==='adjective').length)} adjetivos · ${fmt(words.filter(w=>w.pos==='adverb').length)} advérbios`),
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
  function renderLibrary() {
    const count = activeWords().length;
    $('#libraryTotals').innerHTML = `<div class="library-pill"><strong>${fmt(words.length)}</strong> palavras no banco</div><div class="library-pill"><strong>${fmt(count)}</strong> ativas</div><div class="library-pill"><strong>${fmt(words.filter(w=>w.pos==='adjective').length)}</strong> adjetivos</div><div class="library-pill"><strong>${fmt(words.filter(w=>w.pos==='adverb').length)}</strong> advérbios</div>`;
    const query = normalize($('#wordSearch').value);
    const pos = $('#wordPos').value, tier = $('#wordTier').value, visibility = $('#wordState').value;
    const matching = words.filter(w => (pos === 'all' || w.pos === pos) && (tier === 'all' || w.tier === tier) && (visibility === 'all' || active(w) === (visibility === 'on')) && (!query || normalize(w.en).includes(query) || w.pt.some(t=>normalize(t).includes(query))));
    const listed = matching.slice(0, listLimit);
    let previousTier = null;
    $('#wordRows').innerHTML = listed.length ? listed.map(w => {
      const header = previousTier === w.tier ? '' : `<div class="word-group-heading"><span>✦ &nbsp; ${TIER_LABEL[w.tier].toUpperCase()}</span><small>Faixa de frequência pedagógica</small></div>`;
      previousTier = w.tier;
      return header + `<div class="word-row"><div><div class="word-main"><strong class="word-name">${escapeHTML(w.en)}</strong><button type="button" class="word-sound" data-speak="${escapeHTML(w.id)}" title="Ouvir pronúncia" aria-label="Pronunciar ${escapeHTML(w.en)}">${icon('sound')}</button></div><div class="word-translation" title="${escapeHTML(w.pt.join('; '))}">${escapeHTML(w.pt.slice(0,4).join(' · '))}</div></div><div class="word-class"><span class="pill ${w.pos}">${POS_LABEL[w.pos]}</span></div><span class="pill ${w.tier}">${TIER_LABEL[w.tier]}</span><button class="toggle ${active(w)?'on':''}" type="button" data-word-toggle="${escapeHTML(w.id)}" role="switch" aria-checked="${active(w)}" aria-label="${active(w)?'Desativar':'Ativar'} ${escapeHTML(w.en)}"></button></div>`;
    }).join('') : `<div class="empty-state" style="margin:18px;max-width:none"><div class="empty-spark">◇</div><h3>Nada encontrado</h3><p>Tente outro termo ou ajuste os filtros.</p></div>`;
    $('#wordListingCount').textContent = `Mostrando ${fmt(listed.length)} de ${fmt(matching.length)} palavras`;
    $('#loadMoreWords').classList.toggle('hidden', matching.length <= listLimit);
  }
  function renderSettings() {
    $('#settingTotal').innerHTML = `<strong>${fmt(activeWords().length)}</strong> de ${fmt(words.length)} ativas`;
    $('#groupSettings').innerHTML = POS_ORDER.map(pos => `<div class="group-panel"><div class="group-title"><div class="group-icon ${pos === 'adverb'?'adv':''}">${pos === 'adjective'?'Aa':'↗'}</div><div><h3>${POS_LABEL[pos]}s</h3><small>${fmt(words.filter(w=>w.pos===pos).length)} palavras no banco</small></div></div>${TIER_ORDER.map(tier => { const a = group(pos,tier); const on = a.filter(active).length; return `<div class="group-tier"><div><div class="group-tier-title">${TIER_LABEL[tier]}</div><div class="group-tier-note">${fmt(on)} de ${fmt(a.length)} ativas</div></div><div class="group-tier-controls"><button class="mini-btn" type="button" data-group="${pos}|${tier}|on">Ativar tudo</button><button class="mini-btn" type="button" data-group="${pos}|${tier}|off">Desativar</button></div></div>`; }).join('')}</div>`).join('');
  }
  function renderStats() {
    const attempts = totalAttempts();
    $('#statsCards').innerHTML = [
      statCard('target', '', 'Respostas corretas',fmt(totalCorrect()),`${fmt(attempts)} tentativas`),
      statCard('spark','mint','Precisão geral',`${accuracy()}%`,'Somente nos quizzes'),
      statCard('check','peach','Palavras em domínio',fmt(mastered()),'3+ acertos e 80%+ precisão'),
      statCard('card','blue','Cartões revisados',fmt(Object.keys(state.cards).length),'Palavras com revisão registrada')
    ].join('');
    const week = [];
    for (let i=6; i>=0; i--) { const d = new Date();d.setDate(d.getDate()-i);week.push({label:d.toLocaleDateString('pt-BR',{weekday:'short'}).replace('.',''), date:simpleDate(d), value:Number(state.daily[simpleDate(d)])||0}); }
    const max = Math.max(1, ...week.map(x=>x.value));
    $('#weeklyBars').innerHTML = week.map(x=>`<div class="week-col"><span class="week-value">${fmt(x.value)}</span><div class="week-bar-wrap"><span class="week-bar" style="height:${100*x.value/max}%"></span></div><span class="week-label" title="${x.date}">${escapeHTML(x.label)}</span></div>`).join('');
    const weak = words.map(w=>({...w, ...statOf(w.id)})).filter(w=>(w.wrong||0)>0).sort((a,b)=>b.wrong-a.wrong || a.correct-b.correct).slice(0,7);
    $('#weakWords').innerHTML = weak.length? weak.map(w=>`<div class="weak-row"><div><strong>${escapeHTML(w.en)}</strong><small>${escapeHTML(w.pt[0])} · ${POS_LABEL[w.pos]}</small></div><span>${fmt(w.wrong)} erro${w.wrong===1?'':'s'}</span></div>`).join('') : `<p style="font-size:12px;line-height:1.8">Você ainda não teve erros registrados. Eles aparecerão aqui para orientar suas revisões.</p>`;
  }
  // --- Quizzes ------------------------------------------------------------
  function eligiblePuzzles() { return validPuzzles.filter(p => p.adjectives.every(en => active(wordMap.get(`adjective:${en.toLowerCase()}`)))); }
  function quizCandidates(type, pos) {
    if (type === 'order') return pos === 'adverb' ? [] : eligiblePuzzles();
    if (type === 'classify') return pos !== 'all' ? [] : activeWords().filter(w => ambiguity.get(normalize(w.en)).size === 1 && !ambiguousForClassify.has(normalize(w.en)));
    return activeWords(pos);
  }
  function availableTypes(pos, mode) {
    const possible = mode === 'mixed' ? ['write-en','write-pt','choice-en','choice-pt','classify','order'] : [mode];
    return possible.filter(type => quizCandidates(type, pos).length > 0);
  }
  function renderQuizAvailability() {
    const mode = $('#quizMode').value;
    const posSel = $('#quizPos');
    if (mode === 'order') { posSel.value = 'adjective'; posSel.disabled = true; }
    else if (mode === 'classify') { posSel.value = 'all'; posSel.disabled = true; }
    else posSel.disabled = false;
    const types = availableTypes(posSel.value, mode);
    const basic = activeWords(posSel.value).length;
    const orderCount = eligiblePuzzles().length;
    const classCount = quizCandidates('classify','all').length;
    const info = mode === 'order' ? `${orderCount} combinações compatíveis com suas palavras ativas` : mode === 'classify' ? `${classCount} palavras não ambíguas disponíveis` : `${fmt(basic)} palavras ativas · ${mode==='mixed'?`${orderCount} desafios de ordem · `:''}${classCount} palavras classificáveis`;
    $('#quizAvailable').textContent = info;
    $('#startQuiz').disabled = types.length === 0;
  }
  function startQuiz(preset) {
    if (preset) { $('#quizMode').value = preset; $('#quizPos').value = preset === 'order' ? 'adjective' : 'all'; }
    renderQuizAvailability();
    const mode = $('#quizMode').value, pos = $('#quizPos').value;
    const types = availableTypes(pos, mode);
    if (!types.length) { toast('Ative mais palavras nas configurações para jogar.', true); return; }
    session = { mode, pos, limit: Number($('#quizLimit').value), types, used: new Set(), usedPuzzles: new Set(), typeBag: [], current: null, number: 0, correct: 0, answered: false, selected: null };
    $('#quizConfig').classList.add('hidden'); $('#quizResults').classList.add('hidden'); $('#quizStage').classList.remove('hidden');
    nextQuestion();
  }
  function pickQuestion() {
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
  function nextQuestion() {
    if (!session) return;
    if (session.limit && session.number >= session.limit) { finishQuiz(); return; }
    session.current = pickQuestion();
    if (!session.current) { finishQuiz(); return; }
    session.number++;
    session.answered = false; session.selected = null;
    $('#feedback').classList.add('hidden');
    $('#feedback').classList.remove('error');
    $('#checkAnswer').classList.remove('hidden'); $('#nextQuestion').classList.add('hidden');
    $('#checkAnswer').disabled = false;
    $('#quizCount').textContent = session.limit ? `Pergunta ${session.number} de ${session.limit}` : `Pergunta ${session.number} · modo livre`;
    $('#quizScore').textContent = `${session.correct} acerto${session.correct===1?'':'s'}`;
    $('#quizProgress').style.width = `${session.limit ? (session.number-1)/session.limit*100 : 0}%`;
    const q = session.current;
    $('#questionTier').textContent = q.type === 'order' ? 'ORDEM GRAMATICAL' : TIER_LABEL[q.word.tier].toUpperCase();
    const titleByType = { 'write-en':'DIGITE EM INGLÊS','write-pt':'DIGITE EM PORTUGUÊS','choice-en':'ESCOLHA EM INGLÊS','choice-pt':'ESCOLHA EM PORTUGUÊS','classify':'CLASSE GRAMATICAL','order':'ARRASTE E ORDENE' };
    $('#questionType').textContent = titleByType[q.type];
    $('#questionBody').innerHTML = '';
    const w = q.word;
    if (q.type === 'write-en') {
      $('#questionPrompt').textContent = `Como se diz “${w.pt[0]}” em inglês?`;
      $('#questionHelp').textContent = `Digite a tradução do ${POS_LABEL[w.pos].toLowerCase()}. Sinônimos equivalentes do banco podem ser aceitos.`;
      $('#questionBody').innerHTML = `<input id="answerInput" type="text" class="write-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Sua resposta em inglês..." aria-label="Resposta em inglês" />`;
      $('#answerInput').focus();
    } else if (q.type === 'write-pt') {
      $('#questionPrompt').textContent = `O que significa “${w.en}”?`;
      $('#questionHelp').textContent = `Escreva em português. Sinônimos cadastrados são aceitos (acentos são opcionais).`;
      $('#questionBody').innerHTML = `<input id="answerInput" type="text" class="write-input" autocomplete="off" placeholder="Sua resposta em português..." aria-label="Resposta em português" />`;
      $('#answerInput').focus();
    } else if (q.type === 'choice-en' || q.type === 'choice-pt') {
      const toEN = q.type === 'choice-en';
      $('#questionPrompt').textContent = toEN ? `Qual é a versão em inglês de “${w.pt[0]}”?` : `Qual é o significado de “${w.en}”?`;
      $('#questionHelp').textContent = 'Selecione a alternativa correta.';
      const others = shuffle(words.filter(x => x.pos === w.pos && x.id !== w.id && x.tier === w.tier && (toEN ? normalize(x.en) !== normalize(w.en) : normalize(x.pt[0]) !== normalize(w.pt[0]))));
      const options = [w], usedLabels = new Set([normalize(toEN?w.en:w.pt[0])]);
      for (const other of [...others, ...shuffle(words.filter(x=>x.pos===w.pos && x.tier!==w.tier && x.id !== w.id))]) {
        if (options.length >= 4) break;
        const label = normalize(toEN?other.en:other.pt[0]);
        if (usedLabels.has(label)) continue;
        // Evite alternativas que compartilhem um significado cadastrado.
        if (toEN && normalizedPT.get(other.id).has(normalize(w.pt[0]))) continue;
        if (!toEN && normalizedPT.get(w.id).has(normalize(other.pt[0]))) continue;
        usedLabels.add(label); options.push(other);
      }
      q.options = shuffle(options);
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
    if (q.type.startsWith('write-')) return $('#answerInput')?.value.trim() || '';
    if (q.type === 'order') return q.orderAnswer.join('|');
    return session.selected;
  }
  function checkAnswer() {
    if (!session || session.answered) return;
    const q = session.current;
    const answer = selectedResponse();
    if (!answer) { toast('Responda primeiro para verificar.', true); return; }
    if (q.type === 'order' && q.orderAnswer.length !== q.puzzle.adjectives.length) { toast('Posicione todas as palavras antes de verificar.', true); return; }
    let correct = false, expected = '', detail = '';
    if (q.type === 'write-en') {
      const expectedEN = new Set([normalize(q.word.en), ...[...(byPTAny.get(`${q.word.pos}:${normalize(q.word.pt[0])}`)||[])].map(normalize)]);
      correct = expectedEN.has(normalize(answer));
      expected = q.word.en;
      if (expectedEN.size > 1) detail = `Também aceitos por equivalência no banco: ${[...expectedEN].filter(s=>s!==normalize(q.word.en)).slice(0,6).join(', ')}.`;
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
    noteAnswer(q, correct);
    session.correct += correct ? 1 : 0;
    session.answered = true;
    const feedback = $('#feedback');
    feedback.classList.toggle('error', !correct);
    const yourAnswer = q.type === 'order' ? q.orderAnswer.join(' ') : (q.type.includes('choice') && q.options ? (q.options.find(x=>x.id===answer)?.[q.type==='choice-en'?'en':'pt'] ?? '') : answer);
    const yourAnswerStr = Array.isArray(yourAnswer)?yourAnswer[0]:yourAnswer;
    feedback.innerHTML = `<strong>${correct?'✓ Resposta correta!':'✕ Vamos reforçar essa palavra.'}</strong>${correct?'Excelente! Você recuperou a resposta.':`Resposta esperada: <b>${escapeHTML(expected)}</b>.`}${!correct&&yourAnswerStr?`<div class="example">Sua resposta: ${escapeHTML(yourAnswerStr)}</div>`:''}${detail?`<div class="example">${escapeHTML(detail)}</div>`:''}${q.word?`<div class="example">${escapeHTML(q.word.en)} = ${escapeHTML(q.word.pt.slice(0,4).join('; '))}</div>`:''}`;
    feedback.classList.remove('hidden');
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
    $('#quizScore').textContent = `${session.correct} acerto${session.correct===1?'':'s'}`;
    $('#checkAnswer').classList.add('hidden'); $('#nextQuestion').classList.remove('hidden');
    $('#nextQuestion').textContent = session.limit && session.number >= session.limit ? 'Ver resultado →' : 'Próxima pergunta →';
    $('#nextQuestion').focus();
  }
  function finishQuiz() {
    if (!session) return;
    const n = session.number, c = session.correct, pct = n ? Math.round(c/n*100) : 0;
    $('#quizStage').classList.add('hidden'); $('#quizResults').classList.remove('hidden');
    $('#quizResults').innerHTML = `<div class="results-symbol">${pct>=85?'✧':pct>=60?'✳':'↗'}</div><span class="eyebrow small">SESSÃO CONCLUÍDA</span><h2>${pct>=85?'Muito bem!':pct>=60?'Bom progresso!':'Continue praticando!'}</h2><div class="results-big">${pct}%</div><p>Você acertou <strong>${c}</strong> de <strong>${n}</strong> questões. Cada tentativa ajuda a identificar as palavras que merecem atenção.</p><div class="results-actions"><button type="button" class="btn btn-primary" data-result="again">Praticar novamente ${icon('refresh')}</button><button type="button" class="btn btn-outline" data-page-go="stats">Ver minha evolução ${icon('chart')}</button><button type="button" class="btn btn-outline" data-result="config">Alterar desafio</button></div>`;
    session = null;
    renderGlobal();
  }
  function leaveQuiz() {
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
    const pos = $('#flashPos').value, scope = $('#flashScope').value;
    const candidates = activeWords(pos).filter(w => scope === 'all' || due(w));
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
      const all = activeWords($('#flashPos').value);
      $('#flashEmpty').innerHTML = `<div class="empty-spark">${all.length?'✧':'◇'}</div><h3>${all.length?'Revisões em dia!':'Nenhuma palavra ativa'}</h3><p>${all.length?'Você concluiu a seleção de cartões. Quando chegar o momento de revisá-los, eles voltarão a aparecer aqui. Você também pode estudar todas as palavras ativas.':'Ative algumas palavras em Configurações ou na lista do baú para iniciar sua revisão.'}</p><button type="button" class="btn btn-outline" data-page-go="${all.length?'flash':'settings'}">${all.length?'Rever cartões':'Ativar palavras'} ${icon('arrow')}</button>`;
      if (all.length) {
        const button = $('#flashEmpty button');
        button.onclick = () => { $('#flashScope').value = 'all'; startFlash(); };
      }
      return;
    }
    $('#flashCard').classList.remove('flipped');
    $('#flashFront').textContent = currentFlash.en;
    $('#flashBack').textContent = currentFlash.pt.slice(0,4).join(' · ');
    $('#flashBackEn').textContent = currentFlash.en;
    $('#flashFrontTag').textContent = `${POS_LABEL[currentFlash.pos].toUpperCase()} · ${TIER_LABEL[currentFlash.tier].toUpperCase()}`;
    $('#flashCounter').textContent = `Cartão ${fmt(flashIndex+1)} / ${fmt(flashQueue.length)}`;
    const nDue = activeWords($('#flashPos').value).filter(due).length;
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
    const data = { app: 'bau-de-vocabulario', version: 1, exportedAt: new Date().toISOString(), state };
    const blob = new Blob([JSON.stringify(data,null,2)], {type:'application/json'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href=url; link.download=`bau-vocabulario-backup-${simpleDate()}.json`;
    document.body.appendChild(link); link.click(); link.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast('Backup exportado em formato JSON.');
  }
  function parseBackup(obj) {
    if (!obj || obj.app !== 'bau-de-vocabulario' || obj.version !== 1 || !obj.state || typeof obj.state !== 'object') throw new Error('Arquivo não é um backup compatível com o Baú V1.');
    const data = obj.state;
    if (!data.overrides || typeof data.overrides !== 'object' || Array.isArray(data.overrides)) throw new Error('O backup não contém as configurações de palavras esperadas.');
    const next = defaultState();
    for (const [id, value] of Object.entries(data.overrides)) if (wordMap.has(id) && typeof value === 'boolean') next.overrides[id] = value;
    if (data.stats && typeof data.stats === 'object') for (const [id,s] of Object.entries(data.stats)) {
      if (!wordMap.has(id) || !s || typeof s !== 'object') continue;
      const correct = Number(s.correct), wrong = Number(s.wrong);
      if (Number.isInteger(correct) && Number.isInteger(wrong) && correct>=0 && wrong>=0 && correct<1e8 && wrong<1e8) next.stats[id] = {correct,wrong};
    }
    if (data.cards && typeof data.cards === 'object') for (const [id,c] of Object.entries(data.cards)) {
      if (!wordMap.has(id) || !c || typeof c !== 'object') continue;
      const due = Number(c.due), last = Number(c.last), interval = Number(c.interval), reps = Number(c.reps), lapses = Number(c.lapses), ease=Number(c.ease);
      if ([due,last,interval,reps,lapses,ease].every(Number.isFinite) && due>=0 && due<1e16 && last>=0 && last<1e16 && reps>=0 && lapses>=0 && interval>=0 && ease>=1) next.cards[id]={due,last,interval,reps,lapses,ease};
    }
    if (data.daily && typeof data.daily === 'object') for (const [date,n] of Object.entries(data.daily)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isInteger(n) && n>=0 && n<1e9) next.daily[date] = n;
    }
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

  // --- Interaction bindings ----------------------------------------------
  function bindEvents() {
    document.addEventListener('click', e => {
      const nav = e.target.closest('[data-page-go]');
      if (nav) { openPage(nav.dataset.pageGo); return; }
      const launch = e.target.closest('[data-launch]');
      if (launch) { openPage('quiz'); leaveQuiz(); startQuiz(launch.dataset.launch); return; }
      const groupBtn = e.target.closest('[data-group]');
      if (groupBtn) { const [pos,tier,action]=groupBtn.dataset.group.split('|'); setGroup(pos,tier,action==='on'); return; }
      const toggle = e.target.closest('[data-word-toggle]');
      if (toggle) { setSingle(toggle.dataset.wordToggle, toggle.getAttribute('aria-checked') !== 'true'); return; }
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
      const result = e.target.closest('[data-result]');
      if (result) { if (result.dataset.result==='again') startQuiz(); else leaveQuiz(); return; }
    });
    $('#mobileMenu').addEventListener('click',()=>{$('#sidebar').classList.toggle('open');document.body.classList.toggle('menu-open');});
    document.body.addEventListener('click',e=>{if(document.body.classList.contains('menu-open')&&!e.target.closest('.sidebar')&&!e.target.closest('#mobileMenu')) {$('#sidebar').classList.remove('open');document.body.classList.remove('menu-open');}});
    $('#themeBtn').addEventListener('click',()=>{state.theme=state.theme==='dark'?'light':'dark';applyTheme();save();});
    ['quizMode','quizPos'].forEach(id=>$('#'+id).addEventListener('change',renderQuizAvailability));
    $('#startQuiz').addEventListener('click',()=>startQuiz());
    $('#quitQuiz').addEventListener('click',leaveQuiz);
    $('#checkAnswer').addEventListener('click',checkAnswer);
    $('#nextQuestion').addEventListener('click',nextQuestion);
    $('#quizResults').addEventListener('click',e=>{if(e.target.closest('[data-result="again"]')){} });
    $('#questionBody').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&e.target.id==='answerInput') {e.preventDefault();checkAnswer();}});
    ['wordPos','wordTier','wordState'].forEach(id=>$('#'+id).addEventListener('change',()=>{listLimit=70;renderLibrary();}));
    $('#wordSearch').addEventListener('input',()=>{listLimit=70;renderLibrary();});
    $('#loadMoreWords').addEventListener('click',()=>{listLimit+=70;renderLibrary();});
    $('#flashPos').addEventListener('change',startFlash);
    $('#flashScope').addEventListener('change',startFlash);
    $('#reshuffleFlash').addEventListener('click',()=>{startFlash();toast('Cartões reorganizados.');});
    $('#flashCard').addEventListener('click',()=>$('#flashCard').classList.toggle('flipped'));
    $('#speakFlash').addEventListener('click',()=>{if(currentFlash) pronounce(currentFlash.en);});
    $('#exportBtn').addEventListener('click',exportBackup);
    $('#importBtn').addEventListener('click',()=>$('#importInput').click());
    $('#importInput').addEventListener('change',async e=>{
      const file = e.target.files?.[0]; e.target.value=''; if (!file) return;
      if(file.size>4_000_000) {toast('O arquivo é grande demais para um backup V1.',true);return;}
      try {
        const parsed = parseBackup(JSON.parse(await file.text()));
        confirmAction('Importar backup','Isso substituirá as ativações e todo o progresso registrado neste navegador. Deseja continuar?',()=>{
          state=parsed; save();applyTheme();renderGlobal();renderHome();renderLibrary();renderSettings();renderStats();leaveQuiz();toast('Backup importado com sucesso.');
        });
      } catch (err) { toast(err.message||'Backup inválido ou corrompido.', true); }
    });
    $('#resetProgressBtn').addEventListener('click',()=>confirmAction('Zerar desempenho','Apagar respostas, estatísticas e revisões de flashcards? Sua seleção de palavras ativas será mantida.',()=>{state.stats={};state.cards={};state.daily={};save();renderHome();renderStats();toast('Histórico de desempenho zerado.');}));
    $('#resetAllBtn').addEventListener('click',()=>confirmAction('Restaurar padrão','Todas as palavras comuns voltarão a ficar ativas; as demais serão desativadas, e o histórico de estudo será apagado. Continuar?',()=>{state=defaultState();save();applyTheme();renderGlobal();renderHome();renderSettings();renderLibrary();renderStats();leaveQuiz();toast('Configurações restauradas.');}));
    $('#modalCancel').addEventListener('click',()=>{$('#confirmModal').classList.add('hidden');modalOnConfirm=null;});
    $('#modalConfirm').addEventListener('click',()=>{const cb=modalOnConfirm;modalOnConfirm=null;$('#confirmModal').classList.add('hidden');cb?.();});
    $('#confirmModal').addEventListener('click',e=>{if(e.target.id==='confirmModal') {$('#confirmModal').classList.add('hidden');modalOnConfirm=null;}});
    document.addEventListener('keydown',e=>{if(e.key==='Escape') {$('#confirmModal').classList.add('hidden');modalOnConfirm=null;}});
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
  window.BauVocabulario = Object.freeze({ getTotal:()=>words.length, getWords:()=>words.map(w=>({...w, pt:[...w.pt]})), getActiveCount:()=>activeWords().length, getOrderPuzzles:()=>validPuzzles.length, getState:()=>structuredClone(state) });
  applyTheme(); bindEvents(); renderGlobal(); renderHome(); renderQuizAvailability();
})();
