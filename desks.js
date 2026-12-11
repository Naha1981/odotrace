/* CarTruth desks — Deal desk and Buy desk.
   Client side only. No network calls, no keys, no backend. */
(function(){
'use strict';

/* ============================================================
   1. shared: numbers, dates, storage, the vehicle record
   ============================================================ */

var TODAY = (function(){
  var d = new Date();
  return d.getFullYear() + '-' + ('0'+(d.getMonth()+1)).slice(-2) + '-' + ('0'+d.getDate()).slice(-2);
})();

function n0(v){ return Math.round(Number(v)||0); }
function grp(n){
  var v = Math.round(Number(n)||0), s = Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g,' ');
  return (v<0?'-':'')+s;
}
function money(n){ return moneySigned(n); }
function moneySigned(n){
  var v = n0(n);
  return (v<0?'-':'')+'R '+grp(Math.abs(v));
}
function pct(v){ var n=Number(v); if(!isFinite(n)) return ''; return (Math.round(n*100)/100).toString().replace('.',',')+'%'; }
function esc(s){
  return String(s==null?'':s).replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; });
}
function parseD(iso){ var t = Date.parse(String(iso)+'T00:00:00'); return isNaN(t)?null:t; }
function fmtD(iso){
  var t = parseD(iso); if(t===null) return '';
  var d = new Date(t);
  return d.getDate()+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]+' '+d.getFullYear();
}
function daysTo(iso){
  var t = parseD(iso); if(t===null) return null;
  var b = parseD(TODAY);
  return Math.round((t-b)/86400000);
}
function daysWord(n){
  if(n===null) return '';
  if(n===0) return 'today';
  if(n>0) return 'in '+n+(n===1?' day':' days');
  var a=-n; return a+' '+(a===1?'day':'days')+' ago';
}

var LS = 'cartruth.v1';
function readAll(){ try{ return JSON.parse(localStorage.getItem(LS)||'{}')||{}; }catch(e){ return {}; } }
function writeAll(o){ try{ localStorage.setItem(LS, JSON.stringify(o)); }catch(e){} }
var store = {
  get: function(k,d){ var a=readAll(); return (a[k]===undefined||a[k]===null)?d:a[k]; },
  set: function(k,v){ var a=readAll(); a[k]=v; writeAll(a); },
  del: function(k){ var a=readAll(); delete a[k]; writeAll(a); }
};

/* one vehicle record, shared by both desks and by OdoTrace */
function vehicle(){
  var v = store.get('vehicle',{}) || {};
  return v;
}
function setVehicle(patch){
  var v = vehicle(), k;
  for(k in patch){ if(Object.prototype.hasOwnProperty.call(patch,k) && patch[k]!==undefined && patch[k]!=='') v[k]=patch[k]; }
  v.updated = new Date().toISOString();
  store.set('vehicle', v);
  return v;
}
function appState(){ try{ return (typeof window!=='undefined' && window.state) ? window.state : null; }catch(e){ return null; } }
function appReadings(){ var s=appState(); return (s && s.readings && s.readings.length) ? s.readings.length : 0; }
function appWalk(){ var s=appState(); return (s && s.walk) ? s.walk : {}; }
function appSave(){ try{ if(typeof window.save==='function') window.save(); }catch(e){} }
function appWalkRender(){ try{ if(typeof window.renderWalk==='function') window.renderWalk(); }catch(e){} }

/* figure status: where it came from, when it was confirmed, when it stops being true */
function statusOf(f){
  var has = f && f.v!=='' && f.v!==null && f.v!==undefined && !(typeof f.v==='number' && !isFinite(f.v));
  if(!has) return {k:'empty', label:'No figure', tone:'c-empty'};
  var d = f.val ? daysTo(f.val) : null;
  if(d!==null && d<0) return {k:'expired', label:'Expired '+fmtD(f.val), tone:'c-red'};
  if(f.src && f.val) return {k:'ok', label:'Confirmed', tone:'c-ok'};
  if(f.src && !f.val) return {k:'noexp', label:'No expiry set', tone:'c-quiet'};
  return {k:'unconfirmed', label:'No source', tone:'c-amber'};
}
function chip(f){
  var s = statusOf(f);
  return '<span class="dchip '+s.tone+'"><span class="dt"></span>'+esc(s.label)+'</span>';
}
function metaLine(f){
  var bits = [];
  if(f && f.src) bits.push(f.src);
  if(f && f.conf) bits.push('confirmed '+fmtD(f.conf));
  if(f && f.val) bits.push('valid to '+fmtD(f.val));
  return bits.join(' \u00b7 ');
}
function numIn(v){ var s=String(v==null?'':v).replace(/[^\d.-]/g,''); if(s===''||s==='-') return ''; var n=Number(s); return isFinite(n)?n:''; }

/* clipboard */
function flash(btn, msg){
  if(!btn) return;
  var t = btn.getAttribute('data-label') || btn.textContent;
  btn.setAttribute('data-label', t);
  btn.textContent = msg;
  setTimeout(function(){ btn.textContent = t; }, 1900);
}
function copyText(text, btn){
  function ok(){ flash(btn,'Copied'); }
  function fallback(){
    try{
      var ta=document.createElement('textarea');
      ta.value=text; ta.setAttribute('readonly',''); ta.style.position='fixed'; ta.style.top='-1000px';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
      ok();
    }catch(e){ flash(btn,'Copy failed'); }
  }
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(ok, fallback);
  } else fallback();
}
function download(name, text, mime){
  try{
    var blob = new Blob([text], {type:mime||'application/pdf'});
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function(){ document.body.removeChild(a); URL.revokeObjectURL(url); }, 1200);
    return true;
  }catch(e){ return false; }
}

/* ============================================================
   2. PDF writer: a one-page sheet, no library, no network
   ============================================================ */

var HW = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
var HB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
function ascii(s){
  return String(s==null?'':s)
    .replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"')
    .replace(/[\u2013\u2014]/g,'-').replace(/\u00b7/g,'-').replace(/\u2026/g,'...')
    .replace(/[\u00a0\u2007\u202f]/g,' ')
    .replace(/[^\x20-\x7E]/g,'');
}
function tw(s, size, bold){
  s = ascii(s);
  var t = 0, i, c;
  for(i=0;i<s.length;i++){ c=s.charCodeAt(i); t += (c>=32 && c<=126) ? (bold?HB:HW)[c-32] : 556; }
  return t*size/1000;
}
function pesc(s){
  return ascii(s).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
}
function fx(n){ return (Math.round(n*100)/100).toFixed(2); }

function pdfBytes(spec){
  var W=595.28, H=841.89, M=46, CW=W-M*2;
  var pages=[[]], cur=pages[0], y=H-M, pageNo=1;
  function op(s){ cur.push(s); }
  function newPage(){ cur=[]; pages.push(cur); y=H-M; pageNo++; }
  function need(h){ if(y-h < M+34) newPage(); }
  function line(x1,y1,x2,y2,w,g){
    op(fx(w)+' w '+(g===undefined?0.85:g)+' G '+fx(x1)+' '+fx(y1)+' m '+fx(x2)+' '+fx(y2)+' l S');
  }
  function fill(x,yy,w,h,g){ op(fx(g)+' g '+fx(x)+' '+fx(yy)+' '+fx(w)+' '+fx(h)+' re f 0 g'); }
  function txt(x,yy,s,size,bold,g){
    op('BT '+(bold?'/F2':'/F1')+' '+size+' Tf '+(g===undefined?0:g)+' g 1 0 0 1 '+fx(x)+' '+fx(yy)+' Tm ('+pesc(s)+') Tj ET');
  }
  function txtR(xRight,yy,s,size,bold,g){ txt(xRight-tw(s,size,bold), yy, s, size, bold, g); }
  function wrap(s, size, bold, width){
    var words = ascii(s).split(/\s+/), lines=[], line='', i;
    for(i=0;i<words.length;i++){
      var t = line ? line+' '+words[i] : words[i];
      if(tw(t,size,bold) > width && line){ lines.push(line); line = words[i]; }
      else line = t;
    }
    if(line) lines.push(line);
    return lines;
  }

  /* header */
  txt(M, y-17, spec.brand||'CarTruth', 19, true);
  txt(M, y-31, (spec.sub||'').toUpperCase(), 8, false, 0.42);
  var mline = spec.meta||[], i;
  for(i=0;i<mline.length;i++) txtR(W-M, y-17-i*11, mline[i], 8, false, 0.35);
  line(M, y-40, W-M, y-40, 1.3, 0.1);
  y -= 58;
  if(spec.title){ txt(M, y, spec.title, 13.5, true); y -= 17; }
  if(spec.subtitle){ txt(M, y, spec.subtitle, 8.5, false, 0.4); y -= 14; }

  /* sections */
  (spec.sections||[]).forEach(function(sec){
    need(34);
    y -= 8;
    txt(M, y, (sec.h||'').toUpperCase(), 8, true, 0.42);
    y -= 6; line(M, y, W-M, y, 0.6, 0.8); y -= 13;
    (sec.rows||[]).forEach(function(r){
      var h = r.m ? 24 : 14.5;
      need(h+2);
      if(r.st){ line(M, y+11, W-M, y+11, 0.9, 0.2); }
      txt(M, y, r.l, r.st?10:9.5, !!r.st);
      txtR(W-M, y, r.v, r.st?11:9.5, !!r.st);
      if(r.m){ txt(M, y-9, r.m, 7.2, false, 0.45); }
      y -= h;
    });
  });

  /* the two big numbers */
  if(spec.big && spec.big.length){
    need(72);
    y -= 6;
    var bw = (CW-12)/spec.big.length, bx = M, k;
    for(k=0;k<spec.big.length;k++){
      var b = spec.big[k];
      fill(bx, y-46, bw, 46, 0.955);
      txt(bx+11, y-15, (b.l||'').toUpperCase(), 7.2, true, 0.4);
      txt(bx+11, y-35, b.v, 15.5, true);
      bx += bw+12;
    }
    y -= 60;
  }

  /* flags */
  (spec.flags||[]).forEach(function(f){
    var ls = wrap(f, 7.8, false, CW-14);
    need(ls.length*9.5+10);
    y -= 4;
    fill(M, y-8-ls.length*9.5+4, CW, ls.length*9.5+7, 0.97);
    ls.forEach(function(l, idx){ txt(M+7, y-idx*9.5, l, 7.8, false, 0.45); });
    y -= ls.length*9.5+10;
  });

  /* notes */
  if(spec.notes && spec.notes.length){
    need(20);
    y -= 12; line(M, y+8, W-M, y+8, 0.5, 0.85);
    spec.notes.forEach(function(n){
      var ls = wrap(n, 7, false, CW);
      need(ls.length*8.6);
      ls.forEach(function(l){ txt(M, y, l, 7, false, 0.42); y -= 8.6; });
    });
  }

  /* footer on every page */
  pages.forEach(function(pg, idx){
    var fy = M-16;
    pg.push('0.6 w 0.85 G '+fx(M)+' '+fx(fy+14)+' m '+fx(W-M)+' '+fx(fy+14)+' l S');
    pg.push('BT /F1 6.6 Tf 0.45 g 1 0 0 1 '+fx(M)+' '+fx(fy)+' Tm ('+pesc(spec.foot||'')+') Tj ET');
    if(pages.length>1){
      var pn = 'Page '+(idx+1)+' of '+pages.length;
      pg.push('BT /F1 6.6 Tf 0.45 g 1 0 0 1 '+fx(W-M-tw(pn,6.6,false))+' '+fx(fy)+' Tm ('+pesc(pn)+') Tj ET');
    }
  });

  /* assemble */
  var objs=[], n=pages.length, pageStart=5, contentStart=pageStart+n, kids=[], ii;
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  for(ii=0;ii<n;ii++) kids.push((pageStart+ii)+' 0 R');
  objs.push('<< /Type /Pages /Count '+n+' /Kids ['+kids.join(' ')+'] >>');
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  for(ii=0;ii<n;ii++){
    objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+fx(W)+' '+fx(H)+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(contentStart+ii)+' 0 R >>');
  }
  for(ii=0;ii<n;ii++){
    var st = pages[ii].join('\n');
    objs.push('<< /Length '+st.length+' >>\nstream\n'+st+'\nendstream');
  }
  var out='%PDF-1.4\n', offs=[], o;
  for(ii=0;ii<objs.length;ii++){ offs.push(out.length); out += (ii+1)+' 0 obj\n'+objs[ii]+'\nendobj\n'; }
  var xref = out.length;
  out += 'xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n';
  for(ii=0;ii<objs.length;ii++){ out += ('0000000000'+offs[ii]).slice(-10)+' 00000 n \n'; }
  out += 'trailer\n<< /Size '+(objs.length+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  return out;
}

window.CAR = {
  TODAY:TODAY, money:money, moneySigned:moneySigned, grp:grp, pct:pct, n0:n0, esc:esc,
  fmtD:fmtD, daysTo:daysTo, daysWord:daysWord, statusOf:statusOf, chip:chip, metaLine:metaLine,
  numIn:numIn, store:store, vehicle:vehicle, setVehicle:setVehicle, appWalk:appWalk, appReadings:appReadings,
  appSave:appSave, appWalkRender:appWalkRender, copyText:copyText, download:download, flash:flash,
  pdfBytes:pdfBytes, ascii:ascii
};
})();

/* ============================================================
   3. Deal desk — what the customer pays
   ============================================================ */
(function(){
'use strict';
var C = window.CAR;
var KEY = 'dd.v1';

function fig(v){ return {v:(v===undefined?'':v), src:'', conf:'', val:''}; }

var DEFAULTS = {
  custName:'', salesName:'', salesPhone:'',
  tradeDesc:'', tradeReg:'', tradeVin:'', tradeKm:'', mpExpiry:'', mpExtMonths:'',
  newDesc:'', newStock:'', otherLabel:'',
  tFrom:'', tTo:'', tProvider:'', tKm:'', tLead:'',
  term:72,
  f: {
    allowance:fig(), settlement:fig(), adjust:fig(), weBuy:fig(),
    price:fig(), mpExt:fig(), licence:fig(), other:fig(),
    deposit:fig(), rate:fig(), balloon:fig(),
    tQuote:fig(), tInsure:fig(), tFee:fig(), tMargin:fig()
  }
};

function clone(o){ return JSON.parse(JSON.stringify(o)); }
function ddLoad(){
  var s = C.store.get(KEY, null);
  var d = clone(DEFAULTS);
  if(s && s.f){
    Object.keys(d.f).forEach(function(k){ if(s.f[k]) d.f[k] = {v:s.f[k].v,src:s.f[k].src||'',conf:s.f[k].conf||'',val:s.f[k].val||''}; });
    ['custName','salesName','salesPhone','tradeDesc','tradeReg','tradeVin','tradeKm','mpExpiry','mpExtMonths',
     'newDesc','newStock','otherLabel','tFrom','tTo','tProvider','tKm','tLead'].forEach(function(k){
      if(typeof s[k]==='string') d[k]=s[k];
    });
    if(s.term) d.term=Number(s.term)||72;
  }
  return d;
}
var dd = ddLoad();

function save(){ C.store.set(KEY, dd); }

/* ---- fields ---- */
var MONEY_META = true;
var GROUPS = [
  { id:'who', h:'Customer and deal', rows:[
    {id:'custName', k:'text', l:'Customer name', ph:'e.g. T. Mokoena'},
    {id:'salesName', k:'text', l:'Salesperson', ph:'e.g. S. Dlamini'},
    {id:'salesPhone', k:'tel', l:'Salesperson phone', ph:'082 000 0000', sub:'printed on the summary so the customer can call back'}
  ]},
  { id:'trade', h:'Vehicle being traded in', rows:[
    {id:'tradeDesc', k:'text', l:'Vehicle', ph:'e.g. Ford Ranger 2.0 Raptor'},
    {id:'tradeReg', k:'text', l:'Registration', ph:'ABC 123 GP', mono:true},
    {id:'tradeVin', k:'text', l:'VIN', ph:'17 characters', mono:true},
    {id:'tradeKm', k:'int', l:'Current mileage', unit:'km', ph:'e.g. 96 400'},
    {id:'mpExpiry', k:'date', l:'Motor plan ends', sub:'off the plan or the portal, not from memory'},
    {id:'mpExtMonths', k:'int', l:'Extension covers', unit:'months', ph:'e.g. 24'}
  ]},
  { id:'money', h:'Trade-in money', note:'The settlement is the figure that stalls a call. It comes from the finance house, it expires, and it is the one number nobody can guess.', rows:[
    {id:'allowance', k:'money', l:'Trade allowance', meta:true, ph:'0'},
    {id:'settlement', k:'money', l:'Finance settlement', meta:true, ph:'0'},
    {id:'adjust', k:'money', l:'Trade-in adjustments', meta:true, ph:'0', sub:'work you are deducting, e.g. recon'},
    {id:'weBuy', k:'money', l:'WeBuyCars valuation', meta:true, ph:'0', sub:'the figure you would get buying the trade'}
  ]},
  { id:'newcar', h:'Vehicle being bought', rows:[
    {id:'newDesc', k:'text', l:'Vehicle', ph:'e.g. BMW X3 M40i'},
    {id:'newStock', k:'text', l:'Stock number', ph:'e.g. 4471', mono:true},
    {id:'price', k:'money', l:'Selling price', meta:true, ph:'0'}
  ]},
  { id:'costs', h:'Additional costs', rows:[
    {id:'mpExt', k:'money', l:'Motor plan extension', meta:true, ph:'0'},
    {id:'licence', k:'money', l:'Licence and registration', meta:true, ph:'0'},
    {id:'transportRO', k:'ro', l:'Transport and delivery', sub:'priced in the transport panel below'},
    {id:'other', k:'money', l:'Other costs', meta:true, ph:'0'},
    {id:'otherLabel', k:'text', l:'What the other costs are', ph:'e.g. smash and grab, tow bar'}
  ]},
  { id:'transport', h:'Transport and delivery', note:'A quote is only good for the day it was given. Put the date in and the sheet will say when it has run out.', rows:[], grid:true },
  { id:'structure', h:'Deal structure', rows:[
    {id:'deposit', k:'money', l:'Deposit from the customer', ph:'0'},
    {id:'rate', k:'rate', l:'Interest rate', meta:true, ph:'e.g. 11,75'},
    {id:'term', k:'term', l:'Repayment term'},
    {id:'balloon', k:'money', l:'Balloon or residual', ph:'0', sub:'the amount still owed at the end of the term'}
  ]}
];

function metaRow(id){
  var f = dd.f[id] || fig();
  return '<div class="dmeta">'+
    '<input class="msrc" id="s_'+id+'" data-id="'+id+'" data-f="src" type="text" maxlength="60" '+
      'placeholder="Source: e.g. WesBank quote, 9 Dec" value="'+C.esc(f.src)+'" aria-label="Where this figure came from">'+
    '<label class="md"><span>Confirmed</span><input id="c_'+id+'" data-id="'+id+'" data-f="conf" type="date" value="'+C.esc(f.conf)+'"></label>'+
    '<label class="md"><span>Valid to</span><input id="v_'+id+'" data-id="'+id+'" data-f="val" type="date" value="'+C.esc(f.val)+'"></label>'+
    '<span class="dchipwrap" id="ch_'+id+'">'+C.chip(f)+'</span>'+
  '</div>';
}
function inputFor(r){
  var id=r.id;
  if(r.k==='ro') return '<div class="pin" style="justify-content:flex-end"><b id="ro_'+id+'" style="font:600 15px/1 var(--mono)">R 0</b></div>';
  if(r.k==='term'){
    var opts=[12,24,36,48,54,60,72,84].map(function(n){
      return '<option value="'+n+'"'+(Number(dd.term)===n?' selected':'')+'>'+n+' months</option>'; }).join('');
    return '<select id="f_'+id+'" data-id="'+id+'" data-f="v" aria-label="Repayment term">'+opts+'</select>';
  }
  var f = dd.f[id] || fig();
  var v = (r.k==='money'||r.k==='rate') ? (f.v===''?'':f.v) : (dd[id]===undefined?'':dd[id]);
  if(r.k==='money'){
    return '<div class="pin"><span>R</span><input id="f_'+id+'" data-id="'+id+'" data-f="v" type="number" inputmode="numeric" min="0" step="100" placeholder="'+C.esc(r.ph||'0')+'" value="'+C.esc(v)+'" aria-label="'+C.esc(r.l)+'"></div>';
  }
  if(r.k==='rate'){
    return '<div class="pin"><input id="f_'+id+'" data-id="'+id+'" data-f="v" type="number" inputmode="decimal" min="0" max="40" step="0.25" placeholder="'+C.esc(r.ph||'')+'" value="'+C.esc(v)+'" aria-label="'+C.esc(r.l)+'"><span>%</span></div>';
  }
  if(r.k==='date'){
    return '<input id="f_'+id+'" data-id="'+id+'" data-f="v" type="date" value="'+C.esc(v)+'" aria-label="'+C.esc(r.l)+'">';
  }
  if(r.k==='int'){
    return '<div class="pin"><input id="f_'+id+'" data-id="'+id+'" data-f="v" type="number" inputmode="numeric" min="0" step="1" placeholder="'+C.esc(r.ph||'')+'" value="'+C.esc(v)+'" aria-label="'+C.esc(r.l)+'"><span>'+C.esc(r.unit||'')+'</span></div>';
  }
  return '<input id="f_'+id+'" data-id="'+id+'" data-f="v" type="'+(r.k==='tel'?'tel':'text')+'" '+(r.mono?'class="mono" ':'')+'placeholder="'+C.esc(r.ph||'')+'" value="'+C.esc(v)+'" aria-label="'+C.esc(r.l)+'">';
}
function rowHTML(r){
  var wide = (r.k==='text'||r.k==='tel'||r.k==='date');
  return '<div class="drow">'+
    '<div class="drow-top'+(wide?' wide':'')+'">'+
      '<label class="dlabel" for="f_'+r.id+'">'+C.esc(r.l)+(r.sub?'<span class="sub">'+C.esc(r.sub)+'</span>':'')+'</label>'+
      (wide?'':'')+inputFor(r)+
    '</div>'+
    (r.meta?metaRow(r.id):'')+
  '</div>';
}
function transportGrid(){
  function t(id,label,ph,unit){
    var f = dd.f[id];
    var inner = f
      ? '<div class="pin"><span>R</span><input id="f_'+id+'" data-id="'+id+'" data-f="v" type="number" inputmode="numeric" min="0" step="50" placeholder="'+C.esc(ph)+'" value="'+C.esc(f.v)+'" aria-label="'+C.esc(label)+'"></div>'
      : '<input id="f_'+id+'" data-id="'+id+'" data-f="v" type="'+(unit==='n'?'number':'text')+'" placeholder="'+C.esc(ph)+'" value="'+C.esc(dd[id]||'')+'" aria-label="'+C.esc(label)+'">';
    return '<div><label for="f_'+id+'">'+C.esc(label)+'</label>'+inner+'</div>';
  }
  return '<div class="tgrid">'+
    t('tFrom','Collection from','e.g. Johannesburg')+
    t('tTo','Delivery to','e.g. East London')+
    t('tKm','Distance (km)','e.g. 980','n')+
    t('tProvider','Transport provider','e.g. dealer truck')+
    t('tLead','Lead time (days)','e.g. 3','n')+
    '<div></div>'+
    t('tQuote','Transport quote','0')+
    t('tInsure','Insurance in transit','0')+
    t('tFee','Collection fee','0')+
    t('tMargin','Delivery margin','0')+
  '</div>'+
  '<div class="dmeta" style="grid-template-columns:1fr 118px 118px auto">'+
    '<input class="msrc" id="s_tQuote" data-id="tQuote" data-f="src" type="text" maxlength="60" placeholder="Source: e.g. transporter quote, 10 Dec" value="'+C.esc(dd.f.tQuote.src)+'" aria-label="Transport quote source">'+
    '<label class="md"><span>Confirmed</span><input id="c_tQuote" data-id="tQuote" data-f="conf" type="date" value="'+C.esc(dd.f.tQuote.conf)+'"></label>'+
    '<label class="md"><span>Valid to</span><input id="v_tQuote" data-id="tQuote" data-f="val" type="date" value="'+C.esc(dd.f.tQuote.val)+'"></label>'+
    '<span id="ch_tQuote">'+C.chip(dd.f.tQuote)+'</span>'+
  '</div>';
}

function buildForm(){
  var host = document.getElementById('ddForm');
  if(!host) return;
  var html = '';
  GROUPS.forEach(function(g){
    html += '<div class="panel pad grp"><div class="grp-h"><p class="sec-label">'+C.esc(g.h)+'</p></div>'+
      (g.note?'<p class="grp-note">'+C.esc(g.note)+'</p>':'')+
      (g.grid ? transportGrid() : g.rows.map(rowHTML).join(''))+
      '</div>';
  });
  html += '<div class="panel pad grp"><div class="grp-h"><p class="sec-label">The sheet</p></div>'+
    '<p class="grp-note">Opens empty. Nothing here is pre-filled, and nothing is sent anywhere.</p>'+
    '<div class="acts">'+
      '<button class="btn ghost small" type="button" id="ddExample">Load an example deal</button>'+
      '<button class="btn ghost small" type="button" id="ddClear">Clear the sheet</button>'+
    '</div>'+
    '<p class="hint" style="margin-top:10px">The example uses the Raptor in, X3 out call. Every figure in it is made up to show how the sheet behaves, and it is labelled example until you clear it.</p>'+
  '</div>';
  host.innerHTML = html;
  if(!host.getAttribute('data-bound')){
    host.setAttribute('data-bound','1');
    host.addEventListener('input', onInput);
    host.addEventListener('change', onInput);
  }
  document.getElementById('ddExample').addEventListener('click', loadExample);
  document.getElementById('ddClear').addEventListener('click', clearSheet);
}

function onInput(e){
  var el = e.target;
  var id = el.getAttribute('data-id'), fld = el.getAttribute('data-f');
  if(!id || !fld) return;
  var val = el.value;
  if(fld==='v' && el.type==='number'){ val = (val===''?'':Number(val)); }
  if(dd.f[id]) dd.f[id][fld] = val;
  else if(fld==='v') dd[id] = val;
  save();
  if(id==='tradeReg' && val) C.setVehicle({id:String(val).toUpperCase(), reg:String(val).toUpperCase()});
  if(id==='tradeVin' && val) C.setVehicle({vin:String(val).toUpperCase()});
  refresh();
}

/* ---- the maths ---- */
function pmt(P, annualPct, months, balloon){
  P = Math.max(0, Number(P)||0); months = Math.max(0, Math.round(Number(months)||0));
  balloon = Math.max(0, Math.min(Number(balloon)||0, P));
  if(!months) return 0;
  var i = (Number(annualPct)||0)/100/12;
  if(i<=0) return (P-balloon)/months;
  var f = Math.pow(1+i, -months);
  return i*(P - balloon*f)/(1-f);
}
function transportTotal(){
  var f = dd.f;
  return C.n0(f.tQuote.v) + C.n0(f.tInsure.v) + C.n0(f.tFee.v) + C.n0(f.tMargin.v);
}
function calc(){
  var f = dd.f;
  var allowance = C.n0(f.allowance.v), settlement = C.n0(f.settlement.v), adjust = C.n0(f.adjust.v);
  var equity = allowance - settlement;
  var netTrade = allowance - adjust - settlement;
  var mpExt = C.n0(f.mpExt.v), licence = C.n0(f.licence.v), other = C.n0(f.other.v);
  var transport = transportTotal();
  var addCosts = mpExt + licence + transport + other;
  var price = C.n0(f.price.v), deposit = C.n0(f.deposit.v);
  var dealTotal = price + addCosts;
  var balance = dealTotal - netTrade - deposit;
  var finance = Math.max(0, balance);
  var cashBack = balance < 0 ? -balance : 0;
  var rate = Number(f.rate.v)||0, term = Number(dd.term)||0, balloon = C.n0(f.balloon.v);
  var balloonOver = balloon > finance && finance > 0;
  var monthly = pmt(finance, rate, term, balloon);
  var interest = finance>0 ? Math.max(0, monthly*term + Math.min(balloon,finance) - finance) : 0;
  var mpDays = dd.mpExpiry ? C.daysTo(dd.mpExpiry) : null;
  return { allowance:allowance, settlement:settlement, adjust:adjust, equity:equity, netTrade:netTrade,
    mpExt:mpExt, licence:licence, transport:transport, other:other, addCosts:addCosts,
    price:price, deposit:deposit, dealTotal:dealTotal, balance:balance, finance:finance, cashBack:cashBack,
    rate:rate, term:term, balloon:balloon, balloonOver:balloonOver, monthly:monthly, interest:interest,
    mpDays:mpDays, totalCredit: monthly*term + Math.min(balloon,finance) };
}

/* figures that carry a source */
var META_FIGS = [
  ['allowance','Trade allowance'],['settlement','Finance settlement'],['adjust','Trade-in adjustments'],
  ['weBuy','WeBuyCars valuation'],['price','Selling price'],['mpExt','Motor plan extension'],
  ['licence','Licence and registration'],['tQuote','Transport quote'],['rate','Interest rate']
];
function validity(){
  var expired=[], unconfirmed=[], noexp=[], ok=[];
  META_FIGS.forEach(function(p){
    var f = dd.f[p[0]]; if(!f) return;
    var s = C.statusOf(f);
    if(s.k==='empty') return;
    if(s.k==='expired') expired.push({name:p[1], f:f});
    else if(s.k==='unconfirmed') unconfirmed.push({name:p[1], f:f});
    else if(s.k==='noexp') noexp.push({name:p[1], f:f});
    else ok.push({name:p[1], f:f});
  });
  return {expired:expired, unconfirmed:unconfirmed, noexp:noexp, ok:ok};
}

function refresh(){
  var c = calc(), v = validity();
  var ro = document.getElementById('ro_transportRO'); if(ro) ro.textContent = C.money(c.transport);
  ['allowance','settlement','adjust','weBuy','price','mpExt','licence','other','deposit','rate','balloon','tQuote'].forEach(function(id){
    var el = document.getElementById('ch_'+id);
    if(el && dd.f[id]) el.innerHTML = C.chip(dd.f[id]);
  });
  var out = document.getElementById('ddOut');
  if(!out) return;
  var anyValue = c.price>0 || c.allowance>0 || c.settlement>0;
  var started = c.price>0 || c.allowance>0 || c.settlement>0 || c.deposit>0 || c.addCosts>0;
  var DASH = '\u2014';

  var banner = '';
  if(v.expired.length){
    banner += '<div class="vbanner red"><b>'+v.expired.length+(v.expired.length===1?' figure has':' figures have')+' expired.</b> '+
      'Get fresh numbers before you show this sheet:'+
      '<ul>'+v.expired.map(function(x){ return '<li>'+C.esc(x.name)+' - expired '+C.fmtD(x.f.val)+' ('+C.daysWord(C.daysTo(x.f.val))+')</li>'; }).join('')+'</ul></div>';
  }
  if(v.unconfirmed.length){
    banner += '<div class="vbanner amber"><b>'+v.unconfirmed.length+(v.unconfirmed.length===1?' figure has':' figures have')+' no source.</b> '+
      'Say where it came from, or it is a guess on a customer document:<ul>'+
      v.unconfirmed.map(function(x){ return '<li>'+C.esc(x.name)+'</li>'; }).join('')+'</ul></div>';
  }
  if(!v.expired.length && !v.unconfirmed.length && anyValue){
    banner += '<div class="vbanner ok"><b>Every figure on this sheet is sourced and in date.</b> Nothing on it has gone stale.</div>';
  }

  var mp = '';
  if(dd.mpExpiry){
    var d = C.daysTo(dd.mpExpiry);
    if(d!==null){
      mp = d<0
        ? '<div class="vbanner red" style="margin:0"><b>Motor plan ended '+C.fmtD(dd.mpExpiry)+'</b> ('+C.daysWord(d)+'). Either price the extension in or tell the customer it is gone.</div>'
        : '<div class="vbanner ok" style="margin:0"><b>Motor plan runs to '+C.fmtD(dd.mpExpiry)+'</b> ('+C.daysWord(d)+').'+(dd.f.mpExt.v?' Extension priced at '+C.money(dd.f.mpExt.v)+' for '+(dd.mpExtMonths||'-')+' months.':'')+'</div>';
    }
  } else {
    mp = '<div class="vbanner amber" style="margin:0"><b>No motor plan date.</b> This is the figure that stalls a call. Get it off the plan or the portal.</div>';
  }

  var ledger =
    row('Selling price', C.money(c.price), '', '') +
    row('Additional costs', C.money(c.addCosts), 'extension '+C.money(c.mpExt)+' \u00b7 licence '+C.money(c.licence)+' \u00b7 transport '+C.money(c.transport)+' \u00b7 other '+C.money(c.other), '') +
    row('Less trade allowance', '-'+C.money(c.allowance), 'adjustments deducted '+C.money(c.adjust), 'neg') +
    row('Plus settlement', C.money(c.settlement), 'the finance house is paid out', '') +
    row('Less deposit', '-'+C.money(c.deposit), '', 'neg') +
    '<div class="lerow sum"><span class="lbl">'+(c.balance>=0?'Customer difference to pay':'Customer receives back')+'</span><span class="amt">'+C.money(Math.abs(c.balance))+'</span></div>' +
    '<div class="lerow calc"><span class="lbl">Trade equity</span><span class="amt">'+(c.equity<0?'-':'')+C.money(Math.abs(c.equity))+'</span></div>' +
    '<div class="lerow calc"><span class="lbl">Equity after adjustments</span><span class="amt">'+(c.netTrade<0?'-':'')+C.money(Math.abs(c.netTrade))+'</span></div>' +
    '<div class="lerow calc"><span class="lbl">Amount to finance</span><span class="amt">'+C.money(c.finance)+'</span></div>' +
    (c.interest>0?'<div class="lerow calc"><span class="lbl">Interest over the term</span><span class="amt">'+C.money(c.interest)+'</span></div>':'') +
    (c.interest>0?'<div class="lerow calc"><span class="lbl">Total paid over the term</span><span class="amt">'+C.money(c.totalCredit)+'</span></div>':'');

  out.innerHTML = '<div class="desk-out">'+
    '<div class="panel pad">'+banner+
      '<div class="two">'+
        '<div class="numbox"><div class="nl">'+(c.balance>=0?'Customer difference to pay':'Customer receives back')+'</div>'+
          '<div class="nv'+(c.balance<0?' neg':'')+'">'+(started?C.money(Math.abs(c.balance)):DASH)+'</div>'+
          '<div class="ns">'+(started?(c.balance>=0?'Amount to finance '+C.money(c.finance):'No finance needed'):'Nothing entered yet')+'</div></div>'+
        '<div class="numbox alt"><div class="nl">Estimated instalment</div>'+
          '<div class="nv">'+(started&&c.finance>0?C.money(c.monthly):DASH)+'</div>'+
          '<div class="ns">'+(started&&c.finance>0?(c.rate||0)+'% over '+c.term+' months'+(c.balloon?' with a '+C.money(c.balloon)+' balloon':''):'No amount financed yet')+'</div></div>'+
      '</div>'+
      (c.balloonOver?'<div class="vbanner red" style="margin:12px 0 0"><b>The balloon is bigger than the amount financed.</b> That deal cannot work as entered.</div>':'')+
      (started?'<div class="led" style="margin-top:16px">'+ledger+'</div>':'<p class="hint" style="margin-top:14px">Type the selling price and the trade figures. The difference and the instalment appear here as you type.</p>')+
      '<p class="hint">Illustrative estimate from the figures you typed. Not a bank offer, not a valuation. Subject to finance approval.</p>'+
      '<div class="acts"><button class="btn primary" type="button" id="ddSummary">Build the one-page summary</button></div>'+
    '</div>'+
    '<div class="panel pad"><div class="grp-h"><p class="sec-label">Motor plan</p></div>'+mp+'</div>'+
    '<div class="panel pad"><div class="grp-h"><p class="sec-label">Where every figure came from</p></div>'+
      validityTable(v, false)+
    '</div>'+
  '</div>';

  var otherBar = document.getElementById('bdBar'); if(otherBar) otherBar.hidden = true;
  var b = document.getElementById('ddBar');
  if(b){
    b.hidden = false;
    b.innerHTML = '<div class="b1"><div class="bl">'+(c.balance>=0?'Customer pays':'Customer receives')+'</div><div class="bv">'+C.money(Math.abs(c.balance))+'</div></div>'+
      '<div class="b2"><div class="bl">Per month</div><div class="bv">'+C.money(c.monthly)+'</div></div>';
    b.onclick = function(){ var el=document.querySelector('#ddOut'); if(el) el.scrollIntoView({behavior:'smooth',block:'start'}); };
  }
  var sb = document.getElementById('ddSummary');
  if(sb) sb.addEventListener('click', openSummary);
}

function row(l, v, m, cls){
  return '<div class="lerow '+(cls||'')+'"><span class="lbl">'+C.esc(l)+(m?'<small>'+C.esc(m)+'</small>':'')+'</span><span class="amt">'+C.esc(v)+'</span></div>';
}

function validityTable(v, asSheet){
  var rows = [];
  META_FIGS.forEach(function(p){
    var f = dd.f[p[0]]; if(!f) return;
    var s = C.statusOf(f);
    if(s.k==='empty') return;
    rows.push({name:p[1], f:f, s:s});
  });
  if(!rows.length) return '<p class="who">No figures entered yet, so there is nothing to check.</p>';
  if(!asSheet){
    return '<div class="led">'+rows.map(function(r){
      return '<div class="lerow"><span class="lbl">'+C.esc(r.name)+(r.f.src?'<small>'+C.esc(C.metaLine(r.f))+'</small>':'<small>no source given</small>')+'</span>'+
        '<span class="amt">'+C.chip(r.f)+'</span></div>';
    }).join('')+'</div>';
  }
  return '<table class="sh-val"><thead><tr><th>Figure</th><th style="text-align:right">Amount</th><th>Source</th><th>Confirmed</th><th>Valid to</th><th>Status</th></tr></thead><tbody>'+
    rows.map(function(r){
      var cls = r.s.k==='expired'?'exp':(r.s.k==='unconfirmed'?'unc':'');
      return '<tr class="'+cls+'"><td>'+C.esc(r.name)+'</td><td class="n">'+C.esc(C.money(r.f.v))+'</td><td class="s">'+C.esc(r.f.src||'-')+'</td>'+
        '<td class="s">'+C.esc(r.f.conf?C.fmtD(r.f.conf):'-')+'</td><td class="s">'+C.esc(r.f.val?C.fmtD(r.f.val):'-')+'</td>'+
        '<td class="s">'+C.esc(r.s.k==='expired'?'EXPIRED':(r.s.k==='ok'?'in date':(r.s.k==='noexp'?'no expiry':'no source')))+'</td></tr>';
    }).join('')+'</tbody></table>';
}

/* ---- the one-page summary ---- */
function summaryData(){
  var c = calc(), v = validity();
  var d = new Date();
  var stamp = d.getDate()+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]+' '+d.getFullYear();
  var earliest = null;
  META_FIGS.forEach(function(p){
    var f=dd.f[p[0]]; if(!f||!f.val) return;
    if(!earliest || f.val < earliest) earliest = f.val;
  });
  return {c:c, v:v, stamp:stamp, earliest:earliest};
}

function openSummary(){
  var s = summaryData(), c = s.c, v = s.v;
  var name = dd.custName || 'this customer';
  var sec = [];

  sec.push('<div class="sh-sec"><h3>Customer</h3>'+
    '<div class="sh-row"><span class="sl">Customer</span><span class="sv">'+C.esc(dd.custName||'not given')+'</span></div>'+
    '<div class="sh-row"><span class="sl">Salesperson</span><span class="sv">'+C.esc(dd.salesName||'not given')+(dd.salesPhone?' \u00b7 '+C.esc(dd.salesPhone):'')+'</span></div>'+
  '</div>');

  sec.push('<div class="sh-sec"><h3>Vehicle traded in</h3>'+
    '<div class="sh-row"><span class="sl">Vehicle</span><span class="sv">'+C.esc(dd.tradeDesc||'-')+'</span></div>'+
    '<div class="sh-row"><span class="sl">Registration</span><span class="sv">'+C.esc(dd.tradeReg||'-')+'</span></div>'+
    (dd.tradeVin?'<div class="sh-row"><span class="sl">VIN</span><span class="sv">'+C.esc(dd.tradeVin)+'</span></div>':'')+
    (dd.tradeKm?'<div class="sh-row"><span class="sl">Mileage</span><span class="sv">'+C.esc(C.grp(dd.tradeKm))+' km</span></div>':'')+
    (dd.mpExpiry?'<div class="sh-row"><span class="sl">Motor plan ends</span><span class="sv">'+C.esc(C.fmtD(dd.mpExpiry))+'</span></div>':'')+
  '</div>');

  sec.push('<div class="sh-sec"><h3>Trade-in</h3>'+
    '<div class="sh-row"><span class="sl">Trade allowance</span><span class="sv">'+C.money(c.allowance)+'</span></div>'+
    (c.adjust?'<div class="sh-row"><span class="sl">Less adjustments</span><span class="sv">-'+C.money(c.adjust)+'</span></div>':'')+
    '<div class="sh-row"><span class="sl">Finance settlement</span><span class="sv">'+C.money(c.settlement)+'</span></div>'+
    '<div class="sh-row st"><span class="sl">'+(c.equity<0?'Settlement shortfall':'Trade equity')+'</span><span class="sv">'+(c.equity<0?'-':'')+C.money(Math.abs(c.equity))+'</span></div>'+
  '</div>');

  sec.push('<div class="sh-sec"><h3>Vehicle being bought</h3>'+
    '<div class="sh-row"><span class="sl">Vehicle</span><span class="sv">'+C.esc(dd.newDesc||'-')+'</span></div>'+
    (dd.newStock?'<div class="sh-row"><span class="sl">Stock number</span><span class="sv">'+C.esc(dd.newStock)+'</span></div>':'')+
    '<div class="sh-row"><span class="sl">Selling price</span><span class="sv">'+C.money(c.price)+'</span></div>'+
  '</div>');

  sec.push('<div class="sh-sec"><h3>Additional costs</h3>'+
    '<div class="sh-row"><span class="sl">Motor plan extension'+(dd.mpExtMonths?' ('+C.esc(dd.mpExtMonths)+' months)':'')+'</span><span class="sv">'+C.money(c.mpExt)+'</span></div>'+
    '<div class="sh-row"><span class="sl">Licence and registration</span><span class="sv">'+C.money(c.licence)+'</span></div>'+
    '<div class="sh-row"><span class="sl">Transport and delivery</span><span class="sv">'+C.money(c.transport)+'</span></div>'+
    '<div class="sh-row"><span class="sl">'+C.esc(dd.otherLabel||'Other costs')+'</span><span class="sv">'+C.money(c.other)+'</span></div>'+
    '<div class="sh-row st"><span class="sl">Total additional costs</span><span class="sv">'+C.money(c.addCosts)+'</span></div>'+
  '</div>');

  if(c.transport || dd.tFrom || dd.tTo){
    sec.push('<div class="sh-sec"><h3>Delivery</h3>'+
      '<div class="sh-row"><span class="sl">Collection</span><span class="sv">'+C.esc(dd.tFrom||'-')+'</span></div>'+
      '<div class="sh-row"><span class="sl">Delivery to</span><span class="sv">'+C.esc(dd.tTo||'-')+'</span></div>'+
      (dd.tKm?'<div class="sh-row"><span class="sl">Distance</span><span class="sv">'+C.esc(C.grp(dd.tKm))+' km</span></div>':'')+
      (dd.tProvider?'<div class="sh-row"><span class="sl">Provider</span><span class="sv">'+C.esc(dd.tProvider)+'</span></div>':'')+
      (dd.tLead?'<div class="sh-row"><span class="sl">Lead time</span><span class="sv">'+C.esc(dd.tLead)+' working days</span></div>':'')+
    '</div>');
  }

  sec.push('<div class="sh-sec"><h3>The deal</h3>'+
    '<div class="sh-row"><span class="sl">Deposit</span><span class="sv">'+C.money(c.deposit)+'</span></div>'+
    '<div class="sh-row"><span class="sl">Amount to finance</span><span class="sv">'+C.money(c.finance)+'</span></div>'+
    '<div class="sh-row"><span class="sl">Interest rate</span><span class="sv">'+C.esc(c.rate)+'% per year</span></div>'+
    '<div class="sh-row"><span class="sl">Term</span><span class="sv">'+C.esc(c.term)+' months</span></div>'+
    '<div class="sh-row"><span class="sl">Balloon or residual</span><span class="sv">'+C.money(c.balloon)+'</span></div>'+
  '</div>');

  var flags = v.expired.map(function(x){ return x.name+' expired '+C.fmtD(x.f.val)+' and has not been re-confirmed.'; });

  var html = '<div class="sh-top">'+
    '<div><div class="sh-brand">CarTruth<span>Deal desk \u00b7 deal summary</span></div></div>'+
    '<div class="sh-meta">Prepared '+C.esc(s.stamp)+'<br>'+C.esc(dd.salesName||'')+(dd.salesPhone?'<br>'+C.esc(dd.salesPhone):'')+'<br>'+
    (s.earliest?'Figures valid to '+C.esc(C.fmtD(s.earliest)):'')+'</div>'+
  '</div>'+
  (flags.length?'<div class="sh-flag"><b>Check before sending:</b> '+C.esc(flags.join(' '))+'</div>':'')+
  '<div class="sh-big">'+
    '<div><div class="bl">'+(c.balance>=0?'Customer difference to pay':'Customer receives back')+'</div><div class="bv">'+C.money(Math.abs(c.balance))+'</div></div>'+
    '<div><div class="bl">Estimated monthly instalment</div><div class="bv">'+C.money(c.monthly)+'</div></div>'+
  '</div>'+
  sec.join('')+
  '<div class="sh-sec"><h3>Quote validity</h3>'+validityTable(v, true)+'</div>'+
  '<div class="sh-note">This is an illustrative estimate built from the figures above. It is not a bank offer and not a valuation. '+
    'Finance is subject to approval by the bank, and the instalment will change if the rate, the term or the deposit changes. '+
    'Figures are only good to the dates shown against them. Errors and omissions excepted. Prepared for '+C.esc(name)+'.</div>';

  var lines = [];
  lines.push('DEAL SUMMARY - '+s.stamp);
  lines.push('CarTruth, Deal desk');
  lines.push('');
  lines.push('Customer: '+(dd.custName||'-'));
  lines.push('Salesperson: '+(dd.salesName||'-')+(dd.salesPhone?' ('+dd.salesPhone+')':''));
  lines.push('');
  lines.push('TRADE-IN');
  lines.push((dd.tradeDesc||'-')+(dd.tradeReg?' ('+dd.tradeReg+')':''));
  lines.push('Trade allowance: '+C.money(c.allowance));
  if(c.adjust) lines.push('Less adjustments: -'+C.money(c.adjust));
  lines.push('Settlement: '+C.money(c.settlement));
  lines.push((c.equity<0?'Settlement shortfall: -':'Trade equity: ')+C.money(Math.abs(c.equity)));
  if(dd.mpExpiry) lines.push('Motor plan ends: '+C.fmtD(dd.mpExpiry));
  lines.push('');
  lines.push('NEW VEHICLE');
  lines.push((dd.newDesc||'-')+(dd.newStock?' (stock '+dd.newStock+')':'')+': '+C.money(c.price));
  lines.push('');
  lines.push('ADDITIONAL COSTS');
  lines.push('Motor plan extension: '+C.money(c.mpExt));
  lines.push('Licence and registration: '+C.money(c.licence));
  lines.push('Transport and delivery: '+C.money(c.transport));
  if(c.other) lines.push((dd.otherLabel||'Other')+': '+C.money(c.other));
  lines.push('Total: '+C.money(c.addCosts));
  lines.push('');
  lines.push('THE DEAL');
  lines.push('Deposit: '+C.money(c.deposit));
  lines.push((c.balance>=0?'Cash difference: ':'Customer receives back: ')+C.money(Math.abs(c.balance)));
  lines.push('Amount to finance: '+C.money(c.finance));
  lines.push('Rate '+c.rate+'% over '+c.term+' months'+(c.balloon?', balloon '+C.money(c.balloon):''));
  lines.push('Estimated instalment: '+C.money(c.monthly));
  lines.push('');
  var vbits = [];
  if(v.expired.length) vbits.push('expired: '+v.expired.map(function(x){return x.name+' ('+C.fmtD(x.f.val)+')';}).join(', '));
  if(v.unconfirmed.length) vbits.push('no source: '+v.unconfirmed.map(function(x){return x.name;}).join(', '));
  if(s.earliest) vbits.push('figures valid to '+C.fmtD(s.earliest));
  if(vbits.length) lines.push('Validity: '+vbits.join(' | '));
  lines.push('');
  lines.push('Illustrative estimate, not a bank offer. Finance subject to approval. E&OE.');
  var text = lines.join('\n');

  var pdf = C.pdfBytes({
    brand:'CarTruth', sub:'Deal desk \u00b7 deal summary',
    meta:['Prepared '+s.stamp, (dd.salesName||'')+(dd.salesPhone?'  '+dd.salesPhone:''), s.earliest?'Figures valid to '+C.fmtD(s.earliest):''],
    title: (dd.custName||'Customer')+' \u00b7 '+(dd.newDesc||'vehicle'),
    sections: sheetSections(),
    big: [{l:(c.balance>=0?'Customer difference to pay':'Customer receives back'), v:C.money(Math.abs(c.balance))},
          {l:'Estimated monthly instalment', v:C.money(c.monthly)}],
    flags: flags,
    notes: ['Illustrative estimate built from the figures on this sheet. Not a bank offer and not a valuation. Finance is subject to bank approval.',
            'Figures are only good to the dates shown against them. Errors and omissions excepted.'],
    foot: 'CarTruth, Deal desk \u00b7 naha1981.github.io/odotrace \u00b7 prepared for '+(dd.custName||'the customer')
  });

  C.openSheet('Deal summary', html, text, pdf, 'cartruth-deal-summary.pdf');
}

function sheetSections(){
  var c = calc(), v = validity();
  var rows = [];
  function push(l, val, m, st){ rows.push({l:l, v:val, m:m, st:!!st}); }
  push('Customer', dd.custName||'-');
  push('Salesperson', (dd.salesName||'-')+(dd.salesPhone?'  '+dd.salesPhone:''));
  var secs = [{h:'Trade-in', rows:[
    {l:'Vehicle', v:dd.tradeDesc||'-'},
    {l:'Registration', v:dd.tradeReg||'-'},
    {l:'Mileage', v:dd.tradeKm?C.grp(dd.tradeKm)+' km':'-'},
    {l:'Trade allowance', v:C.money(c.allowance), m:metaLineOf('allowance')},
    {l:'Less adjustments', v:(c.adjust?'-'+C.money(c.adjust):C.money(0))},
    {l:'Finance settlement', v:C.money(c.settlement), m:metaLineOf('settlement')},
    {l:(c.equity<0?'Settlement shortfall':'Trade equity'), v:(c.equity<0?'-':'')+C.money(Math.abs(c.equity)), st:true},
    {l:'Motor plan ends', v:dd.mpExpiry?C.fmtD(dd.mpExpiry):'not given'}
  ]}];
  secs.push({h:'Vehicle being bought', rows:[
    {l:'Vehicle', v:dd.newDesc||'-'},
    {l:'Stock number', v:dd.newStock||'-'},
    {l:'Selling price', v:C.money(c.price), m:metaLineOf('price')}
  ]});
  secs.push({h:'Additional costs', rows:[
    {l:'Motor plan extension'+(dd.mpExtMonths?' ('+dd.mpExtMonths+' months)':''), v:C.money(c.mpExt), m:metaLineOf('mpExt')},
    {l:'Licence and registration', v:C.money(c.licence), m:metaLineOf('licence')},
    {l:'Transport and delivery', v:C.money(c.transport), m:metaLineOf('tQuote')},
    {l:dd.otherLabel||'Other costs', v:C.money(c.other)},
    {l:'Total additional costs', v:C.money(c.addCosts), st:true}
  ]});
  if(dd.tFrom||dd.tTo||c.transport){
    secs.push({h:'Delivery', rows:[
      {l:'Collection', v:dd.tFrom||'-'}, {l:'Delivery to', v:dd.tTo||'-'},
      {l:'Distance', v:dd.tKm?C.grp(dd.tKm)+' km':'-'}, {l:'Provider', v:dd.tProvider||'-'},
      {l:'Lead time', v:dd.tLead?dd.tLead+' working days':'-'}
    ]});
  }
  secs.push({h:'The deal', rows:[
    {l:'Deposit', v:C.money(c.deposit)},
    {l:(c.balance>=0?'Customer difference to pay':'Customer receives back'), v:C.money(Math.abs(c.balance)), st:true},
    {l:'Amount to finance', v:C.money(c.finance)},
    {l:'Interest rate', v:c.rate+'% per year', m:metaLineOf('rate')},
    {l:'Term', v:c.term+' months'},
    {l:'Balloon or residual', v:C.money(c.balloon)},
    {l:'Estimated instalment', v:C.money(c.monthly), st:true}
  ]});
  var vrows = [];
  META_FIGS.forEach(function(p){
    var f=dd.f[p[0]]; if(!f) return; var s=C.statusOf(f); if(s.k==='empty') return;
    vrows.push({l:p[1], v:C.money(f.v), m:(f.src||'no source')+(f.val?' \u00b7 valid to '+C.fmtD(f.val):'')+' \u00b7 '+(s.k==='expired'?'EXPIRED':(s.k==='ok'?'in date':'check'))});
  });
  if(vrows.length) secs.push({h:'Where each figure came from', rows:vrows});
  return secs;
}
function metaLineOf(id){ var f=dd.f[id]; if(!f) return ''; var m=C.metaLine(f); var s=C.statusOf(f); return m+(s.k==='expired'?'  EXPIRED':''); }

/* ---- example and clear ---- */
function loadExample(){
  var d = {
    custName:'T. Mokoena', salesName:'S. Dlamini', salesPhone:'082 555 0147',
    tradeDesc:'Ford Ranger 2.0 Raptor', tradeReg:'JHB 447 GP', tradeVin:'', tradeKm:'96400',
    mpExpiry:'', mpExtMonths:'24',
    newDesc:'BMW X3 M40i', newStock:'4471', otherLabel:'Smash and grab',
    tFrom:'Johannesburg', tTo:'East London', tProvider:'Dealer truck', tKm:'980', tLead:'3',
    term:72,
    f:{
      allowance:{v:520000,src:'Dealer trade offer',conf:earlier(1),val:later(6)},
      settlement:{v:610000,src:'WesBank settlement letter',conf:earlier(1),val:later(5)},
      adjust:{v:12000,src:'Walkaround recon',conf:todayStr(),val:''},
      weBuy:{v:'',src:'',conf:'',val:''},
      price:{v:1249000,src:'Retail price list',conf:earlier(2),val:''},
      mpExt:{v:26000,src:'Motor plan extension quote',conf:earlier(1),val:later(10)},
      licence:{v:6500,src:'Licencing estimate',conf:todayStr(),val:later(30)},
      other:{v:4500,src:'Fitment quote',conf:earlier(1),val:''},
      deposit:{v:50000,src:'',conf:'',val:''},
      rate:{v:11.75,src:'WesBank indicative rate',conf:earlier(3),val:later(7)},
      balloon:{v:0,src:'',conf:'',val:''},
      tQuote:{v:9800,src:'Transporter quote',conf:earlier(1),val:later(2)},
      tInsure:{v:1200,src:'',conf:'',val:''},
      tFee:{v:0,src:'',conf:'',val:''},
      tMargin:{v:0,src:'',conf:'',val:''}
    }
  };
  dd = d; save();
  buildForm(); refresh();
  document.getElementById('ddForm').scrollIntoView({behavior:'smooth',block:'start'});
}
function todayStr(){ return C.TODAY; }
function shift(n){ var d=new Date(); d.setDate(d.getDate()+n);
  return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }
function earlier(n){ return shift(-n); }
function later(n){ return shift(n); }

function clearSheet(){
  dd = clone(DEFAULTS); save(); buildForm(); refresh();
}

window.DD = {build:function(){ buildForm(); refresh(); }, refresh:refresh, calc:calc, pmt:pmt};
})();

/* ============================================================
   4. Buy desk — what can I safely pay
   ============================================================ */
(function(){
'use strict';
var C = window.CAR;
var KEY = 'bd.v1';

function fig(v){ return {v:(v===undefined?'':v), src:'', conf:'', val:''}; }

var DEF = {
  veh:'', vin:'', reg:'', km:'', seller:'', listing:'', asking:'', authorised:'', extraLabel:'', mode:'remote',
  f:{ retail:fig(), target:fig(), transport:fig(), other:fig(), reserve:fig(), extraRecon:fig(), uncertainty:fig() },
  basis:{}, risks:{}
};
function clone(o){ return JSON.parse(JSON.stringify(o)); }

function load(){
  var s = C.store.get(KEY, null), d = clone(DEF);
  if(s && s.f){
    Object.keys(d.f).forEach(function(k){ if(s.f[k]) d.f[k] = {v:s.f[k].v,src:s.f[k].src||'',conf:s.f[k].conf||'',val:s.f[k].val||''}; });
    ['veh','vin','reg','km','seller','listing','asking','authorised','extraLabel','mode'].forEach(function(k){
      if(typeof s[k]==='string') d[k]=s[k]; else if(typeof s[k]==='number') d[k]=String(s[k]);
    });
    if(s.basis) d.basis = s.basis;
    if(s.risks) d.risks = s.risks;
  }
  return d;
}
var bd = load();
function save(){ C.store.set(KEY, bd); }

var BASIS = [
  {k:'quote', l:'Supplier quote'},
  {k:'actual', l:'Actual cost'},
  {k:'workshop', l:'Workshop est.'},
  {k:'estimate', l:'Estimate'}
];
function basisLabel(k){
  var b = BASIS.filter(function(x){ return x.k===k; })[0];
  return b ? b.l : 'Estimate';
}

var RISKS = [
  {id:'vin',    l:'VIN or registration does not match the documents', sev:'critical'},
  {id:'odo',    l:'The odometer goes backwards on the record', sev:'critical'},
  {id:'engine', l:'Engine or gearbox replaced with no paperwork', sev:'serious'},
  {id:'docs',   l:'No service history, or the service book is missing', sev:'serious'},
  {id:'photos', l:'Listing photos edited, or the listing has been taken down', sev:'serious'}
];

var GROUPS = [
  { id:'car', h:'The car and the seller', rows:[
    {id:'veh', k:'text', l:'Vehicle', ph:'e.g. Mercedes-Benz GLC 250'},
    {id:'vin', k:'text', l:'VIN', ph:'17 characters', mono:true},
    {id:'reg', k:'text', l:'Registration', ph:'ABC 123 GP', mono:true},
    {id:'km', k:'int', l:'Mileage on the clock', unit:'km', ph:'e.g. 112 000'},
    {id:'seller', k:'text', l:'Seller or dealer', ph:'e.g. the dealer on the live'},
    {id:'listing', k:'text', l:'Listing or livestream link', ph:'https://...'},
    {id:'asking', k:'money', l:'What the seller is asking', ph:'0', sub:'leave it empty until the number is said out loud'}
  ]},
  { id:'econ', h:'The economics', note:'Work backwards from what it will sell for. Every line below is subtracted from the retail price, in the open.', rows:[
    {id:'retail', k:'money', l:'Expected retail selling price', meta:true, ph:'0', sub:'what you believe you can sell it for'},
    {id:'target', k:'money', l:'Target gross profit', ph:'0', sub:'what you must make on this car'},
    {id:'transport', k:'money', l:'Transport and collection', meta:true, ph:'0'},
    {id:'other', k:'money', l:'Other acquisition costs', meta:true, ph:'0', sub:'auction fee, licence, valet, advertising'},
    {id:'reserve', k:'money', l:'Risk reserve', ph:'0', sub:'for what you cannot see yet'},
    {id:'uncertainty', k:'money', l:'Uncertainty allowance', ph:'0', sub:'a photo cannot establish mechanical condition, so this widens the remote bid' },
    {id:'extraLabel', k:'text', l:'Name the extra recon line', ph:'e.g. cambelt and water pump'},
    {id:'extraRecon', k:'money', l:'Extra recon not in the walkaround', meta:true, ph:'0'}
  ]}
];

function inputFor(r){
  var id=r.id;
  if(r.k==='money'){
    return '<div class="pin"><span>R</span><input id="b_'+id+'" data-id="'+id+'" data-f="v" type="number" inputmode="numeric" min="0" step="100" placeholder="'+C.esc(r.ph||'0')+'" value="'+C.esc(bd.f[id]?bd.f[id].v:'')+'" aria-label="'+C.esc(r.l)+'"></div>';
  }
  if(r.k==='int'){
    return '<div class="pin"><input id="b_'+id+'" data-id="'+id+'" data-f="v" type="number" inputmode="numeric" min="0" step="1" placeholder="'+C.esc(r.ph||'')+'" value="'+C.esc(bd[id]||'')+'" aria-label="'+C.esc(r.l)+'"><span>'+C.esc(r.unit||'')+'</span></div>';
  }
  return '<input id="b_'+id+'" data-id="'+id+'" data-f="v" type="text" '+(r.mono?'class="mono" ':'')+'placeholder="'+C.esc(r.ph||'')+'" value="'+C.esc(bd[id]||'')+'" aria-label="'+C.esc(r.l)+'">';
}
function metaRow(id){
  var f = bd.f[id] || fig();
  return '<div class="dmeta">'+
    '<input class="msrc" id="bs_'+id+'" data-id="'+id+'" data-f="src" type="text" maxlength="60" placeholder="Source: e.g. AutoTrader adverts, 10 Dec" value="'+C.esc(f.src)+'" aria-label="Where this figure came from">'+
    '<label class="md"><span>Confirmed</span><input id="bc_'+id+'" data-id="'+id+'" data-f="conf" type="date" value="'+C.esc(f.conf)+'"></label>'+
    '<label class="md"><span>Valid to</span><input id="bv_'+id+'" data-id="'+id+'" data-f="val" type="date" value="'+C.esc(f.val)+'"></label>'+
    '<span class="dchipwrap" id="bch_'+id+'">'+C.chip(f)+'</span>'+
  '</div>';
}
function rowHTML(r){
  var wide = (r.k==='text');
  return '<div class="drow"><div class="drow-top'+(wide?' wide':'')+'">'+
    '<label class="dlabel" for="b_'+r.id+'">'+C.esc(r.l)+(r.sub?'<span class="sub">'+C.esc(r.sub)+'</span>':'')+'</label>'+
    inputFor(r)+'</div>'+(r.meta?metaRow(r.id):'')+'</div>';
}

function modeBar(){
  var remote = bd.mode!=='arrival';
  return '<div class="panel pad grp"><div class="grp-h"><p class="sec-label">How the car got here</p></div>'+
    '<div class="modes">'+
      '<button type="button" class="modebtn'+(remote?' on':'')+'" data-mode="remote">Remote intake<span>The seller\'s photo set, licence disc and spec</span></button>'+
      '<button type="button" class="modebtn'+(!remote?' on':'')+'" data-mode="arrival">On arrival<span>The walkaround, checking the flags the photos raised</span></button>'+
    '</div>'+
    '<p class="grp-note" style="margin:12px 0 0">'+(remote
      ? 'A photo set cannot establish mechanical condition. This bid is conditional, and the uncertainty allowance below is the money set aside for what the photos cannot show. It shrinks as the car is walked.'
      : 'The walk is what turns the conditional bid into a real one. Tap what you find in the Walkaround tab; every finding lands in the ledger and moves the bid.')+'</p>'+
  '</div>';
}
function buildForm(){
  var host = document.getElementById('bdForm');
  if(!host) return;
  var html=modeBar();
  GROUPS.forEach(function(g){
    html += '<div class="panel pad grp"><div class="grp-h"><p class="sec-label">'+C.esc(g.h)+'</p></div>'+
      (g.note?'<p class="grp-note">'+C.esc(g.note)+'</p>':'')+
      g.rows.map(rowHTML).join('')+'</div>';
  });
  html += '<div class="panel pad grp"><div class="grp-h"><p class="sec-label">Your authorised limit</p></div>'+
    '<div class="drow"><div class="drow-top"><label class="dlabel" for="b_authorised">Most you are allowed to pay<span class="sub">optional. Above your maximum bid, but inside this, the decision reads NEGOTIATE</span></label>'+
    '<div class="pin"><span>R</span><input id="b_authorised" data-id="authorised" data-f="v" type="number" inputmode="numeric" min="0" step="100" placeholder="0" value="'+C.esc(bd.authorised||'')+'" aria-label="Your authorised limit"></div></div></div>'+
  '</div>';
  html += '<div class="panel pad grp"><div class="grp-h"><p class="sec-label">Unresolved risks</p></div>'+
    '<p class="grp-note">Tick what you cannot yet prove. A critical one stops the deal reading BUY, whatever the numbers say.</p>'+
    RISKS.map(function(r){
      return '<div class="drow"><div class="drow-top wide"><label class="dlabel" style="display:flex;gap:10px;align-items:flex-start;cursor:pointer">'+
        '<input type="checkbox" data-risk="'+r.id+'" '+(bd.risks[r.id]?'checked':'')+' style="width:18px;height:18px;min-height:18px;margin-top:2px;flex:0 0 auto">'+
        '<span>'+C.esc(r.l)+'<span class="sub">'+r.sev+'</span></span></label></div></div>';
    }).join('')+
  '</div>';
  html += '<div class="panel pad grp"><div class="grp-h"><p class="sec-label">The sheet</p></div>'+
    '<p class="grp-note">Opens empty. The example is the GLC from the TikTok live, with the numbers from the brief, and it is labelled example until you clear it.</p>'+
    '<div class="acts"><button class="btn ghost small" type="button" id="bdExample">Load an example buy</button>'+
    '<button class="btn ghost small" type="button" id="bdClear">Clear the sheet</button></div></div>';
  host.innerHTML = html;
  if(!host.getAttribute('data-bound')){
    host.setAttribute('data-bound','1');
    host.addEventListener('input', onInput);
    host.addEventListener('change', onInput);
  }
  document.getElementById('bdExample').addEventListener('click', loadExample);
  document.getElementById('bdClear').addEventListener('click', clearSheet);
  host.querySelectorAll('.modebtn').forEach(function(b){
    b.addEventListener('click', function(){ bd.mode = b.getAttribute('data-mode'); save(); buildForm(); refresh(); });
  });
}

function onInput(e){
  var el = e.target;
  if(el.getAttribute('data-risk')){
    var rid = el.getAttribute('data-risk');
    bd.risks[rid] = !!el.checked;
    save(); refresh(); return;
  }
  var id = el.getAttribute('data-id'), fld = el.getAttribute('data-f');
  if(!id || !fld) return;
  var val = el.value;
  if(fld==='v' && el.type==='number') val = (val===''?'':Number(val));
  if(bd.f[id]) bd.f[id][fld] = val; else if(fld==='v') bd[id]=val;
  if(id==='reg' && val) C.setVehicle({id:String(val).toUpperCase(), reg:String(val).toUpperCase()});
  if(id==='vin' && val) C.setVehicle({vin:String(val).toUpperCase()});
  if(id==='veh' && val) C.setVehicle({desc:String(val)});
  save(); refresh();
}

/* ---- walkaround feed: the shared record, not a copy ---- */
function findings(){
  var w = C.appWalk(), out=[];
  var list = (typeof window.WALK!=='undefined' && window.WALK) ? window.WALK : [];
  list.forEach(function(g){
    g.items.forEach(function(it){
      var e = w[it.id];
      if(!e || e.s!=='find') return;
      out.push({id:it.id, group:g.g, label:it.label, cost:Number(e.c)||0, note:e.n||'',
                basis:bd.basis[it.id]||'estimate', defaultCost:Number(it.cost)||0});
    });
  });
  return out;
}
function reconTotal(){
  var t = C.n0(bd.f.extraRecon.v);
  findings().forEach(function(f){ t += f.cost; });
  return t;
}

function walkProgress(){
  var list = (typeof window.WALK!=='undefined' && window.WALK) ? window.WALK : [];
  var w = C.appWalk(), total=0, checked=0;
  list.forEach(function(g){ g.items.forEach(function(it){ total++; var e=w[it.id]; if(e && e.s) checked++; }); });
  return {total:total, checked:checked};
}
function calc(){
  var retail = C.n0(bd.f.retail.v), target = C.n0(bd.f.target.v);
  var transport = C.n0(bd.f.transport.v), other = C.n0(bd.f.other.v), reserve = C.n0(bd.f.reserve.v);
  var recon = reconTotal();
  var wp = walkProgress();
  var unc = C.n0(bd.f.uncertainty.v);
  var share = wp.total ? (wp.total - wp.checked)/wp.total : 1;
  var uncApplied = Math.round(unc * share);
  var maxBid = retail - target - recon - transport - other - reserve - uncApplied;
  var remoteBid = retail - target - recon - transport - other - reserve - unc;
  var finalBid = retail - target - recon - transport - other - reserve;
  var stage = wp.checked===0 ? 'remote' : (wp.checked>=wp.total ? 'final' : 'partial');
  var asking = C.n0(bd.asking);
  var authorised = C.n0(bd.authorised);
  var grossAtAsk = asking>0 ? retail - asking - recon - transport - other : 0;
  var critical = [], serious = [];
  RISKS.forEach(function(r){ if(bd.risks[r.id]){ (r.sev==='critical'?critical:serious).push(r.l); } });
  var over = asking>0 ? asking - maxBid : 0;
  var dec;
  if(critical.length){
    dec = {k:'walk', label:'WALK AWAY', why:'Unresolved critical risk: '+critical[0].toLowerCase()+'. Clear it before you bid, whatever the numbers say.'};
  } else if(!asking){
    dec = {k:'idle', label:'NO ASK YET', why:'Enter what the seller is asking and the decision appears here.'};
  } else if(retail<=0){
    dec = {k:'idle', label:'NO RETAIL PRICE', why:'The bid is built backwards from what the car will sell for. Put that in first.'};
  } else if(over<=0){
    dec = {k:'buy', label:'BUY', why:'The ask is '+C.money(-over)+' under your maximum bid of '+C.money(maxBid)+'.'};
  } else if((authorised>0 && asking<=authorised) || asking<=maxBid*1.08){
    dec = {k:'neg', label:'NEGOTIATE', why:'The ask is '+C.money(over)+' above your maximum bid. Offer '+C.money(maxBid)+
      (authorised>0&&asking<=authorised?' - the ask is still inside your authorised '+C.money(authorised)+'.':'.')};
  } else {
    dec = {k:'walk', label:'WALK AWAY', why:'The ask is '+C.money(over)+' above your maximum bid'+(authorised>0?' and outside your authorised '+C.money(authorised):'')+'.'};
  }
  return {retail:retail, target:target, recon:recon, transport:transport, other:other, reserve:reserve,
    maxBid:maxBid, asking:asking, authorised:authorised, grossAtAsk:grossAtAsk, over:over,
    dec:dec, critical:critical, serious:serious, unc:unc, uncApplied:uncApplied, share:share,
    remoteBid:remoteBid, finalBid:finalBid, stage:stage, wp:wp, moved:finalBid-remoteBid,
    targetPct: retail>0 ? target/retail*100 : 0};
}

function ledger(){
  var c = calc(), rows = [];
  function line(l, v, m, cls){ rows.push('<div class="lerow '+(cls||'')+'"><span class="lbl">'+C.esc(l)+(m?'<small>'+C.esc(m)+'</small>':'')+'</span><span class="amt">'+C.esc(v)+'</span></div>'); }
  line('Expected retail selling price', C.money(c.retail), C.metaLine(bd.f.retail)||'no source given');
  line('Less target gross profit', '-'+C.money(c.target), c.retail>0?C.pct(c.targetPct)+' of retail':'', 'neg');
  var fs = findings();
  line('Less recon allowance', '-'+C.money(c.recon), fs.length?fs.length+(fs.length===1?' finding':' findings')+' from the walkaround':'no findings in the walkaround yet', 'neg');
  fs.forEach(function(f){
    rows.push('<div class="lerow" style="padding-left:12px"><span class="lbl" style="font-size:12.5px;color:var(--muted)">'+C.esc(f.label)+
      '<small>'+C.esc(basisLabel(f.basis))+(f.note?' \u00b7 '+C.esc(f.note):'')+'</small></span><span class="amt" style="font-size:12.5px">-'+C.money(f.cost)+'</span></div>');
  });
  if(C.n0(bd.f.extraRecon.v)) line('Less '+(bd.extraLabel||'extra recon'), '-'+C.money(bd.f.extraRecon.v), C.metaLine(bd.f.extraRecon)||'no source given', 'neg');
  line('Less transport and collection', '-'+C.money(c.transport), C.metaLine(bd.f.transport)||'no source given', 'neg');
  line('Less other acquisition costs', '-'+C.money(c.other), C.metaLine(bd.f.other)||'no source given', 'neg');
  line('Less risk reserve', '-'+C.money(c.reserve), 'for what you cannot see yet', 'neg');
  if(c.unc) line('Less uncertainty allowance', '-'+C.money(c.uncApplied),
    Math.round(c.share*100)+'% of the car is still unchecked'+(c.uncApplied!==c.unc?' (full '+C.money(c.unc)+' at the remote stage)':''), 'neg');
  rows.push('<div class="lerow sum"><span class="lbl">Maximum acquisition bid</span><span class="amt">'+C.money(c.maxBid)+'</span></div>');
  return '<div class="led">'+rows.join('')+'</div>';
}

function feedHTML(){
  var fs = findings();
  if(!fs.length){
    return '<div class="wfeed"><div class="wf-empty">No findings yet. Open the <b>Walkaround</b> tab and tap what you see. Every finding lands here with its cost, and the maximum bid moves with it.</div></div>';
  }
  var html = '<div class="wfeed">';
  fs.forEach(function(f){
    html += '<div class="wf-row" data-fid="'+f.id+'">'+
      '<div class="wfl">'+C.esc(f.label)+'<span>'+C.esc(f.group)+(f.note?' \u00b7 '+C.esc(f.note):'')+'</span></div>'+
      '<div class="wfc">'+
        '<input type="number" min="0" step="50" data-fcost="'+f.id+'" value="'+f.cost+'" aria-label="Cost for '+C.esc(f.label)+'">'+
        '<select data-fbasis="'+f.id+'" aria-label="Basis for '+C.esc(f.label)+'">'+
          BASIS.map(function(b){ return '<option value="'+b.k+'"'+(f.basis===b.k?' selected':'')+'>'+b.l+'</option>'; }).join('')+
        '</select>'+
      '</div></div>';
  });
  var c = calc();
  html += '<div class="wf-tot"><span>Recon allowance</span><b>'+C.money(c.recon)+'</b></div></div>';
  html += '<div class="legend">'+BASIS.map(function(b){ return '<span class="dchip c-quiet">'+b.l+'</span>'; }).join('')+'</div>'+
    '<p class="hint" style="margin-top:8px">A supplier quote is a number someone will hold you to. An estimate is a guess with a price on it. Say which one each line is, because they are not the same.</p>';
  return html;
}

function bindFeed(){
  var host = document.getElementById('bdOut');
  if(!host) return;
  if(host.getAttribute('data-feed')) return;
  host.setAttribute('data-feed','1');
  host.addEventListener('input', function(e){
    var fid = e.target.getAttribute('data-fcost');
    var bid = e.target.getAttribute('data-fbasis');
    if(fid){
      var w = C.appWalk();
      if(w[fid]){ w[fid].c = Math.max(0, Number(e.target.value)||0); C.appSave(); C.appWalkRender(); refresh(); }
    } else if(bid){
      bd.basis[bid] = e.target.value; save(); refresh();
    }
  });
  host.addEventListener('change', function(e){
    var bid = e.target.getAttribute('data-fbasis');
    if(bid){ bd.basis[bid] = e.target.value; save(); refresh(); }
  });
}

function refresh(){
  var c = calc();
  ['retail','target','transport','other','reserve','extraRecon'].forEach(function(id){
    var el = document.getElementById('bch_'+id);
    if(el && bd.f[id]) el.innerHTML = C.chip(bd.f[id]);
  });
  var out = document.getElementById('bdOut');
  if(!out) return;
  var started = c.retail>0;

  var banner = '';
  if(c.critical.length){
    banner += '<div class="vbanner red"><b>Critical risk unresolved.</b> '+C.esc(c.critical[0])+'. That is a walk-away until someone proves it.</div>';
  }
  if(c.serious.length){
    banner += '<div class="vbanner amber"><b>'+c.serious.length+' serious '+(c.serious.length===1?'risk':'risks')+' still open.</b> '+
      'Each one belongs in the risk reserve, or in writing from the seller.</div>';
  }
  if(bd.f.retail.src && C.statusOf(bd.f.retail).k==='expired'){
    banner += '<div class="vbanner red"><b>The retail price you are working from has expired</b> (valid to '+C.fmtD(bd.f.retail.val)+'). Re-check the adverts before you bid.</div>';
  }

  out.innerHTML = '<div class="desk-out">'+
    '<div class="panel pad">'+banner+
      '<div class="dec '+c.dec.k+'"><div class="dl">Decision</div><div class="dv">'+c.dec.label+'</div><div class="dx">'+C.esc(c.dec.why)+'</div></div>'+
      '<div class="stages">'+
        '<div class="stg'+(c.stage==='remote'?' on':'')+'"><div class="sl">1 \u00b7 Remote estimate</div><div class="sv">'+(started?C.money(c.remoteBid):'\u2014')+'</div><div class="sx">conditional, photos only</div></div>'+
        '<div class="stg'+(c.stage==='partial'?' on':'')+'"><div class="sl">2 \u00b7 Verified on arrival</div><div class="sv">'+(started?C.money(c.maxBid):'\u2014')+'</div><div class="sx">'+c.wp.checked+' of '+c.wp.total+' items walked</div></div>'+
        '<div class="stg'+(c.stage==='final'?' on':'')+'"><div class="sl">3 \u00b7 Final offer</div><div class="sv">'+(started?C.money(c.finalBid):'\u2014')+'</div><div class="sx">everything checked</div></div>'+
      '</div>'+
      (started&&c.moved?'<p class="hint" style="margin-top:8px">The trip changed the bid by '+C.money(c.moved)+', from the remote '+C.money(c.remoteBid)+' to the final '+C.money(c.finalBid)+'.</p>':'')+
      '<div class="two" style="margin-top:12px">'+
        '<div class="numbox"><div class="nl">Maximum acquisition bid</div>'+
          '<div class="nv'+(c.maxBid<0?' neg':'')+'">'+(started?C.money(c.maxBid):'\u2014')+'</div>'+
          '<div class="ns">'+(started?'retail '+C.money(c.retail)+' less every line below':'Nothing entered yet')+'</div></div>'+
        '<div class="numbox alt"><div class="nl">Gross if you paid the ask</div>'+
          '<div class="nv'+(c.grossAtAsk<0?' neg':'')+'">'+(c.asking>0&&started?C.money(c.grossAtAsk):'\u2014')+'</div>'+
          '<div class="ns">'+(c.asking>0&&started?'at an ask of '+C.money(c.asking):'Enter the ask')+'</div></div>'+
      '</div>'+
      (started?ledger():'<p class="hint" style="margin-top:14px">Start with the expected retail price. The bid is built backwards from it, one visible line at a time.</p>')+
      (c.maxBid<0?'<div class="vbanner red" style="margin-top:12px"><b>The maximum bid is below zero.</b> At these numbers there is no price at which this car makes your target. That is the answer.</div>':'')+
      '<div class="acts">'+
        '<button class="btn" type="button" id="bdSheet">Build the bid sheet</button>'+
        '<button class="btn ghost" type="button" id="bdCopy">Copy as text</button>'+
      '</div>'+
    '</div>'+
    '<div class="panel pad"><div class="grp-h"><p class="sec-label">Findings from the walkaround</p><span class="who">live</span></div>'+feedHTML()+'</div>'+
    '<div class="panel pad"><div class="grp-h"><p class="sec-label">Where the numbers came from</p></div>'+sourcesHTML()+'</div>'+
  '</div>';
  bindFeed();

  var otherBar = document.getElementById('ddBar'); if(otherBar) otherBar.hidden = true;
  var b = document.getElementById('bdBar');
  if(b){
    b.hidden = false;
    b.innerHTML = '<div class="b1"><div class="bl">Maximum bid</div><div class="bv">'+(started?C.money(c.maxBid):'\u2014')+'</div></div>'+
      '<div class="b2"><div class="bl">Decision</div><div class="bv">'+c.dec.label+'</div></div>';
    b.onclick = function(){ var el=document.querySelector('#bdOut'); if(el) el.scrollIntoView({behavior:'smooth',block:'start'}); };
  }
  var sb = document.getElementById('bdSheet'); if(sb) sb.addEventListener('click', openSheet);
  var cb = document.getElementById('bdCopy'); if(cb) cb.addEventListener('click', function(){ C.copyText(bidText(), cb); });
}

function sourcesHTML(){
  var rows = [['retail','Expected retail price'],['target','Target gross profit'],['transport','Transport'],['other','Other costs'],['reserve','Risk reserve'],['extraRecon','Extra recon']];
  var any = false, html = '<div class="led">';
  rows.forEach(function(p){
    var f = bd.f[p[0]]; if(!f) return;
    var s = C.statusOf(f); if(s.k==='empty') return; any = true;
    html += '<div class="lerow"><span class="lbl">'+C.esc(p[1])+(f.src?'<small>'+C.esc(C.metaLine(f))+'</small>':'<small>no source given</small>')+'</span><span class="amt">'+C.chip(f)+'</span></div>';
  });
  html += '</div>';
  return any ? html : '<p class="who">No sourced figures yet.</p>';
}

function bidText(){
  var c = calc(), fs = findings();
  var L = [];
  L.push('ACQUISITION SHEET - internal');
  L.push('CarTruth, Buy desk');
  L.push('');
  L.push('Vehicle: '+(bd.veh||'-')+(bd.reg?' ('+bd.reg+')':''));
  if(bd.vin) L.push('VIN: '+bd.vin);
  if(bd.km) L.push('Mileage: '+C.grp(bd.km)+' km');
  if(bd.seller) L.push('Seller: '+bd.seller);
  L.push('');
  L.push('THE BID');
  L.push('Expected retail price: '+C.money(c.retail));
  L.push('Less target gross profit: -'+C.money(c.target));
  L.push('Less recon allowance: -'+C.money(c.recon));
  fs.forEach(function(f){ L.push('   '+(f.label)+': -'+C.money(f.cost)+' ('+basisLabel(f.basis)+')'); });
  if(C.n0(bd.f.extraRecon.v)) L.push('   '+(bd.extraLabel||'Extra recon')+': -'+C.money(bd.f.extraRecon.v));
  L.push('Less transport: -'+C.money(c.transport));
  L.push('Less other acquisition costs: -'+C.money(c.other));
  L.push('Less risk reserve: -'+C.money(c.reserve));
  if(c.unc) L.push('Less uncertainty allowance: -'+C.money(c.uncApplied)+' ('+Math.round(c.share*100)+'% of the car unchecked)');
  L.push('MAXIMUM BID: '+C.money(c.maxBid));
  L.push('');
  L.push('STAGES');
  L.push('1 Remote estimate (photos only): '+C.money(c.remoteBid));
  L.push('2 Verified on arrival ('+c.wp.checked+' of '+c.wp.total+' walked): '+C.money(c.maxBid));
  L.push('3 Final offer (all checked): '+C.money(c.finalBid));
  L.push('');
  L.push('Seller asking: '+(c.asking?C.money(c.asking):'-'));
  L.push('Decision: '+c.dec.label+' - '+c.dec.why);
  if(c.asking) L.push('Gross at the ask: '+C.money(c.grossAtAsk));
  if(c.critical.length||c.serious.length){
    L.push('');
    L.push('Unresolved risks:');
    c.critical.concat(c.serious).forEach(function(r){ L.push('   - '+r); });
  }
  L.push('');
  L.push('Estimate only. Not a valuation, not an offer to the seller.');
  return L.join('\n');
}

function openSheet(){
  var c = calc(), fs = findings();
  var d = new Date();
  var stamp = d.getDate()+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]+' '+d.getFullYear();
  var sec = [];
  sec.push('<div class="sh-sec"><h3>The car</h3>'+
    '<div class="sh-row"><span class="sl">Vehicle</span><span class="sv">'+C.esc(bd.veh||'-')+'</span></div>'+
    '<div class="sh-row"><span class="sl">Registration</span><span class="sv">'+C.esc(bd.reg||'-')+'</span></div>'+
    (bd.vin?'<div class="sh-row"><span class="sl">VIN</span><span class="sv">'+C.esc(bd.vin)+'</span></div>':'')+
    (bd.km?'<div class="sh-row"><span class="sl">Mileage</span><span class="sv">'+C.esc(C.grp(bd.km))+' km</span></div>':'')+
    (bd.seller?'<div class="sh-row"><span class="sl">Seller</span><span class="sv">'+C.esc(bd.seller)+'</span></div>':'')+
  '</div>');
  sec.push('<div class="sh-sec"><h3>The bid</h3>'+
    '<div class="sh-row"><span class="sl">Expected retail price</span><span class="sv">'+C.money(c.retail)+'</span></div>'+
    '<div class="sh-row"><span class="sl">Less target gross profit</span><span class="sv">-'+C.money(c.target)+'</span></div>'+
    '<div class="sh-row"><span class="sl">Less recon allowance</span><span class="sv">-'+C.money(c.recon)+'</span></div>'+
    fs.map(function(f){ return '<div class="sh-row" style="padding-left:14px"><span class="sl" style="font-size:12px;color:var(--muted)">'+C.esc(f.label)+' <small>'+C.esc(basisLabel(f.basis))+'</small></span><span class="sv" style="font-size:12px">-'+C.money(f.cost)+'</span></div>'; }).join('')+
    (C.n0(bd.f.extraRecon.v)?'<div class="sh-row"><span class="sl">Less '+C.esc(bd.extraLabel||'extra recon')+'</span><span class="sv">-'+C.money(bd.f.extraRecon.v)+'</span></div>':'')+
    '<div class="sh-row"><span class="sl">Less transport and collection</span><span class="sv">-'+C.money(c.transport)+'</span></div>'+
    '<div class="sh-row"><span class="sl">Less other acquisition costs</span><span class="sv">-'+C.money(c.other)+'</span></div>'+
    '<div class="sh-row"><span class="sl">Less risk reserve</span><span class="sv">-'+C.money(c.reserve)+'</span></div>'+
    '<div class="sh-row st"><span class="sl">Maximum acquisition bid</span><span class="sv">'+C.money(c.maxBid)+'</span></div>'+
  '</div>');
  sec.push('<div class="sh-sec"><h3>The decision</h3>'+
    '<div class="sh-row"><span class="sl">Seller asking</span><span class="sv">'+(c.asking?C.money(c.asking):'-')+'</span></div>'+
    '<div class="sh-row"><span class="sl">Gross if you paid the ask</span><span class="sv">'+(c.asking?C.money(c.grossAtAsk):'-')+'</span></div>'+
    '<div class="sh-row st"><span class="sl">Decision</span><span class="sv">'+c.dec.label+'</span></div>'+
  '</div>');
  if(c.critical.length||c.serious.length){
    sec.push('<div class="sh-sec"><h3>Unresolved risks</h3>'+
      c.critical.concat(c.serious).map(function(r){ return '<div class="sh-row"><span class="sl">'+C.esc(r)+'</span><span class="sv">open</span></div>'; }).join('')+'</div>');
  }
  var html = '<div class="sh-top"><div><div class="sh-brand">CarTruth<span>Buy desk \u00b7 acquisition sheet</span></div></div>'+
    '<div class="sh-meta">Prepared '+C.esc(stamp)+'<br>Internal document<br>'+C.esc(bd.seller||'')+'</div></div>'+
    '<div class="sh-flag">Internal working sheet, not a customer document and not an offer to the seller.</div>'+
    '<div class="sh-big">'+
      '<div><div class="bl">Maximum acquisition bid</div><div class="bv">'+C.money(c.maxBid)+'</div></div>'+
      '<div><div class="bl">Decision</div><div class="bv">'+c.dec.label+'</div></div>'+
    '</div>'+ sec.join('')+
    '<div class="sh-note">Built from the figures entered in CarTruth. A repair line marked Estimate is a guess with a price on it, not a supplier quotation. '+
    'The retail price is an expectation, not a market valuation. Nothing here is an offer.</div>';

  var pdf = C.pdfBytes({
    brand:'CarTruth', sub:'Buy desk \u00b7 acquisition sheet',
    meta:['Prepared '+stamp,'Internal document', bd.seller||''],
    title:(bd.veh||'Vehicle')+(bd.reg?'  '+bd.reg:''),
    sections:[
      {h:'The car', rows:[
        {l:'Vehicle', v:bd.veh||'-'}, {l:'Registration', v:bd.reg||'-'},
        {l:'VIN', v:bd.vin||'-'}, {l:'Mileage', v:bd.km?C.grp(bd.km)+' km':'-'},
        {l:'Seller', v:bd.seller||'-'}
      ]},
      {h:'The bid', rows:[
        {l:'Expected retail price', v:C.money(c.retail), m:C.metaLine(bd.f.retail)},
        {l:'Less target gross profit', v:'-'+C.money(c.target)},
        {l:'Less recon allowance', v:'-'+C.money(c.recon), m:fs.length?fs.length+' findings from the walkaround':'no findings'},
        {l:'Less transport', v:'-'+C.money(c.transport)},
        {l:'Less other acquisition costs', v:'-'+C.money(c.other)},
        {l:'Less risk reserve', v:'-'+C.money(c.reserve)},
        {l:'Less uncertainty allowance', v:'-'+C.money(c.uncApplied), m:Math.round(c.share*100)+'% of the car unchecked'},
        {l:'Maximum acquisition bid', v:C.money(c.maxBid), st:true}
      ]},
      {h:'Recon, line by line', rows: fs.length ? fs.map(function(f){
          return {l:f.label, v:'-'+C.money(f.cost), m:basisLabel(f.basis)+(f.note?' - '+f.note:'')};
        }).concat(C.n0(bd.f.extraRecon.v)?[{l:(bd.extraLabel||'Extra recon'), v:'-'+C.money(bd.f.extraRecon.v)}]:[])
        : [{l:'No walkaround findings', v:'-'}]},
      {h:'Three stages of one record', rows:[
        {l:'1 Remote estimate, photos only', v:C.money(c.remoteBid)},
        {l:'2 Verified on arrival, '+c.wp.checked+' of '+c.wp.total+' walked', v:C.money(c.maxBid)},
        {l:'3 Final offer, everything checked', v:C.money(c.finalBid)},
        {l:'What the trip changed', v:C.money(c.moved), st:true}
      ]},
      {h:'The decision', rows:[
        {l:'Seller asking', v:c.asking?C.money(c.asking):'-'},
        {l:'Gross if you paid the ask', v:c.asking?C.money(c.grossAtAsk):'-'},
        {l:'Decision', v:c.dec.label, st:true}
      ]}
    ],
    big:[{l:'Maximum acquisition bid', v:C.money(c.maxBid)},{l:'Decision', v:c.dec.label}],
    flags: c.critical.concat(c.serious).map(function(r){ return 'Unresolved: '+r; }),
    notes:['Internal working sheet. A repair line marked Estimate is not a supplier quotation. The retail price is an expectation, not a market valuation.'],
    foot:'CarTruth, Buy desk \u00b7 naha1981.github.io/odotrace \u00b7 internal'
  });
  C.openSheet('Acquisition sheet', html, bidText(), pdf, 'cartruth-acquisition-sheet.pdf');
}

/* ---- example and clear ---- */
function loadExample(){
  bd.veh = 'Mercedes-Benz GLC 250'; bd.reg = 'GP 385 000'; bd.vin=''; bd.km='112000';
  bd.seller = 'Dealer on the live'; bd.listing=''; bd.asking='385000'; bd.authorised=''; bd.extraLabel=''; bd.mode='remote';
  bd.f = {
    retail:{v:450000, src:'AutoTrader and Cars.co.za adverts', conf:C.TODAY, val:''},
    target:{v:40000, src:'', conf:'', val:''},
    transport:{v:3000, src:'Transporter quote', conf:C.TODAY, val:''},
    other:{v:2000, src:'Auction fee and valet', conf:C.TODAY, val:''},
    reserve:{v:5000, src:'', conf:'', val:''},
    uncertainty:{v:12000, src:'', conf:'', val:''},
    extraRecon:{v:'', src:'', conf:'', val:''}
  };
  bd.basis = {}; bd.risks = {};
  save(); buildForm(); refresh();
  document.getElementById('bdForm').scrollIntoView({behavior:'smooth',block:'start'});
}
function clearSheet(){ bd = clone(DEF); save(); buildForm(); refresh(); }

window.BD = {build:function(){ buildForm(); refresh(); }, refresh:refresh, calc:calc, findings:findings};
})();

/* ============================================================
   5. the sheet overlay, the shared record, the boot
   ============================================================ */
(function(){
'use strict';
var C = window.CAR;

function el(id){ return document.getElementById(id); }

function closeSheet(){
  var w = el('sheetWrap');
  if(!w) return;
  w.hidden = true;
  document.body.style.overflow = '';
}

function openSheet(name, html, text, pdfString, filename){
  var w = el('sheetWrap'), s = el('sheet');
  if(!w || !s) return;
  s.innerHTML = html;
  w.hidden = false;
  document.body.style.overflow = 'hidden';
  var nm = el('sheetName'); if(nm) nm.textContent = name;
  var p = el('sheetPdf');
  if(p) p.onclick = function(){
    var ok = C.download(filename||'cartruth-sheet.pdf', pdfString, 'application/pdf');
    if(!ok) C.flash(p, 'Download blocked');
  };
  var cp = el('sheetCopy');
  if(cp) cp.onclick = function(){ C.copyText(text||'', cp); };
  var wa = el('sheetWa');
  if(wa) wa.onclick = function(){
    var t = (text||'');
    if(t.length > 1700) t = t.slice(0,1700) + '\n...';
    var url = 'https://wa.me/?text=' + encodeURIComponent(t);
    var win = window.open(url, '_blank', 'noopener');
    if(!win) C.flash(wa, 'Popup blocked');
  };
  var pr = el('sheetPrint');
  if(pr) pr.onclick = function(){ window.print(); };
  var cl = el('sheetClose');
  if(cl) cl.onclick = closeSheet;
  var sc = document.querySelector('.sheet-scroll');
  if(sc) sc.scrollTop = 0;
}

/* the one vehicle record, shown at the top of both desks */
function renderRecord(hostId){
  var host = el(hostId);
  if(!host) return;
  var rec = C.vehicle();
  var st = null; try{ st = window.state; }catch(e){}
  var id = (st && st.id) ? st.id : (rec.id || '');
  var readings = C.appReadings();
  var findings = 0;
  var w = C.appWalk();
  Object.keys(w||{}).forEach(function(k){ if(w[k] && w[k].s==='find') findings++; });
  var rows = [];
  rows.push('<li><span>Registration</span><b>'+(id||'\u2014')+'</b></li>');
  if(rec.vin) rows.push('<li><span>VIN</span><b>'+C.esc(rec.vin)+'</b></li>');
  rows.push('<li><span>Odometer readings</span><b>'+(readings?readings:'none yet')+'</b></li>');
  rows.push('<li><span>Walkaround findings</span><b>'+(findings?findings:'none yet')+'</b></li>');
  var body = id
    ? '<ul>'+rows.join('')+'</ul>'
    : '<p class="vr-empty">No vehicle loaded yet. Put a registration or VIN into OdoTrace and both desks read the same record. Everything you type here stays in this browser.</p>';
  host.innerHTML = '<div class="vehrec"><div class="vr-h"><p class="sec-label">One vehicle record</p>'+
    (id?'<span class="dchip c-quiet">'+(rec.vin?'VIN linked':'registration only')+'</span>':'')+'</div>'+body+'</div>';
}

C.openSheet = openSheet;
C.closeSheet = closeSheet;
C.show = function(which){
  if(which==='deal'){ renderRecord('ddRec'); if(window.DD) window.DD.build(); }
  else if(which==='buy'){ renderRecord('bdRec'); if(window.BD) window.BD.build(); }
};
C.renderRecord = renderRecord;

function boot(){
  var w = el('sheetWrap');
  if(w) w.addEventListener('click', function(e){ if(e.target === w) closeSheet(); });
  document.addEventListener('keydown', function(e){
    if(e.key==='Escape'){ var sw = el('sheetWrap'); if(sw && !sw.hidden) closeSheet(); }
  });
  /* deep link: #deal or #buy */
  var h = (location.hash||'').toLowerCase();
  if(h.indexOf('deal')>-1 && typeof window.setWalkView==='function') window.setWalkView('deal');
  else if(h.indexOf('buy')>-1 && typeof window.setWalkView==='function') window.setWalkView('buy');
}

if(typeof document!=='undefined'){
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}
})();
