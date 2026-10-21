import {mapTime} from '../../contracts/map-workbench/time.ts';
const HOUR=3600000,MINIMUM=Date.parse('0001-01-01T00:00:00Z');
/** Hourly navigation is anchored on the exact cutoff, never an ordinal record list. */
export function timeWindow(cutoff:string){
 const end=new Date(mapTime(cutoff,true));
 const steps=Math.min(16,Math.floor((end.valueOf()-MINIMUM)/HOUR));
 return {start:new Date(end.valueOf()-steps*HOUR),end,steps};
}
export function availableTimes(rows:Array<{availableAt?:unknown}>,cutoff:string){
 if(rows.length>100)throw Error('time-record-budget');
 const limit=Date.parse(mapTime(cutoff,true)),times=new Set<string>();let unsupported=0;
 for(const row of rows){try{const t=mapTime(row.availableAt,true);if(Date.parse(t)>limit)throw Error('future-time');times.add(t);}catch{unsupported++;}}
 return {times:[...times].sort((a,b)=>Date.parse(a)-Date.parse(b)||a.localeCompare(b)),unsupported};
}
type Slider={pause:()=>void;setLoop:(loop:boolean)=>void;setSpeed:(ms:number)=>void;setRange:(start:Date,end:Date,interval:number,granularity:'hour')=>void;goTo:(date:Date)=>void;getState:()=>{currentDate:Date;isPlaying:boolean};on:(type:any,handler:any)=>unknown;off:(type:any,handler:any)=>unknown};
/** Owns only navigation intent; source clocks and availability stay with the host. */
export class TimeNavigation{
 private slider:Slider;private request:(cutoff:string)=>void;private invalidate:()=>void;
 private applying=false;private disposed=false;private timer:ReturnType<typeof setTimeout>|undefined;private pending:string|null=null;private steps=0;private precise=false;private selected:'system-available-as-of'|'current-retained'='system-available-as-of';
 constructor(slider:Slider,request:(cutoff:string)=>void,invalidate:()=>void=()=>{}){
  this.slider=slider;this.request=request;this.invalidate=invalidate;
  const speed=slider.setSpeed.bind(slider),loop=slider.setLoop.bind(slider);
  slider.setSpeed=ms=>speed(Number.isFinite(ms)?Math.min(60000,Math.max(1000,ms)):1000);
  slider.setLoop=()=>loop(false);
  slider.setLoop(false);slider.setSpeed(1000);slider.on('change',this.change);slider.on('play',this.play);
 }
 private play=()=>{this.steps=0;this.slider.setLoop(false);};
 private change=()=>{
  if(this.applying||this.disposed)return;
  if(this.selected==='current-retained'){this.cancel();return;}
  const s=this.slider.getState();
  if(s.isPlaying&&++this.steps>=16)this.slider.pause();
  const iso=s.currentDate.toISOString();this.pending=this.precise?iso:iso.replace('.000Z','Z');
  this.invalidate();
  if(this.timer)clearTimeout(this.timer);
  this.timer=setTimeout(()=>this.flush(),150);
 };
 flush(){if(this.timer)clearTimeout(this.timer);this.timer=undefined;const next=this.pending;this.pending=null;if(next&&!this.disposed)this.request(next);}
 get mode(){return this.selected;}
 get hasPending(){return this.pending!==null;}
 setMode(mode:'system-available-as-of'|'current-retained'){
  if(mode!=='system-available-as-of'&&mode!=='current-retained')throw Error('unsupported_time_mode');
  this.selected=mode;if(mode==='current-retained')this.cancel();
 }
 cancel(){if(this.timer)clearTimeout(this.timer);this.timer=undefined;this.pending=null;this.slider.pause();}
 commit(cutoff:string,reanchor=true){
  if(this.disposed)return;
  const {start,end,steps}=timeWindow(cutoff);this.applying=true;
  try{if(reanchor){this.cancel();this.precise=cutoff.length===24;this.slider.setRange(start,end,1,'hour');}this.slider.goTo(end);if(!steps)this.slider.pause();}
  finally{this.applying=false;}
 }
 dispose(){this.cancel();this.disposed=true;this.slider.off('change',this.change);this.slider.off('play',this.play);}
}
