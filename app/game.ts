export type Stone = "black" | "white";
export type Cell = Stone | null;
export type Board = Cell[][];
export type ObjectKind = "同色" | "异色" | "空格";

type Compare = "==" | ">=" | "<=";
type Atom =
  | { kind: "count"; zone: "相邻" | "直邻" | "斜邻"; object: ObjectKind; op: Compare; value: number }
  | { kind: "line"; op: Compare; value: number }
  | { kind: "sides"; a: ObjectKind; b: ObjectKind }
  | { kind: "symmetry"; mode: "旋转" | "镜像" };
type Expr = { kind: "atom"; atom: Atom } | { kind: "not"; atom: Atom } | { kind: "and" | "or"; left: Expr; right: Expr };
export type ParsedRule = { source: string; expr: Expr; atoms: number };

const DIRS = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]] as const;
const AXES = [[[0,-1],[0,1]],[[-1,0],[1,0]],[[-1,-1],[1,1]],[[-1,1],[1,-1]]] as const;

class EnglishParser {
  private tokens:string[]; private pos=0; atoms=0;
  constructor(text:string){
    this.tokens=text.match(/>=|<=|==|[(),]|\d+|[A-Za-z_][A-Za-z0-9_-]*/g)??[];
    const compact=this.tokens.join("");
    const original=text.replace(/\s/g,"");
    if(compact.length!==original.length) throw new Error("条件中含有不支持的字符");
  }
  peek(){return this.tokens[this.pos]?.toLowerCase();}
  take(word:string){if(this.peek()===word.toLowerCase()){this.pos++;return true;}return false;}
  need(word:string){if(!this.take(word)) throw new Error(`此处需要 “${word}”`);}
  object():ObjectKind{
    if(this.take("same"))return "同色"; if(this.take("opponent"))return "异色"; if(this.take("empty"))return "空格";
    throw new Error("此处需要对象：same、opponent 或 empty");
  }
  comparison():Compare{
    if(this.take("==")||this.take("is"))return "==";
    if(this.take(">="))return ">="; if(this.take("<="))return "<=";
    if(this.take("at")){if(this.take("least"))return ">=";if(this.take("most"))return "<=";throw new Error("at 后应为 least 或 most");}
    throw new Error("此处需要比较词：is、at least 或 at most");
  }
  number(){const token=this.tokens[this.pos];if(!token||!/^\d+$/.test(token))throw new Error("此处需要一个非负整数");this.pos++;return Number(token);}
  atom():Atom{
    this.atoms++;if(this.atoms>3)throw new Error("一条暗律最多包含三个子条件");
    for(const [word,zone] of [["adjacent","相邻"],["orthogonal","直邻"],["diagonal","斜邻"]] as const) if(this.take(word)){
      const called=this.take("(");const object=this.object();if(called)this.need(")");return {kind:"count",zone,object,op:this.comparison(),value:this.number()};
    }
    if(this.take("line")){if(this.take("("))this.need(")");return {kind:"line",op:this.comparison(),value:this.number()};}
    if(this.take("sides")){
      const called=this.take("(");const a=this.object();if(called)this.take(",");const b=this.object();if(called)this.need(")");return {kind:"sides",a,b};
    }
    if(this.take("symmetry")){
      const called=this.take("(");const mode=this.take("rotation")?"旋转":this.take("mirror")?"镜像":null;if(!mode)throw new Error("此处需要 rotation 或 mirror");if(called)this.need(")");return {kind:"symmetry",mode};
    }
    throw new Error("此处需要一种条件：adjacent、orthogonal、diagonal、line、sides 或 symmetry");
  }
  primary():Expr{
    if(this.take("(")){const expr=this.or();this.need(")");return expr;}
    return {kind:"atom",atom:this.atom()};
  }
  unary():Expr{
    if(this.take("not")){if(this.peek()==="(")throw new Error("not 只能直接修饰一个子条件");return {kind:"not",atom:this.atom()};}
    return this.primary();
  }
  and():Expr{let left=this.unary();while(this.take("and"))left={kind:"and",left,right:this.unary()};return left;}
  or():Expr{let left=this.and();while(this.take("or"))left={kind:"or",left,right:this.and()};return left;}
  parse(){const expr=this.or();if(this.pos<this.tokens.length)throw new Error(`无法识别 “${this.tokens[this.pos]}”`);return expr;}
}

export function parseRule(source: string): ParsedRule {
  if (/[\u3400-\u9fff]/.test(source)) throw new Error("暗律语句必须使用英文关键词");
  if(!source.trim())throw new Error("请写下一个条件");
  const p=new EnglishParser(source.trim());const expr=p.parse();
  return {source:source.trim(),expr,atoms:p.atoms};
}

export function explainRule(rule:ParsedRule):string[]{
  const object=(x:ObjectKind)=>x==="同色"?"同色棋子":x==="异色"?"异色棋子":"空位";
  const comparison=(op:Compare,n:number,unit:string)=>op==="=="?`恰好是 ${n} ${unit}`:op===">="?`至少是 ${n} ${unit}`:`至多是 ${n} ${unit}`;
  const atom=(a:Atom)=>a.kind==="count"?`${a.zone==="相邻"?"周围八格":a.zone==="直邻"?"上下左右四格":"斜向四格"}中的${object(a.object)}数量${comparison(a.op,a.value,a.object==="空格"?"个":"枚")}`:a.kind==="line"?`经过新棋的最长同色连线${comparison(a.op,a.value,"子")}`:a.kind==="sides"?`新棋某条轴线的两侧紧邻位置分别是${object(a.a)}和${object(a.b)}`:`新棋周围 3×3 区域具有${a.mode==="旋转"?" 180° 旋转":"镜像"}对称`;
  const walk=(e:Expr):string[]=>e.kind==="atom"?[atom(e.atom)]:e.kind==="not"?[`不满足：${atom(e.atom)}`]:[...walk(e.left),...walk(e.right)];
  return walk(rule.expr);
}

function cell(board: Board, r:number,c:number) { return r<0||c<0||r>=15||c>=15 ? undefined : board[r][c]; }
function matches(v: Cell|undefined, object:ObjectKind, color:Stone) { return v!==undefined && (object==="空格" ? v===null : object==="同色" ? v===color : v!==null&&v!==color); }
function compare(n:number,op:Compare,v:number) { return op==="==" ? n===v : op===">=" ? n>=v : n<=v; }
function lineLength(board:Board,r:number,c:number,color:Stone) {
  let best=1;
  for (const [a,b] of AXES) { let n=1; for (const [dr,dc] of [a,b]) { let rr=r+dr,cc=c+dc; while (cell(board,rr,cc)===color) { n++; rr+=dr; cc+=dc; } } best=Math.max(best,n); }
  return best;
}
function atomValue(a:Atom,board:Board,r:number,c:number,color:Stone):boolean {
  if (a.kind==="count") { const ds=a.zone==="相邻"?DIRS:a.zone==="直邻"?DIRS.slice(0,4):DIRS.slice(4); return compare(ds.filter(([dr,dc])=>matches(cell(board,r+dr,c+dc),a.object,color)).length,a.op,a.value); }
  if (a.kind==="line") return compare(lineLength(board,r,c,color),a.op,a.value);
  if (a.kind==="sides") return AXES.some(([x,y]) => (matches(cell(board,r+x[0],c+x[1]),a.a,color)&&matches(cell(board,r+y[0],c+y[1]),a.b,color))||(matches(cell(board,r+x[0],c+x[1]),a.b,color)&&matches(cell(board,r+y[0],c+y[1]),a.a,color)));
  const at=(dr:number,dc:number)=>cell(board,r+dr,c+dc);
  if (a.mode==="旋转") return [[-1,-1],[-1,0],[-1,1],[0,-1]].every(([dr,dc])=>at(dr,dc)===at(-dr,-dc));
  const maps=[(x:number,y:number)=>[-x,y],(x:number,y:number)=>[x,-y],(x:number,y:number)=>[y,x],(x:number,y:number)=>[-y,-x]];
  return maps.some(fn=>DIRS.every(([dr,dc])=>{const [x,y]=fn(dr,dc); return at(dr,dc)===at(x,y);}));
}
export function evaluate(rule:ParsedRule,board:Board,r:number,c:number,color:Stone) {
  const go=(e:Expr):boolean=>e.kind==="atom"?atomValue(e.atom,board,r,c,color):e.kind==="not"?!atomValue(e.atom,board,r,c,color):e.kind==="and"?go(e.left)&&go(e.right):go(e.left)||go(e.right);
  return go(rule.expr);
}
export function emptyBoard():Board { return Array.from({length:15},()=>Array<Cell>(15).fill(null)); }
export function isWin(board:Board,r:number,c:number,color:Stone) { return lineLength(board,r,c,color)>=5; }

export type RuleExample={cells:Cell[][];matches:boolean};
export function generateExamples(rule:ParsedRule):RuleExample[] {
  const yes:RuleExample[]=[], no:RuleExample[]=[];
  const example=(b:Board):RuleExample=>{
    let radius=1;
    for(let r=0;r<15;r++) for(let c=0;c<15;c++) if(b[r][c]) radius=Math.max(radius,Math.abs(r-7),Math.abs(c-7));
    return {cells:b.slice(7-radius,8+radius).map(row=>row.slice(7-radius,8+radius)),matches:evaluate(rule,b,7,7,"black")};
  };
  for (let mask=0; mask<6561 && (yes.length<2||no.length<1); mask++) {
    let x=mask; const b=emptyBoard(); b[7][7]="black";
    for (const [dr,dc] of DIRS) { const digit=x%3; x=Math.floor(x/3); b[7+dr][7+dc]=digit===1?"black":digit===2?"white":null; }
    const item=example(b);
    (item.matches?yes:no).push(item);
  }
  // Line predicates can require context beyond 3×3. Explore every possible
  // centered horizontal run while retaining all local-neighbour combinations.
  for (let length=2; length<=15 && (yes.length<2||no.length<1); length++) for(let mask=0;mask<6561&&(yes.length<2||no.length<1);mask++) {
    let x=mask; const b=emptyBoard(); b[7][7]="black";
    for (const [dr,dc] of DIRS) { const digit=x%3; x=Math.floor(x/3); b[7+dr][7+dc]=digit===1?"black":digit===2?"white":null; }
    const start=Math.max(0,Math.min(7-Math.floor(length/2),15-length));
    for(let c=start;c<start+length;c++) b[7][c]="black";
    const item=example(b); (item.matches?yes:no).push(item);
  }
  if (yes.length<2||no.length<1) throw new Error("这条暗律无法生成两个符合例局和一个不符合例局，请换一个条件");
  return [yes[0],yes[1],no[0]];
}
