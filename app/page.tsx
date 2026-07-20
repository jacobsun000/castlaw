"use client";

import { useEffect, useMemo, useState } from "react";

type Player = "white" | "black";
type Kind = Player | "seal";
type Pos = { r: number; c: number };
type Piece = Pos & { id: string; kind: Kind; frozenUntil?: number };
type MoveKind = "move" | "push";
type Effect = "续行" | "侧行" | "震推" | "易位" | "凝滞";
type Atom = "邻友" | "邻敌" | "邻印" | "稠密" | "夹持" | "临边" | "中轴" | "前空" | "侧闭" | "趋印" | "远印" | "复子" | "同向" | "转向" | "推印" | "推敌";
type LawExample = { action: string; triggered: boolean };
type Law = { id: number; owner: Player; action: MoveKind | "both"; atoms: Atom[]; negated?: number; effect: Effect; status: "pending" | "active"; remaining: number; triggers: number; createdTurn: number; examples: LawExample[] };
type History = { pieceId: string; dr: number; dc: number } | null;
type ActionContext = { player: Player; turn: number; kind: MoveKind; pieceId: string; before: Pos; after: Pos; dr: number; dc: number; targetKind?: Kind; scored?: boolean; beforeSnapshot: Piece[]; snapshot: Piece[] };
type Resolution = { pieces: Piece[]; laws: Law[]; queue: number[]; ctx: ActionContext; actionText: string };
type EffectOption = { label: string; pieces: Piece[] };

const allAtoms: Atom[] = ["邻友", "邻敌", "邻印", "稠密", "夹持", "临边", "中轴", "前空", "侧闭", "趋印", "远印", "复子", "同向", "转向", "推印", "推敌"];
const runes = ["◇", "○", "△", "□", "⌁", "⊙", "⋈", "✦", "∴", "≈", "⊕", "⌂"];
const effects: Effect[] = ["续行", "侧行", "震推", "易位", "凝滞"];
const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
const inside = (r:number,c:number) => r>=1 && r<=7 && c>=0 && c<7;
const key = (r:number,c:number) => `${r}-${c}`;
const other = (p:Player):Player => p === "white" ? "black" : "white";
const label = (p:Player) => p === "white" ? "白方" : "黑方";
const shuffledVocabulary = () => [...allAtoms].sort(()=>Math.random()-.5).slice(0,8);
const randomPlayer = ():Player => Math.random()<.5?"white":"black";
const atomDefinitions:Record<Atom,string>={
  邻友:"行动棋子与至少 1 枚己方棋子正交相邻。",邻敌:"行动棋子与至少 1 枚敌方棋子正交相邻。",邻印:"行动棋子与至少 1 枚印玺正交相邻。",稠密:"行动棋子四周至少有 2 个被棋子或印玺占据的格子。",夹持:"行动棋子的水平两侧或垂直两侧均被占据。",临边:"行动棋子位于棋盘最外圈。",中轴:"行动棋子位于第 4 行或 D 列。",前空:"沿本次移动方向的下一格在棋盘内且为空。",侧闭:"相对移动方向，左右两格都在棋盘内且被占据。",趋印:"行动后到最近印玺的曼哈顿距离小于行动前。",远印:"行动后到最近印玺的曼哈顿距离大于行动前。",复子:"本次与该玩家上一次基础移动使用同一枚行动棋子。",同向:"本次与该玩家上一次基础移动方向相同。",转向:"本次与该玩家上一次基础移动方向垂直。",推印:"本次承推的目标是印玺。",推敌:"本次承推的目标是敌方棋子。",
};
const atomExamples: Record<Atom,{yes:string[];no:string[]}> = {
  邻友:{yes:["白棋 C3→C4；C4 与白棋 D4 相邻","黑棋 F6→F5；F5 与黑棋 F4 相邻"],no:["白棋 A2→A3；周围没有白棋","黑棋 G6→G5；周围没有黑棋"]},
  邻敌:{yes:["白棋 C3→C4；C4 与黑棋 D4 相邻","黑棋 E5→E4；E4 与白棋 D4 相邻"],no:["白棋 A2→A3；周围没有黑棋","黑棋 G6→G5；周围没有白棋"]},
  邻印:{yes:["白棋 C3→C4；C4 紧邻印玺 D4","黑棋 E5→E4；E4 紧邻印玺 D4"],no:["白棋 A2→A3；周围没有印玺","黑棋 G6→G5；周围没有印玺"]},
  稠密:{yes:["白棋 C3→C4；C4 周围有两个对象","黑棋 E5→E4；E4 周围有三个对象"],no:["白棋 A2→A3；A3 周围只有一个对象","黑棋 G6→G5；G5 周围为空"]},
  夹持:{yes:["白棋 C3→C4；C4 左右两格均被占据","黑棋 D6→D5；D5 上下两格均被占据"],no:["白棋 A2→A3；A3 两侧并未同时占据","黑棋 G6→G5；G5 仅一侧被占据"]},
  临边:{yes:["白棋 A2→A3；行动棋子位于 A 列","黑棋 F6→G6；行动棋子位于 G 列"],no:["白棋 C2→C3；C3 不在外圈","黑棋 E6→E5；E5 不在外圈"]},
  中轴:{yes:["白棋 C3→C4；行动棋子位于第 4 行","黑棋 E5→D5；行动棋子位于 D 列"],no:["白棋 B2→B3；不在第 4 行或 D 列","黑棋 F6→F5；不在第 4 行或 D 列"]},
  前空:{yes:["白棋 C3→C4；前方 C5 为空","黑棋 E5→D5；前方 C5 为空"],no:["白棋 C3→C4；前方 C5 被占据","黑棋 A6→A7；前方越出棋盘"]},
  侧闭:{yes:["白棋 C3→C4；移动方向两侧 B4、D4 均被占据","黑棋 E5→D5；两侧 D4、D6 均被占据"],no:["白棋 C3→C4；仅 B4 被占据","黑棋 A6→A5；一侧在棋盘外"]},
  趋印:{yes:["白棋 C2→C3；距最近印玺由 3 变 2","黑棋 F6→F5；距最近印玺由 3 变 2"],no:["白棋 C3→C2；距最近印玺变远","黑棋 D6→E6；距离没有变近"]},
  远印:{yes:["白棋 C3→C2；距最近印玺由 2 变 3","黑棋 F5→F6；距最近印玺由 2 变 3"],no:["白棋 C2→C3；距最近印玺变近","黑棋 D6→E6；距离没有变远"]},
  复子:{yes:["白方连续两次用棋子乙完成基础移动","黑方上次与本次均使用棋子甲"],no:["白方改用另一枚棋子行动","白方尚无上一次基础移动"]},
  同向:{yes:["白方上次向上，本次仍向上","黑方上次向左，本次仍向左"],no:["白方上次向上，本次向右","黑方尚无上一次基础移动"]},
  转向:{yes:["白方上次向上，本次向左","黑方上次向右，本次向下"],no:["白方上次向上，本次向下","黑方上次向左，本次仍向左"]},
  推印:{yes:["白方承推相邻印玺","黑方承推相邻印玺"],no:["白方承推黑棋","黑方进行步移"]},
  推敌:{yes:["白方承推黑棋","黑方承推白棋"],no:["白方承推印玺","黑方承推己方棋子"]},
};

function makeLawExamples(formula:{action:MoveKind|"both";atoms:Atom[];negated?:number}):LawExample[]{
  const actionName=formula.action==="both"?"步移或承推":formula.action==="move"?"步移":"承推";
  const describe=(triggered:boolean,variant:number)=>{
    const clauses=formula.atoms.map((atom,index)=>{
      const formulaNeedsTrue=formula.negated!==index;
      const underlying=triggered||index>0?formulaNeedsTrue:!formulaNeedsTrue;
      const source=underlying?atomExamples[atom].yes:atomExamples[atom].no;
      return source[variant].split("；").at(-1)!;
    });
    return `${actionName}示例 ${variant+1} · ${clauses.join("；")}`;
  };
  return [{action:describe(true,0),triggered:true},{action:describe(true,1),triggered:true},{action:describe(false,0),triggered:false},{action:describe(false,1),triggered:false}];
}

function validFormula(formula:{action:MoveKind|"both";atoms:Atom[];negated?:number}){
  const positive=formula.atoms.filter((_,i)=>formula.negated!==i);
  if(formula.action==="move"&&positive.some(a=>a==="推印"||a==="推敌"))return false;
  if(formula.action==="push"&&positive.includes("前空"))return false;
  if(positive.includes("前空")&&positive.some(a=>a==="推印"||a==="推敌"))return false;
  return ![["趋印","远印"],["同向","转向"],["推印","推敌"]].some(pair=>pair.every(a=>positive.includes(a as Atom)));
}

function initialPieces(): Piece[] {
  const out: Piece[] = [];
  [1,2,3,4,5].forEach((c,i)=>out.push({id:`w${i}`,kind:"white",r:1,c}));
  out.push({id:"w5",kind:"white",r:2,c:3});
  [1,2,3,4,5].forEach((c,i)=>out.push({id:`b${i}`,kind:"black",r:7,c}));
  out.push({id:"b5",kind:"black",r:6,c:3});
  [1,2,3,4,5].forEach((c,i)=>out.push({id:`s${i}`,kind:"seal",r:4,c}));
  return out;
}

export default function Home() {
  const [vocabulary,setVocabulary] = useState<Atom[]>(allAtoms.slice(0,8));
  const [pieces,setPieces] = useState(initialPieces);
  const [turn,setTurn] = useState(1);
  const [player,setPlayer] = useState<Player>("white");
  const [selected,setSelected] = useState<string|null>(null);
  const [scores,setScores] = useState({white:0,black:0});
  const [ink,setInk] = useState({white:3,black:3});
  const [insight,setInsight] = useState({white:2,black:2});
  const [laws,setLaws] = useState<Law[]>([]);
  const [lawArchive,setLawArchive] = useState<Law[]>([]);
  const [history,setHistory] = useState<Record<Player,History>>({white:null,black:null});
  const [log,setLog] = useState<string[]>(["对局开始 · 白方先行"]);
  const [castOpen,setCastOpen] = useState(false);
  const [testOpen,setTestOpen] = useState(false);
  const [rulesOpen,setRulesOpen] = useState(false);
  const [exampleAtom,setExampleAtom] = useState<Atom|null>(null);
  const [winner,setWinner] = useState<Player|"draw"|null>(null);
  const [resolution,setResolution] = useState<Resolution|null>(null);
  const [testingLaw,setTestingLaw] = useState<number|null>(null);
  const [testResult,setTestResult] = useState<{lawId:number;triggered:boolean;action:string}|null>(null);
  const [cast,setCast] = useState<{action:MoveKind|"both";a:Atom;b:Atom|"";negated:number|undefined;effect:Effect}>({action:"both",a:"邻印",b:"",negated:undefined,effect:"续行"});
  const [replaceLawId,setReplaceLawId] = useState<number|null>(null);
  const occupied = useMemo(()=>new Map(pieces.map(p=>[key(p.r,p.c),p])),[pieces]);
  const selectedPiece = pieces.find(p=>p.id===selected);
  const castFormulaValid=validFormula({action:cast.action,atoms:[cast.a,...(cast.b?[cast.b]:[])],negated:cast.negated});
  const resolvingLaw = resolution?.laws.find(l=>l.id===resolution.queue[0]);
  const resolutionOptions = useMemo(()=>resolution&&resolvingLaw?getEffectOptions(resolution.pieces,resolvingLaw.effect,resolution.ctx):[],[resolution,resolvingLaw]);

  useEffect(()=>{
    const id=window.setTimeout(()=>{
      const next=shuffledVocabulary();
      const starter=randomPlayer();
      setVocabulary(next);
      setCast(v=>({...v,a:next[0],b:"",negated:undefined}));
      setPlayer(starter);
      setLog([`对局开始 · ${label(starter)}先行`]);
    },0);
    return ()=>window.clearTimeout(id);
  },[]);

  function addLog(message:string){ setLog(v=>[message,...v].slice(0,18)); }
  function isFrozen(p:Piece){ return p.kind!=="seal" && (p.frozenUntil ?? -1) >= turn; }

  function finishTurn(nextPieces:Piece[], actionText:string, ctx?:ActionContext, suppliedLaws?:Law[]){
    const nextLaws = (suppliedLaws ?? laws).map(l=> ({...l}));
    if(ctx){
      const active = nextLaws.filter(l=>l.status==="active" && matches(l,ctx,history[ctx.player]));
      setHistory(h=>({...h,[ctx.player]:{pieceId:ctx.pieceId,dr:ctx.dr,dc:ctx.dc}}));
      if(active.length){
        setResolution({pieces:nextPieces,laws:nextLaws,queue:active.sort((a,b)=>a.id-b.id).map(l=>l.id),ctx,actionText});
        return;
      }
    }
    finalizeTurn(nextPieces,nextLaws,actionText,ctx);
  }

  function finalizeTurn(working:Piece[],nextLaws:Law[],actionText:string,ctx?:ActionContext){
    let finalScores=scores;
    if(ctx?.scored){
      const nextScore=scores[ctx.player]+1;
      finalScores={...scores,[ctx.player]:nextScore};
      setScores(v=>({...v,[ctx.player]:nextScore}));
      setInk(v=>({...v,[ctx.player]:Math.min(3,v[ctx.player]+1)}));
      addLog(`${label(ctx.player)} 将印玺推出目标边 · 得 1 分`);
      if(nextScore>=3){setPieces(working);setLaws(nextLaws);setSelected(null);addLog(actionText);setWinner(ctx.player);return}
    }
    nextLaws = nextLaws.map(l=>l.status==="active"?{...l,remaining:l.remaining-1}:l).filter(l=>l.status!=="active"||l.remaining>0);
    const nextPlayer=other(player);
    const nextTurn=turn+1;
    nextLaws = nextLaws.map(l=>l.status==="pending"&&l.owner===nextPlayer?{...l,status:"active"}:l);
    setPieces(working.map(p=>p.frozenUntil!==undefined && p.kind===player && p.frozenUntil<=turn?{...p,frozenUntil:undefined}:p));
    setLaws(nextLaws); setSelected(null); addLog(actionText); setPlayer(nextPlayer); setTurn(nextTurn);
    if(nextTurn>80) resolveLimit(working,finalScores);
  }

  function resolveLaw(option?:EffectOption){
    if(!resolution) return;
    const law=resolution.laws.find(l=>l.id===resolution.queue[0]);
    if(!law) return;
    const working=option?.pieces ?? resolution.pieces;
    const nextLaws=resolution.laws.map(l=>l.id===law.id?{...l,triggers:l.triggers+1}:l);
    addLog(`法律 ${law.id} 触发 · ${law.effect}${option?` · ${option.label}`:" · 效果落空"}`);
    const remaining=resolution.queue.slice(1);
    const retained=nextLaws.filter(l=>l.triggers<3);
    if(remaining.length){setResolution({...resolution,pieces:working,laws:retained,queue:remaining});return}
    setResolution(null);
    finalizeTurn(working,retained,resolution.actionText,resolution.ctx);
  }

  function resolveLimit(ps:Piece[],finalScores=scores){
    if(finalScores.white!==finalScores.black) return setWinner(finalScores.white>finalScores.black?"white":"black");
    const seals=ps.filter(p=>p.kind==="seal");
    const w=seals.reduce((n,p)=>n+7-p.r,0), b=seals.reduce((n,p)=>n+p.r-1,0);
    setWinner(w===b?"draw":w>b?"white":"black");
  }

  function finishTest(ctx:ActionContext,action:string){
    const law=laws.find(l=>l.id===testingLaw);
    if(!law) return;
    const triggered=matches(law,ctx,history[player]);
    setInsight(v=>({...v,[player]:v[player]-1}));
    setTestingLaw(null);setSelected(null);setTestResult({lawId:law.id,triggered,action});
    addLog(`${label(player)} 消耗洞见 · 测试法律 ${law.id}`);
  }

  function clickTestCell(r:number,c:number){
    const target=occupied.get(key(r,c));
    if(!selectedPiece){if(target?.kind===player&&!isFrozen(target))setSelected(target.id);return}
    if(target?.id===selectedPiece.id){setSelected(null);return}
    if(target?.kind===player&&!isFrozen(target)){
      const tr=target.r-selectedPiece.r,tc=target.c-selectedPiece.c;
      const support=occupied.get(key(selectedPiece.r-tr,selectedPiece.c-tc));
      if(Math.abs(tr)+Math.abs(tc)!==1||!support||support.kind!==player||isFrozen(support)){setSelected(target.id);return}
    }
    const dr=r-selectedPiece.r,dc=c-selectedPiece.c;
    if(Math.abs(dr)+Math.abs(dc)!==1)return;
    if(!target){
      const snapshot=pieces.map(p=>p.id===selectedPiece.id?{...p,r,c}:p);
      finishTest({player,turn,kind:"move",pieceId:selectedPiece.id,before:{r:selectedPiece.r,c:selectedPiece.c},after:{r,c},dr,dc,beforeSnapshot:pieces,snapshot},`步移 ${coord(selectedPiece)} → ${coord({r,c})}`);return;
    }
    const support=occupied.get(key(selectedPiece.r-dr,selectedPiece.c-dc));
    if(!support||support.kind!==player||isFrozen(support)||isFrozen(target))return;
    const nr=r+dr,nc=c+dc;
    if(!inside(nr,nc)&&!(target.kind==="seal"&&((player==="white"&&nr===0)||(player==="black"&&nr===8))))return;
    if(inside(nr,nc)&&occupied.has(key(nr,nc)))return;
    const snapshot=pieces.filter(p=>inside(nr,nc)||p.id!==target.id).map(p=>p.id===target.id?{...p,r:nr,c:nc}:p).map(p=>p.id===selectedPiece.id?{...p,r,c}:p);
    finishTest({player,turn,kind:"push",pieceId:selectedPiece.id,before:{r:selectedPiece.r,c:selectedPiece.c},after:{r,c},dr,dc,targetKind:target.kind,beforeSnapshot:pieces,snapshot},`承推 ${coord(target)} → ${inside(nr,nc)?coord({r:nr,c:nc}):"目标边外"}`);
  }

  function clickCell(r:number,c:number){
    if(winner||castOpen||testOpen||resolution) return;
    if(testingLaw!==null){clickTestCell(r,c);return}
    const target=occupied.get(key(r,c));
    if(!selectedPiece){
      if(target?.kind===player&&!isFrozen(target)) setSelected(target.id);
      return;
    }
    if(target?.id===selectedPiece.id){ setSelected(null); return; }
    if(target?.kind===player&&!isFrozen(target)){
      const tr=target.r-selectedPiece.r,tc=target.c-selectedPiece.c;
      const support=occupied.get(key(selectedPiece.r-tr,selectedPiece.c-tc));
      if(Math.abs(tr)+Math.abs(tc)!==1||!support||support.kind!==player||isFrozen(support)){setSelected(target.id);return}
    }
    const dr=r-selectedPiece.r, dc=c-selectedPiece.c;
    if(Math.abs(dr)+Math.abs(dc)!==1) return;
    if(!target){
      const moved=pieces.map(p=>p.id===selectedPiece.id?{...p,r,c}:p);
      const ctx:ActionContext={player,turn,kind:"move",pieceId:selectedPiece.id,before:{r:selectedPiece.r,c:selectedPiece.c},after:{r,c},dr,dc,beforeSnapshot:pieces,snapshot:moved};
      finishTurn(moved,`${label(player)} · 步移 ${coord(selectedPiece)} → ${coord({r,c})}`,ctx); return;
    }
    const support=occupied.get(key(selectedPiece.r-dr,selectedPiece.c-dc));
    if(!support||support.kind!==player||isFrozen(support)||isFrozen(target)) return;
    const nr=r+dr,nc=c+dc;
    let moved:Piece[]; let scored=false;
    if(!inside(nr,nc)){
      const goal=(player==="white"&&nr===0)||(player==="black"&&nr===8);
      if(target.kind!=="seal"||!goal) return;
      moved=pieces.filter(p=>p.id!==target.id).map(p=>p.id===selectedPiece.id?{...p,r,c}:p);
      scored=true;
    } else {
      if(occupied.has(key(nr,nc))) return;
      moved=pieces.map(p=>p.id===target.id?{...p,r:nr,c:nc}:p).map(p=>p.id===selectedPiece.id?{...p,r,c}:p);
    }
    const ctx:ActionContext={player,turn,kind:"push",pieceId:selectedPiece.id,before:{r:selectedPiece.r,c:selectedPiece.c},after:{r,c},dr,dc,targetKind:target.kind,scored,beforeSnapshot:pieces,snapshot:moved};
    finishTurn(moved,`${label(player)} · 承推 ${coord(target)} 至 ${inside(nr,nc)?coord({r:nr,c:nc}):"出界"}`,ctx);
  }

  function enactCast(){
    if(ink[player]<1||!castFormulaValid) return;
    const owned=laws.filter(l=>l.owner===player);
    let base=laws;
    if(owned.length>=2){ const retired=owned.find(l=>l.id===(replaceLawId??owned[0].id))!; base=laws.filter(l=>l.id!==retired.id); addLog(`${label(player)} 废止法律 ${retired.id}`); }
    const draft={action:cast.action,atoms:[cast.a,...(cast.b?[cast.b]:[])],negated:cast.negated};
    const law:Law={id:Math.max(0,...lawArchive.map(l=>l.id))+1,owner:player,...draft,effect:cast.effect,status:"pending",remaining:6,triggers:0,createdTurn:turn,examples:makeLawExamples(draft)};
    setLawArchive(v=>[...v,law]);setReplaceLawId(null);
    const castLaws=[...base,law]; setInk(v=>({...v,[player]:v[player]-1})); setCastOpen(false);
    finishTurn(pieces,`${label(player)} 铸造法律 ${law.id} · ${law.effect}`,undefined,castLaws);
  }

  function testLaw(id:number){
    setTestingLaw(id); setTestOpen(false); setSelected(null);
  }

  function reset(){ const next=shuffledVocabulary(),starter=randomPlayer();setVocabulary(next);setCast(v=>({...v,a:next[0],b:"",negated:undefined}));setPieces(initialPieces());setTurn(1);setPlayer(starter);setSelected(null);setScores({white:0,black:0});setInk({white:3,black:3});setInsight({white:2,black:2});setLaws([]);setLawArchive([]);setHistory({white:null,black:null});setLog([`新对局开始 · ${label(starter)}先行`]);setWinner(null);setResolution(null);setTestingLaw(null);setTestResult(null);setReplaceLawId(null); }

  return <main className="game-shell">
    <header className="topbar">
      <div className="brand"><span className="brand-mark">铸</span><div><h1>铸律棋</h1><p>CASTLAW · 规则创造棋</p></div></div>
      <div className="turn-pill"><span className={`turn-dot ${player}`}/><div><small>第 {turn} / 80 回合</small><strong>{label(player)}行动</strong></div></div>
      <div className="header-actions"><button onClick={()=>setRulesOpen(true)}>玩法规则</button><button onClick={reset}>重新开始</button></div>
    </header>

    <section className="scorebar">
      <PlayerCard side="white" active={player==="white"} score={scores.white} ink={ink.white} insight={insight.white}/>
      <div className="score-center"><span>{scores.white}</span><i>率先推出<br/><b>3</b> 枚印玺</i><span>{scores.black}</span></div>
      <PlayerCard side="black" active={player==="black"} score={scores.black} ink={ink.black} insight={insight.black}/>
    </section>

    <div className="workspace">
      <aside className="panel laws-panel"><div className="panel-title"><span>现行法律</span><em>{laws.length} / 4</em></div>
        <div className="law-list">{laws.length===0?<div className="empty"><div>律</div><p>尚无法律</p><small>铸造第一条法律，<br/>改变棋盘的运行方式。</small></div>:laws.map(l=><LawCard key={l.id} law={l} viewer={player} vocabulary={vocabulary}/>)}</div>
        <div className="rune-key"><span>本局律素 · 点击查看示例</span><div>{vocabulary.map((a,i)=><button onClick={()=>setExampleAtom(a)} title={`${runes[i]} · 查看行动示例`} key={a}>{runes[i]}</button>)}</div></div>
      </aside>

      <section className="board-area">
        <div className="opponent-edge">黑方目标边 · 第 7 行</div>
        <div className="board-wrap"><div className="row-labels">{[7,6,5,4,3,2,1].map(n=><span key={n}>{n}</span>)}</div>
          <div className="board">{[7,6,5,4,3,2,1].flatMap(r=>[0,1,2,3,4,5,6].map(c=>{
            const p=occupied.get(key(r,c)); const legal=selectedPiece&&Math.abs(r-selectedPiece.r)+Math.abs(c-selectedPiece.c)===1;
            return <button aria-label={`${String.fromCharCode(65+c)}${r}`} onClick={()=>clickCell(r,c)} className={`cell ${(r+c)%2?"dark":"light"} ${legal?"legal":""} ${p?.id===selected?"selected":""}`} key={key(r,c)}>{p&&<PieceView piece={p} frozen={isFrozen(p)}/>}</button>
          }))}</div></div>
        <div className="col-labels">{"ABCDEFG".split("").map(x=><span key={x}>{x}</span>)}</div>
        <div className="player-edge">白方目标边 · 第 1 行</div>
        <div className={`hint ${testingLaw!==null?"testing":""}`}>{testingLaw!==null?<>{selectedPiece?<>试律假设：已选择 <b>{coord(selectedPiece)}</b> · 点击合法目标</>:<>试律模式 · 选择一枚己方棋子构造假设行动</>} <button onClick={()=>{setTestingLaw(null);setSelected(null)}}>取消</button></>:selectedPiece?<>已选择 <b>{coord(selectedPiece)}</b> · 点击相邻空格步移，或点击可承推目标</>:<>选择一枚己方棋子开始行动</>}</div>
      </section>

      <aside className="right-column"><section className="panel actions"><div className="panel-title">本回合行动</div>
        <button className="action primary" onClick={()=>setCastOpen(true)} disabled={ink[player]===0||testingLaw!==null||resolution!==null}><span className="action-icon">律</span><span><b>铸造法律</b><small>消耗 1 墨 · 放弃移动</small></span><kbd>{ink[player]}</kbd></button>
        <button className="action" onClick={()=>setTestOpen(true)} disabled={insight[player]===0||laws.length===0||testingLaw!==null||resolution!==null}><span className="action-icon">?</span><span><b>试律</b><small>消耗 1 洞见 · 私下求证</small></span><kbd>{insight[player]}</kbd></button>
        <button className="pass" disabled={testingLaw!==null||resolution!==null} onClick={()=>finishTurn(pieces,`${label(player)} · 停着`)}>停着并结束回合 <span>→</span></button>
      </section>
      <section className="panel activity"><div className="panel-title">对局记录</div><div className="log">{log.map((x,i)=><div key={i}><i/>{x}</div>)}</div></section></aside>
    </div>

    {castOpen&&<Modal title="铸造一条法律" close={()=>setCastOpen(false)}><div className="form-grid"><label>适用行动<select value={cast.action} onChange={e=>setCast({...cast,action:e.target.value as typeof cast.action})}><option value="both">步移与承推</option><option value="move">仅步移</option><option value="push">仅承推</option></select></label><label>公开效果<select value={cast.effect} onChange={e=>setCast({...cast,effect:e.target.value as Effect})}>{effects.map(x=><option key={x}>{x}</option>)}</select></label><label>第一律素<select value={cast.a} onChange={e=>setCast({...cast,a:e.target.value as Atom,negated:undefined})}>{vocabulary.map((x,i)=><option value={x} key={x}>{runes[i]} · 含义隐藏</option>)}</select></label><label>第二律素（可选）<select value={cast.b} onChange={e=>setCast({...cast,b:e.target.value as Atom|"",negated:undefined})}><option value="">不使用</option>{vocabulary.filter(x=>x!==cast.a).map(x=><option value={x} key={x}>{runes[vocabulary.indexOf(x)]} · 含义隐藏</option>)}</select></label><label>否定（最多一个）<select value={cast.negated===undefined?"":String(cast.negated)} onChange={e=>setCast({...cast,negated:e.target.value===""?undefined:Number(e.target.value)})}><option value="">不使用“非”</option><option value="0">非 {runes[vocabulary.indexOf(cast.a)]}</option>{cast.b&&<option value="1">非 {runes[vocabulary.indexOf(cast.b)]}</option>}</select></label></div>{laws.filter(l=>l.owner===player).length>=2&&<label className="repeal-choice">法律上限已满 · 选择要废止的法律<select value={replaceLawId??laws.find(l=>l.owner===player)!.id} onChange={e=>setReplaceLawId(Number(e.target.value))}>{laws.filter(l=>l.owner===player).map(l=><option value={l.id} key={l.id}>法律 {l.id} · {l.effect}</option>)}</select></label>}<div className={`formula ${castFormulaValid?"":"invalid"}`}>{cast.action==="both"?"步移 / 承推":cast.action==="move"?"步移":"承推"} 且 {cast.negated===0&&"非"}{runes[vocabulary.indexOf(cast.a)]} {cast.b&&` 且 ${cast.negated===1?"非":""}${runes[vocabulary.indexOf(cast.b)]}`} <b>→ {cast.effect}</b>{!castFormulaValid&&<small>此公式不存在合法实例，请调整行动或律素。</small>}</div><button className="confirm" disabled={!castFormulaValid} onClick={enactCast}>消耗 1 墨并铸造</button></Modal>}
    {testOpen&&<Modal title="选择要测试的法律" close={()=>setTestOpen(false)}><p className="modal-copy">对手只会看到你测试了哪条法律。假设行动与结果仅对你可见。</p><div className="test-list">{laws.map(l=><button onClick={()=>testLaw(l.id)} key={l.id}><b>法律 {l.id}</b><span>{l.effect}</span><em>{l.status==="active"?"生效中":"待生效"}</em></button>)}</div></Modal>}
    {rulesOpen&&<Modal title="玩法速览" close={()=>setRulesOpen(false)}><div className="rules"><p><b>目标</b> — 用承推把 3 枚印玺推出自己的目标边。</p><p><b>步移</b> — 己方棋子正交移动一格。</p><p><b>承推</b> — 支撑棋子、行动棋子与目标连成直线，推动一个目标。</p><p><b>铸律</b> — 消耗墨点创建隐藏条件、公开效果的临时法律。法律对双方同等生效。</p><p><b>试律</b> — 消耗洞见，私下检验一条法律是否会被某个合法行动触发。</p></div></Modal>}
    {exampleAtom&&<Modal title={`律素 ${runes[vocabulary.indexOf(exampleAtom)]} · 行动示例`} close={()=>setExampleAtom(null)}><p className="modal-copy">定义保持隐藏。请从以下共同特征推断这个符号的含义。</p><div className="example-grid"><section><h3>满足</h3>{atomExamples[exampleAtom].yes.map(x=><p key={x}><b>✓</b>{x}</p>)}</section><section><h3>不满足</h3>{atomExamples[exampleAtom].no.map(x=><p key={x}><b>×</b>{x}</p>)}</section></div></Modal>}
    {resolution&&resolvingLaw&&<div className="modal-backdrop"><div className="modal resolution-modal"><header><h2>法律 {resolvingLaw.id} 触发 · {resolvingLaw.effect}</h2></header><p className="modal-copy">效果强制执行。请选择一个合法的方向或目标；法律将按铸造顺序继续结算。</p><div className="effect-options">{resolutionOptions.length?resolutionOptions.map((option,i)=><button onClick={()=>resolveLaw(option)} key={`${option.label}-${i}`}>{option.label}<span>→</span></button>):<button onClick={()=>resolveLaw()}>没有合法选择 · 效果落空<span>→</span></button>}</div></div></div>}
    {testResult&&<div className="modal-backdrop"><div className="modal private-result"><header><h2>私密试律结果</h2></header><div className="privacy-mark">仅当前玩家查看</div><p>假设行动：{testResult.action}</p><strong className={testResult.triggered?"yes":"no"}>法律 {testResult.lawId} · {testResult.triggered?"触发":"不触发"}</strong><button className="confirm" onClick={()=>setTestResult(null)}>记住结果并继续回合</button></div></div>}
    {winner&&<div className="winner"><div><span>对局结束</span><h2>{winner==="draw"?"平局":`${label(winner)}获胜`}</h2><p>{scores.white} — {scores.black}</p><section className="reveal"><h3>本局律素真义</h3><div className="definition-list">{vocabulary.map((atom,i)=><div key={atom}><b>{runes[i]} · {atom}</b><small>{atomDefinitions[atom]}</small></div>)}</div><h3>全部法律公式</h3>{lawArchive.length?<div className="formula-list">{lawArchive.map(l=><div key={l.id}><b>法律 {l.id}</b><span>{l.action==="both"?"步移 / 承推":l.action==="move"?"步移":"承推"} 且 {l.atoms.map((atom,i)=>`${l.negated===i?"非":""}${runes[vocabulary.indexOf(atom)]}（${atom}）`).join(" 且 ")} → {l.effect}</span></div>)}</div>:<small>本局没有铸造法律</small>}</section><button onClick={reset}>再来一局</button></div></div>}
  </main>
}

function PlayerCard({side,active,score,ink,insight}:{side:Player;active:boolean;score:number;ink:number;insight:number}){return <div className={`player-card ${side} ${active?"active":""}`}><div className="avatar">{side==="white"?"白":"黑"}</div><div><strong>{label(side)}</strong><small>{active?"正在行动":"等待中"}</small></div><div className="resources"><span title="墨点">● {ink}</span><span title="洞见">✦ {insight}</span><span title="得分">印 {score}</span></div></div>}
function PieceView({piece,frozen}:{piece:Piece;frozen:boolean}){ return piece.kind==="seal"?<span className="seal"><i>印</i></span>:<span className={`piece ${piece.kind} ${frozen?"frozen":""}`}><i>{piece.kind==="white"?"白":"黑"}</i>{frozen&&<b>✣</b>}</span> }
function LawCard({law,viewer,vocabulary}:{law:Law;viewer:Player;vocabulary:Atom[]}){ return <article className={`law-card ${law.status}`}><div><b>法律 {law.id}</b><span>{law.owner==="white"?"白方":"黑方"}铸造</span><em>{law.status==="active"?"生效中":"待生效"}</em></div><h3>{law.effect}</h3><p>{law.owner===viewer?law.atoms.map((a,i)=>`${law.negated===i?"非":""}${runes[vocabulary.indexOf(a)]}`).join(" 且 "):"触发条件隐藏"}</p><details><summary>4 个公开示例</summary>{law.examples.map((example,i)=><div className={example.triggered?"example-yes":"example-no"} key={i}><b>{example.triggered?"触发":"不触发"}</b><span>{example.action}</span></div>)}</details><footer><span>剩余 {law.remaining}</span><span>触发 {law.triggers} / 3</span></footer></article>}
function Modal({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}){return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&close()}><div className="modal"><header><h2>{title}</h2><button onClick={close}>×</button></header>{children}</div></div>}
function coord(p:Pos){return `${String.fromCharCode(65+p.c)}${p.r}`}

function matches(law:Law,ctx:ActionContext,prev:History){
  if(law.action!=="both"&&law.action!==ctx.kind) return false;
  return law.atoms.every((atom,i)=>{const v=evalAtom(atom,ctx,prev);return law.negated===i?!v:v});
}
function evalAtom(atom:Atom,ctx:ActionContext,prev:History){
  const map=new Map(ctx.snapshot.map(p=>[key(p.r,p.c),p])); const around=dirs.map(([dr,dc])=>map.get(key(ctx.after.r+dr,ctx.after.c+dc))).filter(Boolean) as Piece[];
  const sealsBefore=ctx.beforeSnapshot.filter(p=>p.kind==="seal"),sealsAfter=ctx.snapshot.filter(p=>p.kind==="seal");
  if(atom==="邻友") return around.some(p=>p.kind===ctx.player);
  if(atom==="邻敌") return around.some(p=>p.kind===other(ctx.player));
  if(atom==="邻印") return around.some(p=>p.kind==="seal");
  if(atom==="稠密") return around.length>=2;
  if(atom==="夹持") return (!!map.get(key(ctx.after.r-1,ctx.after.c))&&!!map.get(key(ctx.after.r+1,ctx.after.c)))||(!!map.get(key(ctx.after.r,ctx.after.c-1))&&!!map.get(key(ctx.after.r,ctx.after.c+1)));
  if(atom==="临边") return ctx.after.r===1||ctx.after.r===7||ctx.after.c===0||ctx.after.c===6;
  if(atom==="中轴") return ctx.after.r===4||ctx.after.c===3;
  if(atom==="前空") return inside(ctx.after.r+ctx.dr,ctx.after.c+ctx.dc)&&!map.has(key(ctx.after.r+ctx.dr,ctx.after.c+ctx.dc));
  if(atom==="侧闭") {const sides=[[-ctx.dc,ctx.dr],[ctx.dc,-ctx.dr]];return sides.every(([dr,dc])=>inside(ctx.after.r+dr,ctx.after.c+dc)&&map.has(key(ctx.after.r+dr,ctx.after.c+dc)))}
  if(atom==="趋印"||atom==="远印"){const dist=(p:Pos,seals:Piece[])=>Math.min(...seals.map(s=>Math.abs(s.r-p.r)+Math.abs(s.c-p.c)),99);const before=dist(ctx.before,sealsBefore),after=dist(ctx.after,sealsAfter);return atom==="趋印"?after<before:after>before}
  if(atom==="复子") return prev?.pieceId===ctx.pieceId;
  if(atom==="同向") return !!prev&&prev.dr===ctx.dr&&prev.dc===ctx.dc;
  if(atom==="转向") return !!prev&&(prev.dr*ctx.dr+prev.dc*ctx.dc===0);
  if(atom==="推印") return ctx.kind==="push"&&ctx.targetKind==="seal";
  if(atom==="推敌") return ctx.kind==="push"&&ctx.targetKind===other(ctx.player);
  return false;
}
function getEffectOptions(ps:Piece[],effect:Effect,ctx:ActionContext):EffectOption[]{
  const actor=ps.find(p=>p.id===ctx.pieceId); if(!actor)return []; const map=new Map(ps.map(p=>[key(p.r,p.c),p]));
  if(effect==="续行"){
    const r=actor.r+ctx.dr,c=actor.c+ctx.dc;
    return inside(r,c)&&!map.has(key(r,c))?[{label:`续行至 ${coord({r,c})}`,pieces:ps.map(p=>p.id===actor.id?{...p,r,c}:p)}]:[];
  }
  if(effect==="侧行") return ([[-ctx.dc,ctx.dr,"左侧"],[ctx.dc,-ctx.dr,"右侧"]] as [number,number,string][]).flatMap(([dr,dc,name])=>{
    const r=actor.r+dr,c=actor.c+dc;
    return inside(r,c)&&!map.has(key(r,c))?[{label:`${name} · ${coord({r,c})}`,pieces:ps.map(p=>p.id===actor.id?{...p,r,c}:p)}]:[];
  });
  const adjacent=dirs.map(([dr,dc])=>({dr,dc,p:map.get(key(actor.r+dr,actor.c+dc))})).filter(x=>x.p) as {dr:number;dc:number;p:Piece}[];
  const movable=adjacent.filter(x=>x.p.frozenUntil===undefined||x.p.frozenUntil<ctx.turn);
  if(effect==="震推") return movable.flatMap(x=>{
    const r=x.p.r+x.dr,c=x.p.c+x.dc;
    return inside(r,c)&&!map.has(key(r,c))?[{label:`震推 ${pieceName(x.p)} · ${coord(x.p)} → ${coord({r,c})}`,pieces:ps.map(p=>p.id===x.p.id?{...p,r,c}:p)}]:[];
  });
  if(effect==="易位") return movable.map(x=>({label:`与${pieceName(x.p)} ${coord(x.p)} 易位`,pieces:ps.map(p=>p.id===actor.id?{...p,r:x.p.r,c:x.p.c}:p.id===x.p.id?{...p,r:actor.r,c:actor.c}:p)}));
  if(effect==="凝滞") return adjacent.filter(x=>x.p.kind!=="seal").map(x=>({label:`凝滞${pieceName(x.p)} ${coord(x.p)}`,pieces:ps.map(p=>p.id===x.p.id?{...p,frozenUntil:x.p.kind===ctx.player?ctx.turn:ctx.turn+1}:p)}));
  return [];
}
function pieceName(p:Piece){return p.kind==="seal"?"印玺":p.kind==="white"?"白棋":"黑棋"}
