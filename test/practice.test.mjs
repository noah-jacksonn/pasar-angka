import assert from 'node:assert/strict';
import test from 'node:test';
import {compareAnswer,fresh,grade,makeQuestion,matchesSpeech,matchesWords,newRound,words} from '../public/engine.mjs';

test('scale contractions apply only to a group with a multiplier of one',()=>{
  for(const [scale,name] of [[1e6,'juta'],[1e9,'miliar'],[1e12,'triliun']]){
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

test('typing a missed speaking question clears review debt without counting as mixed or spoken success',()=>{
  const s=fresh();
  s.settings.mode='mixed';
  s.settings.mixedTypes=['word'];
  s.records[4]={total:1,correct:0,debt:0,last:1,skills:{speak:{total:1,correct:0,debt:2,last:1}}};
  s.answered=1;
  for(const remaining of [1,0]){
    s.round=newRound([{n:4,skill:'speak'}]);
    const q=s.round.question=makeQuestion(s,false);
    assert.equal(q.mode,'speak');
    q.assignedMode=q.mode;
    q.mode='type';
    assert.ok(grade(s,'empat'));
    assert.equal(s.records[4].skills.speak.debt,remaining);
  }
  assert.equal(s.records[4].skills.speak.correct,0);
  assert.equal(s.records[4].skills.type.correct,2);
  assert.equal(s.mixed,undefined);
});
