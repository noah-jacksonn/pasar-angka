import {bands, modes, questionTypes, selectedTypes, mixedPlan, currentBand, replyLabels, skillLabels, skillStats, responseKind, fruitUnit, words, fmt, parts, parseDigits, compareAnswer, matchesSpeech, percent, adaptivePath, rangeStats, weakList, fresh, newRound, makeQuestion, grade, isFinished, missedInRound, roundLength, setPracticeOption, restorePracticeRange, MAX} from './engine.mjs';
import {canMixSpeech,hasSpeech,recordAnswer,stopRecording,finishRecording} from './speech.mjs';
import {chime,pronounce,silence} from './audio.mjs';

const $=id=>document.getElementById(id);
const one=q=>document.querySelector(q);
const key='pasar-angka:v1';
const spokenPromptModes=['word','listen','digits','type'];
const answerKeys=['q','w','f','p'];
function restore() {
  try {
    const s=JSON.parse(localStorage.getItem(key));
    if(s?.version===1 && s.records && s.settings && Number.isInteger(s.answered)){
      restorePracticeRange(s);
      return s;
    }
  } catch {}
  return fresh();
}
let state=restore(),page='play';
const q=()=>state.round.question;
function save(){
  try {localStorage.setItem(key,JSON.stringify(state));}
  catch { $('save-note').hidden=false; }
}
function ensureRound(){
  state.round??=newRound();
  if(!state.round.done && !state.round.question)state.round.question=makeQuestion(state,canMixSpeech());
}
function el(tag,cls,txt){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(txt!==undefined)node.textContent=txt;
  return node;
}
function button(label,style,fn){
  const b=el('button',style,label);b.type='button';b.onclick=fn;return b;
}
function fruit(index) {
  const type=index%3===2?'melon':'mango';
  return '<svg viewBox="'+(type==='mango'?'0 0 11 13':'0 0 10 6')+'" aria-hidden="true"><use href="#px-'+type+'"/></svg>';
}
function stopAudio(){
  stopRecording();silence();$('listen').classList.remove('playing');$('audio-unlock').hidden=true;
}
function listen(n,control=$('listen')){
  stopAudio();control.classList.add('playing');
  pronounce(n,ok=>{
    control.classList.remove('playing');
    $('audio-note').hidden=ok;
  },blocked=>{$('audio-unlock').hidden=!blocked;});
}
function autoplayPrompt(){
  const question=q();
  if(page==='play' && !document.hidden && state.settings.sound && !state.round.done &&
    question && !question.attempt && spokenPromptModes.includes(question.mode)){
    listen(question.n);
  }
}
function showPage(name,autoSpeak=true){
  stopAudio();page=name;
  for(const tab of ['play','progress']){
    $(tab+'-view').hidden=tab!==name;
    $(tab+'-tab').setAttribute('aria-selected',String(tab===name));
  }
  if(page==='progress')renderProgress();else renderPlay(autoSpeak);
}
function renderPath(stages,current){
  const map=$('path-map');
  map.hidden=state.settings.range!=='auto';
  if(map.hidden)return;
  const stops=$('path-stops');
  stops.replaceChildren();
  for(const stage of stages){
    const stop=el('li');
    stop.dataset.state=stage.complete?'done':stage===current?'current':'upcoming';
    if(stage===current)stop.setAttribute('aria-current','step');
    const icon=el('span','stop-icon');
    icon.setAttribute('aria-hidden','true');
    stop.append(icon,el('span','stop-label',stage.band.label));
    const statusLabel={done:'complete',current:'current stage',upcoming:'ahead'}[stop.dataset.state];
    stop.setAttribute('aria-label',stage.band.label+', '+statusLabel);
    stops.append(stop);
  }
  $('path-position').textContent=current?'Stage '+(stages.indexOf(current)+1)+' of '+stages.length:'Path complete';
  if(current){
    const {seen,seenGoal,correct,total}=current;
    const accuracy=total?Math.floor(100*correct/total)+'%':'–';
    $('path-detail').textContent=Math.min(seen,seenGoal)+'/'+seenGoal+' numbers seen · '+
      Math.min(correct,8)+'/8 correct · '+accuracy+' accuracy (goal 75%)';
  }else{
    $('path-detail').textContent='All six stages complete. Keep playing for mixed practice.';
  }
}
function renderSidebar(){
  const r=state.round, a=r.answers, total=a.length,wins=a.filter(v=>v.ok).length;
  const length=roundLength(r),review=r.review.length>0;
  $('round-label').textContent=r.done?(review?'Review complete':'Run complete'):(review?'Review ':'Customer ')+Math.min(length,total+(q()?.attempt?0:1))+' of '+length;
  $('meter').max=length;$('meter').value=total;$('meter').textContent=total+' of '+length;$('meter').setAttribute('aria-valuetext',total+' of '+length+' answered');
  $('score').textContent=percent(wins,total);
  const streak=String(state.streak);
  $('streak').textContent=streak;
  if($('game-streak').textContent!==streak)$('game-streak').textContent=streak;
  const best=String(state.best);
  if($('game-best').textContent!==best)$('game-best').textContent=best;
  $('fruit-count').textContent=wins+' / '+length;
  const basket=one('.basket-fruit');
  const visibleFruit=Math.min(wins,10);
  while(basket.childElementCount>visibleFruit)basket.lastElementChild.remove();
  while(basket.childElementCount<visibleFruit)basket.insertAdjacentHTML('beforeend',fruit(basket.childElementCount));
  const stages=adaptivePath(state);
  const current=stages.find(stage=>!stage.complete);
  renderPath(stages,current);
  const reviewing=r.review.length>0&&!r.done;
  reviewOption.hidden=!reviewing;
  $('range').value=state.settings.range;
  $('practice').value=reviewing?'review':state.settings.mode;
  renderMixedPicker();
  if(reviewing){
    $('range-note').textContent='Reviewing · '+modes[q().mode]+'. Change practice or range to leave review.';
  }else if(state.settings.range==='auto'){
    $('range-note').textContent=current?'Adaptive path · '+current.band.name:'Mixed practice';
  }else{
    const selected=bands.find(b=>b.id===state.settings.range)??bands[0];
    $('range-note').textContent='Practicing '+selected.name.toLowerCase()+'.';
  }
  if(state.settings.mode==='mixed'&&!r.done&&!r.review.length)$('range-note').textContent+=' · '+modes[q().mode];
  $('sound').setAttribute('aria-pressed',String(state.settings.sound));
  $('sound').setAttribute('aria-label','Game sounds '+(state.settings.sound?'on':'off'));
  one('.sound-label').textContent=state.settings.sound?'On':'Off';
}
function animateStreak(previous){
  const badge=$('streak-badge'),change=$('streak-change');
  for(const animation of badge.getAnimations({subtree:true}))animation.cancel();
  if(previous===state.streak || matchMedia('(prefers-reduced-motion: reduce)').matches)return;

  const lost=state.streak===0;
  change.textContent=lost?'−'+previous:'+1';
  change.classList.toggle('loss',lost);
  let travel=-20,tilt=0,duration=650;
  if(lost){
    const impact=Math.min(1,Math.log2(previous+1)/6);
    const shake=2+8*impact,angle=1+5*impact;
    badge.animate([
      {transform:'none'},
      {transform:'translateX(-'+shake+'px) rotate(-'+angle+'deg)',offset:.2},
      {transform:'translateX('+shake*.7+'px) rotate('+angle*.65+'deg)',offset:.45},
      {transform:'translateX(-'+shake*.3+'px)',offset:.7},
      {transform:'none'}
    ],{duration:300+380*impact,easing:'ease-out'});
    travel=12+38*impact;tilt=4+18*impact;duration=650+400*impact;
  }else{
    $('game-streak').animate([
      {transform:'translateY(3px) scale(.92)'},
      {transform:'translateY(-3px) scale(1.16)',offset:.45},
      {transform:'none'}
    ],{duration:340,easing:'ease-out'});
  }
  change.animate([
    {opacity:0,transform:'scale(.8)'},
    {opacity:1,transform:'none',offset:.18},
    {opacity:1,offset:.55},
    {opacity:0,transform:'translateY('+travel+'px) rotate('+tilt+'deg)'}
  ],{duration,easing:'ease-out'});
}
function answer(value){
  const previousStreak=state.streak;
  if(!grade(state,value))return;
  stopAudio();if(state.settings.sound)chime(q().attempt.ok);
  save();renderPlay();animateStreak(previousStreak);$('next').focus({preventScroll:true});
}
function breakdown(n,comparison){
  const box=$('breakdown');box.replaceChildren();
  const chunks=parts(n);
  const rule=n<10 ? '' : n===10 ? 'Sepuluh means one ten.' : n===11 ? 'Sebelas means eleven.' :
    n<20 ? 'Belas marks a teen. '+words(n-10)+' belas is 10 + '+(n-10)+'.' :
    n<100 ? 'Puluh means tens. '+words(n-n%10)+' is '+Math.floor(n/10)+' × 10.' :
    n<1000 ? 'Ratus means hundreds. Seratus is one hundred.' :
    n<1e6 ? 'Ribu means thousand. Seribu is one thousand.' :
    n<1e9 ? 'Juta means million.' : 'Miliar means billion.';
  if(rule)box.append(el('p','pattern-note',rule));
  for(const [i,[name,v]] of chunks.entries()) {
    if(i)box.append(el('span','op','+'));
    const missed=comparison?.missedParts.includes(v);
    const p=el('span',missed?'part missed':'part');
    const id=el('b','',name);id.lang='id';
    p.append(id,el('small','',(missed?'Missed · ':'')+fmt(v)));box.append(p);
  }
  if(chunks.length>1){box.append(el('span','op','='),el('strong','part total',fmt(n)));}
  if(comparison && !comparison.missedParts.length && comparison.extra){
    const extra=el('span','part missed');extra.append(el('b','',comparison.extra),el('small','','Extra in your answer'));box.append(extra);
  }
}
function changeReply(kind){
  stopAudio();
  if(q().mode==='count'){q().reply=kind;state.settings.countReply=kind;}
  else {q().assignedMode??=q().mode;q().mode='type';}
  save();renderPlay();focusQuestion();
}
function renderSpeech(box,question){
  if(question.attempt){
    if(question.attempt.response!=null)box.append(el('p','speech-line','You said “'+question.attempt.response+'”'));
    return;
  }
  const controls=el('div','speech-actions');
  const note=el('p','speech-line',hasSpeech()?'Say the number in Indonesian. Press R to control the microphone.':'Microphone capture is unavailable here. Open the game in your browser or type this answer.');
  note.setAttribute('role','status');
  const fallback=button('Type instead','reveal',()=>changeReply('type'));
  if(hasSpeech()){
    let transcript='';
    const check=button('Submit this answer','primary',()=>answer(transcript));
    check.hidden=true;
    function scoreMatch(text){
      if(!matchesSpeech(text,question.n))return false;
      answer(text);
      return true;
    }
    const mic=button('Speak answer','secondary',()=>{
      if(mic.dataset.phase==='listening'){finishRecording();return;}
      if(mic.dataset.active==='yes'){
        stopRecording();idle('Speak again');note.textContent='Recording cancelled.';return;
      }
      stopAudio();check.hidden=true;transcript='';
      mic.dataset.active='yes';mic.textContent='Cancel microphone';note.textContent='Opening the microphone… Press R to cancel.';
      recordAnswer({
        cancelled(){idle('Speak again');note.textContent='Recording stopped.';},
        started(){mic.dataset.phase='listening';mic.textContent='Finish speaking';note.textContent='Listening… Take your time. A match scores automatically.';},
        partial(text){note.textContent='Hearing “'+text+'”';},
        finishing(){mic.dataset.phase='finishing';mic.textContent='Cancel';note.textContent='Finishing the transcript…';},
        heard(text){
          if(scoreMatch(text))return;
          transcript=text;idle('Record again');note.textContent='Heard “'+text+'”. Record again or submit this answer.';
          check.hidden=false;mic.focus();
        },
        failed(message){idle('Try microphone again');note.textContent=message;}
      },text=>matchesSpeech(text,question.n));
    });
    function idle(label){mic.dataset.active='no';delete mic.dataset.phase;mic.textContent=label;}
    mic.id='speak-answer';
    mic.setAttribute('aria-keyshortcuts','R');
    controls.append(mic,check);
  }
  controls.append(fallback);box.append(controls,note);
}
function startQuestionMic(){
  const mic=$('speak-answer');
  if(page==='play' && !state.round.done && !document.hidden && mic && mic.dataset.active!=='yes' &&
    canMixSpeech() && navigator.userActivation?.hasBeenActive!==false)mic.click();
}
function renderFruit(question){
  const tray=el('div','count-tray');
  const unit=fruitUnit(question.n),quantity=question.n/unit;
  tray.setAttribute('role','img');
  tray.setAttribute('aria-label',quantity+' mangoes in the crate'+(unit>1?', each worth '+fmt(unit):''));
  if(!quantity)tray.append(el('span','empty-crate','Empty crate'));
  for(let i=0;i<quantity;i++){
    const mango=el('span','count-mango');mango.innerHTML=fruit(0);tray.append(mango);
  }
  return tray;
}
function renderAnswers(question){
  const {n,mode,attempt,choices}=question,box=$('answer-area');box.replaceChildren();
  const kind=responseKind(question);
  if(mode==='count'){
    box.append(renderFruit(question));
    if(!attempt){
      const options=el('div','reply-options');options.setAttribute('role','group');options.setAttribute('aria-label','How to answer');
      for(const [key,label] of Object.entries(replyLabels)){
        const choice=button(label,'reply-option',()=>changeReply(key));
        choice.setAttribute('aria-pressed',String(kind===key));options.append(choice);
      }
      box.append(options);
    }
  }
  if(kind==='speak'){renderSpeech(box,question);return;}
  if(kind==='type' || kind==='digits'){
    const f=el('form','entry-form'+(attempt?(attempt.ok?' correct':' wrong'):''));
    const input=el('input');input.id='typed';input.lang='id';input.autocomplete='off';input.spellcheck=false;
    const numeric=kind==='digits';
    input.maxLength=numeric?24:300;
    input.placeholder=numeric?'Enter digits':'Indonesian number words';
    input.setAttribute('aria-label',numeric?'Answer in digits':'Answer in Indonesian');
    if(numeric)input.inputMode='numeric';
    const submitted=attempt?.response??'';
    const amount=numeric?parseDigits(submitted):null;
    input.value=amount===null?submitted:fmt(amount);input.disabled=Boolean(attempt);
    const submit=el('button','primary','Check');submit.type='submit';submit.disabled=Boolean(attempt);
    input.oninput=()=>input.setCustomValidity('');
    f.onsubmit=e=>{
      e.preventDefault();
      const value=input.value.trim();
      if(!value){input.focus();return;}
      if(numeric && parseDigits(value)===null){
        input.setCustomValidity('Enter a whole number in digits, like 25000 or 25.000.');
        input.reportValidity();return;
      }
      answer(value);
    };
    f.append(input,submit);box.append(f);return;
  }
  const wordChoices=mode==='number'||mode==='count';
  const grid=el('div','answers'+(wordChoices?' words':''));grid.setAttribute('role','group');grid.setAttribute('aria-label','Answer choices');
  choices.forEach((v,i)=>{
    const b=button('', 'answer',()=>answer(v));
    const label=wordChoices?words(v):fmt(v);
    const text=el('span','choice-text',label);
    if(wordChoices)text.lang='id';
    b.setAttribute('aria-keyshortcuts',answerKeys[i].toUpperCase());
    const k=el('span','key',answerKeys[i].toUpperCase());k.setAttribute('aria-hidden','true');b.append(k,text);
    if(attempt){
      b.disabled=true;
      if(v===n)b.classList.add('correct');
      else if(v===attempt.response)b.classList.add('wrong');
    }
    grid.append(b);
  });box.append(grid);
}
function renderFeedback(question,comparison){
  const box=$('feedback'),attempt=question.attempt;
  box.replaceChildren();
  box.className='feedback'+(attempt?(attempt.ok?' good':' bad'):'');
  if(!attempt)return;
  if(attempt.ok){box.textContent='Betul! One fruit earned.';return;}
  if(attempt.response==null){
    box.textContent=words(question.n)+' = '+fmt(question.n)+'. Back in practice.';
    return;
  }
  const {actual,correct}=comparison;
  const numeric=responseKind(question)==='digits';
  const lines=el('div','correction-lines');
  function addLine(label,tokens,editTag){
    const line=el('div','correction-line'),phrase=el('span','correction-phrase');
    phrase.lang='id';
    tokens.forEach(({word,matched},i)=>{
      if(i && !numeric)phrase.append(' ');
      if(i && numeric && (tokens.length-i)%3===0)phrase.append('.');
      phrase.append(el(matched?'span':editTag,matched?'word-match':'',word));
    });
    line.append(el('span','correction-label',label),phrase);lines.append(line);
  }
  const chosenNumber=responseKind(question)==='pick'?' · '+fmt(attempt.response):'';
  addLine('Your answer'+chosenNumber,actual,'del');
  addLine(numeric?'Correct answer':'Correct · '+fmt(question.n),correct,'ins');
  lines.append(el('small','correction-note','Back in practice.'));
  box.classList.add('word-comparison');box.append(lines);
}
function renderPlay(autoSpeak=true){
  stopRecording();
  const r=state.round;renderSidebar();
  $('round-card').hidden=r.done;$('result').hidden=!r.done;
  if(r.done){renderResult();return;}
  const {n,mode,attempt}=q(),amount=fmt(n);
  const copy={
    word:['Which number is this?',words(n)],number:['How do you say this?',amount],
    listen:['Which number did you hear?',attempt?words(n):'Listen to the vendor'],
    digits:['Type this number in digits',words(n)],
    type:['How do you write this?',amount],speak:['Say this number in Indonesian',amount],
    count:['Answer in Indonesian',fruitUnit(n)>1?'Each mango = '+fmt(fruitUnit(n)):'How many mangoes?']
  }[mode];
  $('question-label').textContent=mode==='count'&&fruitUnit(n)>1?'What is the total in Indonesian?':copy[0];
  $('prompt').textContent=copy[1];$('prompt').lang=['word','digits'].includes(mode)||(mode==='listen'&&attempt)?'id':'en';
  $('prompt').classList.toggle('long',copy[1].length>24);
  $('listen').hidden=!spokenPromptModes.includes(mode)&&!attempt;
  $('listen').onclick=()=>listen(n);
  $('listen').setAttribute('aria-label','Hear the Indonesian pronunciation');
  one('.ticket-stub b').textContent=String(r.answers.length+(attempt?0:1)).padStart(2,'0');
  renderAnswers(q());
  $('next').hidden=!attempt;$('reveal').hidden=Boolean(attempt);
  const comparison=attempt && !attempt.ok && attempt.response!=null?compareAnswer(q()):null;
  renderFeedback(q(),comparison);
  $('next-label').textContent=isFinished(state)?'See your score':r.review.length?'Next number':'Next customer';
  $('breakdown').replaceChildren();if(attempt)breakdown(n,comparison);
  autoplayPrompt();
  if(autoSpeak)startQuestionMic();
}
function begin(review=[]){
  stopAudio();state.round=newRound(review);ensureRound();save();showPage('play');focusQuestion();
}
function focusQuestion(){
  const target=$('typed')??$('prompt');target.focus({preventScroll:true});
  if(matchMedia('(max-width:1000px)').matches)$('round-card').scrollIntoView({block:'start'});
}
function burst(){
  window.confetti?.({particleCount:68,spread:82,origin:{y:.60},colors:['#e8ac24','#e75b61','#339368','#268381'],disableForReducedMotion:true,scalar:.82});
}
function advance(){
  if(!q()?.attempt||state.round.done)return;
  stopAudio();
  if(isFinished(state)){
    state.round.done=true;save();renderPlay();$('result-title').focus({preventScroll:true});
    if(state.round.answers.some(a=>a.ok))burst();
  } else {
    state.round.question=makeQuestion(state,canMixSpeech());save();renderPlay();focusQuestion();
  }
}
function renderResult(){
  const r=state.round,box=$('result'),total=r.answers.length,hits=r.answers.filter(a=>a.ok).length;
  box.replaceChildren();
  const emblem=el('div','result-emblem');emblem.innerHTML=fruit(0);
  const title=el('h2','',r.review.length?'Review complete!':'Market run complete!');title.id='result-title';title.tabIndex=-1;
  const score=el('p','result-score');score.append(el('b','',percent(hits,total)),document.createTextNode(' accuracy'));
  const label=el('p','',hits+' correct out of '+total+'.');
  const actions=el('div','result-actions');
  function addAction(key,label,style,run){
    const action=button(label,style,run);
    action.setAttribute('aria-keyshortcuts',key);
    action.prepend(el('kbd','',key.toUpperCase()));
    actions.append(action);
  }
  const missed=missedInRound(r);
  if(missed.length)addAction('q','Practice missed numbers ('+missed.length+')','primary',()=>begin(missed));
  addAction(missed.length?'w':'q','Play another run',missed.length?'secondary':'primary',()=>begin());
  addAction('f','See progress','secondary',()=>showPage('progress'));
  box.append(emblem,title,score,label,actions);
}
function renderProgress(){
  const view=$('progress-view');view.replaceChildren();
  view.append(el('h2','','Your progress'),el('p','','Every answer counts. Your market runs are saved in this browser.'));
  const stats=el('div','progress-grid');
  for(const [label,value] of [['Accuracy',percent(state.correct,state.answered)],['Answers',state.answered],['Completed runs',state.runs],['Best streak',state.best]]){
    const block=el('div','stat');block.append(el('span','',label),el('strong','',String(value)));stats.append(block);
  }
  view.append(stats);
  const weak=[...new Set(weakList(state).map(item=>item.n))],section=el('section','ledger');section.append(el('h3','','Missed numbers'));
  if(weak.length){
    section.append(el('p','','Review each number once. A correct review answer clears it in every format.'));
    const list=el('ul','weak-list');
    for(const n of weak){
      const li=el('li');
      li.append(el('b','',fmt(n)),el('span','',words(n)));
      list.append(li);
    }
    section.append(list,button('Practice missed numbers','primary',()=>begin(weak)));
  }else section.append(el('p','',state.answered?'Your review basket is clear.':'Numbers you miss will show up here for extra practice.'));
  const modePanel=el('section','ledger');modePanel.append(el('h3','','Accuracy by practice mode'));
  const byMode=skillStats(state),modeRows=el('div','skill-rows');
  function statRow(label,correct,total){
    const row=el('div','skill-row');row.append(el('span','',label),el('small','',correct+' / '+total),el('b','',percent(correct,total)));return row;
  }
  for(const [skill,totals] of Object.entries(byMode))modeRows.append(statRow(skillLabels[skill],totals.correct,totals.total));
  const tracked=Object.values(byMode);
  const older=state.answered-tracked.reduce((sum,r)=>sum+r.total,0);
  if(older>0)modeRows.append(statRow('Earlier practice · mode unknown',state.correct-tracked.reduce((sum,r)=>sum+r.correct,0),older));
  modePanel.append(modeRows);
  if(state.mixed?.total)modePanel.append(el('p','mixed-total','Mixed practice · '+state.mixed.correct+' / '+state.mixed.total+' ('+percent(state.mixed.correct,state.mixed.total)+'). Included in the exercises above.'));
  const skills=el('section','ledger');skills.append(el('h3','','Accuracy by range'));
  const rows=el('div','skill-rows');
  for(const b of bands){
    const {correct,total}=rangeStats(state,b);
    rows.append(statRow(b.name,correct,total));
  }
  skills.append(rows);
  const dict=el('section','ledger');dict.append(el('h3','','Look up a number'),el('p','','Try a price like 40.000, or a number in the millions or billions.'));
  const f=el('form','entry-form'),input=el('input');input.setAttribute('aria-label','Number to look up');input.inputMode='numeric';input.placeholder='40.000';input.maxLength=24;
  const submit=el('button','primary','Look up');submit.type='submit';f.append(input,submit);
  const out=el('p','lookup-result');out.setAttribute('aria-live','polite');
  f.onsubmit=e=>{e.preventDefault();stopAudio();const n=parseDigits(input.value);out.replaceChildren();if(n===null){out.textContent='Enter a whole number from 0 to '+fmt(MAX)+'.';return;}
    const name=el('strong','',words(n));name.lang='id';const b=button('Listen','secondary',()=>listen(n,b));out.append(name,b);};
  dict.append(f,out);view.append(modePanel,section,skills,dict);
}
const modeExamples={
  word:'Read “empat belas” and pick 14.',
  number:'See 14 and pick “empat belas” from four phrases.',
  listen:'Hear “empat belas” and pick 14.',
  digits:'See and hear “empat belas”, then type 14.',
  type:'See 14, hear it in Indonesian, then type “empat belas”.',
  speak:'See 14 and say “empat belas” into the microphone.',
  count:'See four mangoes. Choose, type, or say “empat”.'
};
function renderMixedPicker(){
  const picker=$('mixed-picker');
  const reviewing=state.round.review.length>0&&!state.round.done;
  picker.hidden=reviewing || state.settings.mode!=='mixed';
  $('mix-level-field').hidden=!reviewing && picker.hidden;
  $('mix-description').hidden=$('mix-level-field').hidden;
  if(!reviewing && picker.hidden){picker.open=false;return;}
  const setting=state.settings.mixLevel??'auto';
  $('mix-level').value=reviewing?'review':setting;
  if(reviewing){
    picker.open=false;
    $('mix-level').options[0].textContent='Auto';
    $('mix-description').textContent='Choose a mix level to return to Mixed practice.';
    return;
  }
  const band=bands.find(b=>b.id===state.settings.range)??bands.find(b=>b.id===q()?.mixBand)??currentBand(state);
  const {level,groups}=mixedPlan(state,band,canMixSpeech());
  const name=level[0].toUpperCase()+level.slice(1);
  $('mix-level').options[0].textContent=setting==='auto'?'Auto · '+name:'Auto';
  const weight=groups.reduce((sum,g)=>sum+g.weight,0);
  $('mix-description').textContent=groups.map(g=>Math.round(g.weight/weight*100)+'% '+g.label).join(' · ')+
    (setting==='auto'?'. Adjusts with your recent accuracy in this range.':'.');

  const selected=selectedTypes(state.settings);
  $('mixed-count').textContent=selected.length+' of '+questionTypes.length;
  for(const input of $('mixed-options').querySelectorAll('input')){
    input.checked=selected.includes(input.value);
    input.disabled=input.checked&&selected.length===1;
  }
}
for(const mode of questionTypes){
  const row=el('div','mix-row');
  const label=el('label'),input=el('input');
  input.type='checkbox';input.value=mode;
  label.append(input,document.createTextNode(modes[mode]));
  const example=el('p','mix-example',modeExamples[mode]);
  example.id='example-'+mode;example.hidden=true;
  const help=button('?','mix-help',()=>{
    example.hidden=!example.hidden;
    help.setAttribute('aria-expanded',String(!example.hidden));
  });
  help.title=modeExamples[mode];help.setAttribute('aria-label','Example for '+modes[mode]);
  help.setAttribute('aria-controls',example.id);help.setAttribute('aria-expanded','false');
  input.onchange=()=>{
    const checked=[...$('mixed-options').querySelectorAll('input:checked')].map(box=>box.value);
    if(!checked.length){renderMixedPicker();return;}
    state.settings.mixedTypes=checked;
    if(!state.round.done&&!q().attempt&&!checked.includes(q().assignedMode??q().mode)){
      stopAudio();state.round.question=makeQuestion(state,canMixSpeech());
      renderPlay();
    }else if(!state.round.done&&!q().attempt&&q().mode==='count'&&
      ['speak','type'].includes(q().reply)&&!checked.includes(q().reply)){
      stopAudio();q().reply='pick';renderPlay();
    }else renderMixedPicker();
    save();
  };
  row.append(label,help,example);$('mixed-options').append(row);
}
$('mixed-picker').addEventListener('keydown',e=>{
  if(!$('mixed-picker').open)return;
  if(e.key==='Escape'){
    $('mixed-picker').open=false;$('mixed-picker').querySelector('summary').focus();
  }
  e.stopPropagation();
});
$('play-tab').onclick=()=>showPage('play');$('progress-tab').onclick=()=>showPage('progress');
one('.brand').onclick=e=>{e.preventDefault();showPage('play');};
$('sound').onclick=()=>{state.settings.sound=!state.settings.sound;stopAudio();save();renderSidebar();autoplayPrompt();};
$('next').onclick=advance;$('reveal').onclick=()=>answer(null);
$('range').replaceChildren();
for(const [value,label] of [['auto','Adaptive path'],...bands.map(b=>[b.id,b.name])]){
  $('range').add(new Option(label,value));
}
$('practice').replaceChildren();for(const [v,label] of Object.entries(modes))$('practice').add(new Option(label,v));
const reviewOption=new Option('Review missed numbers','review');
reviewOption.disabled=true;
$('practice').add(reviewOption);
for(const [id,field] of [['range','range'],['practice','mode'],['mix-level','mixLevel']]){
  const select=$(id);
  let keyboardBrowsing=false,awaitingConfirmation=false;
  function confirm(){
    keyboardBrowsing=false;
    if(awaitingConfirmation){awaitingConfirmation=false;startQuestionMic();}
  }
  select.addEventListener('pointerdown',()=>{keyboardBrowsing=false;});
  select.addEventListener('keydown',event=>{
    if(event.key==='Enter' || event.key==='Tab')confirm();
    else if(event.key.startsWith('Arrow') || ['Home','End','PageDown','PageUp'].includes(event.key) ||
      event.key.length===1)keyboardBrowsing=true;
  });
  select.addEventListener('blur',confirm);
  select.addEventListener('change',()=>{
    stopAudio();
    awaitingConfirmation=keyboardBrowsing;
    setPracticeOption(state,field,select.value,canMixSpeech());
    save();renderPlay(!keyboardBrowsing);
    if(!keyboardBrowsing && !state.round.done && !q().attempt && responseKind(q())==='speak')focusQuestion();
  });
}
document.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.repeat||e.isComposing||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
  const k=e.key.toLowerCase();
  if((k==='p' && page==='progress')||k==='g'){e.preventDefault();showPage(k==='p'?'play':'progress');return;}
  if(k==='m'){$('sound').click();return;}
  if(page!=='play')return;
  if(state.round.done){
    if(['q','w','f'].includes(k)){
      const action=$('result').querySelector('[aria-keyshortcuts="'+k+'"]');
      if(action){e.preventDefault();action.click();}
    }
    return;
  }
  if(k==='r' && $('speak-answer')){e.preventDefault();$('speak-answer').click();return;}
  if(k==='l'&&!$('listen').hidden){e.preventDefault();$('listen').click();}
  const nextKey=k==='enter'||(k==='tab'&&!e.shiftKey);
  if(nextKey && q().attempt && (e.target===$('next')||!e.target.closest('button,a,summary'))){
    e.preventDefault();
    advance();
    return;
  }
  const choiceIndex=answerKeys.indexOf(k);
  if(choiceIndex>=0 && responseKind(q())==='pick' && !q().attempt){
    e.preventDefault();
    answer(q().choices[choiceIndex]);
  }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAudio();else autoplayPrompt();});
window.addEventListener('storage',e=>{if(e.key===key){stopAudio();state=restore();ensureRound();showPage(page,false);}});
ensureRound();save();showPage('play');
