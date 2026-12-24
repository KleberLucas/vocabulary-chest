/* V2.5: pure visual-sense rules, shared by the application and regression tests. */
(() => {
  'use strict';
  const norm = value => String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,'').replace(/[–—-]/g,' ').replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
  const isMode = type => type === 'image-write' || type === 'image-choice';
  function imagesFor(word, selectedTopics = [], logic='any') {
    if (word.pos === 'phrasal') {
      const image = window.BAU_PHRASAL_IMAGES?.[word.id];
      if (image?.status !== 'approved' || !/^assets\/images\/phrasals\/[a-z0-9-]+\.webp$/.test(image.path)) return [];
      const matches = !selectedTopics.length || (logic==='all'
        ? selectedTopics.every(id=>word.topics.includes(id))
        : selectedTopics.some(id=>word.topics.includes(id)));
      return matches ? [image] : [];
    }
    const first = window.BAU_IMAGES?.images?.[word.id];
    if (word.pos !== 'noun' || !first) return [];
    // v1 is one representation; v2 keeps it as the default and appends variants.
    // AND must be satisfied by one image, never by a union of different senses.
    return [first,...(Array.isArray(first.variants)?first.variants:[])].filter(image=>
      image?.status==='approved' && /^assets\/images\/nouns\/[a-f0-9]+\.webp$/.test(image.path) && Array.isArray(image.senseTopics) &&
      (!selectedTopics.length || (logic==='all'?selectedTopics.every(id=>image.senseTopics.includes(id)):selectedTopics.some(id=>image.senseTopics.includes(id)))));
  }
  const imageFor = (word,topics=[],logic='any')=>imagesFor(word,topics,logic)[0]||null;
  const chooseImage = (word,topics=[],logic='any',random=Math.random)=>{
    const eligible=imagesFor(word,topics,logic);return eligible[Math.min(eligible.length-1,Math.floor(random()*eligible.length))]||null;
  };
  const forms = (word, image) => [...new Set([word.en, ...(word.acceptedEnglish || []), ...(image?.acceptedAnswers || [])].map(norm))];
  function coverageFor(words, topics) {
    const categories = topics.filter(t=>t.pos==='noun').map(t=>({id:t.id,total:0,approved:0}));
    const byTopic = new Map(categories.map(t=>[t.id,t]));
    const seen = new Set(); let total=0, approved=0;
    for (const word of words) {
      if (word.pos!=='noun' || seen.has(word.id)) continue;
      seen.add(word.id); total++;
      if (imageFor(word)) approved++;
      for (const id of new Set(word.topics)) {
        const category=byTopic.get(id); if (!category) continue;
        category.total++;
        if (imageFor(word,[id])) category.approved++;
      }
    }
    const finish = c=>({...c,missing:c.total-c.approved,percent:c.total?100*c.approved/c.total:0});
    return {...finish({total,approved}),categories:categories.map(finish),
      categoriesWithImages:categories.filter(c=>c.approved>0).length,
      categoriesAt85:categories.filter(c=>c.total>0&&100*c.approved>=85*c.total).length,
      categoriesComplete:categories.filter(c=>c.total>0&&c.approved===c.total).length};
  }
  function options(word, image, words, shuffle) {
    if (word.pos === 'phrasal') {
      const reviewed = new Set(image.distractorIds || []);
      return window.BauPhrasals.choices(word, words.filter(w=>reviewed.has(w.id)), true, norm, shuffle);
    }
    const valid = new Set(forms(word,image));
    const generic=new Set(['object','thing','item','stuff','animal','creature','bird','plant','food','fruit','vegetable','vehicle','clothing','furniture','tool','instrument','insect','person','building']);
    const translations = new Set(word.pt.map(norm));
    const targetSense = norm(image.sense);
    const pool = shuffle(words.filter(w => w.pos === 'noun' && w.topics.some(id=>image.senseTopics.includes(id)) && w.id !== word.id && !valid.has(norm(w.en)) && !generic.has(norm(w.en))
      && !valid.has(norm(w.en).replace(/s$/,''))
      && ![...valid].some(en=>norm(w.en).includes(en+' ')||norm(w.en).endsWith(' '+en)||en.includes(norm(w.en)+' ')||en.endsWith(' '+norm(w.en))||(en.length>=4&&(norm(w.en).endsWith(en)||norm(w.en).startsWith(en))))
      && !w.pt.some(pt => translations.has(norm(pt)) || norm(pt) === targetSense)
      && !imagesFor(w,image.senseTopics).some(im=>forms(w,im).some(en=>valid.has(en)))));
    // Restrict distractors to related categories; an honest two-choice question is useful.
    return shuffle([word, ...pool.slice(0,3)]);
  }
  function visualStats(stat = {}) {
    return { correct: Number(stat.visualCorrect)||0, wrong:Number(stat.visualWrong)||0,
      attempts:(Number(stat.visualCorrect)||0)+(Number(stat.visualWrong)||0),
      writeCorrect:Number(stat.visualWriteCorrect)||0, choiceCorrect:Number(stat.visualChoiceCorrect)||0,
      last:Number(stat.lastVisual)||0 };
  }
  const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeUrl = value => {if(/^assets\/images\/nouns\/[a-f0-9]{24}\.webp$/.test(value))return value;try { const u=new URL(value); return u.protocol==='https:'?escape(u.href):'#'; } catch {return '#';}};
  function creditHTML(id,image=null) {
    const c=(window.BAU_IMAGE_CREDITS||[]).find(c=>c.wordId===id && (!image?.imageId || c.imageId===image.imageId));
    if (!c) return '';
    return `<div class="image-credit"><a href="${safeUrl(c.pageUrl)}" target="_blank" rel="noopener noreferrer">${escape(c.title)}</a> · ${escape(c.author)} · <a href="${safeUrl(c.licenseUrl)}" target="_blank" rel="noopener noreferrer">${escape(c.license)}</a><br>${escape(c.modifications)}</div>`;
  }
  function renderCoverage() {
    const c=window.BAU_IMAGES?.coverage;
    if (!c) return;
    const summary=document.querySelector('#imageCoverageSummary');
    summary.textContent=`${c.approved} de ${c.nouns} substantivos com imagem (${c.coverage}%). ${c.withoutImage} sem imagem; ${c.pendingCandidates??c.pending} candidatos pendentes; ${c.approvedImages??c.approved} associações aprovadas. ${(c.publishedBytes/1e6).toFixed(2)} MB publicados.`;
    document.querySelector('#imageCategoryRows').innerHTML=c.categories.map(t=>`<tr><th scope="row">${escape(t.category)}</th><td>${t.total}</td><td>${t.withImage}</td><td>${t.coverage}%</td></tr>`).join('');
    renderCredits();
  }
  let creditLimit=24;
  function renderCredits() {
    const q=norm(document.querySelector('#imageCreditSearch')?.value);
    const list=(window.BAU_IMAGE_CREDITS||[]).filter(c=>!q||norm([c.en,c.translation,c.author,c.license].join(' ')).includes(q));
    document.querySelector('#imageCreditList').innerHTML=list.slice(0,creditLimit).map(c=>`<article class="credit-card"><img loading="lazy" decoding="async" width="160" height="128" src="${escape(c.path)}" alt="${escape(c.sense)}"><h3>${escape(c.en)} · ${escape(c.sense)}</h3>${creditHTML(c.wordId,c)}</article>`).join('')||'<p>Nenhuma imagem aprovada nesta seleção.</p>';
    document.querySelector('#moreCredits').hidden=creditLimit>=list.length;
  }
  window.BauVisual=Object.freeze({isMode,imagesFor,imageFor,chooseImage,coverageFor,forms,options,visualStats,creditHTML,renderCoverage});
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelector('#imageCreditSearch')?.addEventListener('input',()=>{creditLimit=24;renderCredits();});
    document.querySelector('#moreCredits')?.addEventListener('click',()=>{creditLimit+=24;renderCredits();});
    document.querySelector('#closeImageZoom')?.addEventListener('click',()=>document.querySelector('#imageZoom').close());
  });
})();
