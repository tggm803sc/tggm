import { h } from '../../ui/dom.js';
import { SOCIAL_GIFT_COST,STUDIO_DUO_XP } from '../crew-chemistry.js';

/** Appearance only. The caller is the same transaction as real crew hangouts. */
export function renderCrewChemistry(view,contactId,act) {
  if (!view) return null;
  const family=view.role==='family';
  const fire=(kind,options)=>act('crewChemistry',{kind,contactId,...options});
  const button=(text,kind,options,disabled=false) => h('button',{
    type:'button',class:'w-btn',disabled,text,onclick:()=>fire(kind,options),'data-chemistry-action':kind,
  });
  const section=h('section',{
    class:'w-contact-card','aria-label':'Crew chemistry','data-crew-chemistry':contactId,
  });
  section.append(
    h('div',{},h('h4',{text:'Crew chemistry'}),
      h('p',{class:'w-phone-sub','data-chemistry-standing':'',text:
        (family?`Family bond ${view.familyBond}/8`:`Friendship ${view.friendship}/8`)+
        ` · Loyalty ${view.loyalty}/6 · ${view.meetups} shared meetup${view.meetups===1?'':'s'}`}),
      h('p',{class:'w-phone-sub',text:'Meet up in person to build a bond. Pickup and studio rides build loyalty. Industry standing is separate.'})),
    h('div',{class:'w-phone-actions'},button('Check in locally','checkin',{},!view.checkin)),
  );
  if (view.canGift) {
    const gift=h('details',{},h('summary',{text:`Offer notebook · ${SOCIAL_GIFT_COST} credits`}),
      h('p',{class:'w-phone-sub',text:'One-time gift. No obligation or romance reward.'}),
      button(`Confirm gift · ${SOCIAL_GIFT_COST} credits`,'gift',{confirm:true}));
    section.append(gift);
  } else if (view.gift) section.append(h('p',{class:'w-phone-sub',text:'Notebook already given.'}));
  if (view.canRemember) section.append(button('Keep family recipe note','remember'));
  else if (view.keepsake) section.append(h('p',{class:'w-phone-sub',text:'Family keepsake · recipe note'}));
  if (!family) section.append(h('p',{class:'w-phone-sub','data-crew-duo':'',text:view.duoPending
    ? `Duo ready · save a fresh Studio 808 take today or tomorrow for ${STUDIO_DUO_XP} producer XP once.`
    : view.duoReady ? 'Duo unlocked · complete a Studio 808 ride together to set up a session.'
    : 'Studio duo needs 3 friendship and 2 loyalty.'}));
  if (view.adultPeer) {
    const decisions=h('div',{class:'w-phone-actions','data-chemistry-romance':view.romance});
    if (view.romance==='dismissed') decisions.append(h('p',{class:'w-phone-sub',text:'Friendship only. No more romantic prompts.'}));
    else if (view.romance==='partner') decisions.append(h('p',{class:'w-phone-sub',text:'Dating by mutual choice.'}),button('Return to friendship','end'));
    else {
      const offered=view.romance==='offered';
      if (offered) decisions.append(h('p',{class:'w-phone-sub',text:'Rowan: “I’d like to go on a date too, if you still want to.”'}));
      if (view.canAsk || offered && view.free) {
        const affirmation=h('input',{type:'checkbox'});
        const label=h('label',{},affirmation,' My in-game character is an adult');
        const choice=button(offered?'Agree to date':'Ask about a date',offered?'accept':'ask',
          {playingAdult:true,confirm:offered},true);
        affirmation.addEventListener('change',()=>{choice.disabled=!affirmation.checked;});
        decisions.append(label,choice);
      } else if (!offered) decisions.append(h('p',{class:'w-phone-sub',text:'Optional adult dating opens after two real meetups and 3 friendship.'}));
      decisions.append(button(offered?'Decline, stay friends':'Keep it platonic',offered?'decline':'dismiss'));
    }
    section.append(decisions,h('p',{class:'w-phone-sub',text:'Relationship choices only. Physical move-ins and birthday events are not available here.'}));
  }
  return section;
}
