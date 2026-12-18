import { activeVehicleId } from './garage.js';
import { canPurchase, canSell, purchaseVehicle, sellVehicle } from './dealership.js';

/** Live dealership policy: no mission loan changes or sale of the selected car. */
export function dealershipAction(save, action, id, { missionId = null, at = Date.now() } = {}) {
  const refuse = reason => ({ ok: false, save, reason });
  if (!save) return refuse('No career loaded.');
  if (missionId) return refuse('Finish or leave the current mission before trading vehicles.');
  if (action !== 'buyVehicle' && action !== 'sellVehicle') return refuse('Unknown dealership action.');
  if (action === 'sellVehicle' && id === activeVehicleId(save)) return refuse('Retrieve another owned vehicle before selling your active car.');
  const buying = action === 'buyVehicle';
  const check = buying ? canPurchase(save, id) : canSell(save, id);
  if (!check.ok) return refuse(check.reason);
  const result = buying ? purchaseVehicle(save, id, at) : sellVehicle(save, id, at);
  return result ? { ok: true, ...result } : refuse('That transaction is unavailable.');
}
