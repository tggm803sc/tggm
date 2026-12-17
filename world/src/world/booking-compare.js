/** A straight line to a pin in the current map is not a route or ETA. */
export function localBookingDistance(venueId,map){
 const points=map?.points;
 if(!Array.isArray(points))return null;
 const player=points.find(p=>p?.id==='player'), venue=points.find(p=>p?.kind==='venue'&&p.id==='venue:'+venueId);
 if(![player?.x,player?.z,venue?.x,venue?.z].every(Number.isFinite))return null;
 const distance=Math.hypot(venue.x-player.x,venue.z-player.z);
 return Number.isFinite(distance)?Math.round(distance):null;
}
