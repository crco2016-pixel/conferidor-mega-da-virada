// Mega da Virada 2026: only contest 3100, even after later Mega-Sena draws.
const NUMERO=3100;
const DATA=['01/01/2027','31/12/2026'];
const sources=[
 {name:'CAIXA (oficial)',url:'https://servicebus2.caixa.gov.br/portaldeloterias/api/megasena/3100',kind:'caixa',official:true},
 {name:'LOTOQUANT',url:'https://lotoquant.com.br/v1/resultados/megasena/3100',kind:'quant',credit:'https://lotoquant.com.br'},
 {name:'LotoGestão',url:'https://lotogestao.com.br/v1/mega-sena/concurso/3100',kind:'gestao',credit:'https://lotogestao.com.br'},
 {name:'Loterias (espelho)',url:'https://loteria.superfacil.site/api/v1/megasena/3100/'},
 {name:'API Loterias (espelho)',url:'https://loteriascaixa-api.herokuapp.com/api/megasena/3100'},
 {name:'GitHub (espelho)',url:'https://raw.githubusercontent.com/maickon/free-api-loterias/refs/heads/master/database/megasena/3100.json'}
];
function money(v){
 if(v===null||v===undefined||v==='')return undefined;
 const s=typeof v==='string'?v.replace(/^R\$\s*/,'').trim():v;
 const n=Number(typeof s==='string'&&s.includes(',')?s.replace(/\./g,'').replace(',','.'):s);
 return Number.isFinite(n)&&n>=0?n:undefined;
}
function parseMoney(p,kind){
 if(kind==='quant'||kind==='gestao'){let v=money(kind==='quant'?p.valor_centavos:p.prize_cents);return v===undefined?undefined:v/100;}
 return money(p.valorPremio??p.premio??p.valor);
}
function normalize(raw,s){
 const d=raw?.dados&&typeof raw.dados==='object'?raw.dados:raw?.data&&typeof raw.data==='object'?raw.data:raw;
 if(!d||typeof d!=='object')throw Error('Dados ausentes');
 const numero=Number(d.numero??d.concurso??d.number??d.contest);
 if(numero!==NUMERO)throw Error('Concurso divergente');
 let date=String(d.dataApuracao??d.dadosApuracao??d.data??d.draw_date??d.dataSorteio??'');
 if(/^\d{4}-\d{2}-\d{2}$/.test(date))date=date.split('-').reverse().join('/');
 if(!DATA.includes(date))throw Error('Data divergente');
 let ns=d.listaDezenas??d.dezenas??d.numeros??d.numbers;
 if(!Array.isArray(ns))throw Error('Dezenas pendentes');
 if(s.kind==='gestao')ns=ns.filter(n=>typeof n!=='object'||n.draw_index===undefined||Number(n.draw_index)===1).map(n=>typeof n==='object'?n.value:n);
 const nums=ns.map(Number);
 if(nums.length!==6||new Set(nums).size!==6||nums.some(n=>!Number.isInteger(n)||n<1||n>60))throw Error('Dezenas inválidas ou pendentes');
 const listaDezenas=nums.sort((a,b)=>a-b).map(n=>String(n).padStart(2,'0'));
 let rate=d.listaRateioPremio??d.premios??d.premiacoes??d.rateio??d.prize_tiers??[];
 if(!Array.isArray(rate))rate=[];
 const map=new Map();
 for(const p of rate){
   if(p.sorteio!==undefined&&Number(p.sorteio)!==1||p.draw_index!==undefined&&Number(p.draw_index)!==1)continue;
   const desc=String(p.descricaoFaixa??p.descricao??p.description??'').toLowerCase(),m=desc.match(/\b([456])\b/);
   let faixa=Number(p.faixa??p.tier);
   if(m)faixa=7-Number(m[1]);else if(/\bsena\b/.test(desc))faixa=1;else if(/\bquina\b/.test(desc))faixa=2;else if(/\bquadra\b/.test(desc))faixa=3;else if(faixa>=4&&faixa<=6)faixa=7-faixa;
   const value=parseMoney(p,s.kind),winners=money(p.numeroDeGanhadores??p.ganhadores??p.winners);
   if(![1,2,3].includes(faixa)||value===undefined||(value===0&&winners!==0))continue;
   if(value>0&&winners===0)continue;
   map.set(faixa,{faixa,descricaoFaixa:(7-faixa)+' acertos',valorPremio:value,...(winners!==undefined?{numeroDeGanhadores:winners}:{})});
 }
 let listaRateioPremio=[...map.values()].sort((a,b)=>a.faixa-b.faixa);
 // A rateio of only zero placeholders is not a published set of prizes.
 if(!listaRateioPremio.some(p=>p.valorPremio>0))listaRateioPremio=[];
 return {numero,dataApuracao:date,listaDezenas,listaRateioPremio,fonte:s.name,fonteUrl:s.credit??s.url,official:!!s.official};
}
async function request(s){
 try{const r=await fetch(s.url,{headers:{Accept:'application/json','User-Agent':'ConferidorMegaDaVirada/2.0'},signal:AbortSignal.timeout(5500)});
 if(!r.ok)throw Error('HTTP '+r.status);
 return {source:s,value:normalize(await r.json(),s)};
 }catch(e){return {source:s,error:String(e.message||'Fonte indisponível').slice(0,120)};}
}
let saved=null,lastCheck=0,inFlight=null;
async function getResult(){
 const results=await Promise.all(sources.map(request));
 const valid=results.filter(r=>r.value).map(r=>r.value);
 const errors=results.filter(r=>r.error).map(r=>r.source.name+': '+r.error);
 // Recorded draw, confirmed independently by UOL and Folha on 01/01/2027.
 // Only CAIXA can supersede the confirmed six numbers; a mirror must match them.
 const confirmed={numero:NUMERO,dataApuracao:'01/01/2027',listaDezenas:['05','15','35','49','54','59'],listaRateioPremio:[],fonte:'UOL / Folha de S.Paulo (dezenas confirmadas)',fonteUrl:'https://economia.uol.com.br/noticias/redacao/2027/01/01/mega-da-virada-resultado.ghtm',official:false,confirmed:true};
 const anchor=valid.find(v=>v.official)??valid.find(v=>v.listaDezenas.join(',')===confirmed.listaDezenas.join(','))??confirmed;
 const same=valid.filter(v=>v.listaDezenas.join(',')===anchor.listaDezenas.join(','));
 const full=same.find(v=>v.official&&v.listaRateioPremio.length===3)??same.find(v=>v.listaRateioPremio.length===3);
 const rate=full??same.slice().sort((a,b)=>b.listaRateioPremio.length-a.listaRateioPremio.length)[0]??anchor;
 const output={numero:NUMERO,dataApuracao:anchor.dataApuracao,listaDezenas:anchor.listaDezenas,listaRateioPremio:rate.listaRateioPremio,fonte:anchor.fonte+(rate.fonte!==anchor.fonte?' / '+rate.fonte:''),fontes:[...new Map([anchor,rate].map(v=>[v.fonte,{nome:v.fonte,url:v.fonteUrl}])).values()],rateioCompleto:rate.listaRateioPremio.length===3};
 if(anchor.confirmed)output.fontes.push({nome:'Folha de S.Paulo',url:'https://www1.folha.uol.com.br/cotidiano/2027/01/confira-numeros-sorteados-na-mega-da-virada-2026.shtml'});

 if(saved&&saved.listaDezenas.join(',')===output.listaDezenas.join(',')&&saved.rateioCompleto&&!output.rateioCompleto)return saved;
 saved=output;return output;
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store, max-age=0');
 if(req.method!=='GET')return res.status(405).json({erro:'Método não permitido'});
 if(saved&&Date.now()-lastCheck<60000){res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=30');return res.json(saved);}
 if(!inFlight)inFlight=getResult().finally(()=>{lastCheck=Date.now();inFlight=null});
 const d=await inFlight;
 res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=30');
 return res.json(d);
};
