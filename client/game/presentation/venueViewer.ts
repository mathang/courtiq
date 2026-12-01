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
  sync() {
    this.entry.hidden=!this.renderer.canViewCourtside;
    if(this.entry.hidden && this.dialog.open) this.dialog.close();
  }
  private select(view:VenueView) {
    for(const button of this.dialog.querySelectorAll<HTMLButtonElement>('[data-venue-view]')){
      button.setAttribute('aria-pressed',String(button.dataset.venueView===view));
    }
    this.renderer.setVenueView(view);
  }
}
