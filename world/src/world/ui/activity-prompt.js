/** Presentation adapter only: this cannot choose a purchase or start an activity.
 * Legacy prompt copy stays available for assistive tech and automation. */
const RACE=/\b(?:active fit|marathon|5k fun run|cycling 10k|5k race|race bib|water station)\b/i;
const ARENA=/\b(?:uptown arena|rooftop vip lounge|vip backstage|arena lift|residency set(?:list)?|arena show floor|take the stage|preflight soundcheck|join the arena)\b/i;
const FUEL=/\b(?:refuel|fuel\s*&\s*go|palmetto pump|fill the tank|fuel nozzle|gas pump|\$[\d.]+\/gal)\b/i;
const FOOD=/\b(?:diner|drive.thru|food counter|order|menu|dining table|meal|market checkout|tip|snack|trail mix|iced coffee|iced tea|carolina sips|night market grill|street wrap|espresso|grilled cheese|takeout|food truck|street vendor|rooftop vendor|farm supply)\b/i;
const SHOP=/\b(?:checkout|chest(?:er)? market|boutique|barbershop|salon|jewel(?:er|s|ry)|sneaker|808 kicks|retail rack|shop at the|browse the|shop counter|clothing rack|shopping rack|storefront|pay for groceries)\b/i;
const INPUT=/^press\s+e\s*(?:to\s+|[·—–:-]\s*)/i;
const HOLD=/^hold\s+e\b/i;
const GUIDE=/^(?:stop|walk|drive|follow|find|reach|return|go to|park|active fit\s*·\s*return)\b|\b(?:closed|back tomorrow|out of stock|unavailable|on the list|earn a|off route)\b/i;
const PRICE=/\$\d+(?:,\d{3})*(?:\.\d{1,2})?(?:\s*\/\s*(?:gal|night|ticket))?/;
export const ACTIVITY_ICONS=Object.freeze({
  shop:'M4 8h16l-1 12H5L4 8Zm4 1V6a4 4 0 0 1 8 0v3m-7 5h6',
  food:'M5 3v6a3 3 0 0 0 6 0V3M8 3v18M18 3c-3 3-3 7-3 10h4m0-10v18',
  fuel:'M4 21V4h8v17M3 21h10M6 7h4v5H6m6 3h2v3a2 2 0 0 0 4 0v-7l-2-2m0-3 4 4',
  race:'M4 21V4m0 1 4-1 4 2 4-2 4 2v10l-4-2-4 2-4-2-4 1m4-11v5m4-3v5m4-7v5',
  arena:'M4 20V8l8-4 8 4v12M2 20h20m-14-7h2m4 0h2m-6 7v-4h4v4',
});
const labels=Object.freeze({shop:'Shop',food:'Food',fuel:'Fuel',race:'Race',arena:'Arena'});
function priceOf(copy){return copy.match(PRICE)?.[0]?.replace(/\s+/g,'')||'';}
function notACharge(copy){
 return /\b(?:earn|payout|paid shift|guarantee|reward|collect pay|paycheck)\b/i.test(copy);
}
function extract(copy,price){
  let title=copy.replace(INPUT,'').trim();
  if(price)title=title.replace(/\s*\(\$\d[\d,.]*(?:\s*\/\s*\w+)?\)/,'').replace(PRICE,'').trim();
  const sections=title.split(/\s+·\s+/).map(t=>t.trim()).filter(Boolean);
  const product=price&&/\(\$[\d,.]+\)\s*$/.test(copy)&&sections.length>1 ? sections.at(-1) : sections[0];
  title=product?.replace(/^[—·:\s]+|[—·:\s]+$/g,'')||copy;
  title=title.charAt(0).toUpperCase()+title.slice(1);
  return title;
}

export function activityPrompt(text,{progress=null,kind}={}){
  const copy=typeof text==='string'?text.trim():'';
  if(!copy || progress!=null || kind==='hold' || HOLD.test(copy))return null;
  const action=INPUT.test(copy);
  const body=copy.replace(INPUT,'');
  const price=notACharge(body)?'':priceOf(body);
  const purchase=/^(?:buy|purchase|order|pay for|browse|shop)\b/i.test(body);
  const type=RACE.test(body)?'race':ARENA.test(body)?'arena':FUEL.test(body)?'fuel':
    /\bcheckout\b/i.test(body)?'shop':FOOD.test(body)?'food':SHOP.test(body)?'shop':
    action&&purchase&&price?'shop':null;
  if(!type)return null;
  const available=action&&kind!=='guide'&&!GUIDE.test(body);
  return {type,category:labels[type],title:extract(copy,price),price,available};
}

/** Options use only actual authored charges; never invent a price for entry. */
export function activityChoice(label,context={}){
  const title=String(label??'').trim();
  const heading=String(context.speaker??'')+' '+String(context.line??'');
  const price=notACharge(title)?'':priceOf(title);
  const inherited=activityPrompt('Press E to '+heading)?.type;
  if(!price&&!inherited)return null;
  const contextOwnsPrice=Boolean(inherited)||/^(?:buy|pay|order|tip|confirm|leave)\b/i.test(title);
  const type=inherited||(contextOwnsPrice?'shop':null);
  if(!type)return null;
  const visible=extract(title,price);
  return {type,title:visible,price,category:labels[type]};
}

export function activityIcon(type,doc=document){
  const ns='http://www.w3.org/2000/svg';
  const icon=doc.createElementNS(ns,'svg');
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor',
    'stroke-width':'1.65','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))icon.setAttribute(k,v);
  const path=doc.createElementNS(ns,'path');path.setAttribute('d',ACTIVITY_ICONS[type]||ACTIVITY_ICONS.shop);
  icon.append(path);return icon;
}
