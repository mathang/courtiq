import * as THREE from 'three';
import type { PlayerSimState } from '../../../shared/rules/matchStateMachine';

export const venueViews = ['player','rival','surf','dolphins','arena','supporters','baseline'] as const;
export type VenueView = typeof venueViews[number];
export const portraitTurn = {player:0.53, rival:-0.52} as const;

/** Independent from the possession director so leaving the viewer never affects a shot. */
export class VenueCameras {
  readonly camera = new THREE.PerspectiveCamera(33,1,0.035,175);
  view: VenueView | null = null;
  private surfers: THREE.Object3D[]=[];
  private pod: THREE.Object3D[]=[];
  private readonly eye = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private cut = true;
  private elapsed = 0;
  private previous: THREE.Object3D | null = null;
  private baselineLens: THREE.Object3D | null = null;

  select(view: VenueView | null, scene: THREE.Scene | null) {
    this.view=view;this.cut=true;this.elapsed=0;this.previous=null;
    this.surfers=[];this.pod=[];
    this.baselineLens=view === 'baseline' ? scene?.getObjectByName('Baseline lens mount') ?? null : null;
    if(view && scene){
      for(const name of ['Surfer 1','Surfer 2']){
        const surfer=scene.getObjectByName(name);if(surfer)this.surfers.push(surfer);
      }
      const group=scene.getObjectByName('Bottlenose pod');
      this.pod=group?.children.filter(object=>(object as THREE.SkinnedMesh).isSkinnedMesh)??[];
    }
  }
  update(actors:[PlayerSimState,PlayerSimState],aspect:number,dt:number,quiet:boolean) {
    if(!this.view)return;
    const oldLoop=Math.floor(this.elapsed/6.6);
    this.elapsed+=quiet?0:Math.min(.1,Math.max(dt,0));
    if(this.view==='dolphins' && Math.floor(this.elapsed/6.6)!==oldLoop) this.cut=true;
    const vertical=aspect<.92;
    const cam=this.camera;
    if(cam.aspect !== aspect) this.cut = true;
    let fov=35;
    if(this.view==='player'||this.view==='rival') {
      const p=actors[this.view==='player'?0:1];
      const angle=portraitTurn[this.view]+(this.view==='player'?.23:-.21)+(quiet?0:.065*Math.sin(this.elapsed*.30));
      const distance=vertical?2.02:1.98;
      this.eye.set(p.x+Math.sin(angle)*distance,1.64,p.z+Math.cos(angle)*distance);
      this.aim.set(p.x,1.47,p.z);
      fov=vertical?42:33;
    } else if (this.view === 'arena') {
      const pan = quiet ? 0 : Math.sin(this.elapsed * .15) * .8;
      this.eye.set(vertical ? -6.4 : -8.4, vertical ? 3.8 : 3.2, vertical ? 9.3 : 7.8);
      this.aim.set(1.6 + pan, 3.15, -8.8);
      fov = vertical ? 58 : 48;
    } else if (this.view === 'baseline' && this.baselineLens) {
      // The camera and the remote pan/tilt prop share one physical optical axis.
      this.baselineLens.getWorldPosition(this.eye);
      this.baselineLens.getWorldDirection(this.aim);
      this.aim.multiplyScalar(10).add(this.eye);
      fov = vertical ? 36 : 26;
    } else if (this.view === 'supporters') {
      const drift = quiet ? 0 : Math.sin(this.elapsed * .24) * .3;
      this.eye.set(4.9, 2.0, -5.9);
      this.aim.set(6.8 + drift, 1.8, -11.6);
      fov = vertical ? 51 : 40;
    } else if(this.view==='surf' && this.surfers.length) {
      let surfer = this.previous;
      if (!surfer?.visible || surfer.userData.ridePhase < .06 || surfer.userData.ridePhase > .94) {
        surfer = this.surfers.reduce((best, candidate) => {
          const score = (s: THREE.Object3D) => s.visible ? Math.abs(.5 - s.userData.ridePhase) : 1;
          return score(candidate) < score(best) ? candidate : best;
        });
      }
      if(this.previous!==surfer) this.cut=true;
      this.previous=surfer;
      const p=surfer.position,heading=Math.cos(surfer.rotation.y)>=0?1:-1;
      const distance=vertical?6.4:4.7;
      this.eye.set(p.x+heading*distance*.60,p.y+1.48,p.z+distance);
      this.aim.set(p.x+heading*.15,p.y+.62,p.z);
      fov=vertical?40:34;
    } else {
      let subject: THREE.Object3D | null = null;
      for(const swimmer of this.pod) {
        if(swimmer.visible && swimmer.userData.breachHeight > -.74 &&
           (!subject || swimmer.userData.breachHeight > subject.userData.breachHeight)) subject=swimmer;
      }
      if(subject) this.aim.set(subject.position.x+(quiet?0:.70),.36,subject.position.z);
      else if(this.cut) this.aim.set(-17.3,.36,-34.6);
      else this.aim.copy(this.target);
      const distance=vertical?11.1*Math.max(1,.46/aspect):6.9;
      this.eye.set(this.aim.x+1.5,1.28,this.aim.z+distance);
      fov=vertical?45:36;
    }
    const alpha=this.cut||quiet?1:1-Math.exp(-dt*(this.view==='dolphins'?4.6:8.5));
    cam.position.lerp(this.eye,alpha);this.target.lerp(this.aim,alpha);cam.lookAt(this.target);
    if(cam.aspect!==aspect||cam.fov!==fov){cam.aspect=aspect;cam.fov=fov;cam.updateProjectionMatrix();}
    this.cut=false;
  }
}
