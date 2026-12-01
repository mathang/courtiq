import type { CourseCode } from '../../../shared/content/courses';
import type { CourtIqRenderer } from '../engine';
import { venueViews, type VenueView } from '../camera/venueCameras';

export class VenueViewer {
  private readonly dialog=document.querySelector<HTMLDialogElement>('#venue-viewer')!;
  private readonly entry=document.querySelector<HTMLButtonElement>('#btn-venue-cameras')!;
  constructor(private renderer:CourtIqRenderer, startPractice:()=>void) {
    this.entry.addEventListener('click',()=>{
      if(!renderer.canViewCourtside)return;
      this.dialog.returnValue='';
      this.select('player');
      this.dialog.showModal();
    });
    for(const view of venueViews){
      this.dialog.querySelector<HTMLButtonElement>(`[data-venue-view="${view}"]`)!.addEventListener('click',()=>this.select(view));
    }
    this.dialog.querySelector('#venue-back')!.addEventListener('click',()=>this.dialog.close());
    this.dialog.querySelector('#venue-play')!.addEventListener('click',()=>this.dialog.close('play'));
    this.dialog.addEventListener('close',()=>{
      renderer.setVenueView(null);
      if(this.dialog.returnValue==='play') startPractice();
    });
  }
  sync(course: CourseCode) {
    const beach = course === 'SPX100';
    this.dialog.querySelector('#venue-camera-location')!.textContent = beach ? 'Alexandra Headland' : 'Campus Arena';
    this.dialog.querySelector<HTMLAnchorElement>('#venue-films-link')!.href = beach ? '/dunks/' : '/dunks/arena/';
    for (const button of this.dialog.querySelectorAll<HTMLButtonElement>('[data-venue-view]')) {
      const view = button.dataset.venueView;
      button.hidden = (view === 'surf' || view === 'dolphins') ? !beach : (view === 'arena' || view === 'supporters' || view === 'baseline') && beach;
    }
    this.entry.hidden=!this.renderer.canViewCourtside;
    if(this.entry.hidden && this.dialog.open) this.dialog.close();
  }
  private select(view:VenueView) {
    this.dialog.dataset.view = view;
    for(const button of this.dialog.querySelectorAll<HTMLButtonElement>('[data-venue-view]')){
      button.setAttribute('aria-pressed',String(button.dataset.venueView===view));
    }
    this.renderer.setVenueView(view);
  }
}
