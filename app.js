'use strict';

/* ---------- reference data (sourced, not invented) ---------- */

// Where each reading comes from, and how much weight it carries.
var SOURCES = [
  { id:'listing',      label:'Advert',            strength:'medium' },
  { id:'service',      label:'Service book',      strength:'strong' },
  { id:'invoice',      label:'Workshop invoice',  strength:'strong' },
  { id:'manufacturer', label:'Manufacturer record', strength:'strong' },
  { id:'roadworthy',   label:'Roadworthy',        strength:'strong' },
  { id:'odometer',     label:'Odometer photo',    strength:'strong' },
  { id:'auction',      label:'Auction report',    strength:'medium' },
  { id:'seller',       label:'Seller message',    strength:'weak' },
  { id:'other',        label:'Other',             strength:'weak' }
];
var SRC = {};
SOURCES.forEach(function(s){ SRC[s.id]=s; });

// Province suffixes on South African plates (Wikipedia: Vehicle registration plates of South Africa).
var PROVINCES = {
  GP:'Gauteng', ZN:'KwaZulu-Natal', KZN:'KwaZulu-Natal', EC:'Eastern Cape', FS:'Free State',
  MP:'Mpumalanga', LP:'Limpopo', L:'Limpopo', NC:'Northern Cape', NW:'North West',
  WC:'Western Cape', WP:'Western Cape'
};

// World manufacturer identifiers assigned in South Africa (Wikipedia VIN article, WMI table).
var SA_WMI = {
  AAA:'Audi South Africa (built by Volkswagen of South Africa)',
  AAK:'FAW Vehicle Manufacturers SA',
  AAM:'MAN Automotive South Africa',
  AAV:'Volkswagen of South Africa',
  ABJ:'Mercedes-Benz South Africa (Mitsubishi Colt, Triton, Fuso)',
  ABM:'BMW Southern Africa',
  ACV:'Isuzu Motors South Africa',
  AC5:'Hyundai Automotive South Africa',
  ADD:'UD Trucks Southern Africa',
  ADM:'General Motors South Africa (Isuzu until 2018)',
  ADN:'Nissan South Africa',
  ADR:'Renault Sandero, built by Nissan South Africa',
  ADX:'Tata Automobile Corporation SA',
  AFA:'Ford Motor Company of Southern Africa',
  AFB:'Mazda BT-50, built by Ford South Africa',
  AHH:'Hino South Africa',
  AHM:'Honda Ballade, built by Mercedes-Benz South Africa',
  AHT:'Toyota South Africa Motors',
  BAB:'BMW',
  NC0:'BMW South Africa'
};

// Country of manufacture from the first two VIN characters (Wikipedia country code table).
var COUNTRY2 = {
  AA:'South Africa',AB:'South Africa',AC:'South Africa',AD:'South Africa',AE:'South Africa',
  AF:'South Africa',AG:'South Africa',AH:'South Africa',
  AL:'Lesotho',AM:'Lesotho',AN:'Botswana',AP:'Botswana',AR:'Namibia',AS:'Namibia',
  A2:'Zimbabwe',A3:'Zimbabwe',A4:'Mozambique',A5:'Mozambique',
  MA:'India',MB:'India',MC:'India',MD:'India',ME:'India',
  MF:'Indonesia',MG:'Indonesia',MH:'Indonesia',MJ:'Indonesia',MK:'Indonesia',
  ML:'Thailand',MM:'Thailand',MR:'Thailand',
  NL:'Turkey',NM:'Turkey',NN:'Turkey',NP:'Turkey',NR:'Turkey',
  SA:'United Kingdom',SB:'United Kingdom',SC:'United Kingdom',SD:'United Kingdom',
  SE:'United Kingdom',SF:'United Kingdom',SG:'United Kingdom',SH:'United Kingdom',
  SJ:'United Kingdom',SK:'United Kingdom',SL:'United Kingdom',SM:'United Kingdom',
  SN:'Germany',SP:'Germany',SQ:'Germany',SR:'Germany',SS:'Germany',ST:'Germany',
  SU:'Poland',SV:'Poland',SW:'Poland',SX:'Poland',SY:'Poland',SZ:'Poland',
  TA:'Switzerland',TB:'Switzerland',TC:'Switzerland',TD:'Switzerland',TE:'Switzerland',
  TJ:'Czech Republic',TK:'Czech Republic',TL:'Czech Republic',TM:'Czech Republic',
  TN:'Czech Republic',TP:'Czech Republic',
  TR:'Hungary',TS:'Hungary',TT:'Hungary',TU:'Hungary',TV:'Hungary',
  TW:'Portugal',TX:'Portugal',TY:'Portugal',TZ:'Portugal',T7:'Netherlands',T8:'Netherlands',
  UA:'Spain',UB:'Spain',UC:'Spain',VS:'Spain',VT:'Spain',VW:'Spain',
  UH:'Denmark',UJ:'Denmark',UK:'Denmark',UL:'Denmark',UM:'Denmark',
  UN:'Ireland',UP:'Ireland',UR:'Ireland',
  VA:'Austria',VB:'Austria',VC:'Austria',VD:'Austria',VE:'Austria',
  VF:'France',VG:'France',VH:'France',VJ:'France',VK:'France',VL:'France',VM:'France',
  VN:'France',VP:'France',VR:'France',VX:'France',VY:'France',VZ:'France',
  XA:'Bulgaria',XB:'Bulgaria',XC:'Bulgaria',XF:'Greece',XG:'Greece',XH:'Greece',
  XL:'Netherlands',XM:'Netherlands',XN:'Netherlands',XP:'Netherlands',XR:'Netherlands',
  YA:'Belgium',YB:'Belgium',YC:'Belgium',YD:'Belgium',YE:'Belgium',
  YF:'Finland',YG:'Finland',YH:'Finland',YJ:'Finland',YK:'Finland',
  YS:'Sweden',YT:'Sweden',YU:'Sweden',YV:'Sweden',YW:'Sweden',
  YX:'Norway',YY:'Norway',YZ:'Norway',Y0:'Norway',Y1:'Norway',Y2:'Norway',
  ZA:'Italy',ZB:'Italy',ZC:'Italy',ZD:'Italy',ZE:'Italy',ZF:'Italy',ZG:'Italy',
  ZH:'Italy',ZJ:'Italy',ZK:'Italy',ZL:'Italy',ZM:'Italy',ZN:'Italy',ZP:'Italy',
  ZR:'Italy',ZS:'Italy',ZT:'Italy',ZU:'Italy'
};
var COUNTRY1 = {
  J:'Japan', K:'South Korea', L:'China', H:'China', R:'Taiwan',
  1:'United States', 4:'United States', 5:'United States', 7:'United States',
  2:'Canada', 3:'Mexico', 6:'Australia', 8:'Argentina', 9:'Brazil', W:'Germany'
};
var REGION1 = {
  A:'Africa',B:'Africa',C:'Africa',D:'Africa',E:'Europe',F:'Europe',G:'Europe',
  H:'Asia',J:'Asia',K:'Asia',L:'Asia',M:'Asia',N:'Asia',P:'Asia',R:'Asia',
  S:'Europe',T:'Europe',U:'Europe',V:'Europe',W:'Europe',X:'Europe',Y:'Europe',Z:'Europe',
  1:'North America',2:'North America',3:'North America',4:'North America',5:'North America',
  6:'Oceania',7:'North America',8:'South America',9:'South America'
};

// Model year code in position 10 (ISO 3779 / 49 CFR 565). 30-year cycle.
var YEAR_CODES = {
  A:1980,B:1981,C:1982,D:1983,E:1984,F:1985,G:1986,H:1987,J:1988,K:1989,
  L:1990,M:1991,N:1992,P:1993,R:1994,S:1995,T:1996,V:1997,W:1998,X:1999,Y:2000,
  '1':2001,'2':2002,'3':2003,'4':2004,'5':2005,'6':2006,'7':2007,'8':2008,'9':2009
};

/* ---------- helpers ---------- */

var $ = function(sel){ return document.querySelector(sel); };
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){
  return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function num(n){ return Number(n).toLocaleString('en-ZA').replace(/,/g,' '); }
function today(){ var d=new Date(); return d.toISOString().slice(0,10); }
function parseDate(s){ return new Date(s+'T00:00:00'); }
function fmtDate(s){
  var d=parseDate(s);
  if(isNaN(d)) return s;
  return d.toLocaleDateString('en-ZA',{day:'numeric',month:'short',year:'numeric'});
}
function daysBetween(a,b){ return Math.round((parseDate(b)-parseDate(a))/86400000); }
function monthsBetween(a,b){ return daysBetween(a,b)/30.44; }
function yearsBetween(a,b){ return daysBetween(a,b)/365.25; }
function plural(n,one,many){ return n+' '+(n===1?one:many); }

/* ---------- state ---------- */

var state = { id:'', readings:[], sample:false };

function cleanReadings(list){
  return (list||[]).filter(function(r){
    return r && /^\d{4}-\d{2}-\d{2}$/.test(r.d) && isFinite(r.km) && r.km>=0 && r.km<=2000000;
  }).map(function(r){
    return { d:r.d, km:Math.round(Number(r.km)), src:SRC[r.src]?r.src:'other',
             by:r.by||'seller', url:String(r.url||'').slice(0,300), note:String(r.note||'').slice(0,140) };
  }).sort(function(a,b){ return a.d<b.d?-1:a.d>b.d?1:0; });
}

function save(){
  try{ localStorage.setItem('odotrace.v1', JSON.stringify(state)); }catch(e){}
}
function load(){
  try{
    var raw=localStorage.getItem('odotrace.v1');
    if(!raw) return false;
    var s=JSON.parse(raw);
    if(!s||!s.id) return false;
    state={ id:String(s.id), readings:cleanReadings(s.readings), sample:!!s.sample };
    return true;
  }catch(e){ return false; }
}

/* ---------- share link ---------- */

function b64encode(str){
  var bytes=new TextEncoder().encode(str), bin='';
  for(var i=0;i<bytes.length;i++) bin+=String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function b64decode(s){
  var p=s.replace(/-/g,'+').replace(/_/g,'/');
  while(p.length%4) p+='=';
  var bin=atob(p), bytes=new Uint8Array(bin.length);
  for(var i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function shareUrl(){
  var w=[];
  var map=state.walk||{};
  Object.keys(map).forEach(function(k){
    var e=map[k];
    if(!e||!e.s) return;
    w.push([k,e.s,Math.round(Number(e.c)||0),String(e.n||'').slice(0,80)]);
  });
  var packed={ i:state.id, s:state.sample?1:0,
    r:state.readings.map(function(r){ return [r.d,r.km,r.src,r.by,r.note,r.url]; }),
    p:Math.round(Number(state.asking)||0), m:Number(state.margin)||0, w:w,
    v:(document.getElementById('viewWalk') && !document.getElementById('viewWalk').hidden)?'w':'' };
  return location.origin+location.pathname+'#r='+b64encode(JSON.stringify(packed));
}
function syncUrl(){
  if(!state.id){ history.replaceState(null,'',location.pathname); return; }
  try{ history.replaceState(null,'',shareUrl()); }catch(e){}
  $('#shareUrl').value = shareUrl();
}
function readHash(){
  var m=location.hash.match(/[#&]r=([A-Za-z0-9\-_]+)/);
  if(!m) return false;
  try{
    var p=JSON.parse(b64decode(m[1]));
    if(!p||!p.i) return false;
    var walk={};
    (p.w||[]).forEach(function(a){ if(a&&a[0]) walk[a[0]]={s:a[1],c:a[2],n:a[3]||''}; });
    state={ id:String(p.i), sample:!!p.s, readings:cleanReadings((p.r||[]).map(function(a){
      return { d:a[0], km:a[1], src:a[2], by:a[3], note:a[4], url:a[5] }; })),
      walk:walk, asking:Number(p.p)||0, margin:(p.m===undefined?8:Number(p.m)) };
    return true;
  }catch(e){ return false; }
}

/* ---------- VIN and plate decoding ---------- */

function looksLikeVin(v){ return /^[A-HJ-NPR-Z0-9]{17}$/.test(v); }

function decodeVin(vin){
  var wmi=vin.slice(0,3), two=vin.slice(0,2), one=vin.slice(0,1);
  var maker=SA_WMI[wmi]||'';
  var country=COUNTRY2[two]||COUNTRY1[one]||'';
  var region=REGION1[one]||'';
  var code=vin.slice(9,10);
  var year=YEAR_CODES[code]||null;
  var thisYear=new Date().getFullYear();
  if(year!==null){
    var alt=year+30;
    if(alt<=thisYear+1) year=alt;
    else if(year>thisYear+1) year=year-30;
  }
  return { wmi:wmi, maker:maker, country:country, region:region,
           yearCode:code, year:year, plant:vin.slice(10,11), serial:vin.slice(11) };
}

function decodePlate(raw){
  var v=raw.toUpperCase().replace(/[^A-Z0-9]/g,'');
  var m=v.match(/^([A-Z]{2,3})(\d{2,6})([A-Z]{2,3})$/);   // e.g. BC12DFGP, ND123456ZN
  var prov='', core=v;
  if(m){
    core=m[1]+' '+m[2]+' '+m[3];
    var tail=m[3];
    if(PROVINCES[tail]){ prov=PROVINCES[tail]; core=m[1]+' '+m[2]+' ('+tail+')'; }
    else if(PROVINCES[tail.slice(-2)]){ prov=PROVINCES[tail.slice(-2)]; }
    else if(PROVINCES[tail.slice(-1)]){ prov=PROVINCES[tail.slice(-1)]; }
  } else {
    var tail2=v.match(/(GP|ZN|KZN|EC|FS|MP|LP|NC|NW|WC|WP|L)$/);
    if(tail2) prov=PROVINCES[tail2[1]]||'';
    core=raw.toUpperCase().trim();
  }
  // Old Cape and KwaZulu-Natal town formats carry no province suffix, e.g. CA 123-456, ND 123-456.
  var oldStyle=/^[A-Z]{2,3}\d{3,6}$/.test(v) && !prov;
  return { core:core, province:prov, recognised:!!m||oldStyle, oldStyle:oldStyle };
}

/* ---------- the verdict ---------- */

function analyse(rs){
  var out={tone:'none',title:'',why:'',flags:[]};

  if(rs.length===0){
    out.title='No readings yet';
    out.why='There is no free public odometer database in South Africa, so nothing can be pulled by registration alone. Add the first reading from the advert or the service book and the line starts here.';
    out.flags.push({t:'quiet',mk:'1',text:'<b>Ask the seller for the service book before you drive out.</b> The stamped pages are the strongest readings you will get.'});
    return out;
  }

  if(rs.length===1){
    out.tone='amber'; out.title='One reading. Nothing to compare.';
    out.why='A single reading on '+fmtDate(rs[0].d)+' at '+num(rs[0].km)+' km. One point is not a line: there is nothing earlier for it to be lower than.';
    out.flags.push({t:'amber',mk:'!',text:'<b>One point is not a check.</b> Get a second reading with a date: a service record, a roadworthy certificate, or an earlier advert for the same car.'});
    return out;
  }

  var rolls=[], i;
  for(i=1;i<rs.length;i++){ if(rs[i].km < rs[i-1].km) rolls.push([rs[i-1],rs[i]]); }

  if(rolls.length){
    out.tone='red'; out.title='Odometer goes backwards';
    var a=rolls[0][0], b=rolls[0][1];
    out.why='The reading on '+fmtDate(b.d)+' is '+num(a.km-b.km)+' km lower than the reading on '+fmtDate(a.d)+'. Between two dated records the number on the dash went down.';
    rolls.forEach(function(p){
      out.flags.push({t:'red',mk:'\u2193',text:'<b>'+num(p[0].km)+' km</b> on '+fmtDate(p[0].d)+' ('+SRC[p[0].src].label.toLowerCase()+')  \u2192  <b>'+num(p[1].km)+' km</b> on '+fmtDate(p[1].d)+' ('+SRC[p[1].src].label.toLowerCase()+'). A drop of '+num(p[0].km-p[1].km)+' km.'});
    });
  } else {
    out.tone='green'; out.title='No rollback in the readings we have';
    out.why=plural(rs.length,'reading','readings')+' between '+fmtDate(rs[0].d)+' and '+fmtDate(rs[rs.length-1].d)+'. Every later reading is higher than the one before it.';
  }

  // gaps
  for(i=1;i<rs.length;i++){
    var gapMonths=monthsBetween(rs[i-1].d, rs[i].d);
    if(gapMonths>18){
      out.flags.push({t:'amber',mk:'~',text:'<b>'+Math.round(gapMonths)+' months with no reading</b>, from '+fmtDate(rs[i-1].d)+' to '+fmtDate(rs[i].d)+'. A gap is not proof of anything, but it is where a reset would hide.'});
    }
    var segYears=yearsBetween(rs[i-1].d, rs[i].d);
    if(segYears>0.2){
      var rate=(rs[i].km-rs[i-1].km)/segYears;
      if(rate>60000){
        out.flags.push({t:'amber',mk:'!',text:'<b>'+num(Math.round(rate))+' km a year</b> between '+fmtDate(rs[i-1].d)+' and '+fmtDate(rs[i].d)+'. That is high. Check that one of the two numbers is not a typo or in miles.'});
      }
    }
  }

  // average
  var spanYears=yearsBetween(rs[0].d, rs[rs.length-1].d);
  if(spanYears>=2){
    var avg=(rs[rs.length-1].km-rs[0].km)/spanYears;
    if(avg>=0 && avg<4000){
      out.flags.push({t:'amber',mk:'?',text:'<b>'+num(Math.round(avg))+' km a year</b> across the record. Low for a car in daily use. Ask what it did in that time.'});
    }
  }

  // freshness
  var ageDays=daysBetween(rs[rs.length-1].d, today());
  if(ageDays>365){
    out.flags.push({t:'amber',mk:'!',text:'<b>The newest reading is '+Math.round(ageDays/30.44)+' months old.</b> Whatever the car has done since then is not on this line.'});
  }

  // evidence strength
  var strong=rs.filter(function(r){ return SRC[r.src].strength==='strong'; });
  if(strong.length===0){
    out.flags.push({t:'amber',mk:'!',text:'<b>None of these readings is a document.</b> They come from adverts or messages. One stamped page or invoice would move this from a claim to a record.'});
  }

  if(out.tone==='green' && !out.flags.length){
    out.flags.push({t:'ok',mk:'\u2713',text:'Every later reading is higher, the record covers '+Math.round(spanYears*12)+' months, and at least one reading is a document.'});
  }

  return out;
}

/* ---------- coverage strip ---------- */

function coverage(rs){
  var srcCount={}, i;
  rs.forEach(function(r){ srcCount[r.src]=1; });
  var nSrc=Object.keys(srcCount).length;
  var span='none';
  if(rs.length>1){
    var y=yearsBetween(rs[0].d, rs[rs.length-1].d);
    span = y>=1 ? (Math.floor(y)+' yr '+(Math.round((y%1)*12)||0)+' mo') : (Math.round(y*12)+' mo');
  } else if(rs.length===1){ span='one point'; }
  var newest='—';
  if(rs.length){
    var d=daysBetween(rs[rs.length-1].d, today());
    newest = d<=0 ? 'today' : (d<45 ? d+' days ago' : Math.round(d/30.44)+' months ago');
  }
  return [
    { k:'Readings', v:String(rs.length), s:rs.length===1?'one point':'on the line' },
    { k:'Sources', v:String(nSrc), s:nSrc===1?'one place':'places' },
    { k:'Covered', v:span, s:'first to last reading' },
    { k:'Newest', v:newest, s:rs.length?'':'no reading yet' }
  ];
}

/* ---------- chart ---------- */

function chartSVG(rs){
  if(!rs.length){
    return '<p class="chart-empty">No line yet. Add the first reading and the chart draws itself.</p>';
  }
  var host=document.getElementById('chartWrap');
  var W=Math.max(300,Math.min(880,(host&&host.clientWidth)||760));
  var narrow=W<520;
  var H=narrow?270:320, pl=narrow?42:58, pr=narrow?12:24, pt=narrow?30:36, pb=narrow?40:52;
  var t=function(d){ return parseDate(d).getTime(); };
  var t0=t(rs[0].d), t1=t(rs[rs.length-1].d);
  if(t1===t0){ t0-=86400000*60; t1+=86400000*60; }
  var kms=rs.map(function(r){ return r.km; });
  var kmin=Math.min.apply(null,kms), kmax=Math.max.apply(null,kms);
  if(kmax===kmin){ kmin-=5000; kmax+=5000; }
  var pad=(kmax-kmin)*0.22;
  kmin=Math.max(0,kmin-pad); kmax=kmax+pad;
  var X=function(d){ return pl+(t(d)-t0)/(t1-t0)*(W-pl-pr); };
  var Y=function(k){ return H-pb-(k-kmin)/(kmax-kmin)*(H-pt-pb); };

  var xs=rs.map(function(r){ return X(r.d); });
  var minGap=1e9;
  for(var q=1;q<xs.length;q++){ minGap=Math.min(minGap, xs[q]-xs[q-1]); }
  var labelAll = minGap > (narrow?78:62);
  var fsKm = narrow?10:11.5, fsDt = narrow?9:10;

  var s='<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Odometer readings over time">';

  for(var g=0; g<=3; g++){
    var kk=kmin+(kmax-kmin)*(g/3), yy=Y(kk);
    s+='<line x1="'+pl+'" y1="'+yy.toFixed(1)+'" x2="'+(W-pr)+'" y2="'+yy.toFixed(1)+'" stroke="#e8e3d9" stroke-width="1"/>';
    s+='<text x="'+(pl-8)+'" y="'+(yy+4).toFixed(1)+'" text-anchor="end" font-family="ui-monospace,monospace" font-size="'+(narrow?9:10.5)+'" fill="#8b8f97">'+num(Math.round(kk/1000))+'k</text>';
  }
  s+='<text x="'+(pl-8)+'" y="'+(pt-14)+'" text-anchor="end" font-family="ui-monospace,monospace" font-size="9.5" fill="#b0b3b9">km</text>';
  s+='<line x1="'+pl+'" y1="'+(H-pb)+'" x2="'+(W-pr)+'" y2="'+(H-pb)+'" stroke="#cfcabd" stroke-width="1"/>';

  for(var i=1;i<rs.length;i++){
    var down=rs[i].km<rs[i-1].km;
    s+='<line x1="'+X(rs[i-1].d).toFixed(1)+'" y1="'+Y(rs[i-1].km).toFixed(1)+'" x2="'+X(rs[i].d).toFixed(1)+'" y2="'+Y(rs[i].km).toFixed(1)+
       '" stroke="'+(down?'#b32b1e':'#14161a')+'" stroke-width="'+(down?2.4:2)+'" stroke-linecap="round"/>';
    if(down){
      var midX=(X(rs[i-1].d)+X(rs[i].d))/2;
      s+='<line x1="'+midX.toFixed(1)+'" y1="'+Y(rs[i-1].km).toFixed(1)+'" x2="'+midX.toFixed(1)+'" y2="'+Y(rs[i].km).toFixed(1)+'" stroke="#b32b1e" stroke-width="1" stroke-dasharray="3 3"/>';
      if(!narrow){
        var lx=Math.min(midX+7, W-pr-40);
        s+='<text x="'+lx.toFixed(1)+'" y="'+(((Y(rs[i-1].km)+Y(rs[i].km))/2)+4).toFixed(1)+'" font-family="ui-monospace,monospace" font-size="10.5" font-weight="700" fill="#b32b1e">\u2212'+num(rs[i-1].km-rs[i].km)+'</text>';
      }
    }
  }

  for(var j=0;j<rs.length;j++){
    var r=rs[j], x=X(r.d), y=Y(r.km);
    var rolled=(j>0&&r.km<rs[j-1].km)||(j<rs.length-1&&rs[j+1].km<r.km);
    s+='<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="4.4" fill="#ffffff" stroke="'+(rolled?'#b32b1e':'#14161a')+'" stroke-width="2.2"/>';
    if(labelAll||j===0||j===rs.length-1||rolled){
      var anchor = j===0 ? 'start' : (j===rs.length-1 ? 'end' : 'middle');
      var lx2 = j===0 ? x-2 : (j===rs.length-1 ? x+2 : x);
      s+='<text x="'+lx2.toFixed(1)+'" y="'+(y-12).toFixed(1)+'" text-anchor="'+anchor+'" font-family="ui-monospace,monospace" font-size="'+fsKm+'" font-weight="700" fill="'+(rolled?'#b32b1e':'#14161a')+'">'+num(r.km)+'</text>';
    }
    if(labelAll||j===0||j===rs.length-1){
      var anchor2 = j===0 ? 'start' : (j===rs.length-1 ? 'end' : 'middle');
      var lx3 = j===0 ? x-2 : (j===rs.length-1 ? x+2 : x);
      var ly = H-pb+16 + (labelAll && j%2 ? 13 : 0);
      s+='<text x="'+lx3.toFixed(1)+'" y="'+ly+'" text-anchor="'+anchor2+'" font-family="ui-monospace,monospace" font-size="'+fsDt+'" fill="#8b8f97">'+fmtShort(r.d)+'</text>';
    }
  }
  s+='</svg>';
  return s;
}
function fmtShort(s){
  var d=parseDate(s);
  if(isNaN(d)) return s;
  return d.toLocaleDateString('en-ZA',{month:'short',year:'2-digit'});
}

/* ---------- render ---------- */

function render(){
  var rs=state.readings;
  $('#report').hidden=false;
  $('#sampleBanner').className='banner'+(state.sample?' on':'');

  // vehicle card
  var idRaw=state.id||'';
  var isVin=looksLikeVin(idRaw.replace(/[^A-Z0-9]/g,''));
  if(isVin){
    var v=decodeVin(idRaw.replace(/[^A-Z0-9]/g,''));
    $('#vehTitle').textContent=idRaw.toUpperCase();
    var bits=[];
    if(v.maker) bits.push(v.maker);
    if(v.country) bits.push('built in '+v.country);
    $('#vehMeta').textContent=bits.length?bits.join(' \u00b7 '):'VIN entered';
    $('#vinBlock').hidden=false;
    var rows=[];
    rows.push(['World manufacturer code','<b>'+esc(v.wmi)+'</b>'+(v.maker?' \u00b7 '+esc(v.maker):'')]);
    rows.push(['Country of manufacture',esc(v.country||v.region||'not in the table')]);
    rows.push(['Model year code','<b>'+esc(v.yearCode)+'</b>'+(v.year?' \u00b7 '+v.year:' \u00b7 not a standard year code')]);
    rows.push(['Plant code',esc(v.plant)+' \u00b7 serial '+esc(v.serial)]);
    $('#vinRows').innerHTML=rows.map(function(r){ return '<div style="display:flex;gap:10px"><span style="flex:0 0 40%;color:var(--muted)">'+r[0]+'</span><span>'+r[1]+'</span></div>'; }).join('');
    $('#vehBadge').innerHTML='<span class="chip s-strong">VIN</span>';
  } else {
    var p=decodePlate(idRaw);
    $('#vehTitle').textContent=p.core||'No identifier';
    var meta=[];
    if(p.province) meta.push(p.province);
    else if(p.oldStyle) meta.push('old Cape or KwaZulu-Natal format, no province suffix');
    else if(p.recognised) meta.push('province not shown on this plate');
    else meta.push('plate format not recognised');
    $('#vehMeta').textContent=meta.join(' \u00b7 ');
    $('#vinBlock').hidden=true;
    $('#vehBadge').innerHTML='<span class="chip">Registration</span>';
  }

  // verdict
  var a=analyse(rs);
  var box=$('#verdictBox');
  box.className='verdict tone-'+(a.tone||'none');
  $('#verdictPill').textContent = a.tone==='red'?'Rollback found' : a.tone==='green'?'No rollback' : a.tone==='amber'?'Thin record' : 'No readings';
  $('#verdictTitle').textContent=a.title;
  $('#verdictWhy').textContent=a.why;

  // coverage
  $('#coverage').innerHTML=coverage(rs).map(function(c){
    return '<div><dt>'+esc(c.k)+'</dt><dd>'+esc(c.v)+'<span>'+esc(c.s)+'</span></dd></div>';
  }).join('');

  // flags
  $('#flags').innerHTML=a.flags.map(function(f){
    return '<li class="f-'+f.t+'"><span class="mk">'+f.mk+'</span><span>'+f.text+'</span></li>';
  }).join('');

  // chart
  $('#chartWrap').innerHTML=chartSVG(rs);

  // readings
  $('#readCount').textContent=plural(rs.length,'reading','readings');
  if(!rs.length){
    $('#readsHost').innerHTML='<p class="empty-reads">Nothing on the line yet. Start with the advert: its mileage and the date it was posted.</p>';
  } else {
    var rows='';
    rs.slice().reverse().forEach(function(r){
      var idx=rs.indexOf(r);
      var sc=SRC[r.src];
      rows+='<div class="rrow">'+
        '<div class="rdate">'+fmtDate(r.d)+'<span class="who">'+esc(byLabel(r.by))+'</span></div>'+
        '<div class="rkm">'+num(r.km)+'</div>'+
        '<div class="rsrc"><span class="chip s-'+sc.strength+'">'+esc(sc.label)+'</span>'+
          (r.note?'<div class="note">'+esc(r.note)+'</div>':'')+
          (r.url?'<div class="note"><a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">Open the evidence</a></div>':'')+
        '</div>'+
        '<div class="ract"><button class="del" type="button" data-i="'+idx+'" aria-label="Remove this reading">\u00d7</button></div>'+
      '</div>';
    });
    $('#readsHost').innerHTML='<div class="reads"><div class="rhead"><span>Date</span><span>Odometer</span><span>Source</span><span></span></div>'+rows+'</div>';
  }

  $('#shareUrl').value=shareUrl();
  syncUrl();
}

function byLabel(b){
  return {seller:'Seller',buyer:'Me, at the car',dealer:'Dealer',workshop:'Workshop',
          manufacturer:'Manufacturer',document:'A document',listing:'The advert'}[b]||'Seller';
}

/* ---------- links ---------- */

function renderAdLinks(){
  var q=state.id?encodeURIComponent(state.id):'';
  var g=state.id?encodeURIComponent('"'+state.id+'" (mileage OR km OR odometer)'):'';
  var links=[
    ['AutoTrader','https://www.autotrader.co.za/cars-for-sale?searchTerm='+q],
    ['Cars.co.za','https://www.cars.co.za/usedcars/?q='+q],
    ['Gumtree','https://www.gumtree.co.za/s-cars-bakkies?q='+q],
    ['Facebook Marketplace','https://www.facebook.com/marketplace/search/?query='+q],
    ['Google','https://www.google.com/search?q='+g]
  ];
  $('#adLinks').innerHTML=links.map(function(l){
    return '<a href="'+l[1]+'" target="_blank" rel="noopener noreferrer">'+l[0]+'</a>';
  }).join('');
}

/* ---------- events ---------- */

function startCheck(raw){
  var id=String(raw||'').trim();
  if(!id){ $('#reg').focus(); return; }
  state.id=id.toUpperCase().replace(/\s+/g,' ');
  state.sample=false;
  renderAdLinks();
  render();
  var y=$('#report').getBoundingClientRect().top+window.pageYOffset-70;
  window.scrollTo({top:y,behavior:'smooth'});
}

document.addEventListener('DOMContentLoaded',function(){
  // source select
  $('#rSrc').innerHTML=SOURCES.map(function(s){
    return '<option value="'+s.id+'">'+s.label+'</option>';
  }).join('');
  $('#rDate').value=today();

  $('#checkForm').addEventListener('submit',function(e){
    e.preventDefault();
    startCheck($('#reg').value);
  });

  $('#addForm').addEventListener('submit',function(e){
    e.preventDefault();
    var err=$('#addErr'); err.textContent='';
    var d=$('#rDate').value, km=Number(String($('#rKm').value).replace(/[^\d]/g,''));
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d)){ err.textContent='Give the reading a date.'; return; }
    if(parseDate(d)>new Date()){ err.textContent='That date is in the future.'; return; }
    if(!isFinite(km)||km<=0){ err.textContent='Enter the odometer in kilometres.'; return; }
    if(km>2000000){ err.textContent='That number is too high for an odometer.'; return; }
    var dup=state.readings.some(function(r){ return r.d===d && r.km===km; });
    if(dup){ err.textContent='That reading is already on the line.'; return; }
    state.readings.push({
      d:d, km:km, src:$('#rSrc').value, by:$('#rBy').value,
      url:$('#rUrl').value.trim(), note:$('#rNote').value.trim()
    });
    state.readings=cleanReadings(state.readings);
    save(); render();
    $('#rKm').value=''; $('#rUrl').value=''; $('#rNote').value='';
    err.textContent='Added.';
    setTimeout(function(){ err.textContent=''; },2500);
  });

  $('#readsHost').addEventListener('click',function(e){
    var b=e.target.closest('.del');
    if(!b) return;
    var i=Number(b.getAttribute('data-i'));
    state.readings.splice(i,1);
    save(); render();
  });

  $('#copyBtn').addEventListener('click',function(){
    var url=shareUrl();
    var btn=$('#copyBtn');
    var done=function(){ btn.textContent='Copied'; setTimeout(function(){ btn.textContent='Copy link'; },2000); };
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(url).then(done,function(){ fallbackCopy(url,done); });
    } else { fallbackCopy(url,done); }
  });
  function fallbackCopy(text,cb){
    var f=$('#shareUrl'); f.value=text; f.select();
    try{ document.execCommand('copy'); cb(); }catch(e){}
  }

  $('#printBtn').addEventListener('click',function(){ window.print(); });

  $('#resetBtn').addEventListener('click',function(){
    state={ id:'', readings:[], sample:false };
    save();
    $('#report').hidden=true;
    $('#reg').value='';
    $('#reg').focus();
    history.replaceState(null,'',location.pathname);
  });

  // load
  var loaded=false;
  if(readHash()) loaded=true;
  else if(load()) loaded=true;
  if(loaded && state.id){
    $('#reg').value=state.id;
    renderAdLinks(); render();
  } else {
    renderAdLinks();
  }

  var rt;
  window.addEventListener('resize',function(){
    clearTimeout(rt);
    rt=setTimeout(function(){ if(!$('#report').hidden) $('#chartWrap').innerHTML=chartSVG(state.readings); },150);
  });

  // an example, clearly marked
  var ex=document.createElement('p');
  ex.className='hint';
  ex.style.marginTop='14px';
  ex.innerHTML='No car in mind? <a href="#" id="sampleLink" style="color:var(--ink)">See a sample report</a>.';
  $('.check').appendChild(ex);
  $('#sampleLink').addEventListener('click',function(e){
    e.preventDefault();
    state={ id:'DEMO 001 GP', sample:true, readings:cleanReadings([
      {d:'2021-03-12',km:84000,src:'service',by:'workshop',note:'Stamped page 3 of the service book'},
      {d:'2023-01-20',km:121500,src:'listing',by:'seller',note:'First advert'},
      {d:'2024-06-04',km:149000,src:'invoice',by:'workshop',note:'Clutch replacement invoice'},
      {d:'2025-02-17',km:96400,src:'listing',by:'seller',note:'Second advert, same car'}
    ])};
    $('#reg').value=state.id;
    renderAdLinks(); render(); save();
    window.scrollTo({top:$('#report').getBoundingClientRect().top+window.pageYOffset-70,behavior:'smooth'});
  });
});

/* ---------- walkaround ---------- */

var WALK = [
  { g:'Tyres', items:[
    { id:'tyre-tread', label:'Tread under 3 mm', cost:2200, unit:'per tyre' },
    { id:'tyre-mismatch', label:'Mismatched brands or sizes', cost:2200, unit:'per tyre' },
    { id:'tyre-spare', label:'Spare missing, flat or wrong size', cost:1500, unit:'' }
  ]},
  { g:'Paint and panels', items:[
    { id:'paint-respray', label:'Panel needs a respray', cost:3500, unit:'per panel' },
    { id:'paint-dent', label:'Dent or ding', cost:1800, unit:'' },
    { id:'paint-bumper', label:'Bumper scuff or crack', cost:2500, unit:'' },
    { id:'paint-match', label:'Colour mismatch between panels', cost:3500, unit:'blend and match' },
    { id:'paint-overspray', label:'Overspray or masking lines', cost:0, unit:'sign of a repair, ask what was done' }
  ]},
  { g:'PPF and wrap', items:[
    { id:'ppf-fitted', label:'Paint protection film fitted', cost:0, unit:'an extra, no cost to you' },
    { id:'wrap-fitted', label:'Vinyl wrap fitted', cost:0, unit:'get a removal quote before you bid' },
    { id:'ppf-lifting', label:'PPF lifting or yellowed', cost:900, unit:'' }
  ]},
  { g:'Lights', items:[
    { id:'light-lens', label:'Cracked or fogged lens', cost:2800, unit:'' },
    { id:'light-dead', label:'Light not working', cost:650, unit:'' },
    { id:'light-adaptive', label:'Adaptive or laser headlights', cost:0, unit:'an extra, no cost to you' }
  ]},
  { g:'Glass', items:[
    { id:'glass-chip', label:'Chip in the windscreen', cost:1900, unit:'' },
    { id:'glass-crack', label:'Windscreen cracked', cost:4500, unit:'' }
  ]},
  { g:'Interior', items:[
    { id:'int-seat', label:'Seat wear or tear', cost:2200, unit:'' },
    { id:'int-trim', label:'Trim or mats missing', cost:800, unit:'' },
    { id:'int-smoke', label:'Smoke or odour', cost:900, unit:'' }
  ]},
  { g:'Warning lights', items:[
    { id:'warn-engine', label:'Engine light on', cost:0, unit:'scan it first, do not guess a cost' },
    { id:'warn-airbag', label:'Airbag light on', cost:0, unit:'scan it first, do not guess a cost' },
    { id:'warn-other', label:'Any other warning light', cost:0, unit:'scan it first, do not guess a cost' }
  ]},
  { g:'Service book and keys', items:[
    { id:'svc-none', label:'No service history', cost:0, unit:'affects value, not a repair' },
    { id:'svc-key', label:'Only one key', cost:3800, unit:'' },
    { id:'svc-due', label:'Service overdue', cost:4000, unit:'' }
  ]}
];
var WALK_ITEMS={};
WALK.forEach(function(g){ g.items.forEach(function(it){ WALK_ITEMS[it.id]=it; }); });

function walkState(){ if(!state.walk) state.walk={}; return state.walk; }
function rand(n){ return 'R '+Math.round(Number(n)||0).toLocaleString('en-ZA').replace(/,/g,' '); }

function walkTotals(){
  var recon=0, findings=0, checked=0, total=0;
  WALK.forEach(function(g){ g.items.forEach(function(it){
    total++;
    var e=walkState()[it.id];
    if(!e||!e.s) return;
    checked++;
    if(e.s==='find'){ findings++; recon+=Math.max(0,Number(e.c)||0); }
  });});
  var asking=Math.max(0,Number(state.asking)||0);
  var pct=Math.max(0,Math.min(40,Number(state.margin)||0));
  var margin=Math.round(asking*pct/100);
  return { recon:recon, findings:findings, checked:checked, total:total,
           asking:asking, pct:pct, margin:margin, offer:asking-recon-margin };
}

function renderWalk(){
  var t=walkTotals();
  $('#walkTitle').textContent = state.id ? state.id : 'No car loaded';
  if(state.id){
    var isVin=looksLikeVin(state.id.replace(/[^A-Z0-9]/g,''));
    var p=isVin?null:decodePlate(state.id);
    $('#walkSub').innerHTML = isVin
      ? 'VIN loaded. Tap as you walk it, and the condition report saves against the same car as the odometer line.'
      : (p&&p.province?p.province+' \u00b7 ':'')+'Tap as you walk it. Anything you do not tap stays not checked.';
  }
  $('#askPrice').value = t.asking?t.asking:'';
  $('#marginPct').value = t.pct;
  $('#reconTotal').textContent = rand(t.recon);
  $('#marginAmt').textContent = rand(t.margin);
  $('#offerAmt').textContent = rand(t.offer);
  $('#offerAmt').style.color = t.offer<0 ? '#ffb4a8' : '#fff';
  $('#walkCount').textContent = t.checked+' of '+t.total+' checked';
  var un = t.total-t.checked;
  $('#walkProgress').innerHTML =
    '<b>'+t.findings+'</b> '+(t.findings===1?'finding':'findings')+' \u00b7 <b>'+un+'</b> not checked'+
    (un? ' \u00b7 nothing is marked fine for you' : ' \u00b7 the whole car is walked');

  var html='';
  WALK.forEach(function(g){
    var done=g.items.filter(function(it){ var e=walkState()[it.id]; return e&&e.s; }).length;
    html+='<div class="wgroup"><div class="wg-head"><span>'+g.g+'</span><span class="wg-count">'+done+'/'+g.items.length+'</span></div>';
    g.items.forEach(function(it){
      var e=walkState()[it.id]||{};
      var st=e.s||'';
      html+='<div class="wrow'+(st==='find'?' is-find':'')+'" data-id="'+it.id+'">'+
        '<div class="wlabel">'+it.label+(it.unit?'<span class="wdef">'+it.unit+(it.cost?' \u00b7 default '+rand(it.cost):'')+'</span>':'')+'</div>'+
        '<div class="wctl">'+
          '<button class="wbtn ok'+(st==='ok'?' on':'')+'" type="button" data-act="ok" aria-pressed="'+(st==='ok')+'">OK</button>'+
          '<button class="wbtn find'+(st==='find'?' on':'')+'" type="button" data-act="find" aria-pressed="'+(st==='find')+'">Finding</button>'+
        '</div>'+
        '<div class="wdetail" '+(st==='find'?'':'hidden')+'>'+
          '<div><label>Cost (R)</label><input type="number" inputmode="numeric" min="0" step="50" data-f="c" value="'+(e.c!==undefined?e.c:(it.cost||0))+'"></div>'+
          '<div><label>Note</label><input type="text" maxlength="80" data-f="n" value="'+esc(e.n||'')+'" placeholder="what you saw"></div>'+
        '</div>'+
      '</div>';
    });
    html+='</div>';
  });
  $('#walkGroups').innerHTML=html;
  $('#walkReg').value = state.id||'';
  $('#shareUrl').value=shareUrl();
  var sw=$('#shareUrlWalk'); if(sw) sw.value=shareUrl();
}

function setWalkView(which){
  var walk = which==='walk', deal = which==='deal', buy = which==='buy';
  $('#viewOdo').hidden = walk||deal||buy;
  $('#viewWalk').hidden = !walk;
  var vd=$('#viewDeal'); if(vd) vd.hidden = !deal;
  var vb=$('#viewBuy');  if(vb) vb.hidden = !buy;
  document.querySelectorAll('.tabs .tab').forEach(function(a){
    var on = a.getAttribute('data-view')===which;
    a.classList.toggle('on',on);
    a.setAttribute('aria-selected',on?'true':'false');
  });
  if(walk) renderWalk();
  else if(deal||buy){ if(window.CAR && CAR.show) CAR.show(which); }
  else render();
  try{ history.replaceState(null,'',shareUrl()); }catch(e){}
  window.scrollTo({top:0,behavior:'auto'});
}

document.addEventListener('DOMContentLoaded',function(){
  // tabs
  document.querySelectorAll('.tabs .tab').forEach(function(a){
    a.addEventListener('click',function(e){
      e.preventDefault();
      setWalkView(a.getAttribute('data-view'));
    });
  });

  // load a car into the walkaround
  $('#walkCarForm').addEventListener('submit',function(e){
    e.preventDefault();
    var v=$('#walkReg').value.trim();
    if(!v){ $('#walkReg').focus(); return; }
    state.id=v.toUpperCase().replace(/\s+/g,' ');
    state.sample=false;
    renderAdLinks(); save(); renderWalk();
  });

  // checklist
  $('#walkGroups').addEventListener('click',function(e){
    var b=e.target.closest('.wbtn'); if(!b) return;
    var row=b.closest('.wrow'); var id=row.getAttribute('data-id');
    var act=b.getAttribute('data-act');
    var w=walkState(); var e2=w[id]||{};
    if(e2.s===act){ delete w[id]; }              // tap again to clear: back to not checked
    else {
      e2.s=act;
      if(act==='find' && (e2.c===undefined||e2.c===null)) e2.c=(WALK_ITEMS[id]&&WALK_ITEMS[id].cost)||0;
      w[id]=e2;
    }
    save(); renderWalk();
  });

  $('#walkGroups').addEventListener('input',function(e){
    var f=e.target.getAttribute('data-f'); if(!f) return;
    var id=e.target.closest('.wrow').getAttribute('data-id');
    var w=walkState(); w[id]=w[id]||{s:'find'};
    if(f==='c') w[id].c=Math.max(0,Number(e.target.value)||0);
    else w[id].n=e.target.value.slice(0,80);
    save();
    var t=walkTotals();
    $('#reconTotal').textContent=rand(t.recon);
    $('#marginAmt').textContent=rand(t.margin);
    $('#offerAmt').textContent=rand(t.offer);
    $('#offerAmt').style.color=t.offer<0?'#ffb4a8':'#fff';
    $('#walkProgress').innerHTML='<b>'+t.findings+'</b> '+(t.findings===1?'finding':'findings')+
      ' \u00b7 <b>'+(t.total-t.checked)+'</b> not checked';
    $('#shareUrl').value=shareUrl();
  });

  $('#askPrice').addEventListener('input',function(){
    state.asking=Math.max(0,Number(this.value)||0); save();
    var t=walkTotals();
    $('#marginAmt').textContent=rand(t.margin);
    $('#offerAmt').textContent=rand(t.offer);
    $('#offerAmt').style.color=t.offer<0?'#ffb4a8':'#fff';
    $('#shareUrl').value=shareUrl();
  });
  $('#marginPct').addEventListener('input',function(){
    state.margin=Math.max(0,Math.min(40,Number(this.value)||0)); save();
    var t=walkTotals();
    $('#marginAmt').textContent=rand(t.margin);
    $('#offerAmt').textContent=rand(t.offer);
    $('#shareUrl').value=shareUrl();
  });

  function copyLink(btn){
    var url=shareUrl();
    var done=function(){ var t=btn.textContent; btn.textContent='Copied'; setTimeout(function(){ btn.textContent=t; },2000); };
    if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(url).then(done,function(){ done(); }); }
    else { done(); }
  }
  $('#copyWalk').addEventListener('click',function(){ copyLink(this); });

  $('#walkClear').addEventListener('click',function(){
    state.walk={}; save(); renderWalk();
  });

  // share / print buttons inside the walk view reuse the same ids? no: build fresh
  if(state.margin===undefined) state.margin=8;
  renderWalk();

  // open straight into the walk view when the link says so
  try{
    var m=location.hash.match(/[#&]r=([A-Za-z0-9\-_]+)/);
    if(m){ var pk=JSON.parse(b64decode(m[1])); if(pk && pk.v==='w') setWalkView('walk'); }
  }catch(e){}
});
