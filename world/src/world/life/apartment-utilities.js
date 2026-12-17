import { readApartment, writeApartment } from './apartments.js';

const PERIOD = 30;
const RATES = Object.freeze({ electricity: 18, water: 9 });
const MONTHLY = RATES.electricity + RATES.water;
const gameDay = (save) => {
  const day = Math.trunc(Number(save?.world?.day));
  return Number.isSafeInteger(day) && day > 0 ? day : 1;
};

export function utilityStatus(save) {
  const apartment = readApartment(save);
  const day = gameDay(save);
  const account = apartment.utilities;
  const base = { eligible: Boolean(apartment.lease && apartment.keys), day, rates: RATES, monthly: MONTHLY };
  if (!base.eligible || !account || account.unit !== apartment.lease.number
      || account.signedAt !== apartment.lease.signedAt || !Number.isSafeInteger(account.nextDueDay)
      || !Number.isSafeInteger(account.startedDay) || account.nextDueDay < account.startedDay + PERIOD) {
    return { ...base, active: false };
  }
  const periods = Math.max(0, 1 + Math.floor((day - account.nextDueDay) / PERIOD));
  return { ...base, active: true, nextDueDay: account.nextDueDay, periods, balance: periods * MONTHLY,
    receipts: Array.isArray(account.receipts) ? account.receipts.map(row => ({ ...row })).reverse() : [] };
}

export function openUtilityAccount(save, at = Date.now()) {
  const status = utilityStatus(save);
  if (!status.eligible) return { ok: false, save, reason: 'Collect the apartment keys before setting up utilities.' };
  if (status.active) return { ok: false, save, reason: 'Utilities are already set up.' };
  const { lease } = readApartment(save);
  const account = { unit: lease.number, signedAt: lease.signedAt, startedDay: status.day, nextDueDay: status.day + PERIOD, receipts: [] };
  return { ok: true, save: writeApartment(save, { utilities: account }, 'utilities:open', at),
    line: `Utilities set up · no charge today · first bill day ${account.nextDueDay}` };
}

export function payUtilityBill(save, quote, at = Date.now()) {
  const status = utilityStatus(save);
  if (!status.active || !status.periods) return { ok: false, save, reason: 'No utility bill is due.' };
  if (quote?.dueDay !== status.nextDueDay || quote?.amount !== status.balance) {
    return { ok: false, save, reason: 'The utility balance changed. Review the new amount before paying.' };
  }
  const amount = status.balance;
  const nextDueDay = status.nextDueDay + status.periods * PERIOD;
  const cash = Number(save?.profile?.cash);
  if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(nextDueDay) || !Number.isFinite(cash) || cash < amount) {
    return { ok: false, save, reason: 'There is not enough cash to pay the utility balance.' };
  }
  const account = readApartment(save).utilities;
  const receipt = { amount, paidDay: status.day, firstDueDay: status.nextDueDay, lastDueDay: nextDueDay - PERIOD };
  const utilities = { ...account, nextDueDay, receipts: [...status.receipts.reverse(), receipt].slice(-12) };
  const charged = { ...save, profile: { ...save.profile, cash: Math.round((cash - amount) * 100) / 100 } };
  return { ok: true, save: writeApartment(charged, { utilities }, 'utilities:pay', at), receipt,
    line: `Utilities paid · $${amount}` };
}
