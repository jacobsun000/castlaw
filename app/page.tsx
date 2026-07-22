"use client";

import { useRef, useState } from "react";
import { Board, Cell, emptyBoard, evaluate, explainRule, generateExamples, isWin, parseRule, ParsedRule, RuleExample, Stone } from "./game";

type Secret={owner:Stone;rule:ParsedRule;examples:RuleExample[]};
const label=(s:Stone)=>s==="black"?"玄方":"素方";

export default function Game() {
  const [board,setBoard]=useState<Board>(emptyBoard);
  const [turn,setTurn]=useState<Stone>("black");
  const [secrets,setSecrets]=useState<Secret[]>([]);
  const [revealed,setRevealed]=useState<ParsedRule[]>([]);
  const [used,setUsed]=useState<Record<Stone,boolean>>({black:false,white:false});
  const [winner,setWinner]=useState<Stone|"draw"|null>(null);
  const [extra,setExtra]=useState(false);
  const [last,setLast]=useState<[number,number]|null>(null);
  const [history,setHistory]=useState<string[]>(["棋局开始 · 玄方先行"]);
  const [modal,setModal]=useState<"handoff"|"compose"|null>(null);
  const [draft,setDraft]=useState("adjacent same is 1 and adjacent opponent is 1");
  const [error,setError]=useState("");

  function place(r:number,c:number) {
    if (winner||board[r][c]) return;
    const next=board.map(row=>[...row]); next[r][c]=turn; setBoard(next); setLast([r,c]);
    const pos=`${String.fromCharCode(65+c)}${15-r}`;
    if (isWin(next,r,c,turn)) { setWinner(turn); setRevealed(old=>[...old,...secrets.map(s=>s.rule)]); setSecrets([]); setHistory(h=>[`${label(turn)}落子 ${pos}，五连胜出；余下暗律全部公开`,...h]); return; }
    if (!extra) {
      const hit=secrets.filter(s=>evaluate(s.rule,next,r,c,turn));
      if (hit.length) { setSecrets(ss=>ss.filter(s=>!hit.includes(s))); setRevealed(old=>[...old,...hit.map(s=>s.rule)]); setExtra(true); setHistory(h=>[`${label(turn)}落子 ${pos} · 触发${hit.length>1?`${hit.length} 条`:""}暗律，获得额外落子`,...h]); return; }
    }
    if (next.every(row=>row.every(Boolean))) { setWinner("draw"); setRevealed(old=>[...old,...secrets.map(s=>s.rule)]); setSecrets([]); setHistory(h=>["棋盘已满，本局和棋；余下暗律全部公开",...h]); return; }
    setHistory(h=>[`${label(turn)}${extra?"额外":""}落子 ${pos}`,...h]); setExtra(false); setTurn(t=>t==="black"?"white":"black");
  }
  function submitRule() {
    try { const rule=parseRule(draft); const examples=generateExamples(rule); setSecrets(s=>[...s,{owner:turn,rule,examples}]); setUsed(u=>({...u,[turn]:true})); setHistory(h=>[`${label(turn)}制定了一条暗律，并公开三个例局`,...h]); setTurn(t=>t==="black"?"white":"black"); setModal(null); setError(""); }
    catch(e) { setError(e instanceof Error?e.message:"暗律无效"); }
  }
  function restart(){setBoard(emptyBoard());setTurn("black");setSecrets([]);setRevealed([]);setUsed({black:false,white:false});setWinner(null);setExtra(false);setLast(null);setHistory(["棋局开始 · 玄方先行"]);setModal(null);}

  return <main className="screen-game">
    <header><div className="brand"><span className="seal">律</span><div><h1>暗律五子</h1><p>CASTLAW · FIVE IN SHADOW</p></div></div><button className="ghost" onClick={restart}>重新开局</button></header>
    <section className="game-shell fit-shell">
      <aside className="left-panel panel">
        <p className="eyebrow">当前行棋</p><div className={`turn-stone ${turn}`}/><h2>{winner?winner==="draw"?"和棋":`${label(winner)}胜出`:extra?`${label(turn)} · 额外落子`:label(turn)}</h2>
        <p className="turn-note">{winner?"棋局已经落定":extra?"此子不会触发暗律":"落一子，或制定你的暗律"}</p>
        <button className="law-button" disabled={!!winner||extra||used[turn]} onClick={()=>setModal("handoff")}><span>✦</span>{used[turn]?"本局已制定暗律":"制定暗律"}</button>
        <div className="divider"/><p className="eyebrow">暗律状态</p>
        {["black","white"].map(x=>{const s=x as Stone; const active=secrets.find(q=>q.owner===s); return <div className="law-status" key={s}><i className={s}/><span>{label(s)}</span><b>{active?"暗律生效中":used[s]?"暗律已揭晓":"尚未制定"}</b></div>})}
        <div className="rule-hint"><b>触发次序</b><p>五连优先。普通落子触律后，可立即追加一子。</p></div>
      </aside>
      <div className="board-wrap fit-board">
        <div className="board" aria-label="十五乘十五棋盘">{board.map((row,r)=>row.map((cell,c)=><button key={`${r}-${c}`} aria-label={`${String.fromCharCode(65+c)}${15-r}`} onClick={()=>place(r,c)} className={`point ${last?.[0]===r&&last[1]===c?"last":""}`}>{cell&&<span className={`stone ${cell}`}/>}</button>))}</div>
        <div className="coords cols">{"ABCDEFGHIJKLMNO".split("").map(x=><span key={x}>{x}</span>)}</div><div className="coords rows">{Array.from({length:15},(_,i)=><span key={i}>{15-i}</span>)}</div>
      </div>
      <aside className="right-panel panel"><p className="eyebrow">公开例局</p>
        {secrets.length===0?<div className="empty-examples"><span>✦</span><p>暗律生效后<br/>例局将在此显现</p></div>:secrets.map((s,i)=><div className="examples" key={i}><h3>{label(s.owner)}的未明之律</h3>{s.examples.map((ex,j)=><div className="example-row" key={j}><Mini cells={ex.cells}/><div><b>{ex.matches?"符合":"不符合"}</b><small>{ex.matches?"此形触律":"此形不触律"}</small></div></div>)}</div>)}
        {revealed.length>0&&<div className="revealed"><p className="eyebrow">已揭之律</p>{revealed.map((r,i)=><code key={i}>{r.source}</code>)}</div>}
        <div className="history"><p className="eyebrow">棋谱记事</p>{history.slice(0,5).map((h,i)=><p key={i}>{h}</p>)}</div>
      </aside>
    </section>
    <footer><span>横 · 竖 · 斜，五子成势</span><span>暗律对双方一视同仁</span></footer>
    {winner&&<div className="result"><div><p className="eyebrow">终局</p><h2>{winner==="draw"?"纹枰已满，和局。":`${label(winner)}成五，胜。`}</h2><button onClick={restart}>再弈一局</button></div></div>}
    {modal&&<div className="modal"><div className="modal-card">{modal==="handoff"?<><span className="big-seal">密</span><p className="eyebrow">只许一人知晓</p><h2>请将设备交给{label(turn)}</h2><p>下一页会显示暗律内容。另一位玩家请暂时回避。</p><div className="modal-actions"><button className="ghost" onClick={()=>setModal(null)}>取消</button><button onClick={()=>setModal("compose")}>我已准备好</button></div></>:<><p className="eyebrow">{label(turn)} · 制定暗律</p><h2>用英文语句写下触发条件</h2><RuleEditor value={draft} onChange={setDraft}/><div className="grammar-strip"><code>adjacent same is 1</code><code>line at least 3</code><code>sides same opponent</code></div><p className="syntax"><b>and</b> 优先于 <b>or</b>；<b>not</b> 只修饰紧随其后的子条件。<br/>只有需要改变组合顺序时才使用括号。</p>{error&&<p className="error">{error}</p>}<div className="modal-actions"><button className="ghost" onClick={()=>setModal(null)}>取消</button><button onClick={submitRule}>封存暗律并结束回合</button></div></>}</div></div>}
  </main>
}

function Mini({cells}:{cells:Cell[][]}){const n=cells.length;return <div className="mini" style={{gridTemplateColumns:`repeat(${n},1fr)`,backgroundSize:`${100/(n-1)}% ${100/(n-1)}%`,width:Math.min(104,50+n*4),height:Math.min(104,50+n*4)}}>{cells.flatMap((row,r)=>row.map((v,c)=><span key={`${r}${c}`}>{v&&<i className={v}/>}</span>))}</div>}

const COMPLETIONS=[
  ["adjacent ","function","计算周围八格"],["orthogonal ","function","计算上下左右四格"],["diagonal ","function","计算斜向四格"],
  ["line ","function","计算经过新棋的最长同色连线"],["sides ","function","检查一条轴线两侧的紧邻位置"],
  ["symmetry ","function","检查以新棋为中心的 3×3 图案"],["same ","object","与新棋同色"],
  ["opponent ","object","与新棋异色"],["empty ","object","空棋位"],["rotation","value","180° 旋转对称"],
  ["mirror","value","横、竖或斜向镜像对称"],["and ","operator","两个子条件都成立"],
  ["or ","operator","任一子条件成立"],["not ","operator","否定下一个子条件"],
  ["is ","operator","数量恰好等于"],["at least ","operator","数量不少于"],["at most ","operator","数量不多于"],
] as const;

function RuleEditor({value,onChange}:{value:string;onChange:(v:string)=>void}){
  const ref=useRef<HTMLTextAreaElement>(null); const [cursor,setCursor]=useState(value.length); const [selected,setSelected]=useState(0); const [guide,setGuide]=useState(false);
  let diagnostic="继续输入…"; let valid=false; let atoms=0; let meanings:string[]=[];
  try{const parsed=parseRule(value);valid=true;atoms=parsed.atoms;meanings=explainRule(parsed);diagnostic=`语句有效 · ${atoms} 个子条件`;}catch(e){diagnostic=e instanceof Error?e.message:"暗律无效";}
  const before=value.slice(0,cursor),prefix=before.match(/[A-Za-z_]*$/)?.[0]??"";
  let pool:readonly (typeof COMPLETIONS)[number][]=COMPLETIONS;
  if(!prefix){
    if(value.trim()===""||/(?:^|\band\b|\bor\b|\bnot\b|\()\s*$/i.test(before))pool=COMPLETIONS.slice(0,6);
    else if(/\b(?:adjacent|orthogonal|diagonal)\s+$/i.test(before)||/\bsides(?:\s+(?:same|opponent|empty))?\s+$/i.test(before))pool=COMPLETIONS.slice(6,9);
    else if(/\bsymmetry\s+$/i.test(before))pool=COMPLETIONS.slice(9,11);
    else if(/\b(?:same|opponent|empty|line)\s+$/i.test(before))pool=COMPLETIONS.slice(14,17);
    else pool=[];
  }
  const suggestions=pool.filter(([word])=>!prefix||word.toLowerCase().startsWith(prefix.toLowerCase())).slice(0,6);
  const insert=(word:string)=>{const start=cursor-prefix.length;const next=value.slice(0,start)+word+value.slice(cursor);onChange(next);const at=start+word.length;setCursor(at);setSelected(0);requestAnimationFrame(()=>{ref.current?.focus();ref.current?.setSelectionRange(at,at);});};
  const atomPattern=/((?:adjacent|orthogonal|diagonal)\s+(?:same|opponent|empty)\s+(?:is|at\s+least|at\s+most|==|>=|<=)\s+\d+|line\s+(?:is|at\s+least|at\s+most|==|>=|<=)\s+\d+|sides\s+(?:same|opponent|empty)\s+(?:same|opponent|empty)|symmetry\s+(?:rotation|mirror))/gi;
  const parts=value.split(atomPattern),tokenize=(text:string)=>text.split(/(\b(?:adjacent|orthogonal|diagonal|line|sides|symmetry|same|opponent|empty|rotation|mirror|and|or|not|is|at|least|most)\b|==|>=|<=|\d+|[():=,])/gi);
  const kind=(t:string)=>/^(adjacent|orthogonal|diagonal|line|sides|symmetry)$/i.test(t)?"function":/^(same|opponent|empty)$/i.test(t)?"object":/^(rotation|mirror)$/i.test(t)?"value":/^(and|or|not|is|at|least|most|==|>=|<=|=)$/i.test(t)?"operator":/^\d+$/.test(t)?"number":/^[():,]$/.test(t)?"punctuation":"plain";
  return <div className="rule-editor">
    <div className="editor-label"><span>暗律语句</span><span className={valid?"ok":"pending"}>{valid?"● 有效":"● 检查中"}</span><button type="button" className="guide-toggle" onClick={()=>setGuide(x=>!x)}>{guide?"收起图鉴":"语法图鉴"}</button></div>
    <div className="codebox"><pre aria-hidden>{parts.map((part,i)=>{const atomic=new RegExp(`^(?:${atomPattern.source.slice(1,-1)})$`,"i").test(part);return <span className={atomic?"condition-block":""} key={i}>{tokenize(part).map((t,j)=><span className={`tok-${kind(t)}`} key={j}>{t}</span>)}</span>})}{"\n"}</pre><textarea ref={ref} value={value} spellCheck={false} aria-label="暗律语句" onChange={e=>{onChange(e.target.value);setCursor(e.target.selectionStart);setSelected(0);}} onClick={e=>setCursor(e.currentTarget.selectionStart)} onKeyUp={e=>setCursor(e.currentTarget.selectionStart)} onKeyDown={e=>{if(e.key==="ArrowDown"&&suggestions.length){e.preventDefault();setSelected(x=>(x+1)%suggestions.length);}else if(e.key==="ArrowUp"&&suggestions.length){e.preventDefault();setSelected(x=>(x-1+suggestions.length)%suggestions.length);}else if((e.key==="Tab"||e.key==="Enter")&&suggestions.length){e.preventDefault();insert(suggestions[selected][0]);}}}/></div>
    {suggestions.length>0&&<div className="suggestions">{suggestions.map(([word,type,help],i)=><button type="button" className={i===selected?"selected":""} key={word} onMouseDown={e=>{e.preventDefault();insert(word);}}><i className={type}>{type[0].toUpperCase()}</i><span><b>{word}</b><small>{help}</small></span></button>)}</div>}
    <div className={`diagnostic ${valid?"valid":"invalid"}`}><b>{valid?"✓":"!"}</b><span>{diagnostic}</span></div>
    {valid&&<div className="meaning"><b>这条暗律表示</b>{meanings.map((text,i)=><p key={i}><i>{i+1}</i>{text}</p>)}</div>}
    <div className="token-legend"><span className="function">范围</span><span className="object">对象</span><span className="operator">比较</span><span className="number">数量</span></div>
    {guide&&<SyntaxGuide/>}
  </div>;
}

const GUIDE:ReadonlyArray<{title:string;keyword:string;example:string;extra?:string;text:string;kind:"adjacent"|"orthogonal"|"diagonal"|"line"|"sides"|"symmetry"}>=[
  {title:"周围八格",keyword:"adjacent",example:"adjacent same is 2",text:"计算紧邻新棋的全部八个位置。例句表示其中恰好有 2 枚同色棋。",kind:"adjacent"},
  {title:"直向四格",keyword:"orthogonal",example:"orthogonal empty at least 2",text:"只计算上、下、左、右。例句表示其中至少有 2 个空位。",kind:"orthogonal"},
  {title:"斜向四格",keyword:"diagonal",example:"diagonal opponent is 1",text:"只计算四个斜向位置。例句表示其中恰好有 1 枚异色棋。",kind:"diagonal"},
  {title:"同色连线",keyword:"line",example:"line at least 3",text:"计算经过新棋的最长同色横、竖或斜线。例句表示连线至少达到 3 子。",kind:"line"},
  {title:"轴线两侧",keyword:"sides",example:"sides same opponent",text:"若某条轴线两侧的紧邻位置分别为同色和异色，条件成立；顺序不限。",kind:"sides"},
  {title:"局部对称",keyword:"symmetry",example:"symmetry rotation",extra:"symmetry mirror",text:"检查以新棋为中心的 3×3 图案。rotation 是 180° 旋转；mirror 是任一横、竖或斜轴镜像。",kind:"symmetry"},
];

function SyntaxGuide(){return <section className="syntax-guide"><div className="guide-head"><div><b>条件图鉴</b><span>红点是刚落下的棋子，浅色区域是条件检查的范围。</span></div><small>每条暗律最多 3 个子条件</small></div><div className="guide-grid">{GUIDE.map(item=><article key={item.keyword}><GuideBoard kind={item.kind}/><div><h4>{item.title}<code>{item.keyword}</code></h4><p>{item.text}</p><code className="guide-example">{item.example}</code>{item.extra&&<code className="guide-example">{item.extra}</code>}</div></article>)}</div><div className="guide-basics"><div><b>对象</b><code>same</code><span>同色棋</span><code>opponent</code><span>异色棋</span><code>empty</code><span>空位</span></div><div><b>比较</b><code>is 1</code><span>恰好 1 个</span><code>at least 2</code><span>至少 2 个</span><code>at most 3</code><span>至多 3 个</span></div><div><b>组合</b><code>and</code><span>同时成立</span><code>or</code><span>任一成立</span><code>not</code><span>否定下一条件</span></div></div><div className="guide-complete"><b>完整例句</b><code>adjacent same is 1 and line at least 3</code><span>周围八格恰有 1 枚同色棋，并且经过新棋的同色连线至少为 3 子。</span></div></section>}

function GuideBoard({kind}:{kind:typeof GUIDE[number]["kind"]}){
  const center=12, adjacent=[6,7,8,11,13,16,17,18], orthogonal=[7,11,13,17], diagonal=[6,8,16,18];
  const active=kind==="adjacent"?adjacent:kind==="orthogonal"?orthogonal:kind==="diagonal"?diagonal:kind==="line"?[10,11,12,13]:kind==="sides"?[11,12,13]:[6,8,12,16,18];
  const stones:Record<number,string>=kind==="adjacent"?{7:"same",11:"same"}:kind==="diagonal"?{8:"opponent"}:kind==="line"?{10:"same",11:"same",13:"same"}:kind==="sides"?{11:"same",13:"opponent"}:kind==="symmetry"?{6:"same",18:"same",8:"opponent",16:"opponent"}:{};
  return <div className="guide-board">{Array.from({length:25},(_,i)=><i key={i} className={`${active.includes(i)?"active":""} ${i===center?"new":stones[i]??""}`}/>)}</div>;
}
