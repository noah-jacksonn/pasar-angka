export const LENGTH = 10;
const digits = 'nol satu dua tiga empat lima enam tujuh delapan sembilan'.split(' ');
export const MAX = 999_999_999_999;
export const scales = [[1e9, 'miliar'], [1e6, 'juta'], [1e3, 'ribu']];
export const bands = [
  {id:'units', label:'Basics', name:'Basics · 0 to 10', low:0, high:10},
  {id:'teens', label:'Teens', name:'Teens · 11 to 19', low:11, high:19},
  {id:'tens', label:'Tens', name:'Tens · 20 to 99', low:20, high:99},
  {id:'hundreds', label:'Hundreds', name:'Hundreds', low:100, high:999},
  {id:'prices', label:'Rupiah', name:'Rupiah prices', low:1000, high:999999},
  {id:'big', label:'Big numbers', name:'Big numbers · millions and billions', low:1e6, high:MAX}
];
export const modes = {word:'Read the words',number:'Choose the words',listen:'Listen and pick',digits:'Type the digits',type:'Write in Indonesian',speak:'Say it aloud',count:'Count the fruit',mixed:'Mixed practice'};
export const questionTypes=Object.keys(modes).filter(mode=>mode!=='mixed');
export function selectedTypes(settings){
  const saved=settings.mixedTypes;
  const selected=Array.isArray(saved)?questionTypes.filter(mode=>saved.includes(mode)):[];
  return selected.length?selected:[...questionTypes];
}
export const fmt = n => n.toLocaleString('id-ID');
export const percent = (a,b) => b ? Math.round(a/b*100)+'%' : '–';
export const bandOf = n => bands.find(b => n>=b.low && n<=b.high);
const pick = items => items[Math.floor(Math.random()*items.length)];
const rand = (lo,hi) => lo + Math.floor(Math.random()*(hi-lo+1));
function shuffled(items) {
  const a = [...items];
  for(let i=a.length-1;i>0;i--) {const j=rand(0,i); [a[i],a[j]]=[a[j],a[i]];}
  return a;
}

// Each phrase is also a playable pronunciation clip.
export function phrases(n) {
  if (!Number.isSafeInteger(n) || n < 0 || n > MAX) throw RangeError('Number outside the supported range');
  if (n<10) return [digits[n]];
  if (n===10) return ['sepuluh'];
  if (n===11) return ['sebelas'];
  if (n<20) return [digits[n-10]+' belas'];
  if (n<100) return [digits[Math.floor(n/10)]+' puluh', ...(n%10 ? phrases(n%10) : [])];
  if (n<1000) return [n<200 ? 'seratus' : digits[Math.floor(n/100)]+' ratus', ...(n%100 ? phrases(n%100) : [])];
  const [scale,word] = scales.find(([size]) => n>=size);
  const head = scale===1000 && n<2000 ? ['seribu'] : [...phrases(Math.floor(n/scale)),word];
  return [...head,...(n%scale ? phrases(n%scale) : [])];
}
export const words = n => phrases(n).join(' ');
export function parts(n) {
  if(n<20) return [[words(n),n]];
  const scale = n<100 ? 10 : n<1000 ? 100 : scales.find(([s])=>n>=s)[0];
  const rest = n%scale;
  return [[words(n-rest),n-rest],...(rest?parts(rest):[])];
}
export function parseDigits(input) {
  const s=String(input).trim();
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+)$/.test(s)) return null;
  const n=Number(s.replace(/[.,]/g,''));
  return n<=MAX ? n : null;
}
function cleanAnswer(input) {
  // Keep digit grouping (40.000 or 40,000) for speech transcription.
  return String(input??'').toLowerCase().replace(/(?<!\d)[.,]|[.,](?!\d)|[!?;:]/g,' ')
    .replace(/[-\s]+/g,' ').trim();
}
const shortScales=new Map([[1e6,'sejuta'],[1e9,'semiliar']]);
const longForms={seratus:'satu ratus',seribu:'satu ribu'};

// Each group may use its own spelling. Only a whole one-million group can become "sejuta".
function answerForms(n,input) {
  let forms=[[]];
  const typed=' '+input+' ';
  for(const [phrase,amount] of parts(n)){
    const short=shortScales.get(amount);
    const chunks=short ? [[phrase,short]] : phrase.split(' ').map(word=>[word,longForms[word]]);
    let spellings=[''];
    for(const [usual,alternate] of chunks){
      const options=alternate && typed.includes(' '+alternate+' ') ? [usual,alternate] : [usual];
      spellings=spellings.flatMap(prefix=>options.map(option=>prefix?prefix+' '+option:option));
    }
    forms=forms.flatMap(previous=>spellings.map(spelling=>[...previous,spelling]));
  }
  return forms;
}
export function matchesWords(input,n) {
  const entered=cleanAnswer(input);
  return answerForms(n,entered).some(form=>form.join(' ')===entered);
}
export function fresh() {
  return {version:1,records:{},answered:0,correct:0,runs:0,streak:0,best:0,settings:{range:'auto',mode:'word',sound:true},round:null};
}
function reviewNumbers(items){
  const numbers=items.map(item=>typeof item==='number'?item:item.n);
  return [...new Set(numbers.filter(n=>Number.isSafeInteger(n) && n>=0 && n<=MAX))];
}
export const missedInRound=round=>reviewNumbers(round.answers.filter(answer=>!answer.ok));
export const roundLength=round=>round.review.length?(round.done?round.answers.length:round.review.length):LENGTH;
export const newRound = (review = []) => ({answers:[],question:null,review:reviewNumbers(review),reviewVersion:2,done:false});
export function restorePracticeRange(s){
  if(['millions','billions','trillions'].includes(s.settings.range))s.settings.range='big';
  const round=s.round;
  if(!Number.isSafeInteger(s.streak) || s.streak<0){
    // Older saves retain the answer order only for the most recent round.
    s.streak=currentStreak(round?.answers??[]);
  }
  s.best=Math.max(Number.isSafeInteger(s.best)?s.best:0,s.streak);
  if(!round)return;
  const wasReview=round.review.length>0;
  if(wasReview && round.reviewVersion!==2){
    // A legacy review might already have credited a run on its final graded screen.
    const legacyFinished=round.question?.attempt &&
      (round.answers.length>=LENGTH || round.review.every(t=>{
        if(typeof t==='number')return !s.records[t]?.debt;
        const record=s.records[t.n];
        const history=t.skill==='legacy'?record:record?.skills?.[t.skill];
        return !history?.debt;
      }));
    round.review=reviewNumbers(round.review);
    round.reviewVersion=2;
    if(legacyFinished)round.done=true;
    if(!round.done && round.review.length){
      // Older reviews allowed repeats and filler. Keep the first attempt for each actual target.
      const seen=new Set();
      round.answers=round.answers.filter(({n})=>{
        if(!round.review.includes(n) || seen.has(n))return false;
        seen.add(n);return true;
      });
      round.review=[...seen,...round.review.filter(n=>!seen.has(n))];
      const q=round.question;
      if(q && (q.attempt?q.n!==round.answers.at(-1)?.n:q.n!==round.review[seen.size]))round.question=null;
      if(seen.size===round.review.length){
        s.runs++;
        round.done=true;
      }
    }
  }
  const question=round.question;
  if(question?.n>MAX || (typeof question?.attempt?.response==='number' && question.attempt.response>MAX)){
    round.question=null;
    if(round.answers.length && (isFinished(s) || (wasReview && !round.review.length)))round.done=true;
  }else if(question?.choices?.some(n=>n>MAX)){
    const replacements=alternatives(question.n,bandOf(question.n)).filter(n=>!question.choices.includes(n));
    question.choices=question.choices.map(n=>n>MAX?replacements.pop():n);
  }
}
export function currentStreak(answers) {
  let streak=0;
  for(const answer of answers)streak=answer.ok?streak+1:0;
  return streak;
}
export const replyLabels={pick:'Choose',type:'Type',speak:'Speak'};
export const skillLabels={
  word:modes.word,number:modes.number,listen:modes.listen,digits:modes.digits,type:modes.type,speak:modes.speak,
  'count-pick':'Count · choose','count-type':'Count · type','count-speak':'Count · speak'
};
export const skillOf=q=>q.mode==='count'?'count-'+(q.reply??'pick'):q.mode;
export const responseKind=q=>q.mode==='count'?(q.reply??'pick'):['type','speak','digits'].includes(q.mode)?q.mode:'pick';
const entry=(s,n,skill)=>s.records[n]?.skills?.[skill];
export function weakList(s){
  const items=[];
  for(const [num,record] of Object.entries(s.records)){
    if(Number(num)>MAX)continue;
    for(const [skill,r] of [['legacy',record],...Object.entries(record.skills??{})]){
      if(r.debt>0)items.push({n:Number(num),skill,debt:r.debt,last:r.last});
    }
  }
  return items.sort((a,b)=>b.debt-a.debt||a.last-b.last);
}
export function skillStats(s){
  const totals=Object.fromEntries(Object.keys(skillLabels).map(key=>[key,{total:0,correct:0}]));
  for(const rec of Object.values(s.records))for(const [skill,r] of Object.entries(rec.skills??{})){
    totals[skill].total+=r.total;totals[skill].correct+=r.correct;
  }
  return totals;
}
export function rangeStats(s,band) {
  let correct=0,total=0,seen=0;
  for(const [num,r] of Object.entries(s.records)) if(+num>=band.low && +num<=band.high) {
    correct+=r.correct; total+=r.total; seen++;
  }
  return {correct,total,seen};
}
export function adaptivePath(s) {
  return bands.map(band=>{
    const stats=rangeStats(s,band);
    const seenGoal=band.high<20 ? band.high-band.low+1 : 6;
    const complete=stats.seen>=seenGoal && stats.correct>=8 && stats.correct>=stats.total*0.75;
    return {band,...stats,seenGoal,complete};
  });
}
export function currentBand(s) {
  if(s.settings.range!=='auto') return bands.find(b=>b.id===s.settings.range)??bands[0];
  return adaptivePath(s).find(stage=>!stage.complete)?.band??pick(bands);
}
function generate(b) {
  if (b.high<1000) return rand(b.low,b.high);
  if (b.id==='prices') return Math.random()<0.8 ? pick([1,2,3,4,5,6,7,8,9,10,12,15,18,20,25,30,35,40,45,50,60,75,80,90,100,120,150,200,250,500])*1000+pick([0,0,0,500]) : rand(b.low,b.high);
  // Most big-number practice uses millions, the most useful scale for prices.
  const unit=Math.random()<0.8 ? 1e6 : 1e9;
  if(Math.random()<0.04)return rand(unit,unit*1000-1);
  return Math.random()<0.9 ? rand(1,99)*unit + pick([0,0,0,rand(1,9)*unit/10]) : rand(1,999)*unit+rand(1,999)*unit/1000;
}
function alternatives(n,b) {
  const choices = new Set([n]);
  const unit=10**Math.max(0,Math.floor(Math.log10(n||1))-1);
  const swaps=Number(String(n).split('').reverse().join(''));
  const pool = [n+1,n-1,n+unit,n-unit,n+10*unit,n-10*unit,n+2*unit,n-2*unit,swaps];
  const nearby=pool.filter(v=>v>=b.low&&v<=b.high);
  if(n>=12 && n<20)nearby.push((n-10)*10);
  for(const v of shuffled(nearby)) {choices.add(v);if(choices.size===4)break;}
  while(choices.size<4) choices.add(generate(b));
  return shuffled(choices);
}
// For larger ranges each illustrated fruit represents one labeled bundle.
export function fruitUnit(n){
  let unit=1;
  while(n/unit>19 && n%(unit*10)===0)unit*=10;
  return n/unit<=19?unit:null;
}
function countNumber(b){
  if(b.high<=19)return generate(b);
  const units={tens:[10],hundreds:[100],prices:[1000,10000],big:[1e6,1e9]};
  const unit=pick(units[b.id]);
  return rand(Math.max(1,Math.ceil(b.low/unit)),Math.min(19,Math.floor(b.high/unit)))*unit;
}
const mixProfiles={
  easy:[60,30,10],
  medium:[30,40,30],
  hard:[10,30,60]
};
const mixWindow=12;
function autoMixLevel(s,band){
  const recent=s.recentByRange?.[band.id]??[];
  // Older saves have range totals but no ordered history. Phase those totals out as new answers arrive.
  const stats=rangeStats(s,band);
  const count=Math.min(mixWindow,stats.total);
  const hits=recent.filter(Boolean).length;
  const priorCount=stats.total-recent.length;
  const estimatedHits=hits+(priorCount>0?(count-recent.length)*(stats.correct-hits)/priorCount:0);
  if(count===mixWindow && estimatedHits>=10)return 'hard';
  if(count>=6 && estimatedHits>=count*2/3)return 'medium';
  return 'easy';
}
export function mixedPlan(s,band,speech){
  const level=Object.hasOwn(mixProfiles,s.settings.mixLevel)?s.settings.mixLevel:autoMixLevel(s,band);
  const selected=selectedTypes(s.settings);
  const reply=s.settings.countReply;
  const countReply=selected.includes(reply) && (reply==='type' || (reply==='speak' && speech))?reply:'pick';
  const groups=[
    {label:'choices',modes:[],weight:mixProfiles[level][0]},
    {label:'digits',modes:[],weight:mixProfiles[level][1]},
    {label:'write/say',modes:[],weight:mixProfiles[level][2]}
  ];
  for(const mode of selected){
    if(mode==='speak' && !speech && selected.length>1)continue;
    const kind=responseKind({mode,reply:countReply});
    const group=kind==='pick'?0:kind==='digits'?1:2;
    groups[group].modes.push(mode);
  }
  return {level,countReply,groups:groups.filter(g=>g.modes.length)};
}
function nextMixedMode(answers,groups){
  const counts=Object.fromEntries(groups.flatMap(g=>g.modes).map(mode=>[mode,0]));
  for(const answer of answers){
    const mode=answer.assignedMode??answer.mode;
    if(Object.hasOwn(counts,mode))counts[mode]++;
  }
  const next=Object.values(counts).reduce((sum,n)=>sum+n,1);
  const weight=groups.reduce((sum,g)=>sum+g.weight,0);
  // Give the next slot to the group furthest below its share of this run.
  const deficit=g=>next*g.weight/weight-g.modes.reduce((sum,mode)=>sum+counts[mode],0);
  const group=groups.reduce((best,g)=>deficit(g)>deficit(best)?g:best);
  const least=Math.min(...group.modes.map(mode=>counts[mode]));
  const eligible=group.modes.filter(mode=>counts[mode]===least);
  const last=answers.at(-1);
  const other=eligible.filter(mode=>mode!==(last?.assignedMode??last?.mode));
  return pick(other.length?other:eligible);
}
export function makeQuestion(s,speech=true) {
  const r=s.round;
  if(r.review.length){
    const n=r.review[r.answers.length];
    if(n===undefined)return null;
    const plan=mixedPlan(s,bandOf(n),speech);
    const allowed=plan.groups.flatMap(group=>group.modes).filter(mode=>
      (mode!=='speak' || speech) && (mode!=='count' || fruitUnit(n)!==null));
    const lastSkill=Object.entries(s.records[n]?.skills??{}).sort(([,a],[,b])=>b.last-a.last)[0]?.[0];
    const different=allowed.filter(mode=>mode!==lastSkill?.split('-')[0]);
    const pool=different.length?different:allowed;
    const varied=pool.filter(mode=>mode!==r.answers.at(-1)?.mode);
    const mode=pick(varied.length?varied:pool)??'digits';
    return {n,mode,reply:mode==='count'?plan.countReply:undefined,mixed:false,choices:alternatives(n,bandOf(n)),attempt:null};
  }
  const band=currentBand(s);
  let mode=s.settings.mode,reply=s.settings.countReply??'pick';
  if(mode==='mixed'){
    const plan=mixedPlan(s,band,speech);
    mode=nextMixedMode(r.answers,plan.groups);
    reply=plan.countReply;
  }
  const recent=r.answers.slice(-2).map(a=>a.n);
  const skill=skillOf({mode,reply});
  const due=weakList(s).filter(t=>
    !recent.includes(t.n) && s.answered-t.last>=2 &&
    (t.skill===skill||t.skill==='legacy') && (mode!=='count'||fruitUnit(t.n)!==null) &&
    (s.settings.range==='auto'||bandOf(t.n).id===s.settings.range));
  let n;
  if(due.length && (r.answers.length%3===0||Math.random()<.35)){
    n=due[0].n;
  }else{
    const sample=mode==='count'?countNumber:generate;
    const choices=Array.from({length:24},()=>sample(band)).filter(v=>!recent.includes(v));
    choices.sort((a,b)=>(entry(s,a,skill)?.total??0)-(entry(s,b,skill)?.total??0) ||
      (s.records[a]?.total??0)-(s.records[b]?.total??0));
    n=s.answered===0&&band.id==='units'?4:choices[0]??sample(band);
  }
  return {n,mode,reply:mode==='count'?reply:undefined,
    mixBand:s.settings.mode==='mixed'?band.id:undefined,mixed:s.settings.mode==='mixed',
    choices:alternatives(n,bandOf(n)),attempt:null};
}
function speechWords(input){
  // A recognizer may transcribe the same utterance as “40 ribu” or “40.000”.
  const transcript=cleanAnswer(input);
  return transcript.split(/\s+/).map(token=>{
    const value=parseDigits(token);
    return value===null?token:words(value);
  }).join(' ');
}
export function matchesSpeech(input,n){
  return matchesWords(speechWords(input),n);
}
// Align whole words so one omission does not flag every word that follows it.
export function compareAnswer(question){
  const {response}=question.attempt;
  const kind=responseKind(question);
  if(kind==='digits' || kind==='pick'){
    const value=kind==='pick'?response:parseDigits(response);
    const enteredParts=parts(value).map(([,amount])=>amount);
    const expectedParts=parts(question.n).map(([,amount])=>amount);
    const missedParts=expectedParts.filter(amount=>!enteredParts.includes(amount));
    const extra=enteredParts.filter(amount=>!expectedParts.includes(amount)).map(fmt).join(' + ');
    const tokens=n=>kind==='digits'?[...String(n)]:words(n).split(' ');
    return {...alignWords(tokens(value),tokens(question.n)),missedParts,extra};
  }
  const phrase=kind==='speak'?speechWords(response):String(response);
  const input=cleanAnswer(phrase);
  const entered=input.split(' ').filter(Boolean);
  let best;
  let bestForm;
  for(const form of answerForms(question.n,input)){
    const candidate=alignWords(entered,form.join(' ').split(' '));
    if(!best || candidate.edits<best.edits){best=candidate;bestForm=form;}
  }
  const amounts=parts(question.n),missedParts=[];
  let offset=0;
  for(const [i,spelling] of bestForm.entries()){
    const end=offset+spelling.split(' ').length;
    if(best.correct.slice(offset,end).some(token=>!token.matched))missedParts.push(amounts[i][1]);
    offset=end;
  }
  const extra=best.actual.filter(token=>!token.matched).map(token=>token.word).join(' ');
  return {...best,missedParts,extra};
}
function alignWords(entered,expected) {
  const lengths=Array.from({length:entered.length+1},()=>new Uint16Array(expected.length+1));
  for(let i=entered.length-1;i>=0;i--){
    for(let j=expected.length-1;j>=0;j--){
      lengths[i][j]=entered[i]===expected[j]?1+lengths[i+1][j+1]:Math.max(lengths[i+1][j],lengths[i][j+1]);
    }
  }
  const actual=entered.map(word=>({word,matched:false})),correct=expected.map(word=>({word,matched:false}));
  let i=0,j=0;
  while(i<actual.length&&j<correct.length){
    if(entered[i]===expected[j]){actual[i++].matched=true;correct[j++].matched=true;}
    else if(lengths[i+1][j]>=lengths[i][j+1])i++;
    else j++;
  }
  return {actual,correct,edits:entered.length+expected.length-2*lengths[0][0]};
}
export function grade(s,response) {
  const r=s.round,q=r.question;
  if(!q||q.attempt||r.done)return false;
  const kind=responseKind(q);
  const ok=kind==='digits'?parseDigits(response)===q.n:kind==='speak'?matchesSpeech(response,q.n):
    kind==='type'?matchesWords(String(response),q.n):response===q.n;
  s.answered++; if(ok)s.correct++;
  s.recentByRange??={};
  const bandId=bandOf(q.n).id;
  const recent=s.recentByRange[bandId]??=[];
  recent.push(ok);
  if(recent.length>mixWindow)recent.shift();
  const skill=skillOf(q);
  const rec=s.records[q.n]??={total:0,correct:0,debt:0,last:0};
  rec.total++;rec.correct+=Number(ok);rec.last=s.answered;
  // Unattributed misses from older saves can still be cleared.
  if(ok)rec.debt=Math.max(0,rec.debt-1);
  rec.skills??={};
  const bySkill=rec.skills[skill]??={total:0,correct:0,debt:0,last:0};
  bySkill.total++;bySkill.correct+=Number(ok);bySkill.last=s.answered;
  bySkill.debt=ok?Math.max(0,bySkill.debt-1):2;
  if(ok && r.review.length){
    rec.debt=0;
    for(const history of Object.values(rec.skills))history.debt=0;
  }
  if(q.mixed && !r.review.length){s.mixed??={total:0,correct:0};s.mixed.total++;s.mixed.correct+=Number(ok);}
  q.attempt={ok,response};r.answers.push({n:q.n,ok,mode:q.mode,assignedMode:q.assignedMode});
  s.streak=ok?s.streak+1:0;
  s.best=Math.max(s.best,s.streak);
  if(isFinished(s))s.runs++;
  return true;
}

export function isFinished(s) {
  const r=s.round;
  return r.answers.length>=roundLength(r);
}

export function setPracticeOption(s,field,value,speech){
  s.settings[field]=value;
  if(s.round.review.length && !s.round.done){
    if(field==='mixLevel')s.settings.mode='mixed';
    // A finished review has already counted toward completed runs.
    if(isFinished(s) || s.round.answers.length>=LENGTH)s.round=newRound();
    else s.round.review=[];
  }
  if(!s.round.done && !s.round.question?.attempt)s.round.question=makeQuestion(s,speech);
}
