// Five simultaneously displayed games, paid bookings first; complimentary games
// fill unused inventory without ever displacing a paid reservation.
export const promotionCapacity=5;
export type Promotion={slug:string;title:string;artwork:string|null;message:string;paid:boolean;officialUrl?:string|null;developmentStatus?:string|null};
export function promotionPool(paid:Promotion[],complimentary:Promotion[]){
 const seen=new Set<string>(),pool:Promotion[]=[];
 for(const p of [...paid,...complimentary]){
  if(seen.has(p.slug))continue;
  seen.add(p.slug);pool.push(p);
  if(pool.length===promotionCapacity)break;
 }
 return pool;
}
export function choosePromotions(pool:Promotion[],random= Math.random){
 const shuffled=pool.slice();
 for(let i=shuffled.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1));
  [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
 }
 return {banner:shuffled[0],popup:shuffled[1]??shuffled[0]};
}
