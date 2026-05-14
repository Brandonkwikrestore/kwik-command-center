(function(){
  const TABLES=['NEGLECT_ENGINE','PIPELINE_ENGINE','BDM_ROUTE_MAP','ADMIN_CONTROL','REFERRAL_TRACKER','ACTIVITY_LOG'];
  const OWNERS={brandon:'Brandon Bynum',ben:'Ben Krejcarek'};
  const TERR={brandon:'IL',ben:'WI'};

  const MOCK={
    NEGLECT_ENGINE:[
      {id:'A1',account:'Alpha Mgmt',owner:'Brandon Bynum',territory:'IL',county:'Lake',vertical:'Property Mgmt',tier:'T1',health:'Neglected',days:18,nextAction:'2026-05-05'},
      {id:'A2',account:'Kenosha Realty',owner:'Ben Krejcarek',territory:'WI',county:'Kenosha',vertical:'Broker',tier:'T2',health:'At Risk',days:19,nextAction:'2026-05-06'}
    ],
    PIPELINE_ENGINE:[
      {id:'P1',account:'Alpha Mgmt',opportunity:'Oakwood 32-unit',owner:'Brandon Bynum',territory:'IL',county:'Lake',vertical:'Property Mgmt',tier:'T1',stage:'Quoted',value:42000,weight:0.55,daysSinceUpdate:9},
      {id:'P2',account:'Kenosha Realty',opportunity:'Racine HOA',owner:'Ben Krejcarek',territory:'WI',county:'Racine',vertical:'Broker',tier:'T2',stage:'Scheduled',value:18000,weight:0.7,daysSinceUpdate:3}
    ],
    BDM_ROUTE_MAP:[
      {id:'R1',account:'Alpha Mgmt',owner:'Brandon Bynum',territory:'IL',county:'Lake',routeZone:'IL-North',priority:'Priority 1'},
      {id:'R2',account:'Kenosha Realty',owner:'Ben Krejcarek',territory:'WI',county:'Kenosha',routeZone:'WI-East',priority:'Priority 2'}
    ],
    ADMIN_CONTROL:[
      {id:'I1',account:'Alpha Mgmt',owner:'Brandon Bynum',territory:'IL',issue:'Missing Next Action',status:'Open'},
      {id:'I2',account:'Kenosha Realty',owner:'Ben Krejcarek',territory:'WI',issue:'Pipeline Stalled',status:'Open'}
    ],
    REFERRAL_TRACKER:[
      {id:'RF1',owner:'Brandon Bynum',territory:'IL',source:'Broker',receivedDate:'2026-05-01',status:'Open'},
      {id:'RF2',owner:'Ben Krejcarek',territory:'WI',source:'Property Manager',receivedDate:'2026-05-03',status:'Won'}
    ],
    ACTIVITY_LOG:[]
  };

  const state={mode:'director',page:'executive',filters:{owner:'',territory:'',county:'',vertical:'',tier:'',health:'',stage:'',routeZone:''}};
  const pages=[
    {id:'executive',label:'Executive Dashboard'},{id:'brandon',label:'Brandon IL Dashboard'},{id:'ben',label:'Ben WI Dashboard'},
    {id:'neglect',label:'Neglect Queue'},{id:'pipeline',label:'Pipeline Board'},{id:'route',label:'Route Planner'},
    {id:'admin',label:'Admin Cleanup Queue'},{id:'referrals',label:'Referral Tracker'},{id:'account',label:'Account Detail View'}
  ];

  function init(mode){ state.mode=mode||'director'; setDefaults(); renderShell(); renderPage(); }
  function setDefaults(){
    if(state.mode==='brandon'){state.filters.owner=OWNERS.brandon;state.filters.territory='IL';state.page='brandon';}
    else if(state.mode==='ben'){state.filters.owner=OWNERS.ben;state.filters.territory='WI';state.page='ben';}
    else {state.filters.owner='';state.filters.territory='';state.page='executive';}
  }
  function health(t,d){if(t==='T1')return d>=15?'Neglected':d>=8?'At Risk':'Active';if(t==='T2')return d>=31?'Neglected':d>=15?'At Risk':'Active';return d>=61?'Neglected':d>=31?'At Risk':'Active';}
  function stalled(p){return ['Identified','Engaged','Opportunity Created','Scheduled','Quoted','Active Job'].includes(p.stage) && p.daysSinceUpdate>7;}
  function priority(healthV,tier,p){if(healthV==='Neglected'&&tier==='T1')return 'Priority 1';if(stalled(p))return 'Priority 1';if(healthV==='At Risk'&&tier==='T1')return 'Priority 2';if(healthV==='Neglected'&&tier==='T2')return 'Priority 2';if(tier==='T3')return 'Priority 4';return 'Priority 3';}

  function viewRows(rows){return rows.filter(r=>{
    const f=state.filters;
    return (!f.owner||r.owner===f.owner)&&(!f.territory||r.territory===f.territory)&&(!f.county||r.county===f.county)&&(!f.vertical||r.vertical===f.vertical)&&(!f.tier||r.tier===f.tier)&&(!f.health||r.health===f.health)&&(!f.stage||r.stage===f.stage)&&(!f.routeZone||r.routeZone===f.routeZone);
  });}

  function renderShell(){
    const m=document.getElementById('controlLayerMount'); if(!m) return;
    m.innerHTML=`<div class='cl-wrap'><div class='cl-header'><div><div class='cl-title'>BDM Control Interface</div><div class='cl-sub'>Found. Chosen. Remembered. · Territory control · Relationship-to-revenue visibility</div></div><div class='cl-badges'>${TABLES.map(t=>`<span>${t}</span>`).join('')}</div></div>
      <div class='cl-nav'>${pages.map(p=>`<button data-page='${p.id}' class='${state.page===p.id?'on':''}'>${p.label}</button>`).join('')}</div>
      <div class='cl-filters'>${filterSelect('owner','BDM Owner',['',OWNERS.brandon,OWNERS.ben,'Daniel Falese'])}${filterSelect('territory','Territory',['','IL','WI'])}${filterSelect('county','County',['','Lake','McHenry','Kane','Kenosha','Racine','Milwaukee'])}${filterSelect('vertical','Vertical',['','Broker','Property Mgmt','Commercial'])}${filterSelect('tier','Tier',['','T1','T2','T3'])}${filterSelect('health','Health Status',['','Active','At Risk','Neglected','Stalled'])}${filterSelect('stage','Pipeline Stage',['','Identified','Engaged','Opportunity Created','Scheduled','Quoted','Active Job','Closed Won','Closed Lost'])}${filterSelect('routeZone','Route Zone',['','IL-North','WI-East'])}</div>
      <div id='cl-page'></div></div>`;

    m.querySelectorAll('.cl-nav button').forEach(b=>b.onclick=()=>{state.page=b.dataset.page;m.querySelectorAll('.cl-nav button').forEach(x=>x.classList.remove('on'));b.classList.add('on');renderPage();});
    m.querySelectorAll('.cl-filters select').forEach(s=>s.onchange=()=>{state.filters[s.dataset.key]=s.value;renderPage();});
  }
  function filterSelect(key,label,opts){return `<label>${label}<select data-key='${key}'>${opts.map(o=>`<option ${state.filters[key]===o?'selected':''}>${o}</option>`).join('')}</select></label>`;}

  function renderPage(){
    const el=document.getElementById('cl-page'); if(!el) return;
    const neg=MOCK.NEGLECT_ENGINE.map(r=>({...r,health:health(r.tier,r.days)}));
    const pipe=MOCK.PIPELINE_ENGINE.map(p=>({...p,health:stalled(p)?'Stalled':'Active'}));
    const vNeg=viewRows(neg),vPipe=viewRows(pipe),vRoute=viewRows(MOCK.BDM_ROUTE_MAP),vAdmin=viewRows(MOCK.ADMIN_CONTROL),vRef=viewRows(MOCK.REFERRAL_TRACKER);

    const cards=`<div class='cl-cards'>${card('Total Accounts',vNeg.length)}${card('Active Accounts',vNeg.filter(r=>r.health==='Active').length)}${card('At Risk',vNeg.filter(r=>r.health==='At Risk').length)}${card('Neglected',vNeg.filter(r=>r.health==='Neglected').length)}${card('Pipeline Value','$'+vPipe.reduce((a,b)=>a+b.value,0).toLocaleString())}${card('Weighted Pipeline','$'+Math.round(vPipe.reduce((a,b)=>a+b.value*b.weight,0)).toLocaleString())}${card('Overdue Actions',vNeg.filter(r=>new Date(r.nextAction)<new Date()).length)}${card('T1 Neglected',vNeg.filter(r=>r.health==='Neglected'&&r.tier==='T1').length)}${card('Referrals This Month',vRef.length)}${card('Admin Issues Open',vAdmin.filter(i=>i.status==='Open').length)}</div>`;

    if(['executive','brandon','ben'].includes(state.page)){
      el.innerHTML=cards + section('Today’s Required Actions',list(vNeg.filter(r=>r.health!=='Active').map(r=>`${r.account} · ${r.health} · ${priority(r.health,r.tier,{daysSinceUpdate:0,stage:''})}`))) +
        `<div class='cl-split'>${section('Neglected / At-Risk Accounts',table(['Account','Tier','Health','Days'],vNeg.map(r=>[r.account,r.tier,badge(r.health),r.days])))}${section('Pipeline Opportunities',table(['Opportunity','Stage','Health','Value'],vPipe.map(p=>[p.opportunity,p.stage,badge(p.health),'$'+p.value.toLocaleString()])))}</div>`+
        `<div class='cl-split'>${section('Route Priorities & Territory Coverage',table(['Account','Territory','Route Zone','Priority'],vRoute.map(r=>[r.account,r.territory,r.routeZone,r.priority])))}${section('Admin Cleanup Queue',table(['Account','Issue','Owner','Status'],vAdmin.map(i=>[i.account,i.issue,i.owner,i.status])))}</div>`+
        section('Referral Tracking',table(['Source','Owner','Territory','Status'],vRef.map(r=>[r.source,r.owner,r.territory,r.status])));
      return;
    }
    if(state.page==='neglect') return el.innerHTML=section('Neglect Queue',table(['Account','Owner','Tier','Health','Days','Next Action'],vNeg.map(r=>[linkAcct(r),r.owner,r.tier,badge(r.health),r.days,r.nextAction])));
    if(state.page==='pipeline') return el.innerHTML=section('Pipeline Board',table(['Opportunity','Account','Stage','Health','Value','Weighted'],vPipe.map(p=>[p.opportunity,p.account,p.stage,badge(p.health),'$'+p.value.toLocaleString(),'$'+Math.round(p.value*p.weight).toLocaleString()])));
    if(state.page==='route') return el.innerHTML=section('Route Map / Planner',table(['Account','Owner','Territory','County','Route Zone','Priority'],vRoute.map(r=>[r.account,r.owner,r.territory,r.county,r.routeZone,r.priority])));
    if(state.page==='admin') return el.innerHTML=section('Admin Cleanup Queue',table(['Issue ID','Account','Issue','Owner','Territory','Status'],vAdmin.map(i=>[i.id,linkAcct(i),i.issue,i.owner,i.territory,i.status])));
    if(state.page==='referrals') return el.innerHTML=section('Referral Tracker',table(['Referral ID','Source','Owner','Territory','Date','Status'],vRef.map(r=>[r.id,r.source,r.owner,r.territory,r.receivedDate,r.status])));
    if(state.page==='account') return renderAccountDetail(vNeg,vPipe,vAdmin,vRoute,vRef);
  }
  function renderAccountDetail(vNeg,vPipe,vAdmin,vRoute,vRef){
    const pick=vNeg[0];
    if(!pick) return document.getElementById('cl-page').innerHTML=section('Account Detail View','No account available with current filters.');
    document.getElementById('cl-page').innerHTML=section('Account Detail View',
      `<div class='cl-acct'><h3>${pick.account}</h3><p>${pick.owner} · ${pick.territory} · ${pick.county} · ${pick.tier}</p><p>Health: ${badge(pick.health)} · Days Since Touch: ${pick.days}</p>
      ${section('Pipeline',table(['Opportunity','Stage','Value'],vPipe.filter(p=>p.account===pick.account).map(p=>[p.opportunity,p.stage,'$'+p.value.toLocaleString()]))) }
      ${section('Admin Issues',table(['Issue','Status'],vAdmin.filter(a=>a.account===pick.account).map(a=>[a.issue,a.status]))) }
      ${section('Route Coverage',table(['Zone','Priority'],vRoute.filter(r=>r.account===pick.account).map(r=>[r.routeZone,r.priority]))) }
      ${section('Referrals',table(['Source','Status'],vRef.filter(r=>r.owner===pick.owner).map(r=>[r.source,r.status]))) }
      </div>`);
  }

  function card(l,v){return `<div class='cl-card'><div class='n'>${v}</div><div class='l'>${l}</div></div>`}
  function section(t,b){return `<div class='cl-sec'><div class='h'>${t}</div><div class='b'>${typeof b==='string'?b:b}</div></div>`}
  function list(items){return items.length?`<ul>${items.map(i=>`<li>${i}</li>`).join('')}</ul>`:'No urgent actions for current filters.'}
  function badge(v){return `<span class='cl-badge ${v.replace(/\s/g,'-')}'>${v}</span>`}
  function linkAcct(r){return `<a href='#' onclick="event.preventDefault();window.BDMControlLayerUI.openAccount('${r.account}')">${r.account}</a>`}
  function table(h,rows){return `<table><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`}
  function openAccount(name){state.filters={...state.filters};state.page='account';renderShell();renderPage();}

  window.BDMControlLayerUI={init,openAccount};
})();
