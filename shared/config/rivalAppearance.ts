/** The head shapes and kit hues follow the matching illustrated roster in game order. */
export type RivalHair = 'bald' | 'crop' | 'curl' | 'braid' | 'swept' | 'tied' | 'high';

type PortraitIdentity = readonly [skin: string, hair: string, hairStyle: RivalHair];
export const RIVAL_IDENTITIES: readonly PortraitIdentity[] = [
  ['#a2643c','#301e15','high'], ['#815038','#211815','crop'], ['#c18c68','#513520','braid'],
  ['#c4865c','#503122','curl'], ['#b57652','#211a14','swept'], ['#ad6c43','#342013','curl'],
  ['#905632','#34251c','curl'], ['#aa6943','#272119','crop'], ['#d19670','#70492d','braid'],
  ['#d18d62','#512e19','curl'], ['#9a5e3e','#211915','braid'], ['#be855d','#211b18','swept'],
  ['#895339','#241919','braid'], ['#a16a44','#2e1e16','tied'], ['#aa7751','#36251a','curl'],
  ['#9f653e','#241912','swept'], ['#b77e54','#231a14','crop'], ['#a6653d','#251a15','high'],
  ['#aa6d49','#2c1e18','tied'], ['#86503b','#2a1c15','high'], ['#bc845f','#a47a49','curl'],
  ['#be8a60','#30241a','swept'], ['#855037','#27201b','braid'], ['#9f6948','#2a1d16','swept'],
  ['#8b5136','#42281b','braid'], ['#d09a72','#96502d','curl'], ['#bb7e54','#261b1b','swept'],
  ['#976540','#2d2018','curl'], ['#b88461','#261a15','tied'], ['#a36a42','#2a1b14','curl'],
  ['#b98159','#33241c','braid'], ['#754532','#271b16','bald'], ['#c48e68','#63442c','curl'],
  ['#a87652','#2b2119','crop'], ['#8d553b','#301f17','high'], ['#8d5845','#39281d','crop'],
];
