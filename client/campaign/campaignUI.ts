import { CAMPAIGN_OPPONENTS, CAMPAIGN_DUNKS, COSMETICS, canChallenge, type CampaignProgress } from '../../shared/campaign/progression';

interface Options {
  getProgress: () => CampaignProgress;
  weekTitle: (week: number) => string;
  onPlay: (week: number, bossIndex: number) => void;
  onEquip: (itemId: string) => void;
  onEquipDunk: (week: number) => void;
  onReturnToLobby: () => void;
}
interface Result {week:number;bossIndex:number;won:boolean;cosmeticName?:string;dunkName?:string}
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
function makeButton(text: string, action: () => void) {
  const b=document.createElement('button');
  b.type='button'; b.textContent=text; b.addEventListener('click',action);
  return b;
}
export class CampaignUI {
  private week = 1;
  private isLocker = false;
  constructor(private options: Options) {
    el('btn-open-campaign').onclick=()=>this.open();
    el('btn-close-campaign').onclick=()=>el<HTMLDialogElement>('campaign-dialog').close();
    el('btn-campaign-locker').onclick=()=>{this.isLocker=true;this.refresh();};
    el('btn-campaign-map').onclick=()=>{this.isLocker=false;this.refresh();};
    el<HTMLSelectElement>('campaign-week-select').onchange=e=>{this.week=Number((e.target as HTMLSelectElement).value);this.refresh();};
    el('btn-result-campaign').onclick=()=>{this.options.onReturnToLobby();this.open();};
    this.refresh();
  }
  open() {
    const progress=this.options.getProgress();
    this.week=Math.min(12,1+Math.floor(progress.items.length/3));this.isLocker=false;this.refresh();
    const dialog=el<HTMLDialogElement>('campaign-dialog');if(!dialog.open)dialog.showModal();
  }
  clearResult(){el('campaign-result').classList.add('hidden');}
  showResult(result:Result) {
    const boss=CAMPAIGN_OPPONENTS[(result.week-1)*3+result.bossIndex];
    el('campaign-result').classList.remove('hidden');
    el('campaign-result-week').textContent='Week '+result.week+' · '+boss.name;
    el('campaign-result-title').textContent=result.won?'Victory against '+boss.name:'Rematch available';
    el('campaign-result-detail').textContent=[result.cosmeticName&&'New gear: '+result.cosmeticName,result.dunkName&&'Signature unlocked: '+result.dunkName].filter(Boolean).join(' · ') ||
      (result.won?'Replay complete. Your progress is saved.':'Review your answers, then challenge '+boss.name+' again.');
  }
  refresh(){
    const focus=document.activeElement as HTMLElement | null;
    const focusAttr=['data-week','data-item-id','data-dunk-week'].find(a=>focus?.hasAttribute(a));
    const focusValue=focusAttr ? focus?.getAttribute(focusAttr) : undefined;
    const p=this.options.getProgress(), wins=p.items.length, nextWeek=Math.min(12,1+Math.floor(wins/3));
    el('campaign-entry-status').textContent=wins===36?'Season complete':'Week '+nextWeek+' · '+wins+'/36 wins';
    el('campaign-total').textContent=wins+' of 36';const bar=el<HTMLProgressElement>('campaign-progress');bar.max=36;bar.value=wins;
    el('campaign-map').classList.toggle('hidden',this.isLocker);
    el('campaign-locker').classList.toggle('hidden',!this.isLocker);
    for(const key of ['map','locker']) el('btn-campaign-'+key).setAttribute('aria-pressed',String((key==='locker')===this.isLocker));
    const select=el<HTMLSelectElement>('campaign-week-select'),nav=el('campaign-week-list'); select.replaceChildren();nav.replaceChildren();
    for(let w=1;w<=12;w++){
      const label='Week '+w+' · '+this.options.weekTitle(w);
      const option=document.createElement('option');option.value=String(w);option.textContent=label;select.append(option);
      const b=makeButton(label,()=>{this.week=w;this.refresh();});
      b.dataset.week=String(w);b.setAttribute('aria-pressed',String(w===this.week));b.setAttribute('aria-current',w===this.week?'step':'false');nav.append(b);
    }
    select.value=String(this.week);el('campaign-week-number').textContent='Week '+this.week;
    el('campaign-week-title').textContent=this.options.weekTitle(this.week);
    el('campaign-week-status').textContent=this.week>nextWeek?'Clear the previous week to challenge these opponents.':Math.min(3,Math.max(0,wins-(this.week-1)*3))+' of 3 opponents defeated';
    const opponents=el('campaign-opponents');opponents.replaceChildren();
    for(const boss of CAMPAIGN_OPPONENTS.filter(b=>b.week===this.week)){
      const n=(this.week-1)*3+boss.index, ready=canChallenge(p,boss);
      const li=document.createElement('li'), info=document.createElement('div');
      li.className='campaign-opponent'+(n===wins?' is-next':'');
      const mark=document.createElement('span');mark.className='campaign-boss-marker';mark.textContent=n<wins?'✓':String(boss.index+1);li.append(mark);
      const name=document.createElement('strong');name.textContent=boss.name;
      const hint=document.createElement('small');hint.textContent=boss.style+' · '+boss.difficulty;
      info.append(name,hint);li.append(info);
      const b=makeButton(!ready?'Locked':n<wins?'Replay':'Challenge',()=>{el<HTMLDialogElement>('campaign-dialog').close();this.options.onPlay(boss.week,boss.index);});
      b.className='campaign-action';b.disabled=!ready;b.setAttribute('aria-label',(n<wins?'Replay against ':ready?'Challenge ':'Locked opponent ')+boss.name);b.dataset.bossIndex=String(boss.index);li.append(b);opponents.append(li);
    }
    const dunk=CAMPAIGN_DUNKS[this.week-1];el('campaign-dunk-name').textContent=dunk.name;
    el('campaign-dunk-label').textContent=wins>=this.week*3?'Unlocked signature':'Win this week to unlock';
    const list=el('campaign-locker-items');list.replaceChildren();
    el('campaign-locker-summary').textContent=wins ? wins+' gear items earned':'Beat your first opponent to earn gear.';
    for(const category of ['shoes','jersey','hair'] as const) {
      const items=p.items.map(id=>COSMETICS.find(item=>item.id===id)!).filter(item=>item.slot===category);
      if(!items.length)continue;
      const section=document.createElement('section');section.className='campaign-gear-group';
      const title=document.createElement('h4');title.textContent={shoes:'Shoes',jersey:'Jerseys',hair:'Hair'}[category];section.append(title);
      const buttons=document.createElement('div');buttons.className='campaign-gear-list';section.append(buttons);list.append(section);
      for(const id of items.map(item=>item.id)) {
      const g=COSMETICS.find(c=>c.id===id)!;
      const b=makeButton(g.name,()=>this.options.onEquip(id));b.dataset.itemId=id;
      b.className='campaign-gear';const swatch=document.createElement('span');swatch.className='campaign-swatch';swatch.style.backgroundColor=g.colour;b.prepend(swatch);
      b.setAttribute('aria-pressed',String(p.equipped[g.slot]===id));buttons.append(b);
      }
    }
    const signatureGroup=document.createElement('section');signatureGroup.className='campaign-gear-group';
    if(wins>=3) {const title=document.createElement('h4');title.textContent='Signature dunks';signatureGroup.append(title);list.append(signatureGroup);}
    for(const d of CAMPAIGN_DUNKS.slice(0,Math.floor(wins/3))){
      const b=makeButton(d.name,()=>this.options.onEquipDunk(d.week));b.dataset.dunkWeek=String(d.week);
      b.className='campaign-gear';b.setAttribute('aria-pressed',String(p.equippedDunkWeek===d.week));signatureGroup.append(b);
    }
    if(focusAttr && focusValue) el('campaign-dialog').querySelector<HTMLElement>('['+focusAttr+'="'+CSS.escape(focusValue)+'"]')?.focus({preventScroll:true});
  }
}