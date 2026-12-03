export const LENGTH = 10;
const digits = 'nol satu dua tiga empat lima enam tujuh delapan sembilan'.split(' ');
export const MAX = 999_999_999_999_999;
export const scales = [[1e12, 'triliun'], [1e9, 'miliar'], [1e6, 'juta'], [1e3, 'ribu']];
export const bands = [
  {id:'units', label:'Basics', name:'Basics · 0 to 10', low:0, high:10},
  {id:'teens', label:'Teens', name:'Teens · 11 to 19', low:11, high:19},
  {id:'tens', label:'Tens', name:'Tens · 20 to 99', low:20, high:99},
  {id:'hundreds', label:'Hundreds', name:'Hundreds', low:100, high:999},
  {id:'prices', label:'Rupiah', name:'Rupiah prices', low:1000, high:999999},
  {id:'big', label:'Big numbers', name:'Big numbers · millions and up', low:1e6, high:MAX}
];
export const modes = {word:'Read the words',number:'Choose the words',listen:'Listen and pick',type:'Write in Indonesian'};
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
export function matchesWords(input,n) {
  const normalized=input.trim().toLowerCase().replace(/[-\s]+/g,' ');
  const pattern=words(n).split(' ').map(w=>({
    seratus:'(?:seratus|satu ratus)',seribu:'(?:seribu|satu ribu)'
  })[w]??w).join(' ').replace(/\bsatu (juta|miliar|triliun)\b/g,'(?:satu $1|se$1)');
  return new RegExp('^'+pattern+'$').test(normalized);
}
export function fresh() {
  return {version:1,records:{},answered:0,correct:0,runs:0,best:0,settings:{range:'auto',mode:'word',sound:true},round:null};
}
export const newRound = (review = []) => ({answers:[],question:null,review:[...review],done:false});
export const weakList = s => Object.entries(s.records).filter(([,r])=>r.debt>0)
  .sort((a,b)=>b[1].debt-a[1].debt || a[1].last-b[1].last).map(([n])=>Number(n));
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
  const roll=Math.random();
  const unit=roll<0.8 ? 1e6 : roll<0.95 ? 1e9 : 1e12;
  if(Math.random()<0.04)return rand(unit,unit*1000-1);
  return Math.random()<0.9 ? rand(1,99)*unit + pick([0,0,0,rand(1,9)*unit/10]) : rand(1,999)*unit+rand(1,999)*unit/1000;
}
function alternatives(n,b) {
  const choices = new Set([n]);
  const unit=10**Math.max(0,Math.floor(Math.log10(n||1))-1);
  const swaps=Number(String(n).split('').reverse().join(''));
  const pool = [n+1,n-1,n+unit,n-unit,n+10*unit,n-10*unit,n+2*unit,n-2*unit,swaps];
  if(n>=11&&n<20) pool.push((n-10)*10);
  for(const v of shuffled(pool.filter(v=>v>=b.low&&v<=b.high))) {choices.add(v);if(choices.size===4)break;}
  while(choices.size<4) choices.add(generate(b));
  return shuffled(choices);
}
export function makeQuestion(s) {
  const r=s.round;
  const recent=r.answers.slice(-2).map(a=>a.n);
  const remaining = r.review.filter(n=>s.records[n]?.debt>0);
  const review = remaining.filter(n=>!recent.includes(n));
  const weak=weakList(s).filter(n=>!recent.includes(n) && (s.settings.range==='auto'||bandOf(n).id===s.settings.range));
  const due=weak.filter(n=>s.answered-s.records[n].last>=2);
  const b=currentBand(s);
  let n;
  if(review.length) n=pick(review);
  else if(remaining.length) {
    const target=pick(remaining);
    const nearby=alternatives(target,bandOf(target)).filter(v=>v!==target && !recent.includes(v));
    n=nearby[0]??target;
  }
  else if(due.length && (r.answers.length%3===0 || Math.random()<0.35)) n=due[0];
  else if(s.answered===0 && b.id==='units') n=4;
  else {
    const samples=Array.from({length:24},()=>generate(b)).filter(v=>!recent.includes(v));
    samples.sort((a,b)=>(s.records[a]?.total??0)-(s.records[b]?.total??0));
    n=samples[0]??generate(b);
  }
  return {n,mode:s.settings.mode,choices:alternatives(n,bandOf(n)),attempt:null};
}
export function grade(s,response) {
  const r=s.round,q=r.question;
  if(!q||q.attempt||r.done)return false;
  const ok=q.mode==='type'?matchesWords(String(response),q.n):response===q.n;
  s.answered++; if(ok)s.correct++;
  const rec=s.records[q.n]??{total:0,correct:0,debt:0,last:0};
  rec.total++;rec.correct+=Number(ok);rec.last=s.answered;
  rec.debt=ok?Math.max(0,rec.debt-1):2;
  s.records[q.n]=rec;
  q.attempt={ok,response};r.answers.push({n:q.n,ok});
  let streak=0;for(const a of r.answers) streak=a.ok?streak+1:0;
  s.best=Math.max(s.best,streak);
  if(isFinished(s))s.runs++;
  return true;
}

export function isFinished(s) {
  const r=s.round;
  return r.answers.length>=LENGTH || (r.review.length>0 && r.review.every(n=>!s.records[n]?.debt));
}
