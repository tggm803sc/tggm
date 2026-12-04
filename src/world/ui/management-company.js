import './management-company.css';
import { h } from '../../ui/dom.js';
import { COMPANY_TYPES, MANAGEMENT_CANDIDATES, managementSummary } from '../management.js';
const money=n=>'$'+Math.max(0,Math.round(Number(n)||0)).toLocaleString('en-US');
export function mountManagementCompany(root,save,{onAction=()=>{},onBack=()=>{}}={}) {
 const s=managementSummary(save,{day:save?.world?.day??1}),screen=h('div',{class:'w-management-screen'});
 screen.appendChild(h('header',{class:'w-management-header'},
  h('button',{class:'w-btn ghost',type:'button',text:'← Back to TGG World',onclick:onBack}),
  h('div',{class:'w-management-brand'},h('span',{class:'w-kicker',text:'TGG WORLD · PLAYER-OWNED BUSINESS'}),h('h1',{text:'Management Company'}),h('p',{text:'Build your own operation, hire a real team and grow your entertainment business.'})),
  h('span',{class:'w-management-wallet',text:money(s.cash)})));
 if(!s.company){
  const name=h('input',{class:'w-management-input',type:'text',maxlength:'36',placeholder:'Your company name','aria-label':'Company name'});
  const type=h('select',{class:'w-management-input','aria-label':'Company type'},COMPANY_TYPES.map(x=>h('option',{value:x.id},x.name)));
  screen.appendChild(h('section',{class:'w-management-panel w-management-create'},h('span',{class:'w-kicker',text:'START YOUR OWN COMPANY'}),h('h2',{text:'Your name on the door'}),h('p',{text:'Register your first company for $250. You keep ownership, control and company revenue.'}),name,type,h('p',{class:'w-management-muted',text:COMPANY_TYPES[0].pitch}),h('button',{class:'w-btn primary',type:'button',text:'Register company · $250',onclick:()=>onAction('create',{name:name.value,type:type.value})})));
 } else {
  const c=s.company;
  screen.appendChild(h('section',{class:'w-management-company-card'},
   h('div',{},h('span',{class:'w-kicker',text:'YOUR COMPANY · 100% PLAYER OWNED'}),h('h2',{text:c.name}),h('p',{text:s.companyType?.name||'Entertainment company'}),h('span',{class:'w-management-focus',text:(s.companyType?.focus||[]).join(' · ')})),
   h('div',{class:'w-management-company-stats'},h('article',{},h('span',{text:'COMPANY REVENUE'}),h('strong',{text:money(c.revenue)})),h('article',{},h('span',{text:'COMPLETED GIGS'}),h('strong',{text:String(c.gigsCompleted||0)})),h('article',{},h('span',{text:'WEEKLY PAYROLL'}),h('strong',{text:money(s.weeklyPayroll)})),h('article',{},h('span',{text:'PAYROLL DUE'}),h('strong',{text:money(s.payrollDue)}))),
   h('p',{class:'w-management-muted',text:s.payrollDue?'Payroll is overdue. Keep cash available to settle your team.':'Payroll is due every seven in-game days. Unpaid wages remain due; staff are never silently removed.'})));
  screen.appendChild(h('section',{class:'w-management-section'},h('div',{class:'w-management-section-head'},h('div',{},h('span',{class:'w-kicker',text:'YOUR ROSTER'}),h('h2',{text:'The people behind the business'})),h('span',{class:'w-management-count',text:s.staff.length+' / '+MANAGEMENT_CANDIDATES.length+' hired'})),
   s.staff.length?h('div',{class:'w-management-grid'},s.staff.map(m=>h('article',{class:'w-management-staff hired'},h('span',{class:'w-management-role',text:m.candidate.title}),h('h3',{text:m.candidate.name}),h('p',{text:m.candidate.effect}),h('span',{class:'w-management-pay',text:money(m.candidate.weeklyPay)+' / week'}),h('button',{class:'w-btn ghost',type:'button',text:'Release from team',onclick:()=>onAction('fire',{staffId:m.id})})))):h('p',{class:'w-management-muted',text:'Your office is open, but the chairs are empty. Hire your first team member below.'})));
  screen.appendChild(h('section',{class:'w-management-section'},h('div',{class:'w-management-section-head'},h('div',{},h('span',{class:'w-kicker',text:'AVAILABLE INDUSTRY PROFESSIONALS'}),h('h2',{text:'Build your team'}))),
   h('div',{class:'w-management-grid'},s.candidates.map(x=>h('article',{class:'w-management-staff'},h('span',{class:'w-management-role',text:x.title}),h('h3',{text:x.name}),h('p',{text:x.effect}),h('div',{class:'w-management-costs'},h('span',{},h('b',{text:money(x.signingCost)}),' signing fee'),h('span',{},h('b',{text:money(x.weeklyPay)}),' weekly')),h('button',{class:'w-btn primary',type:'button',text:'Hire '+x.name,onclick:()=>onAction('hire',{candidateId:x.id})}))))));
 }
 screen.appendChild(h('footer',{class:'w-management-footer'},h('p',{text:'Company and staff bonuses apply to completed paid career gigs only. Story rewards, master royalties and unrelated cash sources are not multiplied.'}),h('p',{text:'This player-owned business is separate from Agency HQ (TGG’s AI development workforce) and outside talent representation.'})));
 root.appendChild(screen);
}
