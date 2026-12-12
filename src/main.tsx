import {useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {BookOpen,Check,ChevronRight,Copy,NotebookPen} from 'lucide-react'
import ReadingRoom,{type Note,type Progress} from './ReadingRoom'
import samples from './sample.json'
import './style.css'

const book=samples.map(({title,body},i)=>({
  id:'sample-'+(i+1),version:'demo-1',volume:1,num:i+1,title,body,
  words:body.replace(/\s/gu,'').length
}))
const prefix='guiyun:sample:2026:'
const read=(key:string)=>{
  try {return JSON.parse(localStorage.getItem(prefix+key)||'null')} catch {return null}
}
function save(key:string,data:unknown){
  try{localStorage.setItem(prefix+key,JSON.stringify(data));return true}catch{return false}
}
const initial=()=>book.findIndex(c=>location.hash==='#'+c.id)
const validProgress=(p:Progress)=>p&&book.some(c=>p.chapterId===c.id&&c.version===p.version)&&Number.isFinite(p.percent)&&Number.isInteger(p.paragraph)
const validNote=(n:Note)=>n&&typeof n.body==='string'&&typeof n.id==='string'&&typeof n.quote==='string'&&Number.isInteger(n.paragraph)&&Number.isFinite(n.created)&&book.some(c=>n.chapterId===c.id)
function loadRows<T>(key:string,ok:(x:T)=>boolean):T[]{
 const a=read(key)
 return Array.isArray(a)?a.filter(ok):[]
}

function Book(){
 const [pos,setPos]=useState(initial)
 const [progress,setProgress]=useState(()=>loadRows<Progress>('position',validProgress))
 const [notes,setNotes]=useState(()=>loadRows<Note>('notes',validNote))
 const [stored,setStored]=useState(()=>save('available',true))
 const [copy,setCopy]=useState('')
 const [manual,setManual]=useState('')
 const [cover,setCover]=useState<'加载中'|'正常'|'未加载'>('加载中')
 const seen=useRef(new Set<string>())
 const chapter=book[pos]
 const last=progress[0]
 const recent=book.findIndex(c=>c.id===last?.chapterId)
 const target=recent<0?0:(last.percent===100?(recent+1)%book.length:recent)
 const label=recent<0?'开始阅读':last.percent<100?'继续阅读':target===0?'重新阅读':'阅读下一章'
 const go=(id:string)=>{location.hash=id}
 function begin(){
   if(recent===book.length-1&&last.percent===100){
     setProgress(previous=>previous.filter(p=>p.chapterId!==book[0].id))
   }
   go(book[target].id)
 }
 useEffect(()=>{
   history.scrollRestoration='manual'
   function update(){setPos(initial());setCopy('');setManual('');window.scrollTo(0,0)}
   window.addEventListener('hashchange',update)
   return ()=>window.removeEventListener('hashchange',update)
 },[])
 useEffect(()=>{
   if(chapter)seen.current.add(chapter.id)
   document.title=chapter?chapter.title+' · 虚构样章':'归云 · 阅读体验'
 },[chapter])
 function keep(percent:number,paragraph:number){
   const next=[{chapterId:chapter.id,version:chapter.version,paragraph,percent,updated:Date.now()},...progress.filter(p=>p.chapterId!==chapter.id)]
   if(!save('position',next))setStored(false)
   setProgress(next)
 }
 function remember(data:Note[]){
   if(!save('notes',data))throw Error('当前浏览器无法保存笔记，请先复制到本地。')
   setNotes(data)
 }
 async function report(){
   const timing=performance.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming|undefined
   const msg=['《归云》阅读测试','封面'+cover,'本次已打开 '+seen.current.size+' / '+book.length+' 章','本机存储'+(stored?'可用':'不可用')]
   if(timing?.loadEventEnd)msg.push('页面加载约 '+(timing.loadEventEnd/1000).toFixed(1)+' 秒')
   const output=msg.join(' · ')
   try {await navigator.clipboard.writeText(output);setCopy('结果已复制，可粘贴到微信');setTimeout(()=>setCopy(''),4000)}
   catch{setManual(output)}
 }
 if(chapter)return <ReadingRoom
   chapter={chapter} chapters={book} notes={notes}
   progress={progress.find(p=>p.chapterId===chapter.id)}
   onGo={go} onExit={()=>go('contents')} onProgress={keep}
   onNote={async(paragraph,quote,body)=>{
     remember([{id:Date.now().toString(36),chapterId:chapter.id,paragraph,quote,body,created:Date.now(),version:chapter.version},...notes])
   }}
   onRemove={async id=>remember(notes.filter(n=>n.id!==id))}/>
 return <main className="library">
  <div className="binding">
   <div className="jacket">
    <img src="./cover.svg" alt="日落雪山，两名旅人沿河策马前行" onLoad={()=>setCover('正常')} onError={()=>setCover('未加载')}/>
    <div className="ink"><h1>归云</h1><span>试<br/>读</span></div>
   </div>
   <section className="paper">
    <div className="shelf">
     <div className="overline"><i/><BookOpen strokeWidth={1.45} size={21}/><i/></div>
     <h2>试读目录</h2>
     <p className="lead">两章独立故事，仅供测试阅读体验。<br/>本页不含《归云》正式书稿。</p>
     <nav aria-label="样章目录">
      {book.map(c=>{
       const p=progress.find(x=>x.chapterId===c.id)
       return <button type="button" key={c.id} onClick={()=>go(c.id)}>
        <strong>{c.title}</strong>
        <small>{p?.percent===100?<><Check size={15}/>读完</>:p&&p.percent>0?p.percent+'%':c.words+' 字'}</small>
        <ChevronRight size={16}/>
       </button>
      })}
     </nav>
     <button className="begin" onClick={begin}><BookOpen size={18}/>{label}</button>
     <p className="legend"><NotebookPen size={16}/>{stored?'进度和批注仅保存在当前浏览器。':'此浏览器无法保存进度和批注。'}</p>
     <div className="report"><button onClick={report}><Copy size={15}/>{copy||'复制测试结果'}</button>
     {manual&&<textarea aria-label="长按复制测试结果" readOnly onFocus={e=>e.target.select()} value={manual}/>}</div>
    </div>
   </section>
  </div>
 </main>
}
createRoot(document.getElementById('book')!).render(<Book/>)
