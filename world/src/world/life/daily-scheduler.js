import { readApartment } from './apartments.js';
import { laundryStatus, LAUNDRY_PRICE } from './apartment-laundry.js';
import { readNeeds } from './needs.js';
import { bookingNight } from '../bookings.js';
import { studioBookingCard } from '../studio-booking.js';
import { latestStudioSession } from '../studio-sessions.js';

function currentClock(save, clock) {
  const d = Number.isFinite(clock?.day) ? clock.day : save?.world?.day;
  const h = Number.isFinite(clock?.hour) ? clock.hour : save?.world?.hour;
  const day = Number.isFinite(d) && d >= 1 ? Math.trunc(d) : 1;
  const hour = Number.isFinite(h) ? Math.max(0, Math.min(23.999999, h)) : 12;
  return { day, hour };
}

const readyClock = (minute) => {
  const clock = (value) => String(value).padStart(2, '0');
  const day = Math.floor(minute / 1440) + 1;
  const hour = Math.floor(minute % 1440 / 60), minutes = minute % 60;
  return 'Day ' + day + ' · ' + clock(hour) + ':' + clock(minutes);
};

/** Plan only: no tasks, reminders, credits or time advances are stored here. */
export function dailySchedule(save, clock) {
  const now = currentClock(save, clock);
  const nowMinutes = (now.day - 1) * 1440 + Math.floor(now.hour * 60);
  const rows = [];
  const apartment = readApartment(save);
  const resident = Boolean(apartment.lease && apartment.keys);
  const roomBooking = studioBookingCard(save, { day: bookingNight(now.day, now.hour), hour: now.hour });
  if (roomBooking) rows.push({
    id: 'studio-808', label: 'Studio 808', phase: roomBooking.status, status: roomBooking.statusLabel,
    detail: roomBooking.status === 'played' ? 'The existing room sheet recorded the take. No second booking was added.'
      : roomBooking.title + ' · ' + roomBooking.detail + '. Visit the console to use your held session.',
  });
  if (resident && apartment.lease.unitId === '2b') {
    const latest = latestStudioSession(save);
    rows.push({
      id: '2b-recording', label: 'Recording corner · 2B', phase: apartment.studio ? 'ready' : 'setup',
      status: apartment.studio ? 'Ready when you are' : 'Optional setup',
      detail: apartment.studio
        ? latest?.recorded
          ? 'Last saved vocal take: ' + latest.title + '. Open the recording corner or Phone → Records to continue.'
          : latest
            ? 'Last saved session: ' + latest.title + '. Open the recording corner or Phone → Records to continue.'
            : 'Open the recording corner or Phone → Records when you want to make a take.'
        : apartment.movedIn.includes('boxes')
          ? 'Unpack the gear at the desk to set up recording.'
          : 'Bring the boxes in at your apartment door before unpacking the gear.',
    });
  }
  if (resident) {
    const laundry = laundryStatus(save, now);
    const amount = Number.isSafeInteger(laundry.loads) && laundry.loads > 0 ? laundry.loads : 0;
    const phase = laundry.phase;
    let status = 'Free machine';
    let detail = amount
      ? amount + ' ' + (amount === 1 ? 'load collected' : 'loads collected') + ' so far. A new wash-and-dry load is $' + LAUNDRY_PRICE + '.'
      : 'A wash-and-dry load is $' + LAUNDRY_PRICE + '. Use the machine in the 721 East laundry room.';
    if (phase === 'washing' || phase === 'drying') {
      status = phase === 'washing' ? 'Washer running' : 'Dryer running';
      detail = 'Ready ' + readyClock(laundry.now + laundry.remaining) + ' · about ' + laundry.remaining + ' in-game minutes left.';
    } else if (phase === 'washed') {
      status = 'Washer finished';
      detail = 'Transfer this load to the dryer. It is already paid for.';
    } else if (phase === 'dry') {
      status = 'Ready to collect';
      detail = 'Pick up this load from the dryer. No further payment.';
    }
    rows.push({id:'laundry', label:'Resident laundry', phase, status, detail});
  }
  if (resident && apartment.lease.unitId === '2b' && apartment.movedIn.includes('bed')) {
    const { energy } = readNeeds(save);
    rows.push({
      id:'rest', label:'Rest in 2B', phase:'available', status:'Optional · energy ' + Math.round(energy) + '/100',
      detail:'Rest using the bed in 2B. Nothing is started from this plan.',
    });
  }
  return { clock: readyClock(nowMinutes), rows };
}
