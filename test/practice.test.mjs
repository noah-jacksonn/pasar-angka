import assert from 'node:assert/strict';
import test from 'node:test';
import {compareAnswer,fresh,grade,makeQuestion,matchesSpeech,matchesWords,newRound,words,MAX,parseDigits,restorePracticeRange,weakList,bands,mixedPlan,responseKind,skillStats,setPracticeOption,missedInRound,roundLength,isFinished} from '../public/engine.mjs';

test('a saved streak carries into the next run and resets only when an answer is missed',()=>{
  let s=fresh();
  s.round=newRound();
  for(let i=0;i<10;i++){
    s.round.question=makeQuestion(s);
    grade(s,s.round.question.n);
  }
  s=JSON.parse(JSON.stringify(s));
  s.round=newRound();
  restorePracticeRange(s);
  assert.equal(s.streak,10);
  s.round.question=makeQuestion(s);
  grade(s,s.round.question.n);
  assert.equal(s.streak,11);
  assert.equal(s.best,11);
  assert.equal(grade(s,s.round.question.n),false);
  assert.equal(s.streak,11);
  s.round.question=makeQuestion(s);
  grade(s,null);
  assert.equal(s.streak,0);
  assert.equal(s.best,11);
  s.settings.mixedTypes=['word'];
  s.round=newRound(weakList(s));
  s.round.question=makeQuestion(s);
  grade(s,s.round.question.n);
  s.round=newRound();
  assert.equal(s.streak,1);
});

test('older saves keep their current streak and personal best',()=>{
  const s=fresh();
  delete s.streak;
  s.best=7;
  s.round={...newRound(),answers:[{ok:false},{ok:true},{ok:true}]};
  restorePracticeRange(s);
  assert.equal(s.streak,2);
  assert.equal(s.best,7);
});

test('changing practice during review preserves answered questions and outstanding misses',()=>{
  for(const [field,value] of [['mode','digits'],['range','teens'],['mixLevel','hard']]){
    const s=fresh();
    s.round=newRound();
    s.round.question=makeQuestion(s);
    grade(s,null);
    s.round.question={n:8,mode:'word',attempt:null};
    grade(s,null);
    const missed=weakList(s);
    s.round=newRound(missed);
    s.round.question=makeQuestion(s);
    grade(s,null);
    s.round.question=makeQuestion(s);
    setPracticeOption(s,field,value,false);
    assert.deepEqual(s.round.review,[]);
    assert.equal(s.round.answers.length,1);
    assert.equal(weakList(s)[0].debt,2);
    assert.equal(s.round.question.reviewSkill,undefined);
    if(field==='mode')assert.equal(s.round.question.mode,'digits');
    if(field==='range')assert.ok(s.round.question.n>=11 && s.round.question.n<=19);
    if(field==='mixLevel')assert.ok(s.round.question.mixed && s.settings.mixLevel==='hard');
  }
});

test('scale contractions apply only to a group with a multiplier of one',()=>{
  for(const [scale,name] of [[1e6,'juta'],[1e9,'miliar']]){
    assert.ok(matchesWords('se'+name,scale));
    assert.ok(matchesWords('satu '+name,scale));
    assert.equal(matchesWords('dua puluh se'+name,21*scale),false);
  }
  assert.ok(matchesWords('semiliar sejuta seribu satu',1_001_001_001));
  assert.ok(matchesSpeech('Dua puluh, lima.',25));
  assert.ok(matchesSpeech('40.000,',40_000));
  assert.ok(matchesWords('lima.',5));
});

test('corrections align independent spellings and show the actual missing word',()=>{
  const response='satu ratus dua puluh tiga ribu satu ratus dua puluh empat';
  const feedback=compareAnswer({n:123123,mode:'type',attempt:{response}});
  assert.deepEqual(feedback.actual.filter(token=>!token.matched).map(token=>token.word),['empat']);
  assert.deepEqual(feedback.correct.filter(token=>!token.matched).map(token=>token.word),['tiga']);
  const invalid=compareAnswer({n:21000,mode:'type',attempt:{response:'dua puluh seribu'}});
  assert.equal(invalid.correct.map(token=>token.word).join(' '),words(21000));
});

test('a review answer clears the number across formats and credits the format actually used',()=>{
  const s=fresh();
  s.settings.mode='mixed';
  s.settings.mixedTypes=['type'];
  s.records[4]={total:1,correct:0,debt:0,last:1,skills:{speak:{total:1,correct:0,debt:2,last:1}}};
  s.answered=1;
  s.round=newRound(weakList(s));
  const q=s.round.question=makeQuestion(s,false);
  assert.equal(q.n,4);
  assert.equal(q.mode,'type');
  assert.ok(grade(s,'empat'));
  assert.equal(s.records[4].skills.speak.debt,0);
  assert.equal(s.records[4].skills.speak.correct,0);
  assert.equal(s.records[4].skills.type.correct,1);
  assert.equal(s.mixed,undefined);
});

test('the explanation marks only the missed number parts and identifies extra amounts',()=>{
  const compare=(n,mode,response)=>compareAnswer({n,mode,attempt:{response}});
  for(const [mode,input] of [['digits','42,500'],['word',42500],['type','empat puluh dua ribu lima ratus'],['speak','42.500']]){
    assert.deepEqual(compare(42600,mode,input).missedParts,[600]);
  }
  assert.deepEqual(compare(1_000_102,'type','sejuta satu ratus tiga').missedParts,[2]);
  assert.deepEqual(compare(1_000_102,'type','sejuta dua').missedParts,[100]);
  const extra=compare(40002,'digits','40.502');
  assert.deepEqual(extra.missedParts,[]);
  assert.equal(extra.extra,'500');
});

test('big-number practice and lookup stop at billions, including old saved reviews',()=>{
  const state=fresh();
  state.settings.range='trillions';
  state.records[1e12]={total:1,correct:0,debt:2,last:1};
  state.answered=1;
  state.round=newRound([1e12]);
  state.round.question={n:1e12,choices:[1e12],attempt:null};
  restorePracticeRange(state);
  assert.equal(state.settings.range,'big');
  assert.equal(state.round.question,null);
  assert.deepEqual(state.round.review,[]);
  assert.deepEqual(weakList(state),[]);
  assert.equal(state.answered,1);
  assert.equal(parseDigits('999.999.999.999'),MAX);
  assert.equal(parseDigits('1.000.000.000.000'),null);
  for(const mode of ['number','count','mixed']){
    state.settings.mode=mode;
    for(let i=0;i<100;i++){
      const q=makeQuestion(state);
      assert.ok(q.n>=1e6 && q.n<=MAX);
      assert.ok(q.choices.every(n=>n<=MAX));
    }
  }
  state.round.question={n:MAX,choices:[MAX,1e12],attempt:null};
  restorePracticeRange(state);
  assert.equal(state.round.question.n,MAX);
  assert.ok(state.round.question.choices.every(n=>n<=MAX));
});

test('typing digits accepts grouped amounts and adds the missed number to review',()=>{
  const s=fresh();
  for(const [n,input,ok] of [[40000,'40.000',true],[40000,'40,000',true],[0,'0',true],[40000,'4000',false],[0,null,false]]){
    s.round=newRound();
    const q=s.round.question={n,mode:'digits',attempt:null};
    assert.equal(responseKind(q),'digits');
    assert.ok(grade(s,input));
    assert.equal(q.attempt.ok,ok);
    if(input && !ok){
      const correction=compareAnswer(q);
      assert.equal(correction.correct.filter(x=>!x.matched).map(x=>x.word).join(''),'0');
    }
  }
  assert.equal(skillStats(s).digits.correct,3);
  s.round=newRound(weakList(s));
  assert.deepEqual(s.round.review.sort((a,b)=>a-b),[0,40000]);
});

test('results review each distinct miss from that run once, and a retry contains only fresh misses',()=>{
  const s=fresh();
  s.round=newRound();
  for(const n of [12,12,25,37]){
    s.round.question={n,mode:'word',attempt:null};
    grade(s,n===25?n:null);
  }
  const missed=missedInRound(s.round);
  assert.deepEqual(missed,[12,37]);
  s.settings.mixedTypes=['count','speak','digits'];
  s.round=newRound(missed);
  assert.equal(roundLength(s.round),2);
  for(const n of missed){
    const q=s.round.question=makeQuestion(s,false);
    assert.equal(q.n,n);
    assert.ok(q.mode==='digits' || (n===12 && q.mode==='count'));
    grade(s,n===12?n:null);
  }
  assert.ok(isFinished(s));
  assert.equal(makeQuestion(s),null);
  s.round=newRound(missedInRound(s.round));
  assert.deepEqual(s.round.review,[37]);
  const q=s.round.question=makeQuestion(s,false);
  assert.equal(q.n,37);
  grade(s,'37');
  assert.ok(isFinished(s));
  assert.equal(weakList(s).length,0);
  const runs=s.runs;
  restorePracticeRange(s);
  assert.equal(s.runs,runs);
  assert.deepEqual(missedInRound(s.round),[]);
});

test('resuming an old review drops filler and keeps the exact pending numbers',()=>{
  const s=fresh();
  s.round={review:[{n:14,skill:'word'},{n:14,skill:'digits'},{n:29,skill:'type'}],
    answers:[{n:14,ok:true},{n:15,ok:false}],question:{n:15,mode:'word',choices:[],attempt:null},done:false};
  restorePracticeRange(s);
  assert.deepEqual(s.round.review,[14,29]);
  assert.deepEqual(s.round.answers,[{n:14,ok:true}]);
  assert.equal(s.round.question,null);
  assert.equal(makeQuestion(s).n,29);
});

test('manual mix levels target the specified ratios across a full run',()=>{
  for(const [level,expect] of [['easy',[6,3,1]],['medium',[3,4,3]],['hard',[1,3,6]]]){
    const s=fresh();
    Object.assign(s.settings,{mode:'mixed',range:'units',mixLevel:level});
    s.round=newRound();
    const totals=[0,0,0];
    for(let i=0;i<10;i++){
      const q=s.round.question=makeQuestion(s);
      const kind=responseKind(q);
      totals[kind==='pick'?0:kind==='digits'?1:2]++;
      grade(s,kind==='pick'?q.n:kind==='digits'?String(q.n):words(q.n));
    }
    assert.deepEqual(totals,expect);
  }
});

test('auto mix gets harder with success and easier after misses, independently for each range',()=>{
  let s=fresh();
  const [units,teens]=bands;
  const level=band=>mixedPlan(s,band,true).level;
  function play(n,ok){
    s.round=newRound();
    s.round.question={mode:'word',n,attempt:null};
    grade(s,ok?n:null);
  }
  assert.equal(level(units),'easy');
  for(let i=0;i<6;i++)play(4,true);
  assert.equal(level(units),'medium');
  for(let i=0;i<6;i++)play(4,true);
  assert.equal(level(units),'hard');
  assert.equal(level(teens),'easy');
  s=JSON.parse(JSON.stringify(s));
  for(let i=0;i<5;i++)play(4,false);
  assert.equal(level(units),'easy');
  assert.equal(s.recentByRange.units.length,12);
  s.settings.mixLevel='hard';
  assert.equal(level(teens),'hard');
});

test('existing scores seed auto mode and the mix honors type and microphone settings',()=>{
  const s=fresh();
  s.records[4]={total:20,correct:18,debt:0,last:0};
  Object.assign(s.settings,{mode:'mixed',mixedTypes:['count','speak','digits'],countReply:'speak'});
  const plan=mixedPlan(s,bands[0],true);
  assert.equal(plan.level,'hard');
  assert.deepEqual(plan.groups.map(g=>g.modes),[['digits'],['speak','count']]);
  const silent=mixedPlan(s,bands[0],false);
  assert.equal(silent.countReply,'pick');
  assert.deepEqual(silent.groups.map(g=>g.modes),[['count'],['digits']]);
  s.settings.mixedTypes=['digits'];
  s.round=newRound();
  assert.equal(makeQuestion(s,false).mode,'digits');
});
