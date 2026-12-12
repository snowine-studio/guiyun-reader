import {useEffect, useMemo, useRef, useState, type FormEvent, type CSSProperties} from 'react';
import {BookOpen, Check, List, MessageSquareText, Minus, PenLine, Plus, Trash2, Type, X} from 'lucide-react';
import './ReadingRoom.css';

type Chapter={id:string,title:string,volume:number,num:number,words:number,version:string};
export type Note={id:string,chapterId:string,paragraph:number,quote:string,body:string,created:number,version:string};
export type Progress={chapterId:string,percent:number,paragraph:number,updated:number,version:string};
type Props={
  chapter:Chapter & {body:string}, chapters:Chapter[],
  notes:Note[], progress?:Progress,
  onExit:()=>void, onGo:(id:string)=>void, onProgress:(percent:number,paragraph:number)=>void,
  onNote:(paragraph:number,quote:string,body:string)=>Promise<void>,
  onRemove:(id:string)=>Promise<void>
};
type Excerpt={paragraph:number,quote:string};
type Sheet='settings'|'write'|'notes';
type Preferences={tone:string,size:number,gap:number,sans:boolean};
const prefKey='guiyun:sample:appearance:v1';
const initial:Preferences={tone:'paper',size:19,gap:1.95,sans:false};
const themes=[['paper','素笺'],['day','白昼'],['night','夜读']];
const gaps=[1.68,1.95,2.2];
function loadPrefs() {
  try {
    const old = JSON.parse(localStorage.getItem(prefKey) || 'null');
    if (old) return {
      tone:themes.some(t=>t[0]===old.tone)?String(old.tone):initial.tone,
      size:Number.isInteger(old.size)&&old.size>=16&&old.size<=28?Number(old.size):initial.size,
      gap:gaps.includes(old.gap)?Number(old.gap):initial.gap, sans:old.sans===true
    };
  } catch { /* Browsing still works with storage disabled. */ }
  return initial;
}

export default function ReadingRoom(props:Props) {
  return <Session key={props.chapter.id+'@'+props.chapter.version} {...props}/>;
}
function Session({chapter,chapters,notes,progress,onProgress,onNote,onRemove,onGo,onExit}:Props) {
  const body=useRef<HTMLElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const entry=useRef<HTMLTextAreaElement>(null);
  const [prefs,setPrefs]=useState(initial);
  const [percent,setPercent]=useState(0);
  const [sheet,setSheet]=useState<Sheet>('settings');
  const [chosen,choose]=useState<Excerpt|null>(null);
  const [excerpt,setExcerpt]=useState<Excerpt>({paragraph:0,quote:''});
  const [draft,setDraft]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [status,notify]=useState('');
  const [deleting,setDeleting]=useState<string|null>(null);
  const [refresh,setRefresh]=useState(0);
  const [active,highlight]=useState(0);
  const [resume]=useState(()=>progress?.chapterId===chapter.id?progress:undefined);
  const paragraphs=useMemo(()=>chapter.body.trim().split(/\r?\n(?:[^\S\r\n]*\r?\n)+/),[chapter.body]);
  const current=chapters.findIndex(c=>c.id===chapter.id);
  const prev=current>0?chapters[current-1]:undefined;
  const next=current>=0?chapters[current+1]:undefined;
  const own=notes.filter(n=>n.chapterId===chapter.id);
  const counts=new Map<number,number>();
  for(const n of own) if(n.version===chapter.version)counts.set(n.paragraph,(counts.get(n.paragraph)||0)+1);
  const report=useRef(onProgress);
  const flush=useRef<()=>void>(()=>{});
  useEffect(()=>{report.current=onProgress},[onProgress]);
  useEffect(()=>{
    if(!status&&!active)return;
    const t=window.setTimeout(()=>{notify('');highlight(0)},3100);
    return ()=>clearTimeout(t);
  },[status,active,refresh]);
  useEffect(()=>{
    setPrefs(loadPrefs());
    window.scrollTo(0,0);
    const nodes=body.current!.children;
    let frame=0,timer=0,started=false;
    let last='',pending: [number,number]|undefined;
    function send(){
      clearTimeout(timer);
      const pos=pending;
      if(!pos)return;
      pending=undefined;
      last=pos.join(':');
      report.current(...pos);
    }
    function measure(){
      if(!started||dialog.current?.open||!body.current)return;
      const distance=document.documentElement.scrollHeight-window.innerHeight;
      const at=Math.max(0,window.scrollY);
      const value=distance<=0||distance-at<5?100:Math.min(99,Math.round(at*100/distance));
      let low=0,hi=nodes.length-1;
      while(low<hi){
        const mid=(low+hi)>>1;
        if(nodes[mid].getBoundingClientRect().bottom<85)low=mid+1;
        else hi=mid;
      }
      setPercent(value);
      clearTimeout(timer);
      pending=last===value+':'+(low+1)?undefined:[value,low+1];
      if(pending)timer=window.setTimeout(send,850);
    }
    function schedule(){
      if(started&&!frame)frame=requestAnimationFrame(()=>{frame=0;measure()});
    }
    function saveNow(){measure();send()}
    function visibility(){if(document.hidden)saveNow()}
    function selection(){
      const sel=window.getSelection();
      if(!sel?.rangeCount||sel.isCollapsed||dialog.current?.open){choose(null);return}
      const range=sel.getRangeAt(0);
      const para=range.startContainer.parentElement?.closest('p[data-rr]');
      if(!para||!body.current?.contains(para)||!para.contains(range.endContainer)){choose(null);return}
      const quote=range.toString().trim();
      choose(quote&&quote.length<=100?{paragraph:Number(para.getAttribute('data-rr')),quote}:null);
    }
    frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{
      frame=0;
      if(resume?.version===chapter.version&&resume.percent>=100) {
        window.scrollTo(0,document.documentElement.scrollHeight);
        notify('已读完本章，可回到章首重读');
      } else if(resume?.version===chapter.version&&resume.paragraph>1&&nodes[resume.paragraph-1]){
        nodes[resume.paragraph-1].scrollIntoView({block:'start'});
        notify('已回到上次阅读处');
      } else if(resume&&resume.version!==chapter.version) notify('本章已更新，从章首开始阅读');
      started=true;measure();
    })});
    flush.current=saveNow;
    document.addEventListener('selectionchange',selection);
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('scroll',schedule,{passive:true});
    window.addEventListener('resize',schedule);
    window.addEventListener('pagehide',saveNow);
    window.addEventListener('hashchange',send);
    return ()=>{
      cancelAnimationFrame(frame);clearTimeout(timer);
      flush.current=()=>{};
      document.removeEventListener('selectionchange',selection);
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('scroll',schedule);
      window.removeEventListener('resize',schedule);
      window.removeEventListener('pagehide',saveNow);
      window.removeEventListener('hashchange',send);
    };
  },[chapter.version,resume]);
  function appearance(changes:Partial<Preferences>){
    const settings={...prefs,...changes};
    const anchor=Array.from(body.current?.children??[]).find(n=>n.getBoundingClientRect().bottom>85);
    const old=anchor?.getBoundingClientRect().top;
    setPrefs(settings);
    try{localStorage.setItem(prefKey,JSON.stringify(settings))}catch{}
    if(anchor&&old!==undefined&&window.scrollY>80)
      requestAnimationFrame(()=>window.scrollBy(0,anchor.getBoundingClientRect().top-old));
  }
  function go(id?:string){flush.current();if(id)onGo(id);else onExit()}
  function open(panel:Sheet,target:Excerpt={paragraph:0,quote:''}){
    setSheet(panel);setError('');setDraft('');setExcerpt(target);setDeleting(null);
    choose(null);window.getSelection()?.removeAllRanges();
    dialog.current?.showModal();
    if(dialog.current)dialog.current.scrollTop=0;
    if(panel==='write')requestAnimationFrame(()=>entry.current?.focus({preventScroll:true}));
  }
  function close(){
    if(busy||draft.trim()&&!window.confirm('放弃还没保存的内容吗？'))return;
    dialog.current?.close();setDraft('');setError('');setDeleting(null);
  }
  function jump(paragraph:number){
    dialog.current?.close();
    requestAnimationFrame(()=>{
      body.current?.children[paragraph-1]?.scrollIntoView({block:'start'});
      highlight(paragraph);setRefresh(v=>v+1);
    });
  }
  async function submit(e:FormEvent){
    e.preventDefault();
    if(!draft.trim()||busy)return;
    setBusy(true);setError('');
    try{
      await onNote(excerpt.paragraph,excerpt.quote,draft.trim());
      setDraft('');dialog.current?.close();notify(excerpt.paragraph?'批注已保存在本机':'本章笔记已保存在本机');setRefresh(v=>v+1);
    }catch(err){setError(err instanceof Error?err.message:'暂时无法保存，原文已保留，请重试。')}
    finally{setBusy(false)}
  }
  async function remove(id:string){
    if(busy)return;
    setBusy(true);setError('');
    try{await onRemove(id);setDeleting(null)}
    catch(err){setError(err instanceof Error?err.message:'暂时无法删除，请重试。')}
    finally{setBusy(false)}
  }
  return <div className={'rr-root rr-'+prefs.tone+(prefs.sans?' rr-sans':'')} style={{'--rr-size':prefs.size+'px','--rr-leading':prefs.gap} as CSSProperties}>
    <header className="rr-top">
      <div className="rr-tools">
        <button type="button" onClick={()=>go()} aria-label="返回目录"><List/>目录</button>
        <span className="rr-mini">{chapter.title}</span>
        <span className="rr-percent">{percent}%</span>
        <button type="button" onClick={()=>open('settings')} aria-label="阅读设置"><Type/><span>排版</span></button>
        <button type="button" onClick={()=>open('notes')} aria-label={'我的批注与笔记，共'+own.length+'条'}><MessageSquareText/><span>批注</span>{!!own.length&&<b>{own.length}</b>}</button>
      </div>
      <i style={{width:percent+'%'}}/>
    </header>
    <main className="rr-main">
      <div className="rr-opening">
        <div className="rr-brow"><i/>归 云 · 试 读 样 章<i/></div>
        <h1>{chapter.title}</h1>
        <span>{chapter.words.toLocaleString('zh-CN')} 字</span>
      </div>
      <article ref={body} className="rr-prose">
        {paragraphs.map((p,i)=>{
          const n=i+1, count=counts.get(n);
          return <div key={n} className={'rr-line'+(active===n?' rr-hit':'')}>
            <p data-rr={n}>{p}</p>
            <button type="button" className={'rr-pen'+(count?' rr-used':'')} aria-label={'批注第'+n+'段'} title="写段落批注"
              onClick={()=>open('write',chosen?.paragraph===n?chosen:{paragraph:n,quote:p.trim().slice(0,100).replace(/[\uD800-\uDBFF]$/,'')})}>
              {count?<><MessageSquareText/><small>{count}</small></>:<PenLine/>}
            </button>
          </div>
        })}
      </article>
      <footer className="rr-end">
        <div className="rr-brow"><i/>本章完<i/></div>
        <button className="rr-primary" onClick={()=>open('write')}><PenLine/>写本章笔记</button>
        <button className="rr-plain" onClick={()=>window.scrollTo(0,0)}>回到章首</button>
        <nav className="rr-pager" aria-label="章节切换">
          <button onClick={()=>go(prev?.id)}><small>{prev?'上一章':'目录'}</small>{prev?.title||'返回目录'}</button>
          <button onClick={()=>go(next?.id)}><small>{next?'下一章':'已读至试读末章'}</small>{next?.title||'返回目录'}</button>
        </nav>
      </footer>
    </main>
    {chosen?<button className="rr-float" onPointerDown={e=>e.preventDefault()} onClick={()=>open('write',chosen)}><PenLine/>批注选文</button>:status?<div role="status" className="rr-float rr-toast">{status}</div>:null}
    <dialog className="rr-panel" ref={dialog} aria-labelledby="rr-panel-title"
      onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
      <section>
        <div className="rr-panel-head"><h2 id="rr-panel-title">{sheet==='settings'?'阅读设置':sheet==='notes'?'我的批注与笔记':excerpt.paragraph?'第 '+excerpt.paragraph+' 段批注':'本章笔记'}</h2>
          <button disabled={busy} type="button" aria-label="关闭" onClick={close}><X/></button>
        </div>
        {sheet==='settings'?<div className="rr-options">
          <div><strong>纸色</strong>{themes.map(([tone,name])=><button key={tone} aria-pressed={prefs.tone===tone} onClick={()=>appearance({tone})}><i className={'rr-swatch rr-'+tone}/>{name}</button>)}</div>
          <div><strong>字体</strong>{['宋体','黑体'].map((name,i)=><button key={name} aria-pressed={prefs.sans===!!i} onClick={()=>appearance({sans:!!i})}>{name}</button>)}</div>
          <div><strong>字号</strong><button aria-label="减小字号" disabled={prefs.size<=16} onClick={()=>appearance({size:prefs.size-1})}><Minus/></button><span>{prefs.size}</span><button aria-label="增大字号" disabled={prefs.size>=28} onClick={()=>appearance({size:prefs.size+1})}><Plus/></button></div>
          <div><strong>行距</strong>{gaps.map((gap,i)=><button key={gap} aria-pressed={prefs.gap===gap} onClick={()=>appearance({gap})}>{['紧凑','适中','宽松'][i]}</button>)}</div>
          <div className="rr-actions"><button className="rr-plain" onClick={()=>appearance(initial)}>恢复默认</button><button className="rr-primary" onClick={close}><Check/>完成</button></div>
        </div>:sheet==='write'?<form onSubmit={submit}>
          {excerpt.paragraph?<blockquote>{excerpt.quote}</blockquote>:<p className="rr-hint">{chapter.title}</p>}
          <textarea ref={entry} aria-label={excerpt.paragraph?'段落批注':'章节笔记'} value={draft} onChange={e=>setDraft(e.target.value)} required maxLength={800} disabled={busy} placeholder={excerpt.paragraph?'这段文字让你想到了什么？':'记下读完这一章的感受。'}/>
          <p className="rr-hint">仅保存在当前浏览器。<span>{draft.length} / 800</span></p>
          <div className="rr-actions"><button className="rr-plain" type="button" disabled={busy} onClick={close}>取消</button><button className="rr-primary" disabled={busy||!draft.trim()} type="submit">{busy?'正在保存':'保存到本机'}</button></div>
        </form>:<>
          <p className="rr-hint">选中同一段内的文字，或点段落旁的笔形图标写批注。单次摘录最多 100 字。</p>
          <div className="rr-actions"><span>{own.length} 条笔记</span><button className="rr-primary" onClick={()=>open('write')} disabled={busy}><PenLine/>写本章笔记</button></div>
          {own.map(n=><div key={n.id} className="rr-note">
            <div className="rr-note-meta">
              {n.version!==chapter.version?<span>此前版本</span>:n.paragraph?<button className="rr-plain" disabled={busy} onClick={()=>jump(n.paragraph)}><BookOpen/>第 {n.paragraph} 段</button>:<span>章节笔记</span>}
              <time>{new Date(n.created).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}</time>
              <button aria-label="删除笔记" disabled={busy} onClick={()=>setDeleting(n.id)}><Trash2/></button>
            </div>
            {n.quote&&<blockquote>{n.quote}</blockquote>}<p>{n.body}</p>
            {deleting===n.id&&<div className="rr-actions"><span>删除这条笔记？</span><button disabled={busy} onClick={()=>setDeleting(null)}>取消</button><button className="rr-danger" disabled={busy} onClick={()=>remove(n.id)}>确认删除</button></div>}
          </div>)}
        </>}
        {error&&<p className="rr-danger" role="alert">{error}</p>}
      </section>
    </dialog>
  </div>
}
