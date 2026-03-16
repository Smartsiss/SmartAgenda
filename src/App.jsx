import { useState, useMemo, useEffect, useRef } from "react";

const CAL_S=6,CAL_E=24,HPX=52;
const DAYS=['Lun','Mar','Mer','Gio','Ven','Sab','Dom'];
const MONTHS=['Gen','Feb','Mar','Apr','Mag','Giu','Lug','Ago','Set','Ott','Nov','Dic'];
const ET={verifica:{l:'Verifica',c:'#dc2626',bg:'#fee2e2',i:'📝'},allenamento:{l:'Allenamento',c:'#2563eb',bg:'#dbeafe',i:'🚴'},studio:{l:'Studio',c:'#7c3aed',bg:'#ede9fe',i:'📖'},sociale:{l:'Sociale',c:'#059669',bg:'#d1fae5',i:'👥'},altro:{l:'Altro',c:'#d97706',bg:'#fef3c7',i:'📌'}};
const PER={mattina:[7,13],pomeriggio:[13,19],sera:[19,23]};
const S={w:'100%',p:'8px 10px',border:'1px solid #e2e8f0',borderRadius:6,fontSize:14,boxSizing:'border-box',marginBottom:12,display:'block'};
const DEF_Z=[{id:'z1',name:'Sonno 💤',s:23,e:7,col:'rgba(15,23,42,0.10)'},{id:'z2',name:'Scuola 📚',s:8,e:13,col:'rgba(71,85,105,0.09)'}];

const dk=d=>new Date(d).toISOString().slice(0,10);
const fh=h=>`${String(Math.floor(h)).padStart(2,'0')}:${String(Math.round((h%1)*60)).padStart(2,'0')}`;
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x;};
const t2d=t=>{if(!t)return 0;const[h,m]=t.split(':').map(Number);return h+m/60;};
const d2t=h=>`${String(Math.floor(h)).padStart(2,'0')}:${String(Math.round((h%1)*60)).padStart(2,'0')}`;
const dur2t=h=>`${String(Math.floor(h)).padStart(2,'0')}:${String(Math.round((h%1)*60)).padStart(2,'0')}`;
const t2dur=t=>{if(!t)return 1;const[h,m]=t.split(':').map(Number);return h+m/60;};

function getWeek(b){const d=new Date(b),dow=d.getDay(),m=new Date(d);m.setDate(d.getDate()-(dow===0?6:dow-1));return Array.from({length:7},(_,i)=>{const x=new Date(m);x.setDate(m.getDate()+i);return x;});}

function chkZ(zones,s,e){return zones.filter(z=>z.s<z.e?s<z.e&&e>z.s:(s<24&&e>z.s)||(s<z.e&&e>0)).map(z=>z.name);}

function findSlot(ev,placed,zones){
  const[ps0,pe]=ev.period?PER[ev.period]:[CAL_S,CAL_E];
  const dates=ev.specificDates?.length?ev.specificDates.map(d=>new Date(d)).sort((a,b)=>a-b):(()=>{const a=[];let c=new Date(ev.wS);while(dk(c)<=ev.wE){a.push(new Date(c));c=addD(c,1);}return a;})();
  const try_=aZ=>{
    for(const d of dates){
      const key=dk(d);
      if(ev.type==='verifica'&&!aZ&&placed.some(p=>p.type==='verifica'&&Math.abs(new Date(p.date)-d)/864e5<1.5))continue;
      const busy=placed.filter(p=>p.date===key).map(p=>[p.sh,p.sh+p.dur]);
      const af=placed.filter(p=>p.date===key&&p.type==='allenamento').map(p=>p.sh+p.dur);
      const ps=ev.type==='studio'?Math.max(ps0,...(af.length?af:[ps0])):ps0;
      for(let s=ps;s+ev.dur<=(ev.period?pe:CAL_E);s+=0.25){
        if(s+ev.dur>CAL_E)break;
        if(busy.some(([a,b])=>s<b&&s+ev.dur>a))continue;
        const zh=chkZ(zones,s,s+ev.dur);
        if(!zh.length||aZ)return{date:key,sh:s,warns:zh.map(n=>`⚠️ Zona protetta: ${n}`)};
      }
    }return null;
  };
  return try_(false)||try_(true);
}

function renderZones(zones){
  return zones.flatMap(z=>{
    const r=[];
    if(z.s<z.e){const top=(Math.max(z.s,CAL_S)-CAL_S)*HPX,h=(Math.min(z.e,CAL_E)-Math.max(z.s,CAL_S))*HPX;if(h>0)r.push(<div key={z.id} style={{position:'absolute',top,left:0,right:0,height:h,background:z.col,pointerEvents:'none',zIndex:1}}/>);}
    else{const mH=(Math.min(z.e,CAL_E)-CAL_S)*HPX;if(mH>0)r.push(<div key={z.id+'m'} style={{position:'absolute',top:0,left:0,right:0,height:mH,background:z.col,pointerEvents:'none',zIndex:1}}/>);const eT=(Math.max(z.s,CAL_S)-CAL_S)*HPX,eH=(CAL_E-Math.max(z.s,CAL_S))*HPX;if(eH>0)r.push(<div key={z.id+'e'} style={{position:'absolute',top:eT,left:0,right:0,height:eH,background:z.col,pointerEvents:'none',zIndex:1}}/>);}
    return r;
  });
}

function buildICS(evs){
  const p=n=>String(n).padStart(2,'0');
  const fmt=(ds,h)=>{const d=new Date(ds),y=d.getFullYear(),mo=p(d.getMonth()+1),dd=p(d.getDate()),hr=Math.floor(h),mn=Math.round((h%1)*60);return`${y}${mo}${dd}T${p(hr)}${p(mn)}00`;};
  const ls=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SmartAgenda//IT','CALSCALE:GREGORIAN'];
  evs.filter(e=>e.date&&e.sh!=null).forEach(e=>{
    ls.push('BEGIN:VEVENT',`UID:${e.id}@sa`,`DTSTART:${fmt(e.date,e.sh)}`,`DTEND:${fmt(e.date,e.sh+e.dur)}`,`SUMMARY:${ET[e.type].i} ${e.title}`,`CATEGORIES:${ET[e.type].l}`,'END:VEVENT');
  });
  ls.push('END:VCALENDAR');return ls.join('\r\n');
}
function dlICS(evs){const uri='data:text/calendar;charset=utf-8,'+encodeURIComponent(buildICS(evs));const a=document.createElement('a');a.href=uri;a.download='SmartAgenda.ics';document.body.appendChild(a);a.click();document.body.removeChild(a);}

const newF=()=>({title:'',type:'altro',fixed:true,date:dk(new Date()),sh:'15:00',dur:'01:00',flexMode:'range',wS:dk(new Date()),wE:dk(addD(new Date(),5)),specificDates:[],newSpecDate:dk(new Date()),period:'pomeriggio',hasPrep:false,prepDays:'3',prepHpD:'01:00',prepPeriod:'pomeriggio'});
const IS={...S};
function Lbl({c}){return <div style={{fontSize:12,fontWeight:600,color:'#475569',marginBottom:3}}>{c}</div>;}

function Modal({title,onClose,children}){
  return <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.45)',zIndex:1000,display:'flex',alignItems:'center',justifyContent:'center',padding:12}}>
    <div style={{background:'white',borderRadius:12,width:'100%',maxWidth:480,maxHeight:'90vh',overflowY:'auto',boxShadow:'0 20px 60px rgba(0,0,0,0.3)'}}>
      <div style={{display:'flex',alignItems:'center',padding:'14px 16px',borderBottom:'1px solid #e2e8f0'}}>
        <span style={{fontWeight:800,fontSize:16,flex:1}}>{title}</span>
        <button onClick={onClose} style={{background:'none',border:'none',fontSize:20,cursor:'pointer',color:'#94a3b8'}}>✕</button>
      </div>
      <div style={{padding:16}}>{children}</div>
    </div>
  </div>;
}

function TInput({label,value,onChange}){return <div><Lbl c={label}/><input type="time" value={value} step={900} onChange={e=>onChange(e.target.value)} style={IS}/></div>;}
function DurInput({label,value,onChange}){
  const dec=t2dur(value),hrs=Math.floor(dec),mins=Math.round((dec%1)*60);
  return <div><Lbl c={label}/>
    <div style={{display:'flex',gap:6,marginBottom:12}}>
      <div style={{flex:1,position:'relative'}}>
        <input type="number" value={hrs} min={0} max={23} onChange={e=>onChange(`${String(+e.target.value).padStart(2,'0')}:${String(mins).padStart(2,'0')}`)} style={{...IS,marginBottom:0,paddingRight:30}}/>
        <span style={{position:'absolute',right:8,top:'50%',transform:'translateY(-50%)',fontSize:11,color:'#94a3b8',pointerEvents:'none'}}>ore</span>
      </div>
      <div style={{flex:1,position:'relative'}}>
        <input type="number" value={mins} min={0} max={59} step={15} onChange={e=>onChange(`${String(hrs).padStart(2,'0')}:${String(+e.target.value).padStart(2,'0')}`)} style={{...IS,marginBottom:0,paddingRight:30}}/>
        <span style={{position:'absolute',right:8,top:'50%',transform:'translateY(-50%)',fontSize:11,color:'#94a3b8',pointerEvents:'none'}}>min</span>
      </div>
    </div>
  </div>;
}

function TabBtn({active,onClick,children}){
  return <button onClick={onClick} style={{padding:'10px 14px',border:'none',background:'none',cursor:'pointer',whiteSpace:'nowrap',fontSize:13,fontWeight:active?700:400,borderBottom:active?'2px solid #3b82f6':'2px solid transparent',color:active?'#3b82f6':'#64748b',marginBottom:-2}}>{children}</button>;
}
function ActionBtn({onClick,color,children,disabled}){
  return <button onClick={onClick} disabled={disabled} style={{background:color,color:'white',border:'none',borderRadius:8,padding:'6px 14px',cursor:'pointer',fontSize:13,fontWeight:700,opacity:disabled?0.4:1}}>{children}</button>;
}

function EventForm({f,setF,onSubmit,label}){
  const isFixed=f.fixed,isSpec=f.flexMode==='specific';
  return <>
    <Lbl c="Titolo"/><input value={f.title} onChange={e=>setF(p=>({...p,title:e.target.value}))} placeholder="es. Verifica Biologia…" style={IS}/>
    <Lbl c="Tipo"/>
    <select value={f.type} onChange={e=>setF(p=>({...p,type:e.target.value}))} style={IS}>
      {Object.entries(ET).map(([k,v])=><option key={k} value={k}>{v.i} {v.l}</option>)}
    </select>
    <Lbl c="Pianificazione"/>
    <div style={{display:'flex',gap:8,marginBottom:14}}>
      {[['fixed','📌 Fisso'],['flex','🔄 Flessibile']].map(([k,l])=>{const on=(isFixed&&k==='fixed')||(!isFixed&&k==='flex');return(
        <button key={k} onClick={()=>setF(p=>({...p,fixed:k==='fixed'}))} style={{flex:1,padding:'8px',border:`2px solid ${on?'#3b82f6':'#e2e8f0'}`,borderRadius:8,cursor:'pointer',fontWeight:600,fontSize:13,background:on?'#eff6ff':'white',color:on?'#2563eb':'#64748b'}}>{l}</button>
      );})}
    </div>
    {isFixed
      ? <div style={{display:'flex',gap:10}}><div style={{flex:2}}><Lbl c="Data"/><input type="date" value={f.date} onChange={e=>setF(p=>({...p,date:e.target.value}))} style={IS}/></div><div style={{flex:1}}><TInput label="Ora" value={f.sh} onChange={v=>setF(p=>({...p,sh:v}))}/></div></div>
      : <>
          <Lbl c="Modalità"/>
          <div style={{display:'flex',gap:8,marginBottom:12}}>
            {[['range','📆 Intervallo'],['specific','🗓️ Date specifiche']].map(([k,l])=>(
              <button key={k} onClick={()=>setF(p=>({...p,flexMode:k}))} style={{flex:1,padding:'7px',border:`2px solid ${f.flexMode===k?'#7c3aed':'#e2e8f0'}`,borderRadius:8,cursor:'pointer',fontWeight:600,fontSize:12,background:f.flexMode===k?'#f5f3ff':'white',color:f.flexMode===k?'#7c3aed':'#64748b'}}>{l}</button>
            ))}
          </div>
          {!isSpec
            ? <div style={{display:'flex',gap:10}}><div style={{flex:1}}><Lbl c="Da"/><input type="date" value={f.wS} onChange={e=>setF(p=>({...p,wS:e.target.value}))} style={IS}/></div><div style={{flex:1}}><Lbl c="A"/><input type="date" value={f.wE} onChange={e=>setF(p=>({...p,wE:e.target.value}))} style={IS}/></div></div>
            : <><Lbl c="Date disponibili"/>
                <div style={{display:'flex',gap:6,marginBottom:8}}>
                  <input type="date" value={f.newSpecDate} onChange={e=>setF(p=>({...p,newSpecDate:e.target.value}))} style={{...IS,marginBottom:0,flex:1}}/>
                  <button onClick={()=>{if(!f.specificDates.includes(f.newSpecDate))setF(p=>({...p,specificDates:[...p.specificDates,p.newSpecDate].sort()}));}} style={{padding:'8px 14px',background:'#7c3aed',color:'white',border:'none',borderRadius:6,cursor:'pointer',fontWeight:700}}>+</button>
                </div>
                <div style={{display:'flex',flexWrap:'wrap',gap:6,marginBottom:12}}>
                  {f.specificDates.map(d=>{const dd=new Date(d);return <div key={d} style={{background:'#f5f3ff',border:'1px solid #ddd6fe',borderRadius:16,padding:'3px 10px',fontSize:12,color:'#7c3aed',display:'flex',alignItems:'center',gap:5}}>{dd.getDate()} {MONTHS[dd.getMonth()]}<button onClick={()=>setF(p=>({...p,specificDates:p.specificDates.filter(x=>x!==d)}))} style={{background:'none',border:'none',cursor:'pointer',color:'#a78bfa',padding:0,fontSize:14}}>×</button></div>;})}
                  {!f.specificDates.length&&<span style={{color:'#94a3b8',fontSize:12}}>Nessuna data</span>}
                </div>
              </>
          }
          <Lbl c="Fascia oraria"/>
          <select value={f.period} onChange={e=>setF(p=>({...p,period:e.target.value}))} style={IS}>
            <option value="mattina">🌅 Mattina (7–13)</option><option value="pomeriggio">☀️ Pomeriggio (13–19)</option><option value="sera">🌙 Sera (19–23)</option>
          </select>
        </>
    }
    <DurInput label="Durata" value={f.dur} onChange={v=>setF(p=>({...p,dur:v}))}/>
    <div style={{background:'#f8fafc',border:'1px solid #e2e8f0',borderRadius:8,padding:12,marginBottom:14}}>
      <label style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer',fontWeight:600,fontSize:14}}>
        <input type="checkbox" checked={f.hasPrep} onChange={e=>setF(p=>({...p,hasPrep:e.target.checked}))}/>📖 Sessioni di preparazione
      </label>
      {f.hasPrep&&<div style={{marginTop:10}}>
        <div style={{display:'flex',gap:8}}>
          <div style={{flex:1}}><Lbl c="Giorni"/><input type="number" value={f.prepDays} min={1} max={30} onChange={e=>setF(p=>({...p,prepDays:e.target.value}))} style={IS}/></div>
          <div style={{flex:1}}><DurInput label="Ore/giorno" value={f.prepHpD} onChange={v=>setF(p=>({...p,prepHpD:v}))}/></div>
        </div>
        <Lbl c="Fascia"/>
        <select value={f.prepPeriod} onChange={e=>setF(p=>({...p,prepPeriod:e.target.value}))} style={IS}>
          <option value="mattina">🌅 Mattina</option><option value="pomeriggio">☀️ Pomeriggio</option><option value="sera">🌙 Sera</option>
        </select>
      </div>}
    </div>
    <button onClick={onSubmit} style={{width:'100%',padding:'12px',background:'#2563eb',color:'white',border:'none',borderRadius:8,fontWeight:800,fontSize:15,cursor:'pointer'}}>{label}</button>
  </>;
}

export default function App(){
  const [evs,setEvs]=useState([]);
  const [zones,setZones]=useState(DEF_Z);
  const [loaded,setLoaded]=useState(false);
  const [wb,setWb]=useState(new Date());
  const [tab,setTab]=useState('cal');
  const [f,setF]=useState(newF());
  const [zf,setZf]=useState({name:'',s:'22:00',e:'06:00'});
  const [sQ,setSQ]=useState('');const [sR,setSR]=useState('');const [sLoad,setSLoad]=useState(false);
  const [toast,setToast]=useState('');
  const [editEv,setEditEv]=useState(null);const [editEvF,setEditEvF]=useState(null);
  const [editZ,setEditZ]=useState(null);const [editZF,setEditZF]=useState(null);
  const [drag,setDrag]=useState(false);const [dragVis,setDragVis]=useState(null);
  const dRef=useRef(null);const dPos=useRef(null);const gridRef=useRef(null);const wkRef=useRef(null);

  const week=useMemo(()=>getWeek(wb),[wb]);
  const wk=useMemo(()=>week.map(dk),[week]);
  useEffect(()=>{wkRef.current=week;},[week]);
  const wEvs=useMemo(()=>evs.filter(e=>wk.includes(e.date)),[evs,wk]);
  const pending=useMemo(()=>evs.filter(e=>!e.date),[evs]);
  const ldMap=useMemo(()=>{const m={};wk.forEach(k=>m[k]=0);evs.forEach(e=>{if(m[e.date]!==undefined)m[e.date]=Math.min(1,(m[e.date]||0)+e.dur/(CAL_E-CAL_S));});return m;},[evs,wk]);

  useEffect(()=>{
  try{const e=localStorage.getItem('sa-evs4');if(e)setEvs(JSON.parse(e));}catch(e){}
  try{const z=localStorage.getItem('sa-zones4');if(z)setZones(JSON.parse(z));}catch(e){}
  setLoaded(true);
},[]);
useEffect(()=>{if(!loaded)return;try{localStorage.setItem('sa-evs4',JSON.stringify(evs));}catch(e){}},[evs,loaded]);
useEffect(()=>{if(!loaded)return;try{localStorage.setItem('sa-zones4',JSON.stringify(zones));}catch(e){}},[zones,loaded]);
  const toast_=msg=>{setToast(msg);setTimeout(()=>setToast(''),3000);};

  function startDrag(e,ev){
    if(!drag||ev.sh==null)return;
    e.preventDefault();e.stopPropagation();
    dRef.current={id:ev.id,origSh:ev.sh,origDate:ev.date,startY:e.clientY,dur:ev.dur};
    dPos.current={id:ev.id,sh:ev.sh,date:ev.date};
    setDragVis({id:ev.id,sh:ev.sh,date:ev.date});
    document.body.style.cssText='cursor:grabbing;user-select:none';
    const mv=me=>{
      if(!dRef.current)return;
      const dr=dRef.current,raw=dr.origSh+(me.clientY-dr.startY)/HPX;
      const sh=Math.max(CAL_S,Math.min(CAL_E-dr.dur,Math.round(raw*4)/4));
      let date=dr.origDate;
      if(gridRef.current){const rc=gridRef.current.getBoundingClientRect(),idx=Math.max(0,Math.min(6,Math.floor((me.clientX-rc.left-40)/((rc.width-40)/7))));if(wkRef.current)date=dk(wkRef.current[idx]);}
      dPos.current={id:dr.id,sh,date};setDragVis({id:dr.id,sh,date});
    };
    const up=()=>{
      document.body.style.cssText='';
      if(dPos.current){const p=dPos.current;setEvs(prev=>prev.map(e=>e.id===p.id?{...e,sh:p.sh,date:p.date,warns:[]}:e));toast_('📌 Spostato!');}
      dRef.current=null;dPos.current=null;setDragVis(null);
      document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);
    };
    document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);
  }

  const evToF=ev=>({title:ev.title,type:ev.type,fixed:!!ev.date,date:ev.date||dk(new Date()),sh:ev.sh!=null?d2t(ev.sh):'15:00',dur:dur2t(ev.dur||1),flexMode:ev.specificDates?.length?'specific':'range',wS:ev.wS||dk(new Date()),wE:ev.wE||dk(addD(new Date(),5)),specificDates:ev.specificDates||[],newSpecDate:dk(new Date()),period:ev.period||'pomeriggio',hasPrep:false,prepDays:'3',prepHpD:'01:00',prepPeriod:'pomeriggio'});
  const fToEv=(base,f)=>({...base,title:f.title.trim(),type:f.type,dur:t2dur(f.dur),date:f.fixed?f.date:null,sh:f.fixed?t2d(f.sh):null,period:f.fixed?null:f.period,wS:f.fixed?null:(f.flexMode==='range'?f.wS:null),wE:f.fixed?null:(f.flexMode==='range'?f.wE:null),specificDates:(!f.fixed&&f.flexMode==='specific')?f.specificDates:[],warns:[]});

  function doAdd(){
    if(!f.title.trim())return toast_('⚠️ Inserisci un titolo!');
    const id='e'+Date.now(),arr=[],dur=t2dur(f.dur);
    arr.push({id,title:f.title.trim(),type:f.type,dur,date:f.fixed?f.date:null,sh:f.fixed?t2d(f.sh):null,period:f.fixed?null:f.period,wS:f.fixed?null:(f.flexMode==='range'?f.wS:null),wE:f.fixed?null:(f.flexMode==='range'?f.wE:null),specificDates:(!f.fixed&&f.flexMode==='specific')?f.specificDates:[],warns:[]});
    if(f.hasPrep){const base=new Date(f.fixed?f.date:(f.flexMode==='range'?f.wE:f.specificDates[f.specificDates.length-1]||dk(new Date())));const pd=t2dur(f.prepHpD);for(let i=1;i<=+f.prepDays;i++){const d=addD(base,-i);arr.push({id:`${id}_p${i}`,title:`📖 Prep: ${f.title}`,type:'studio',date:null,sh:null,dur:pd,period:f.prepPeriod,wS:dk(d),wE:dk(d),specificDates:[],warns:[]});}}
    setEvs(p=>[...p,...arr]);setF(newF());setTab('cal');toast_(`✅ Aggiunto${f.hasPrep?' con prep':''}!`);
  }
  function doEditSave(){if(!editEvF.title.trim())return toast_('⚠️ Titolo mancante!');setEvs(p=>p.map(e=>e.id===editEv.id?fToEv(e,editEvF):e));setEditEv(null);setEditEvF(null);toast_('✅ Aggiornato!');}
  function doEditZSave(){if(!editZF.name.trim())return toast_('⚠️ Nome mancante!');setZones(p=>p.map(z=>z.id===editZ.id?{...z,name:editZF.name,s:t2d(editZF.s),e:t2d(editZF.e)}:z));setEditZ(null);setEditZF(null);toast_('✅ Zona aggiornata!');}
  function doAuto(){const fx=evs.filter(e=>e.date),fl=evs.filter(e=>!e.date);const pl=[...fx];const sc=fl.map(ev=>{const s=findSlot(ev,pl,zones);if(s){const r={...ev,...s};pl.push(r);return r;}return{...ev,warns:['❌ Nessuno slot']};});setEvs([...fx,...sc]);toast_(`📅 ${sc.filter(e=>e.date).length}/${fl.length} pianificati`);}
  async function doSuggest(){
    if(!sQ.trim())return;setSLoad(true);setSR('');
    try{const ctx={impegni:evs.filter(e=>e.date).map(e=>({titolo:e.title,tipo:ET[e.type].l,data:e.date,ora:e.sh!=null?fh(e.sh):null,durata:fh(e.dur)})),in_attesa:evs.filter(e=>!e.date).map(e=>e.title),zone:zones.map(z=>({nome:z.name,dalle:fh(z.s),alle:fh(z.e)})),settimana:week.map((d,i)=>`${DAYS[i]} ${d.getDate()}/${d.getMonth()+1}`).join(', '),oggi:dk(new Date())};
    const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'claude-sonnet-4-20250514',max_tokens:800,system:'Sei un assistente di pianificazione per uno studente del liceo classico che fa ciclismo Junior. Rispondi in italiano, conciso, usa liste puntate.',messages:[{role:'user',content:`Calendario:\n${JSON.stringify(ctx,null,2)}\n\nDomanda: ${sQ}`}]})});
    const d=await r.json();setSR(d.content?.[0]?.text||'Errore');}catch(e){setSR('Errore: '+e.message);}setSLoad(false);
  }

  const calH=(CAL_E-CAL_S)*HPX,todayK=dk(new Date());
  const mdR=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/^- (.*?)$/gm,'<li>$1</li>').replace(/\n/g,'<br/>');

  if(!loaded)return <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',fontFamily:'system-ui',color:'#64748b'}}>Caricamento…</div>;

  const TABS=[['cal','📅 Cal'],['add','➕ Aggiungi'],['evlist','📋 Lista'],['zones','🛡️ Zone'],['suggest','💡 AI'],['export','📤 Esporta']];

  return <div style={{fontFamily:'system-ui,-apple-system,sans-serif',minHeight:'100vh',background:'#f1f5f9',color:'#1e293b'}}>

    {/* Header */}
    <div style={{background:'#0f172a',color:'white',padding:'10px 16px',display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
      <span style={{fontSize:18,fontWeight:800}}>📅 SmartAgenda</span>
      <div style={{flex:1}}/>
      {pending.length>0&&<span style={{background:'#f59e0b',color:'#fff',borderRadius:12,padding:'2px 10px',fontSize:12,fontWeight:700}}>{pending.length} in attesa</span>}
      <button onClick={()=>setDrag(m=>!m)} style={{background:drag?'#f59e0b':'#334155',color:'white',border:'none',borderRadius:8,padding:'6px 12px',cursor:'pointer',fontSize:12,fontWeight:700}}>{drag?'🔒 Blocca':'✋ Sposta'}</button>
      <ActionBtn onClick={doAuto} color="#3b82f6">⚡ Auto-schedula</ActionBtn>
    </div>
    {drag&&<div style={{background:'#fef3c7',borderBottom:'2px solid #fcd34d',padding:'6px 16px',fontSize:12,color:'#92400e',fontWeight:600}}>✋ Trascina gli impegni per spostarli (griglia 15 min)</div>}

    {/* Tabs */}
    <div style={{background:'white',borderBottom:'2px solid #e2e8f0',display:'flex',overflowX:'auto',paddingLeft:4}}>
      {TABS.map(([k,l])=><TabBtn key={k} active={tab===k} onClick={()=>setTab(k)}>{l}</TabBtn>)}
    </div>

    {toast&&<div style={{position:'fixed',top:66,right:16,background:'#1e293b',color:'white',padding:'10px 16px',borderRadius:8,zIndex:9999,fontSize:13,boxShadow:'0 4px 20px rgba(0,0,0,0.3)'}}>{toast}</div>}

    {/* Calendar */}
    {tab==='cal'&&<div>
      <div style={{padding:'10px 16px',background:'white',borderBottom:'1px solid #e2e8f0',display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
        <button onClick={()=>setWb(b=>addD(b,-7))} style={{background:'#f1f5f9',border:'none',borderRadius:6,padding:'6px 12px',cursor:'pointer',fontSize:15}}>←</button>
        <button onClick={()=>setWb(new Date())} style={{background:'#f1f5f9',border:'none',borderRadius:6,padding:'5px 10px',cursor:'pointer',fontSize:12,fontWeight:600}}>Oggi</button>
        <button onClick={()=>setWb(b=>addD(b,7))} style={{background:'#f1f5f9',border:'none',borderRadius:6,padding:'6px 12px',cursor:'pointer',fontSize:15}}>→</button>
        <span style={{fontWeight:600,fontSize:14}}>{week[0].getDate()} {MONTHS[week[0].getMonth()]} – {week[6].getDate()} {MONTHS[week[6].getMonth()]} {week[6].getFullYear()}</span>
      </div>
      <div ref={gridRef} style={{overflowX:'auto',overflowY:'auto',maxHeight:'calc(100vh - 200px)'}}>
        <div style={{display:'flex',minWidth:560}}>
          <div style={{width:40,flexShrink:0,paddingTop:60,background:'#f8fafc',borderRight:'1px solid #e2e8f0'}}>
            {Array.from({length:CAL_E-CAL_S},(_,i)=><div key={i} style={{height:HPX,fontSize:10,color:'#94a3b8',paddingRight:4,textAlign:'right',paddingTop:2}}>{String(CAL_S+i).padStart(2,'0')}</div>)}
          </div>
          {week.map((d,di)=>{
            const key=dk(d),isT=key===todayK,dayEvs=wEvs.filter(e=>e.date===key),ld=ldMap[key]||0,dragEv=dragVis?evs.find(e=>e.id===dragVis.id):null;
            return <div key={di} style={{flex:1,minWidth:68,borderRight:'1px solid #e2e8f0'}}>
              <div style={{height:60,padding:'4px',textAlign:'center',background:isT?'#eff6ff':'white',borderBottom:'2px solid '+(isT?'#3b82f6':'#e2e8f0'),position:'sticky',top:0,zIndex:20}}>
                <div style={{fontSize:10,color:'#64748b',fontWeight:600,textTransform:'uppercase'}}>{DAYS[di]}</div>
                <div style={{fontSize:19,fontWeight:800,color:isT?'#2563eb':'#1e293b',lineHeight:1.1}}>{d.getDate()}</div>
                <div style={{height:3,background:'#e2e8f0',borderRadius:2,margin:'3px 4px 0'}}><div style={{height:'100%',borderRadius:2,width:`${ld*100}%`,background:ld>.65?'#ef4444':ld>.35?'#f59e0b':'#10b981'}}/></div>
              </div>
              <div style={{position:'relative',height:calH,background:'white'}}>
                {Array.from({length:CAL_E-CAL_S},(_,i)=><div key={i} style={{position:'absolute',top:i*HPX,left:0,right:0,borderTop:'1px solid #f1f5f9',pointerEvents:'none'}}/>)}
                {Array.from({length:(CAL_E-CAL_S)*4},(_,i)=><div key={'q'+i} style={{position:'absolute',top:i*(HPX/4),left:0,right:0,borderTop:'1px dotted rgba(226,232,240,0.3)',pointerEvents:'none'}}/>)}
                {renderZones(zones)}
                {dragEv&&dragEv.date===key&&dragVis.date!==key&&<div style={{position:'absolute',top:(dragEv.sh-CAL_S)*HPX+1,left:2,right:2,height:Math.max(dragEv.dur*HPX-2,18),background:ET[dragEv.type].bg,borderLeft:`3px solid ${ET[dragEv.type].c}`,borderRadius:4,opacity:0.2,zIndex:4,pointerEvents:'none'}}/>}
                {dayEvs.filter(e=>!dragVis||e.id!==dragVis.id).map(ev=>{
                  if(ev.sh==null)return null;
                  const top=(ev.sh-CAL_S)*HPX,ht=Math.max(ev.dur*HPX-2,18),TY=ET[ev.type],warn=ev.warns?.length>0;
                  return <div key={ev.id} onMouseDown={drag?e=>startDrag(e,ev):undefined} onClick={!drag?()=>{setEditEv(ev);setEditEvF(evToF(ev));}:undefined}
                    style={{position:'absolute',top:top+1,left:2,right:2,height:ht,background:TY.bg,borderLeft:`3px solid ${TY.c}`,borderRadius:4,padding:'2px 4px',zIndex:5,overflow:'hidden',cursor:drag?'grab':'pointer',boxShadow:warn?'0 0 0 1.5px #f59e0b':'none',userSelect:'none'}}>
                    <div style={{fontSize:10,fontWeight:700,color:TY.c,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{TY.i} {ev.title}</div>
                    {ht>26&&<div style={{fontSize:9,color:'#94a3b8'}}>{fh(ev.sh)}–{fh(ev.sh+ev.dur)}</div>}
                    {warn&&<div style={{fontSize:9,color:'#f59e0b'}}>⚠️</div>}
                  </div>;
                })}
                {dragVis&&dragVis.date===key&&dragEv&&<div style={{position:'absolute',top:(dragVis.sh-CAL_S)*HPX+1,left:2,right:2,height:Math.max(dragEv.dur*HPX-2,18),background:ET[dragEv.type].bg,borderLeft:`3px solid ${ET[dragEv.type].c}`,borderRadius:4,padding:'2px 4px',zIndex:10,boxShadow:'0 6px 20px rgba(0,0,0,0.18)',pointerEvents:'none'}}>
                  <div style={{fontSize:10,fontWeight:700,color:ET[dragEv.type].c}}>{ET[dragEv.type].i} {dragEv.title}</div>
                  <div style={{fontSize:9,color:'#94a3b8'}}>{fh(dragVis.sh)}–{fh(dragVis.sh+dragEv.dur)}</div>
                </div>}
              </div>
            </div>;
          })}
        </div>
      </div>
      {pending.length>0&&<div style={{padding:'10px 16px',background:'#fffbeb',borderTop:'2px solid #fcd34d'}}>
        <div style={{fontWeight:700,fontSize:13,color:'#92400e',marginBottom:6}}>⏳ In attesa — premi ⚡ Auto-schedula</div>
        <div style={{display:'flex',flexWrap:'wrap',gap:6}}>{pending.map(e=>{const TY=ET[e.type];return <div key={e.id} onClick={()=>{setEditEv(e);setEditEvF(evToF(e));}} style={{background:TY.bg,border:`1px solid ${TY.c}`,borderRadius:16,padding:'3px 10px',fontSize:12,color:TY.c,fontWeight:600,cursor:'pointer'}}>{TY.i} {e.title} ✏️</div>;})}</div>
      </div>}
    </div>}

    {tab==='add'&&<div style={{maxWidth:480,margin:'0 auto',padding:16}}><h2 style={{margin:'0 0 16px',fontSize:18,fontWeight:800}}>➕ Nuovo impegno</h2><EventForm f={f} setF={setF} onSubmit={doAdd} label="✅ Aggiungi"/></div>}

    {tab==='evlist'&&<div style={{maxWidth:520,margin:'0 auto',padding:16}}>
      <h2 style={{margin:'0 0 16px',fontSize:18,fontWeight:800}}>📋 Impegni ({evs.length})</h2>
      {!evs.length&&<p style={{color:'#94a3b8',textAlign:'center',padding:32}}>Nessun impegno ancora!</p>}
      {[...evs].sort((a,b)=>(a.date||'zzzz').localeCompare(b.date||'zzzz')).map(e=>{const TY=ET[e.type];return(
        <div key={e.id} style={{background:'white',border:'1px solid #e2e8f0',borderRadius:8,marginBottom:8,padding:'10px 14px',display:'flex',alignItems:'center',gap:10,borderLeft:`4px solid ${TY.c}`}}>
          <div style={{flex:1}}>
            <div style={{fontWeight:700,fontSize:14}}>{TY.i} {e.title}</div>
            <div style={{fontSize:12,color:'#64748b'}}>{e.date?`${e.date}${e.sh!=null?' · '+fh(e.sh):''}`:e.specificDates?.length?`Date: ${e.specificDates.map(d=>{const dd=new Date(d);return`${dd.getDate()}/${dd.getMonth()+1}`;}).join(', ')}`:e.wS?`${e.wS} → ${e.wE}`:'⏳ Flessibile'}{' · '}{fh(e.dur)}h{e.warns?.length>0&&<span style={{color:'#f59e0b',marginLeft:4}}>⚠️</span>}</div>
          </div>
          <button onClick={()=>{setEditEv(e);setEditEvF(evToF(e));setTab('cal');}} style={{background:'#f1f5f9',border:'1px solid #e2e8f0',borderRadius:6,padding:'4px 10px',cursor:'pointer',fontSize:12,fontWeight:600}}>✏️</button>
          <button onClick={()=>setEvs(p=>p.filter(x=>x.id!==e.id))} style={{background:'#fee2e2',border:'none',borderRadius:6,padding:'4px 10px',cursor:'pointer',fontSize:12,fontWeight:600,color:'#dc2626'}}>🗑️</button>
        </div>
      );})}
    </div>}

    {tab==='zones'&&<div style={{maxWidth:480,margin:'0 auto',padding:16}}>
      <h2 style={{margin:'0 0 6px',fontSize:18,fontWeight:800}}>🛡️ Zone protette</h2>
      <p style={{color:'#64748b',fontSize:13,marginBottom:16}}>Invase solo se non c'è alternativa, sempre con avvertimento.</p>
      {zones.map(z=><div key={z.id} style={{background:'white',border:'1px solid #e2e8f0',borderRadius:8,padding:'12px 14px',marginBottom:8,display:'flex',alignItems:'center',gap:10}}>
        <div style={{flex:1}}><div style={{fontWeight:700}}>{z.name}</div><div style={{fontSize:12,color:'#64748b'}}>{fh(z.s)} → {fh(z.e)}{z.s>z.e?' ↩ mezzanotte':''}</div></div>
        <button onClick={()=>{setEditZ(z);setEditZF({name:z.name,s:d2t(z.s),e:d2t(z.e)});}} style={{background:'#f1f5f9',border:'1px solid #e2e8f0',borderRadius:6,padding:'4px 10px',cursor:'pointer',fontSize:12,fontWeight:600}}>✏️</button>
        <button onClick={()=>setZones(p=>p.filter(x=>x.id!==z.id))} style={{background:'#fee2e2',color:'#dc2626',border:'none',borderRadius:6,padding:'4px 10px',cursor:'pointer',fontSize:12,fontWeight:600}}>🗑️</button>
      </div>)}
      <div style={{background:'white',border:'1px solid #e2e8f0',borderRadius:8,padding:16,marginTop:8}}>
        <div style={{fontWeight:700,marginBottom:10}}>➕ Nuova zona</div>
        <Lbl c="Nome"/><input value={zf.name} onChange={e=>setZf(p=>({...p,name:e.target.value}))} placeholder="es. Pausa pranzo" style={IS}/>
        <div style={{display:'flex',gap:8}}>
          <div style={{flex:1}}><TInput label="Dalle" value={zf.s} onChange={v=>setZf(p=>({...p,s:v}))}/></div>
          <div style={{flex:1}}><TInput label="Alle" value={zf.e} onChange={v=>setZf(p=>({...p,e:v}))}/></div>
        </div>
        <button onClick={()=>{if(!zf.name.trim())return;setZones(p=>[...p,{id:'z'+Date.now(),name:zf.name,s:t2d(zf.s),e:t2d(zf.e),col:'rgba(71,85,105,0.1)'}]);setZf({name:'',s:'22:00',e:'06:00'});toast_('✅ Zona aggiunta!');}} style={{width:'100%',padding:'10px',background:'#0f172a',color:'white',border:'none',borderRadius:8,fontWeight:700,fontSize:14,cursor:'pointer'}}>Aggiungi zona</button>
      </div>
    </div>}

    {tab==='suggest'&&<div style={{maxWidth:620,margin:'0 auto',padding:16}}>
      <h2 style={{margin:'0 0 6px',fontSize:18,fontWeight:800}}>💡 Chiedi al pianificatore AI</h2>
      <div style={{display:'flex',flexWrap:'wrap',gap:6,marginBottom:12}}>
        {['Quando sono più libero?','Quando mettere una verifica flessibile?','Come distribuire gli impegni?','Quando posso uscire con gli amici?'].map(q=><button key={q} onClick={()=>setSQ(q)} style={{background:'#f1f5f9',border:'1px solid #e2e8f0',borderRadius:16,padding:'4px 12px',fontSize:12,cursor:'pointer',color:'#475569'}}>{q}</button>)}
      </div>
      <div style={{display:'flex',gap:8,marginBottom:16}}>
        <input value={sQ} onChange={e=>setSQ(e.target.value)} onKeyDown={e=>e.key==='Enter'&&doSuggest()} placeholder="Scrivi la tua domanda…" style={{...IS,flex:1,marginBottom:0}}/>
        <button onClick={doSuggest} disabled={sLoad} style={{padding:'8px 18px',background:'#3b82f6',color:'white',border:'none',borderRadius:6,fontWeight:700,cursor:'pointer',opacity:sLoad?0.6:1}}>{sLoad?'…':'Chiedi'}</button>
      </div>
      {sLoad&&<div style={{textAlign:'center',padding:32,color:'#94a3b8'}}>🤔 Analisi in corso…</div>}
      {sR&&!sLoad&&<div style={{background:'white',border:'1px solid #bfdbfe',borderRadius:10,padding:16,borderLeft:'4px solid #3b82f6'}}>
        <div style={{fontWeight:700,marginBottom:10,color:'#1d4ed8',fontSize:14}}>💡 Suggerimento</div>
        <div style={{fontSize:14,lineHeight:1.75}} dangerouslySetInnerHTML={{__html:mdR(sR)}}/>
      </div>}
    </div>}

    {tab==='export'&&<div style={{maxWidth:500,margin:'0 auto',padding:16}}>
      <h2 style={{margin:'0 0 6px',fontSize:18,fontWeight:800}}>📤 Esporta calendario</h2>
      <p style={{color:'#64748b',fontSize:13,marginBottom:16}}>Esporta i tuoi impegni in formato <strong>.ics</strong> — compatibile con Apple Calendar, Google Calendar e Outlook.</p>
      <div style={{background:'white',border:'1px solid #e2e8f0',borderRadius:10,padding:16,marginBottom:12}}>
        <div style={{fontWeight:700,marginBottom:4}}>📱 Apple Calendar</div><div style={{fontSize:13,color:'#64748b',marginBottom:12}}>Apri il file .ics — si importa automaticamente.</div>
        <div style={{fontWeight:700,marginBottom:4}}>🔵 Google Calendar</div><div style={{fontSize:13,color:'#64748b'}}>Impostazioni → Importa → carica il file .ics.</div>
      </div>
      <div style={{background:'#f0fdf4',border:'1px solid #bbf7d0',borderRadius:8,padding:12,marginBottom:16,fontSize:13,color:'#166534'}}>
        ✅ {evs.filter(e=>e.date&&e.sh!=null).length} impegni pronti
        {evs.filter(e=>!e.date).length>0&&<span style={{color:'#92400e'}}> · ⚠️ {evs.filter(e=>!e.date).length} in attesa non inclusi</span>}
      </div>
      <button onClick={()=>{dlICS(evs);toast_('✅ File scaricato!');}} disabled={!evs.filter(e=>e.date&&e.sh!=null).length}
        style={{width:'100%',padding:'14px',background:'#0f172a',color:'white',border:'none',borderRadius:8,fontWeight:800,fontSize:15,cursor:'pointer',opacity:evs.filter(e=>e.date&&e.sh!=null).length?1:0.4}}>
        ⬇️ Scarica SmartAgenda.ics
      </button>
    </div>}

    {editEv&&editEvF&&<Modal title={`✏️ ${editEv.title}`} onClose={()=>{setEditEv(null);setEditEvF(null);}}>
      <EventForm f={editEvF} setF={setEditEvF} onSubmit={doEditSave} label="💾 Salva modifiche"/>
      <button onClick={()=>{setEvs(p=>p.filter(x=>x.id!==editEv.id));setEditEv(null);setEditEvF(null);toast_('🗑️ Eliminato');}} style={{width:'100%',marginTop:8,padding:'10px',background:'#fee2e2',color:'#dc2626',border:'1px solid #fca5a5',borderRadius:8,fontWeight:700,fontSize:14,cursor:'pointer'}}>🗑️ Elimina</button>
    </Modal>}

    {editZ&&editZF&&<Modal title={`✏️ ${editZ.name}`} onClose={()=>{setEditZ(null);setEditZF(null);}}>
      <Lbl c="Nome"/><input value={editZF.name} onChange={e=>setEditZF(p=>({...p,name:e.target.value}))} style={IS}/>
      <div style={{display:'flex',gap:8}}>
        <div style={{flex:1}}><TInput label="Dalle" value={editZF.s} onChange={v=>setEditZF(p=>({...p,s:v}))}/></div>
        <div style={{flex:1}}><TInput label="Alle" value={editZF.e} onChange={v=>setEditZF(p=>({...p,e:v}))}/></div>
      </div>
      <button onClick={doEditZSave} style={{width:'100%',padding:'12px',background:'#2563eb',color:'white',border:'none',borderRadius:8,fontWeight:800,fontSize:15,cursor:'pointer'}}>💾 Salva</button>
    </Modal>}
  </div>;
}