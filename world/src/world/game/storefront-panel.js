import { STOREFRONT_BUSINESSES, storefrontBusiness } from '../storefront-empire.js';

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}
const money = value => '$' + Number(value || 0).toLocaleString('en-US');
function button(label, click) {
  const el = node('button', label, 'w-phone-action');
  el.type = 'button';
  el.addEventListener('click', click);
  return el;
}

export function renderStorefrontPanel({ data, act }) {
  const view = data.storefronts;
  const wrap = node('section', null, 'w-phone-section');
  wrap.setAttribute('aria-label', 'Storefront Empire');
  wrap.append(node('h3', 'Storefront Empire'),
    node('p', 'Buy shops or an Uptown home with in-game cash. Home leases are managed in Property Empire.', 'w-fineprint'));
  if (!view) return wrap;
  const status = node('p', null, 'w-fineprint');
  status.setAttribute('role', 'status');
  wrap.append(node('p', 'Career cash ' + money(view.cash), 'w-phone-sub'), status);
  const payDue = view.properties.reduce((sum, offer) => sum + (offer.owned?.pending || 0), 0);
  if (payDue) wrap.append(button('Post ' + money(payDue) + ' storefront income', () => {
    const result = act('storefront', { kind:'collect' });
    status.textContent = result?.line || result?.reason || '';
  }));
  for (const offer of view.properties) {
    const card = node('section', null, 'w-phone-card');
    card.dataset.storefront = offer.id;
    card.append(node('h4', offer.name));
    if (offer.owned) {
      const business = storefrontBusiness(offer.owned.business);
      const tenant = offer.residence && data.propertyEmpire?.properties?.find(row=>row.id===offer.id)?.mode==='rent';
      card.append(node('p', business.name + ' · Owned'), node('p',
        offer.residence ? `See Property Empire for weekly rent · ${offer.owned.furnishings} furnishings`
          : `${money(business.income)} / day · ${money(offer.owned.lifetime)} lifetime · ${offer.owned.furnishings} furnishings`, 'w-fineprint'));
      if(tenant) card.append(node('p','Tenant in residence. Manage the lease in Property Empire.','w-fineprint'));
      else if (view.inside === offer.id) {
        card.append(button('Open Build / Buy Pro', () => act('storefront', { kind:'build', id:offer.id })));
      } else {
        const visit = button('Visit ' + offer.name, () => act('storefront', { kind:'visit', id:offer.id }));
        visit.disabled = !view.canVisit;
        card.append(visit);
        if (!view.canVisit) card.append(node('p', 'Visit from the Meridian district while on foot in free roam.', 'w-fineprint'));
      }
    } else if (offer.residence) {
      card.append(node('p', 'Private home · ' + money(offer.price) + ' one-time purchase', 'w-fineprint'));
      if (offer.locked) {
        card.append(node('p', 'Collect your Apartment 2B keys to unlock this property.', 'w-fineprint'));
      } else {
        const quote = node('div');
        const review = button('Review penthouse purchase', () => {
          quote.replaceChildren(node('p', `Buy at ${money(offer.price)}? Your 2B lease and belongings stay as they are.`));
          const buy = button('Confirm penthouse purchase · ' + money(offer.price), () => {
            const result = act('storefront', { kind:'purchase', id:offer.id, business:'residence', total:offer.price, confirm:true });
            status.textContent = result?.line || result?.reason || '';
          });
          buy.disabled = Number(view.cash) < offer.price;
          quote.append(buy, button('Cancel purchase', () => quote.replaceChildren()));
        });
        card.append(review, quote);
      }
    } else {
      card.append(node('p', 'Vacant · ' + money(offer.price) + ' before fit-out', 'w-fineprint'));
      const choices = node('select', null, 'w-phone-action');
      choices.setAttribute('aria-label', 'Business at ' + offer.name);
      for (const business of STOREFRONT_BUSINESSES) {
        const option = node('option', business.name + ' · ' + money(business.setup) + ' fit-out');
        option.value = business.id;
        choices.append(option);
      }
      const quote = node('div');
      const showQuote = () => {
        const business = storefrontBusiness(choices.value);
        const total = offer.price + business.setup;
        quote.replaceChildren(node('p', `Close at ${money(total)} total? ${business.name} pays ${money(business.income)} each city day.`));
        const confirm = button('Confirm purchase · ' + money(total), () => {
          const result = act('storefront', { kind:'purchase', id:offer.id, business:business.id, total, confirm:true });
          status.textContent = result?.line || result?.reason || '';
        });
        confirm.disabled = Number(view.cash) < total;
        quote.append(confirm, button('Cancel purchase', () => quote.replaceChildren()));
      };
      choices.addEventListener('change', () => quote.replaceChildren());
      card.append(choices, button('Review purchase', showQuote), quote);
    }
    wrap.append(card);
  }
  return wrap;
}
