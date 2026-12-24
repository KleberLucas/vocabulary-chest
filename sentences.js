/* Sentence Chest — catálogo, estado e prática de tradução escrita. */
(() => {
  'use strict';
  const blocks = window.BAU_SENTENCE_BLOCKS;
  const topics = [...window.BAU_SENTENCE_TOPICS].sort((a, b) => a.order - b.order);
  const byTopic = new Map(topics.map(topic => [topic.id, topic]));
  const frequencies = { C: 'Comum', U: 'Incomum', R: 'Rara' };
  const lengths = { S: 'Curta', M: 'Média', L: 'Longa' };
  const directions = { 'pt-en': 'Português → Inglês', 'en-pt': 'Inglês → Português' };
  const ratings = { wrong: 'Errei ou não consegui traduzir', partial: 'Acertei parcialmente', correct: 'Acertei', unrated: 'Sem avaliação' };
  const totals = { '5': '5 exercícios', '10': '10 exercícios', '20': '20 exercícios', '30': '30 exercícios', '50': '50 exercícios', all: 'Toda a seleção' };
  const MAX_DRAFT = 12000;
  const PAGE_SIZE = 12;
  const complements = [
    {
      title: 'Pedir ajuda com menos imposição',
      prompt: 'Reformule “Send me the receipt” como um pedido cordial a alguém do atendimento.',
      model: 'Could you send me the receipt, please?',
      tip: 'Could you…? transforma uma instrução direta em um pedido. Preserve quem deve enviar o recibo.'
    },
    {
      title: 'Pedir uma informação com pergunta indireta',
      prompt: 'Reformule “Where is the baggage claim?” começando com “Could you tell me”.',
      model: 'Could you tell me where the baggage claim is?',
      tip: 'Depois de where, use a ordem sujeito + verbo. Baggage claim é a área de retirada de bagagem.'
    },
    {
      title: 'Confirmar um estado',
      prompt: 'Traduza “O caixa está aberto, né?” usando uma question tag com o verbo da primeira oração.',
      model: "The register is open, isn't it?",
      tip: 'A primeira oração afirmativa usa is. A tag retoma o auxiliar na negativa e troca the register por it.'
    },
    {
      title: 'Confirmar uma ação no passado',
      prompt: 'Traduza “Você enviou o comprovante ontem, né?” usando uma question tag.',
      model: "You sent the receipt yesterday, didn't you?",
      tip: 'Na tag, retome o passado simples com did. O verbo sent já aparece na primeira oração.'
    },
    {
      title: 'Confirmar uma limitação',
      prompt: 'Traduza “A gente não pode estacionar aqui, pode?” usando uma question tag.',
      model: "We can't park here, can we?",
      tip: 'Como a primeira oração é negativa, retome can na afirmativa na tag.'
    },
    {
      title: 'Imaginar outro resultado no passado',
      prompt: 'Traduza “Se eu tivesse conferido o horário, não teria perdido o ônibus.”',
      model: "If I'd checked the schedule, I wouldn't have missed the bus.",
      tip: 'A condição e o resultado pertencem ao passado. Aqui, I’d checked equivale a I had checked.'
    },
    {
      title: 'Ligar uma decisão passada à situação atual',
      prompt: 'Traduza “Se tivéssemos feito a reserva ontem, já teríamos uma mesa agora.”',
      model: "If we'd made a reservation yesterday, we'd have a table now.",
      tip: 'We’d made significa we had made. We’d have a table significa we would have a table no presente.'
    },
    {
      title: 'Ligar uma condição atual a um resultado passado',
      prompt: 'Traduza “Se eu morasse mais perto do escritório, teria ido à reunião ontem.”',
      model: "If I lived closer to the office, I would've gone to the meeting yesterday.",
      tip: 'If I lived descreve uma situação atual imaginada. Would have gone situa a consequência no passado.'
    },
    {
      title: 'Marcar uma conclusão antes de um prazo',
      prompt: 'Traduza “Quando a reunião começar, já terei enviado o relatório.”',
      model: "By the time the meeting starts, I'll have sent the report.",
      tip: 'Use starts no marco temporal e will have sent para o envio que estará concluído.'
    },
    {
      title: 'Expressar duração até agora',
      prompt: 'Traduza “Estamos esperando uma resposta desde segunda-feira.”',
      model: "We've been waiting for a reply since Monday.",
      tip: 'Have been waiting apresenta uma espera ainda em curso. Since introduz o início da espera.'
    },
    {
      title: 'Apresentar uma causa possível',
      prompt: 'Traduza “Talvez o atraso tenha sido causado por um erro de endereço.”',
      model: 'The delay might have been caused by an address error.',
      tip: 'Might have been caused indica uma explicação possível para um fato passado. Perhaps the delay was caused by an address error também preserva a incerteza.'
    }
  ];

  function readCatalog(source) {
    return source.trim().split(/\r?\n/).filter(line => line.trim()).map(line => {
      const [key, codes, pt, en, alternateEn, alternatePt, related] = line.split('|');
      const [topic, order] = key.split('.');
      const expand = value => value.replaceAll('\\n', '\n');
      return {
        id: 'sc-' + key, category: 't' + topic, order: Number(order),
        frequency: codes[0], length: codes[1], pt: expand(pt), en: expand(en),
        alternateEn: alternateEn ? alternateEn.split(' / ').map(expand) : [],
        alternatePt: alternatePt ? alternatePt.split(' / ').map(expand) : [],
        related: related ? related.split(',') : []
      };
    }).sort((a, b) => byTopic.get(a.category).order - byTopic.get(b.category).order || a.order - b.order);
  }

  const catalog = readCatalog(window.BAU_SENTENCE_TEXT);
  const byId = new Map(catalog.map(exercise => [exercise.id, exercise]));
  const categories = new Map(topics.map(topic => [topic.id, []]));
  for (const exercise of catalog) categories.get(exercise.category).push(exercise);

  function defaults() {
    return {
      active: {}, attempts: [],
      preferences: { direction: 'pt-en', order: 'sequence', scope: 'all', limit: '10',
        frequencies: Object.keys(frequencies), lengths: Object.keys(lengths), topics: null }
    };
  }

  const allowed = (value, choices, fallback) => choices.includes(value) ? value : fallback;
  const selection = (value, check, fallback) => Array.isArray(value) ? [...new Set(value.filter(check))] : fallback;
  const validId = value => typeof value === 'string' && /^sc-\d{3,}\.\d{3,}$/.test(value);
  const validTopic = value => typeof value === 'string' && /^t\d{3,}$/.test(value);

  function restore(raw) {
    const state = defaults();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state;
    const from = raw.preferences || {};
    const pref = state.preferences;
    pref.direction = allowed(from.direction, Object.keys(directions), pref.direction);
    pref.order = allowed(from.order, ['sequence', 'random'], pref.order);
    pref.scope = allowed(from.scope, ['active', 'all'], pref.scope);
    pref.limit = allowed(from.limit, Object.keys(totals), pref.limit);
    pref.frequencies = selection(from.frequencies, code => Object.hasOwn(frequencies, code), pref.frequencies);
    pref.lengths = selection(from.lengths, code => Object.hasOwn(lengths, code), pref.lengths);
    pref.topics = selection(from.topics, validTopic, null);
    if (raw.active && typeof raw.active === 'object') {
      for (const [id, on] of Object.entries(raw.active)) if (on === true && validId(id)) state.active[id] = true;
    }
    if (Array.isArray(raw.attempts)) for (const attempt of raw.attempts) {
      if (!attempt || !validId(attempt.id) || !validTopic(attempt.category) ||
          !Object.hasOwn(frequencies, attempt.frequency) || !Object.hasOwn(lengths, attempt.length) ||
          !Object.hasOwn(directions, attempt.direction) || !Object.hasOwn(ratings, attempt.rating) ||
          !Number.isSafeInteger(attempt.time) || attempt.time < 0 || typeof attempt.response !== 'string') continue;
      const { id, category, frequency, length, direction, rating, time, response } = attempt;
      state.attempts.push({ id, category, frequency, length, direction, rating, time, response: response.slice(0, MAX_DRAFT) });
    }
    return state;
  }

  function eligible(state, pool = catalog) {
    const { preferences: pref, active } = state;
    const selected = pref.topics === null ? null : new Set(pref.topics);
    const seen = new Set();
    return pool.filter(item => {
      if (seen.has(item.id) || (pref.scope === 'active' && active[item.id] !== true) ||
          !pref.frequencies.includes(item.frequency) || !pref.lengths.includes(item.length) ||
          (selected && !selected.has(item.category) && !item.related.some(topic => selected.has(topic)))) return false;
      seen.add(item.id);
      return true;
    });
  }

  const blank = () => ({ attempts: 0, written: 0, wrong: 0, partial: 0, correct: 0, unrated: 0 });
  function count(tally, attempt) {
    tally.attempts++;
    tally[attempt.rating]++;
    if (attempt.response.trim()) tally.written++;
  }

  function summarize(attempts) {
    const total = blank();
    const distinct = new Set();
    const breakdown = Object.fromEntries(['category', 'frequency', 'length', 'direction'].map(key => [key, new Map()]));
    for (const attempt of attempts) {
      count(total, attempt);
      distinct.add(attempt.id);
      for (const [key, groups] of Object.entries(breakdown)) {
        const value = attempt[key];
        if (!groups.has(value)) groups.set(value, blank());
        count(groups.get(value), attempt);
      }
    }
    return { ...total, distinct: distinct.size, breakdown };
  }

  function mount({ getState, update, shuffle, fmt, escapeHTML: esc, normalize, confirmAction }) {
    const $ = id => document.getElementById(id);
    const form = $('sentenceForm');
    const study = $('sentenceStudy');
    const complementPanel = $('sentenceComplements');
    let session = null;
    let category = null;
    let page = 0;
    const label = id => byTopic.get(id)?.label || id;
    const optionList = choices => Object.entries(choices).map(([value, name]) => `<option value="${value}">${name}</option>`).join('');
    const checkboxList = (name, choices) => Object.entries(choices).map(([value, text]) =>
      `<label class="sentence-choice"><input type="checkbox" name="${name}" value="${value}"> ${esc(text)}</label>`).join('');
    const progress = (value, max, name) => `<progress value="${value}" max="${max || 1}" aria-label="${esc(name)}"></progress>`;
    const pills = item => `<span>${frequencies[item.frequency]}</span><span>${lengths[item.length]}</span>`;
    const text = (value, lang) => `<p class="sentence-text" lang="${lang}">${esc(value)}</p>`;

    $('sentenceComplementList').innerHTML = complements.map(({ title, prompt, model, tip }, index) => {
      const draftId = `sentenceComplementDraft-${index + 1}`;
      return `<details name="sentence-complement" class="sentence-complement">
        <summary>${esc(title)}</summary>
        <label for="${draftId}" class="sentence-complement-prompt">${esc(prompt)}</label>
        <textarea id="${draftId}" class="sentence-complement-draft" rows="3" maxlength="500"
          lang="en-US" spellcheck="false" autocomplete="off"></textarea>
        <details><summary>Ver modelo e comentário</summary>${text(model, 'en-US')}<p>${esc(tip)}</p></details>
      </details>`;
    }).join('');

    for (const [id, choices] of Object.entries({
      sentenceDirection: directions, sentenceOrder: { sequence: 'Do início ao fim', random: 'Aleatória' },
      sentenceScope: { active: 'Somente exercícios ativados', all: 'Coleção completa' }, sentenceLimit: totals,
      sentenceFilterFrequency: { all: 'Todas as frequências', ...frequencies },
      sentenceFilterLength: { all: 'Todos os comprimentos', ...lengths }
    })) $(id).innerHTML = optionList(choices);
    $('sentenceFrequencies').insertAdjacentHTML('beforeend', checkboxList('frequencies', frequencies));
    $('sentenceLengths').insertAdjacentHTML('beforeend', checkboxList('lengths', lengths));
    $('sentenceTopics').innerHTML = blocks.map((name, index) =>
      `<details ${index === 0 ? 'open' : ''}><summary>${esc(name)}</summary><div class="sentence-topic-list">${checkboxList('topics',
        Object.fromEntries(topics.filter(topic => topic.block === index + 1).map(topic => [topic.id, topic.label])))}</div></details>`).join('');

    const selectedFrom = name => [...form.querySelectorAll(`input[name="${name}"]:checked`)].map(input => input.value);
    function readForm() {
      const picked = selectedFrom('topics');
      const unknown = getState().preferences.topics?.filter(id => !byTopic.has(id)) || [];
      return {
        direction: $('sentenceDirection').value, order: $('sentenceOrder').value, scope: $('sentenceScope').value,
        limit: $('sentenceLimit').value, frequencies: selectedFrom('frequencies'), lengths: selectedFrom('lengths'),
        topics: picked.length === topics.length ? null : [...picked, ...unknown]
      };
    }

    function refreshCount() {
      const state = getState();
      const size = eligible(state).length;
      $('sentenceEligible').textContent = size ? `${fmt(size)} ${size === 1 ? 'exercício elegível' : 'exercícios elegíveis'}` :
        'Nenhum exercício corresponde à seleção. Ajuste os filtros ou escolha a coleção completa.';
      $('sentenceStart').disabled = size === 0;
      const selected = state.preferences.topics;
      const count = selected === null ? topics.length : selected.filter(id => byTopic.has(id)).length;
      $('sentenceTopicSummary').textContent = `Assuntos · ${fmt(count)} de ${fmt(topics.length)} selecionados`;
    }

    function renderForm() {
      const pref = getState().preferences;
      for (const [id, key] of Object.entries({ sentenceDirection: 'direction', sentenceOrder: 'order', sentenceScope: 'scope', sentenceLimit: 'limit' })) {
        $(id).value = pref[key];
      }
      for (const input of form.querySelectorAll('input[type=checkbox]')) {
        input.checked = pref[input.name] === null || pref[input.name].includes(input.value);
      }
      refreshCount();
    }

    function savePreferences(preferences) {
      if (update({ ...getState(), preferences })) refreshCount();
      else renderForm();
    }

    function showSetup(focus = false) {
      session = null;
      study.hidden = true;
      form.hidden = false;
      complementPanel.hidden = false;
      study.replaceChildren();
      renderForm();
      if (focus) $('sentenceDirection').focus();
    }

    const inEnglish = direction => direction === 'pt-en';
    function focusStudy() {
      study.querySelector('h2')?.focus();
      study.scrollIntoView?.({ block: 'start' });
    }

    function renderExercise() {
      const { queue, index, direction } = session;
      const item = queue[index];
      const en = inEnglish(direction);
      study.innerHTML = `<div class="sentence-actions sentence-session-top">
        <span id="sentenceCounter">Exercício ${fmt(index + 1)} de ${fmt(queue.length)}</span>
        <button type="button" class="btn btn-outline btn-compact" data-sentence-quit>Encerrar sessão</button>
        </div>${progress(index + 1, queue.length, 'Progresso da sessão')}
        <div class="sentence-pills"><span>${esc(label(item.category))}</span>${pills(item)}<span>${directions[direction]}</span></div>
        <h2 tabindex="-1">Texto original</h2>
        ${text(en ? item.pt : item.en, en ? 'pt-BR' : 'en-US')}
        <div id="sentenceAnswer">
          <label class="sentence-draft-label" for="sentenceDraft">Sua tradução em ${en ? 'inglês' : 'português'}</label>
          <textarea id="sentenceDraft" rows="${{ S: 5, M: 8, L: 12 }[item.length]}" maxlength="${MAX_DRAFT}"
            lang="${en ? 'en-US' : 'pt-BR'}" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
          <button type="button" class="btn btn-primary" id="sentenceReveal">Revelar resposta</button>
        </div>`;
      focusStudy();
    }

    function reveal() {
      if (session.response !== null) return;
      const item = session.queue[session.index];
      const en = inEnglish(session.direction);
      const lang = en ? 'en-US' : 'pt-BR';
      session.response = $('sentenceDraft').value;
      const alternatives = en ? item.alternateEn : item.alternatePt;
      $('sentenceAnswer').innerHTML = `<div class="sentence-comparison">
        <section><h3>Sua tradução</h3>${session.response.trim() ? text(session.response, lang) : '<p class="sentence-text">Nenhuma tradução escrita.</p>'}</section>
        <section><h3 id="sentenceReference" tabindex="-1">Tradução de referência</h3>${text(en ? item.en : item.pt, lang)}
        ${alternatives.length ? `<h4>Outras traduções possíveis</h4>${alternatives.map(value => text(value, lang)).join('')}` : ''}</section>
        </div>
        <p class="frequency-note">Outras traduções naturais também podem ser válidas.</p>
        <fieldset class="sentence-fieldset"><legend>Como você avalia sua tradução?</legend>
        <div class="sentence-actions">${Object.entries(ratings).map(([key, name]) =>
          `<button type="button" class="btn ${key === 'unrated' ? 'btn-ghost' : 'btn-outline'}" data-sentence-rate="${key}">${key === 'unrated' ? 'Avançar sem avaliar' : name}</button>`).join('')}</div></fieldset>`;
      $('sentenceReference').focus();
    }

    function saveAttempt(rating) {
      const { id, category, frequency, length } = session.queue[session.index];
      const { direction, response } = session;
      const attempt = { id, category, frequency, length, direction, rating, response, time: Date.now() };
      const state = getState();
      if (!update({ ...state, attempts: [...state.attempts, attempt] })) return false;
      session.attempts.push(attempt);
      return true;
    }

    function results(endedEarly = false) {
      const info = summarize(session.attempts);
      study.innerHTML = `<h2 tabindex="-1">${endedEarly ? 'Sessão encerrada' : 'Sessão concluída'}</h2>
        <p>${fmt(info.attempts)} de ${fmt(session.queue.length)} exercícios praticados.</p>
        ${metricList(info)}
        <div class="sentence-actions"><button type="button" class="btn btn-primary" id="sentenceAgain">Nova sessão</button>
        <button type="button" class="btn btn-outline" data-page-go="sentence-stats">Ver estatísticas de frases</button></div>`;
      focusStudy();
    }

    function start(event) {
      event.preventDefault();
      if (!form.hidden) {
        const state = getState();
        const { order, direction, limit } = state.preferences;
        const options = eligible(state);
        if (!options.length) return;
        const ordered = order === 'random' ? shuffle(options) : options;
        const queue = limit === 'all' ? ordered : ordered.slice(0, Number(limit));
        session = { queue, direction, index: 0, response: null, attempts: [] };
        form.hidden = true;
        complementPanel.hidden = true;
        study.hidden = false;
        renderExercise();
      }
    }

    form.addEventListener('change', () => savePreferences(readForm()));
    form.addEventListener('submit', start);
    $('sentenceAllTopics').addEventListener('click', () => {
      savePreferences({ ...getState().preferences, topics: null });
      renderForm();
    });
    $('sentenceClearTopics').addEventListener('click', () => {
      savePreferences({ ...getState().preferences, topics: [] });
      renderForm();
    });
    study.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || !session) return;
      if (button.id === 'sentenceReveal') reveal();
      if (button.id === 'sentenceAgain') showSetup(true);
      if (button.hasAttribute('data-sentence-quit')) confirmAction('Encerrar sessão',
        session.response === null ? 'O exercício atual ficará sem registro.' : 'O exercício revelado será registrado sem avaliação.', () => {
          if (session.response === null || saveAttempt('unrated')) results(true);
        });
      if (button.dataset.sentenceRate && session.response !== null) {
        if (!saveAttempt(button.dataset.sentenceRate)) return;
        session.index++;
        session.response = null;
        if (session.index === session.queue.length) results();
        else renderExercise();
      }
    });

    function activeCount(items) {
      const active = getState().active;
      return items.reduce((count, item) => count + (active[item.id] === true ? 1 : 0), 0);
    }

    function categoryCard(topic) {
      const items = categories.get(topic.id);
      return `<article class="panel sentence-card">
        <h3>${esc(topic.label)}</h3><div data-sentence-activation="${topic.id}">${activation(topic, items)}</div>
        <div class="sentence-actions">
          <button type="button" class="btn btn-outline btn-compact" data-sentence-category="${topic.id}" data-enabled="true">Ativar todos</button>
          <button type="button" class="btn btn-outline btn-compact" data-sentence-category="${topic.id}" data-enabled="false">Desativar todos</button>
          <button type="button" class="btn btn-ghost btn-compact" data-sentence-open="${topic.id}">Ver exercícios</button>
        </div></article>`;
    }

    function activation(topic, items) {
      const count = activeCount(items);
      return `<p>${fmt(count)} de ${fmt(items.length)} ativos</p>${progress(count, items.length, 'Ativação em ' + topic.label)}`;
    }

    function renderSettings() {
      const root = $('sentenceCategoryCards');
      if (!root.childElementCount) root.innerHTML = blocks.map((name, index) => {
        const group = topics.filter(topic => topic.block === index + 1);
        return `<details ${index === 0 ? 'open' : ''}><summary>${esc(name)}</summary>
          <div class="sentence-card-grid">${group.map(categoryCard).join('')}</div></details>`;
      }).join('');
      for (const target of root.querySelectorAll('[data-sentence-activation]')) {
        const id = target.dataset.sentenceActivation;
        target.innerHTML = activation(byTopic.get(id), categories.get(id));
      }
      if (category) renderCategory();
    }

    function renderCategory() {
      const items = categories.get(category);
      const term = normalize($('sentenceSearch').value);
      const status = $('sentenceFilterActive').value;
      const frequency = $('sentenceFilterFrequency').value;
      const length = $('sentenceFilterLength').value;
      const active = getState().active;
      const filtered = items.filter(item => (status === 'all' || (active[item.id] === true) === (status === 'active')) &&
        (frequency === 'all' || frequency === item.frequency) && (length === 'all' || length === item.length) &&
        (!term || normalize(item.pt).includes(term) || normalize(item.en).includes(term)));
      const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      page = Math.min(page, pages - 1);
      $('sentenceCategoryName').textContent = label(category);
      $('sentenceCategoryStatus').innerHTML = activation(byTopic.get(category), items);
      $('sentenceRows').innerHTML = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(item =>
        `<article class="panel sentence-card" data-sentence-id="${item.id}">
          <div class="sentence-card-header"><div class="sentence-pills">${pills(item)}</div>
          <label class="sentence-choice"><input type="checkbox" data-sentence-toggle="${item.id}" ${active[item.id] === true ? 'checked' : ''} aria-label="Ativar exercício ${item.id}"> Ativo</label></div>
          <div class="sentence-comparison">${text(item.pt, 'pt-BR')}${text(item.en, 'en-US')}</div>
        </article>`).join('');
      $('sentencePageCount').textContent = filtered.length ? `${fmt(filtered.length)} exercícios · Página ${page + 1} de ${pages}` : 'Nenhum exercício encontrado.';
      $('sentencePrevious').disabled = page === 0;
      $('sentenceNext').disabled = page >= pages - 1;
    }

    function activate(items, on) {
      const state = getState();
      const active = { ...state.active };
      for (const item of items) {
        if (on) active[item.id] = true;
        else delete active[item.id];
      }
      update({ ...state, active });
      renderSettings();
    }

    $('sentenceCategoryCards').addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.sentenceCategory) {
        activate(categories.get(button.dataset.sentenceCategory), button.dataset.enabled === 'true');
      }
      if (button.dataset.sentenceOpen) {
        category = button.dataset.sentenceOpen;
        page = 0;
        $('sentenceSearch').value = '';
        for (const id of ['sentenceFilterActive', 'sentenceFilterFrequency', 'sentenceFilterLength']) $(id).value = 'all';
        $('sentenceCategoryCards').hidden = true;
        $('sentenceCategoryDetail').hidden = false;
        renderCategory();
        $('sentenceCategoryName').focus();
        $('sentenceCategoryDetail').scrollIntoView?.({ block: 'start' });
      }
    });
    $('sentenceBackToCategories').addEventListener('click', () => {
      $('sentenceCategoryDetail').hidden = true;
      $('sentenceCategoryCards').hidden = false;
      $('sentenceCategoryCards').querySelector(`[data-sentence-open="${category}"]`).focus();
      category = null;
    });
    $('sentenceRows').addEventListener('change', event => {
      const id = event.target.dataset.sentenceToggle;
      if (!id) return;
      activate([byId.get(id)], event.target.checked);
      ($('sentenceRows').querySelector(`[data-sentence-toggle="${id}"]`) || $('sentenceFilterActive')).focus();
    });
    for (const id of ['sentenceSearch', 'sentenceFilterActive', 'sentenceFilterFrequency', 'sentenceFilterLength']) {
      $(id).addEventListener(id === 'sentenceSearch' ? 'input' : 'change', () => {
        page = 0;
        renderCategory();
      });
    }
    for (const [id, step] of [['sentencePrevious', -1], ['sentenceNext', 1]]) {
      $(id).addEventListener('click', () => {
        page += step;
        renderCategory();
        $('sentencePageCount').focus();
      });
    }

    const columns = { attempts: 'Tentativas', written: 'Traduções escritas', correct: 'Acertos', partial: 'Parciais', wrong: 'Erros', unrated: 'Sem avaliação' };
    function metricList(info) {
      const labels = { ...columns, distinct: 'Exercícios distintos' };
      return `<dl class="sentence-metrics">${Object.entries(labels).map(([key, name]) =>
        `<div><dt>${name}</dt><dd>${fmt(info[key])}</dd></div>`).join('')}</dl>`;
    }

    function renderStats() {
      const info = summarize(getState().attempts);
      const rows = { category: ['Por assunto', Object.fromEntries(topics.map(topic => [topic.id, topic.label]))],
        frequency: ['Por frequência', frequencies], length: ['Por comprimento', lengths], direction: ['Por direção', directions] };
      $('sentenceTotals').innerHTML = metricList(info);
      $('sentenceBreakdown').innerHTML = Object.entries(rows).map(([key, [name, labels]]) => {
        const values = info.breakdown[key];
        const ordered = [...new Set([...Object.keys(labels), ...values.keys()])].filter(value => values.has(value));
        return `<details open><summary>${name}</summary>${ordered.length ? `
          <div class="sentence-table-wrap"><table aria-label="${name}"><thead><tr><th scope="col">Grupo</th>
          ${Object.values(columns).map(column => `<th scope="col">${column}</th>`).join('')}</tr></thead><tbody>
          ${ordered.map(value => `<tr><th scope="row">${esc(labels[value] || value)}</th>${Object.keys(columns).map(column =>
            `<td>${fmt(values.get(value)[column])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` :
          '<p>Nenhuma tentativa registrada.</p>'}</details>`;
      }).join('');
    }

    return { renderPractice: renderForm, renderSettings, renderStats, resetSession: showSetup };
  }

  window.BauSentences = Object.freeze({ defaults, restore, readCatalog, eligible, summarize, mount, topics, catalog });
})();
