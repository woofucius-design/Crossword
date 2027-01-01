
// Two of their own, one after the other, back through the Mastery page: no word twice.
const {chromium}=require('playwright');const c=require('../../src/data/corpus.json'),bk=require('../../src/data/bank.json');const ok=(t,v,x='')=>console.log(v?'ok  ':'FAIL',t,v?'':x);const day=n=>new Date(Date.now()-n*864e5).toISOString();
(async()=>{require('esbuild').buildSync({entryPoints:[__dirname+'/../../src/data/built.ts'],bundle:true,format:'cjs',platform:'node',alias:{'@':__dirname+'/../../src'},outfile:process.argv[2]+'/built.cjs',logLevel:'silent'});const {readBuilt}=require(process.argv[2]+'/built.cjs');
const pool=Object.keys(c.sat).filter(w=>w.length>=4&&w.length<=7&&bk.words[w]&&!c.arcane.includes(w)&&(c.levels[w]||2)<4).sort(()=>Math.random()-.5).slice(0,26);
const wd=w=>({id:w,userId:'g',word:w,definition:c.sat[w][0],mastery:'strong',retention:90,missed:false,doubt:null,reviewCount:1,collectedAt:day(5),lastReviewAt:day(4),puzzleId:'starter-1'});
const b=await chromium.launch();const p=await(await b.newContext({viewport:{width:1100,height:850}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(15000);
await p.addInitScript(s=>{localStorage['lexicon.appstate.v1']??=s},JSON.stringify({bank:[],packs:0,collectedWords:pool.map(wd),completions:[1,2].map(i=>({puzzleId:'starter-'+i,durationSeconds:60,wordsCollected:4,hints:0,assisted:false,completedAt:day(3),days:[]})),onboarded:true,drawn:[],reviewLog:{},settings:{packCelebrated:9,packSeen:9,shareSolves:false,reminderAsked:true,installAsked:true,giftSeen:true}}));
await p.goto('http://localhost:8099/review?mode=build');await p.waitForTimeout(2500);const seen=[];
for(let n=0;n<3;n++){await p.getByText(/Build my puzzle|Build another/).last().click();await p.waitForURL(/puzzle\/built/,{timeout:25000});await p.waitForTimeout(1500);const id=p.url().split('/puzzle/')[1].split('?')[0],r=readBuilt(id),N=r.width;seen.push(r.answers.filter(a=>a.role==='mine').map(a=>a.word));
// Type every square by going there.
const cells=[...r.grid].map((g,i)=>[g,i]).filter(x=>x[0]!=='#');const sq=p.locator('[aria-label^="Row"]');
if(n===0)console.log('squares',await sq.count(),await sq.first().getAttribute('aria-label').catch(()=>''));
for(const [g,i] of cells){await p.getByLabel(new RegExp(`^Row ${Math.floor(i/N)+1}, column ${i%N+1}\\b`)).first().click();await p.keyboard.type(g)}
await p.waitForTimeout(1800);const t=await p.locator('body').innerText();ok(`solved ${n+1}`,/Solved/.test(t),t.slice(0,200));
await p.goBack();await p.waitForTimeout(1500);if(!/mode=build|review/.test(p.url()))console.log('at',p.url())}
const all=seen.flat();ok('no word twice in '+seen.map(s=>s.length).join('+'),new Set(all).size===all.length,JSON.stringify(seen));ok('no errors',!errs.length,errs.join());await b.close()})().catch(e=>{console.log('ERR',e.message.slice(0,500));process.exit(1)});
