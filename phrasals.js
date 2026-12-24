/* V2.7: catálogo e equivalências por sentido, compartilhados por quiz e flashcards. */
(() => {
  'use strict';
  const tiers = { C:'common', U:'intermediate', A:'rare' };
  const levels = { 2:'A2', 3:'B1', 4:'B2' };
  const patterns = {
    I:['Phrasal verb','Intransitivo','Sem objeto direto','Este sentido não exige objeto direto.'],
    S:['Phrasal verb','Transitivo direto','Separável','O pronome objeto fica entre o verbo e a partícula.'],
    M:['Phrasal verb','Transitivo direto ou intransitivo','Separável com objeto direto','Quando há objeto direto pronominal, ele fica entre o verbo e a partícula.'],
    P:['Prepositional verb','Complemento preposicionado','Inseparável','O pronome do complemento fica depois da preposição.'],
    X:['Phrasal-prepositional verb','Complemento preposicionado','Partícula e preposição inseparáveis','O pronome do complemento fica depois da preposição final.']
  };
  const alternatives = {
    'turn-off-power':['switch off','shut off'],
    'turn-on-power':['switch on'],
    'look-after-care':['take care of'],
    'log-in-access':['log on','sign in'],
    'log-out-exit':['log off','sign out'],
    'turn-in-submit':['hand in'],
    'throw-away-discard':['throw out','toss out'],
    'cross-over-side':['go across'],
    'put-off-postpone':['push back'],
    'push-back-postpone':['put off'],
    'carry-on-continue':['go on','keep on','keep going'],
    'go-on-continue':['carry on','keep going'],
    'keep-on-continue':['keep going'],
    'work-out-solve':['sort out','figure out'],
    'sort-out-resolve':['work out'],
    'figure-out-solve':['work out'],
    'tidy-up-order':['clean up'],
    'clean-up-tidy':['tidy up'],
    'take-apart-disassemble':['break down'],
    'pick-up-lift':['lift up'],
    'pick-up-collect':['come get','go get'],
    'fix-up-food':['whip up'],
    'go-out-leave':['head out'],
    'head-out-leave':['go out'],
    'butt-in-interrupt':['cut in'],
    'bring-out-publish':['put out'],
    'go-over-review':['go through','look over'],
    'write-down-note':['jot down'],
    'move-up-earlier':['bump up'],
    'hold-on-wait':['hang on'],
    'come-around-recover':['come to'],
    'get-in-enter-car':['get into'],
    'get-out-exit-car':['get out of'],
    'add-up-total':['total up'],
    'put-down-lower':['set down'],
    'bend-down-lower':['bend over'],
    'hold-on-to-grip':['hold onto'],
    'tear-up-rip':['rip up'],
    'squeeze-out-extract':['wring out']
  };
  const transit = {
    transitivity:'Intransitivo ou com complemento preposicionado',
    separability:'Inseparável com complemento',
    pronouns:'O nome do veículo pode ficar subentendido. Quando expresso como pronome, o pronome vem depois de on ou off.'
  };
  const usage = {
    'get-on-board-transit':transit,
    'get-off-exit-transit':transit,
    'turn-into-transform':{
      transitivity:'Complemento preposicionado, com ou sem objeto direto',
      pronouns:'O pronome do resultado vem depois de into. Na construção causativa, o pronome da coisa transformada fica antes de into.'
    }
  };
  const topics = [], words = [];
  let primary;
  for (const line of (window.BAU_PHRASAL_TEXT || '').trim().split(/\r?\n/).filter(Boolean)) {
    if (line.startsWith('#')) {
      const [slug,label] = line.slice(1).split('|');
      primary = 'phrasal-'+slug;
      topics.push({id:primary,label,pos:'phrasal'});
      continue;
    }
    const [slug,en,code,translations,meaning,en1,pt1,en2,pt2,tags=''] = line.split('|');
    const [construction,transitivity,separability,pronouns] = patterns[code[2]];
    words.push({
      id:'phrasal:'+slug, en, pt:translations.split(';'), pos:'phrasal',
      tier:tiers[code[0]], level:levels[code[1]],
      primaryTopic:primary, topics:[primary,...tags.split(',').filter(Boolean).map(tag=>'phrasal-'+tag)],
      meaning, construction, transitivity, separability, pronouns, ...usage[slug],
      examples:[{en:en1,pt:pt1},{en:en2,pt:pt2}],
      acceptedEnglish:[en,...(alternatives[slug] || [])]
    });
  }

  // A forma inglesa e todas as traduções revisadas servem para evitar
  // opções equivalentes, inclusive quando duas fichas têm o mesmo lema.
  function choices(word, pool, toEnglish, normalize, shuffle) {
    const forms = new Set(word.acceptedEnglish.map(normalize));
    const meanings = new Set(word.pt.map(normalize));
    const sameTopic = other => other.topics.some(topic=>word.topics.includes(topic));
    const eligible = pool.filter(other => other.id!==word.id
      && !other.acceptedEnglish.some(form=>forms.has(normalize(form)))
      && !other.pt.some(pt=>meanings.has(normalize(pt))));
    const options = [word];
    const used = new Set([normalize(toEnglish?word.en:word.pt[0])]);
    for (const other of shuffle(eligible).sort((a,b)=>Number(sameTopic(b))-Number(sameTopic(a)))) {
      const label = normalize(toEnglish?other.en:other.pt[0]);
      if (used.has(label)) continue;
      used.add(label);
      options.push(other);
      if (options.length===4) break;
    }
    return shuffle(options);
  }

  window.BauPhrasals = Object.freeze({words,topics,choices});
})();

