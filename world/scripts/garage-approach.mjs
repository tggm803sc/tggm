// Use short throttle releases near the bay so delayed browser frames do not
// leave the accelerator down until the brake request arrives.
export function garageInput({z,speed},stopAt=4.05) {
  if(!Number.isFinite(z)||!Number.isFinite(speed)) throw Error('Missing garage telemetry');
  if(z<=stopAt)return 'brake';
  const ceiling=Math.min(3.1,0.55+(z-stopAt)*0.48);
  return speed<ceiling?'accelerate':'coast';
}
