// ═══════════════════════════════════════
// MLS 進銷存系統 - 核心模組
// 重構階段 1：全部 JS 暫時集中此處
// ═══════════════════════════════════════


const SURL='https://tctqjjzokixjktiokvtt.supabase.co';
const SKEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRjdHFqanpva2l4amt0aW9rdnR0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM0OTQ0MjksImV4cCI6MjA5OTA3MDQyOX0.guft3uykLi7yUOakmlu9yOR3Or-3bk2gwC4Bd7zXnQ0';
let sb, _cp;

// boot
window._ime=false;
document.addEventListener('compositionstart',()=>window._ime=true);
document.addEventListener('compositionend',()=>{window._ime=false;});
window.addEventListener('error',e=>{
  const m=document.getElementById('main');
  if(m&&m.innerHTML.includes('sp')){m.innerHTML='<div class="ld" style="flex-direction:column;gap:12px"><span style="color:var(--rd)">JS錯誤：'+e.message+'</span><span style="font-size:12px;color:var(--tx3)">'+e.filename+' 行'+e.lineno+'</span></div>';}
});
// 有些瀏覽器/網路狀況下，各功能模組 .js 檔案（products.js/orders.js/...）跟動態載入的
// Supabase CDN 腳本是各自非同步下載，理論上模組檔案應該都比 CDN 腳本先載入完成，
// 但偶爾（尤其強制重新整理、網路較慢時）CDN 腳本反而先執行完，這時候某個模組函式
// （例如 orders()）還沒被定義，直接呼叫就會整頁卡住轉圈圈、畫面也不會顯示任何錯誤。
// 用這個小工具在真正呼叫 go('dashboard') 開機之前，等所有需要的模組函式都真的存在。
function _waitForModules(fnNames,cb,tries){
  tries=tries||0;
  if(fnNames.every(n=>typeof window[n]==='function')){ cb(); return; }
  if(tries>200){ // 等了約6秒還沒好，放棄等待、直接跳錯誤訊息而不是無限轉圈圈
    const m=document.getElementById('main');
    if(m) m.innerHTML='<div class="ld" style="flex-direction:column;gap:12px"><span style="color:var(--rd)">部分功能模組載入逾時，請重新整理頁面再試一次</span></div>';
    return;
  }
  setTimeout(()=>_waitForModules(fnNames,cb,tries+1),30);
}
window.addEventListener('unhandledrejection',e=>{
  const m=document.getElementById('main');
  if(m&&m.innerHTML.includes('sp')){m.innerHTML='<div class="ld" style="flex-direction:column;gap:12px"><span style="color:var(--rd)">JS錯誤：'+(e.reason&&e.reason.message||e.reason)+'</span></div>';}
});
(function(){
  const s=document.createElement('script');
  s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
  s.onload=()=>{
    try{
      sb=supabase.createClient(SURL,SKEY);
    }catch(e){
      document.getElementById('main').innerHTML='<div class="ld" style="color:var(--rd)">Supabase 初始化失敗：'+e.message+'</div>';
      return;
    }
    document.querySelectorAll('.ni').forEach(el=>el.addEventListener('click',()=>go(el.dataset.p)));
    document.getElementById('modal').addEventListener('click',e=>{if(e.target.id==='modal')CM();});
    // Logo 從 Supabase 載入（sb 已就緒）
    if(typeof initLogo==='function') initLogo();
    // 預載類別（sb 已就緒後才呼叫）
    if(typeof loadCats==='function') loadCats().catch(()=>{});
    document.getElementById('modal2').addEventListener('click',e=>{if(e.target.id==='modal2')CM2();});
    try{sb.channel('rt').on('postgres_changes',{event:'*',schema:'public',table:'products'},()=>{if(_cp)_cp();}).on('postgres_changes',{event:'*',schema:'public',table:'sales_orders'},()=>{if(_cp)_cp();}).subscribe();}catch(e){}
    // Auth 檢查（用 localStorage token）
    if (!isLoggedIn()) {
      showLoginPage();
      return;
    }
    Promise.all([loadPayMethods(),loadShipMethods(),loadBrandNames(),loadOrderTypes(),loadOpexCategories(),loadPromoTypes(),
      typeof autoCarryForwardOpex==='function'?autoCarryForwardOpex().catch(()=>{}):Promise.resolve()
    ]).then(() => _waitForModules(['dashboard','products','orders','purchase','customers','loans','accounts','bonus','vendors'],() => go('dashboard')));
  };
  s.onerror=()=>{document.getElementById('main').innerHTML='<div class="ld" style="color:var(--rd)">無法載入Supabase Library，請檢查網路</div>';};
  document.head.appendChild(s);
})();

// ── nav ──
// pages 動態建立（所有模組載入後才呼叫 go()，所以函數都存在）
function _getPages(){
  return {
    dashboard:()=>window.dashboard?.(),
    products:()=>window.products?.(),
    orders:()=>window.orders?.(),
    purchase:()=>window.purchase?.(),
    customers:()=>window.customers?.(),
    loans:()=>window.loans?.(),
    accounts:()=>window.accounts?.(),
    bonus:()=>window.bonus?.(),
    vendors:()=>window.vendors?.(),
    promotions:()=>window.promotions?.(),
    loanParties:()=>window.loanParties?.(),
    auditLogs:()=>window.auditLogs?.(),
    brands:()=>window.brands?.(),
    categories:()=>window.categories?.(),
    serviceHub:()=>window.serviceHub?.(),
    dataImport:()=>window.dataImport?.(),
    customerDeposits:()=>window.customerDeposits?.(),
    priceCheck:()=>window.priceCheck?.(),
    svcCredits:()=>window.svcCredits?.(),
    opex:()=>window.opex?.()
  };
}

function go(p){
  const pages=_getPages();
  document.querySelectorAll('.ni').forEach(el=>el.classList.toggle('on',el.dataset.p===p));
  document.getElementById('main').innerHTML='<div class="ld"><div class="sp"></div>載入中…</div>';
  _cp=pages[p]; pages[p]?.();
}

// ── modal ──
function CM(){document.getElementById('modal').classList.remove('open');}
function CM2(){document.getElementById('modal2').classList.remove('open');}
function OM2(title,body,foot){
  document.getElementById('m2title').textContent=title;
  document.getElementById('m2body').innerHTML=body;
  document.getElementById('m2foot').innerHTML=foot||'<button class="btn" onclick="CM2()">關閉</button>';
  document.getElementById('modal2').classList.add('open');
}
function OM(title,body,foot,lg){
  document.getElementById('mtitle').textContent=title;
  document.getElementById('mbody').innerHTML=body;
  document.getElementById('mfoot').innerHTML=foot||'<button class="btn" onclick="CM()">關閉</button>';
  const md=document.getElementById('md');
  md.className='md'+(lg?' md-lg':'');
  document.getElementById('modal').classList.add('open');
}

// ── 商品瀏覽選擇器（依品牌分頁籤點選，給不方便打字的人多一種選商品的方式）──
// 用法：openProductBrowser(商品陣列, p=>{ ...拿到選到的商品 p 做事... })
// 商品陣列直接沿用呼叫端現有的資料（例如 _allProds/_poProds/_loanProds），不會另外重新查詢。
let _pbList=[], _pbBrand='', _pbOnPick=null, _pbCollapsed=new Set();
function openProductBrowser(prods, onPick){
  _pbList=(prods||[]).filter(p=>p.is_active!==false);
  _pbOnPick=onPick;
  _pbCollapsed=new Set();
  // 品牌頁籤直接沿用「品牌管理」設定的排序、且只列啟用中的品牌（跟查價區的做法一致）；
  // 商品上的品牌文字如果對不到任何啟用中的品牌（品牌被停用、或打字誤植），歸到「其他」頁籤，才不會憑空消失找不到
  const knownBrands=(_brandNames||[]).filter(b=>_pbList.some(p=>p.source===b));
  const hasOther=_pbList.some(p=>!p.source||!(_brandNames||[]).includes(p.source));
  const brands=hasOther?[...knownBrands,'其他']:knownBrands;
  _pbBrand=brands[0]||'';
  OM2('瀏覽商品選擇（依品牌）', `
    <div style="margin-bottom:10px"><input id="pb-q" type="text" placeholder="也可以直接打字搜尋（全品牌）…" oninput="pbFilterList(this.value)" autocomplete="off" style="width:100%;padding:7px 8px;border:1px solid var(--bd);border-radius:var(--r);font-size:13px;outline:none"></div>
    <div id="pb-tabs" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;max-height:90px;overflow-y:auto">
      ${brands.map(b=>`<span data-pb-tab="${b.replace(/"/g,'&quot;')}" onclick="pbSwitchTab(this.dataset.pbTab)" style="flex-shrink:0;font-size:12px;padding:5px 12px;border-radius:14px;cursor:pointer;white-space:nowrap;${b===_pbBrand?'background:var(--ac);color:#fff':'background:var(--sf2);color:var(--tx2)'}">${b}</span>`).join('')}
    </div>
    <div id="pb-list" style="max-height:42vh;overflow-y:auto;border:1px solid var(--bd);border-radius:var(--r)"></div>
  `, `<button class="btn" onclick="CM2()">關閉</button>`);
  pbRenderList();
}
function pbSwitchTab(b){
  _pbBrand=b;
  _pbCollapsed=new Set();
  document.querySelectorAll('#pb-tabs [data-pb-tab]').forEach(el=>{
    const active=el.dataset.pbTab===b;
    el.style.background=active?'var(--ac)':'var(--sf2)';
    el.style.color=active?'#fff':'var(--tx2)';
  });
  const q=$('pb-q'); if(q) q.value='';
  pbRenderList();
}
function pbFilterList(q){ pbRenderList(q); }
function pbItemRow(p, showBrand){
  return `<div onclick="pbPick('${p.product_no}')" style="display:flex;justify-content:space-between;align-items:center;padding:9px 12px;cursor:pointer;border-bottom:1px solid var(--bd)"
    onmouseover="this.style.background='var(--acl)'" onmouseout="this.style.background=''">
    <div>
      <div style="font-size:13px;font-weight:500">${p.name}${p.spec?` <span class="badge bb" style="font-size:11px;margin-left:4px">${p.spec}</span>`:''}</div>
      <div style="font-size:11px;color:var(--tx3)">${p.product_no||''}${p.stock!=null?' · 庫存 '+p.stock:''}</div>
    </div>
    ${showBrand&&p.source?`<span class="badge bgr" style="font-size:10px;flex-shrink:0;margin-left:8px">${p.source}</span>`:''}
  </div>`;
}
function pbRenderList(q){
  const box=$('pb-list'); if(!box) return;
  if(q){
    const items=_pbList.filter(p=>p.name.includes(q)||(p.product_no||'').includes(q)||(p.spec||'').includes(q));
    box.innerHTML=items.map(p=>pbItemRow(p,true)).join('')||'<div style="padding:20px;text-align:center;color:var(--tx3);font-size:13px">沒有符合的商品</div>';
    return;
  }
  const isOther=_pbBrand==='其他';
  const items=_pbList.filter(p=>isOther?(!p.source||!(_brandNames||[]).includes(p.source)):p.source===_pbBrand);
  // 商品一多時再依「商品類別」分組，每組標題可以點擊收合／展開，不用整頁往下捲著找
  const catGroups={};
  items.forEach(p=>{ const c=p.category||'未分類'; (catGroups[c]=catGroups[c]||[]).push(p); });
  const catOrd=window._prodCatOrd||{};
  const cats=Object.keys(catGroups).sort((a,b)=>a==='未分類'?1:b==='未分類'?-1:((catOrd[a]||99)-(catOrd[b]||99))||a.localeCompare(b,'zh-Hant'));
  if(cats.length<=1){
    box.innerHTML=items.map(p=>pbItemRow(p,false)).join('')||'<div style="padding:20px;text-align:center;color:var(--tx3);font-size:13px">此品牌尚無商品</div>';
    return;
  }
  box.innerHTML=cats.map(c=>{
    const collapsed=_pbCollapsed.has(c);
    return `<div>
      <div onclick="pbToggleCat('${c.replace(/'/g,"\\'")}')" style="display:flex;align-items:center;gap:6px;padding:7px 12px;background:var(--sf2);cursor:pointer;font-size:12px;font-weight:600;color:var(--tx2);border-bottom:1px solid var(--bd)">
        <span>${collapsed?'▶':'▼'}</span><span>${c}（${catGroups[c].length}）</span>
      </div>
      ${collapsed?'':catGroups[c].map(p=>pbItemRow(p,false)).join('')}
    </div>`;
  }).join('');
}
function pbToggleCat(c){
  if(_pbCollapsed.has(c)) _pbCollapsed.delete(c); else _pbCollapsed.add(c);
  pbRenderList();
}
function pbPick(pno){
  const p=_pbList.find(x=>x.product_no===pno);
  if(!p) return;
  if(_pbOnPick) _pbOnPick(p);
  CM2();
}
window.openProductBrowser=openProductBrowser;
window.pbSwitchTab=pbSwitchTab;
window.pbToggleCat=pbToggleCat;
window.pbFilterList=pbFilterList;
window.pbPick=pbPick;

// ── toast ──
let _tt;
function toast(msg,t){
  const el=document.getElementById('toast');
  el.textContent=msg;
  el.style.background=t==='e'?'var(--rd)':t==='w'?'var(--am)':'#1e4d1e';
  el.classList.add('on');
  clearTimeout(_tt);_tt=setTimeout(()=>el.classList.remove('on'),2800);
}

// ── helpers ──
const $=id=>document.getElementById(id);

// 裝置 ID（第一次產生後存 localStorage）
function getDeviceId(){
  let did=localStorage.getItem('mls_did');
  if(!did){did='D-'+Date.now().toString(36).toUpperCase();localStorage.setItem('mls_did',did);}
  return did;
}

// 操作日誌
async function logAction(action, tableName, recordId, desc, oldVal=null, newVal=null){
  try{
    await sb.from('audit_logs').insert({
      action, table_name:tableName, record_id:recordId,
      description:desc,
      old_values:oldVal?JSON.stringify(oldVal):null,
      new_values:newVal?JSON.stringify(newVal):null,
      device_id:getDeviceId(),
      operator:localStorage.getItem('mls_operator')||('裝置'+getDeviceId().slice(-4))
    });
  }catch(e){ console.warn('log failed',e); } // 記錄失敗不影響主流程
}

// 產生當日流水號，例如 PO-20260806-003
async function genNo(prefix, table, noField, dateStr){
  const td=(dateStr||today()).replace(/-/g,'');
  const prefix_full=prefix+'-'+td+'-';
  // 查該日期已有幾張
  const{data}=await sb.from(table).select(noField).like(noField, prefix_full+'%');
  const max=(data||[]).reduce((m,r)=>{
    const n=parseInt((r[noField]||'').replace(prefix_full,''));
    return isNaN(n)?m:Math.max(m,n);
  },0);
  return prefix_full+String(max+1).padStart(3,'0');
}
// 補單常見情境：日期填的是實際交易日，但單號預設用「今天」編號，導致單號跟日期對不起來。
// 建單畫面的日期欄位改用這個，只要日期一改，單號就自動跟著重新編號成該日期的序號。
async function regenNoOnDateChange(dateInputId, noInputId, prefix, table, noField){
  const dateEl=$('f-'+dateInputId), noEl=$('f-'+noInputId);
  if(!dateEl||!noEl||!dateEl.value) return;
  noEl.value = await genNo(prefix, table, noField, dateEl.value);
}
window.regenNoOnDateChange = regenNoOnDateChange;
const v=id=>{const el=$('f-'+id);return el?el.value.trim():'';}
const n=id=>{const x=parseFloat($('f-'+id)?.value);return isNaN(x)?null:x;}
const fM=x=>x==null?'—':'$'+Math.round(Number(x)||0).toLocaleString('zh-TW');
const fN=x=>x==null?'—':Number(x).toLocaleString('zh-TW');
const fD=x=>x?x.slice(0,10):'—';
// 注意：這裡故意不用 new Date().toISOString()——toISOString() 一律轉成 UTC 時間再輸出，
// 台灣是 UTC+8，只要在台灣當地時間 00:00~07:59 之間使用系統，UTC 那邊還停在「前一天」，
// 會導致「今天」整整晚報一天（2026-09 使用者半夜/凌晨用系統時實測抓到：畫面顯示 2026-09-19，
// 但當下台灣時間已經是 2026-09-20）。改用瀏覽器本地時區的年/月/日組字串，才會跟使用者
// 電腦上實際看到的日曆日期一致。這個函式是全站幾乎所有「日期欄位預設值」的唯一來源，
// 修好這裡，其他直接用 new Date().toISOString() 湊日期字串的地方也要比照修正（見下方各檔案）。
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const ym=d=>(d||today()).slice(0,7);

const LEVELS=['創始','大區','市代','經銷','VIP','零售'];
function pageJump(varName, tp, fnName) {
  if(tp<=1) return '';
  return `<span style="font-size:12px;margin-left:8px;display:inline-flex;align-items:center;gap:4px">跳至第<input type="number" min="1" max="${tp}" style="width:46px;padding:3px 5px;border:1px solid var(--bd);border-radius:var(--r);font-size:12px" onkeydown="if(event.key==='Enter'){let p=parseInt(this.value)||1;p=Math.max(1,Math.min(${tp},p));${varName}=p;${fnName}();}">頁（共${tp}頁）</span>`;
}
var _orderTypes = [{name:'一般訂單',color:'bgr'}]; // {name,color}[]
async function loadOrderTypes(){
  const{data}=await sb.from('order_types').select('name,color').eq('is_active',true).order('sort_order').order('name');
  if(data&&data.length) _orderTypes=data;
}
function orderTypeNames(){ return _orderTypes.map(t=>t.name); }
function orderTypeColor(name){ return (_orderTypes.find(t=>t.name===name)||{}).color || 'bgr'; }

var _opexCategories = ['房租','水電','網路','電話','保險','清潔費','雜項'];
async function loadOpexCategories(){
  const{data}=await sb.from('opex_categories').select('name').eq('is_active',true).order('sort_order').order('name');
  if(data&&data.length) _opexCategories=data.map(x=>x.name);
}

var _promoTypes = [{name:'固定套組',calc_mode:'fixed_price',color:'bb'}];
async function loadPromoTypes(){
  const{data}=await sb.from('promo_types').select('name,calc_mode,color').eq('is_active',true).order('sort_order').order('name');
  if(data&&data.length) _promoTypes=data;
}
function promoTypeNames(){ return _promoTypes.map(t=>t.name); }
function promoTypeColor(name){ return (_promoTypes.find(t=>t.name===name)||{}).color || 'bgr'; }
function promoTypeCalcMode(name){ return (_promoTypes.find(t=>t.name===name)||{}).calc_mode || 'fixed_price'; }
const LEVEL_COLS={創始:'price_founder',大區:'price_region',市代:'price_city',經銷:'price_dealer',VIP:'price_vip',零售:'price_retail'};
function lvBadge(l){
  const cls={創始:'bbr',大區:'bbr',市代:'bb',經銷:'bg',VIP:'ba',零售:'bgr'};
  return `<span class="badge ${cls[l]||'bgr'}">${l||'—'}</span>`;
}
function skCls(n){return n<=0?'ze':n<=5?'lw':'ok';}
function fi(id,lbl,type,val,ph){return `<div class="fl"><label>${lbl}</label><input id="f-${id}" type="${type||'text'}" value="${(val||'').toString().replace(/"/g,'&quot;')}" placeholder="${ph||''}" autocomplete="off"></div>`;}
function fs(id,lbl,opts,val){return `<div class="fl"><label>${lbl}</label><select id="f-${id}" autocomplete="off">${opts.map(o=>`<option value="${o}" ${o==val?'selected':''}>${o}</option>`).join('')}</select></div>`;}
function fa(id,lbl,val){return `<div class="fl"><label>${lbl}</label><textarea id="f-${id}" rows="2" autocomplete="off">${val||''}</textarea></div>`;}

// ── Searchable Select Component ──
// Creates a searchable product picker
// id: unique id, items: [{value,label,data}], onSelect: fn(value,data)
var _ssState={};
function createSS(id,items,placeholder,selectedVal){
  const sel=items.find(x=>x.value===selectedVal);
  return `<div class="ss-wrap" id="ss-${id}">
    <input class="ss-input" id="ss-inp-${id}" placeholder="${placeholder||'搜尋…'}" value="${sel?sel.label:''}" autocomplete="off"
      oninput="ssFilter('${id}',this.value)"
      onfocus="ssOpen('${id}')"
      onblur="setTimeout(()=>ssClose('${id}'),350)">
    <input type="hidden" id="ss-val-${id}" value="${selectedVal||''}">
    <div class="ss-drop" id="ss-drop-${id}"></div>
  </div>`;
}
function ssOpen(id){
  _ssState[id]=_ssState[id]||{};
  ssFilter(id,$('ss-inp-'+id).value);
  $('ss-drop-'+id).classList.add('open');
}
function ssClose(id){$('ss-drop-'+id)?.classList.remove('open');}
function ssFilter(id,q){
  const items=_ssState[id]?.items||[];
  const filtered=q?items.filter(x=>x.label.toLowerCase().includes(q.toLowerCase())):items;
  const drop=$('ss-drop-'+id);
  if(!drop)return;
  if(!filtered.length){drop.innerHTML=`<div class="ss-opt no">無符合結果</div>`;return;}
  drop.innerHTML=filtered.slice(0,50).map(x=>`<div class="ss-opt" onmousedown="ssPick('${id}','${x.value.replace(/'/g,"\\'")}','${x.label.replace(/'/g,"\\'")}')">${x.label}</div>`).join('');
}
function ssPick(id,val,lbl){
  $('ss-val-'+id).value=val;
  $('ss-inp-'+id).value=lbl;
  ssClose(id);
  if(_ssState[id]?.onChange) _ssState[id].onChange(val);
}
function ssGet(id){return $('ss-val-'+id)?.value||'';}
function ssInit(id,items,onChange){_ssState[id]={items,onChange};}

// ── DASHBOARD ──
// 近六個月營收圖（2026-10 新增）。
// 分月規則刻意跟「財務報表 → 總財報」一模一樣，兩邊數字才對得起來：
//   銷售營收＝已收款的訂單，算在「收款日期」的月份，不含「自用」訂單；
//   服務營收＝服務單，算在服務單日期的月份。
// 樣式全部寫在這裡（inline），不用另外改 style.css。
const DASH_REV_COLORS=['#3d8a5a','#3a6fb0'];
function dashRevenueData(orders,svcOrders){
  const months=[],now=new Date();
  for(let i=5;i>=0;i--){const x=new Date(now.getFullYear(),now.getMonth()-i,1);months.push(x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0'));}
  const norm=s=>(s||'').slice(0,7).replace(/\//g,'-').replace(/^(\d{4})-(\d)$/,'$1-0$2');
  const map={};months.forEach(m=>map[m]={ym:m,sales:0,svc:0});
  (orders||[]).forEach(o=>{
    if(!o.payment_done||o.order_type==='自用')return;
    const k=norm(o.payment_date||o.order_date);
    if(map[k])map[k].sales+=Number(o.total||0);
  });
  (svcOrders||[]).forEach(o=>{const k=norm(o.order_date);if(map[k])map[k].svc+=Number(o.total||0);});
  return months.map(m=>map[m]);
}
function dashDrawRevenue(){
  const box=$('dash-rev-chart'),F=window._dashRev;
  if(!box||!F||!F.length)return;
  const W=Math.max(260,Math.floor(box.clientWidth-28)),H=230,L=48,B=28,T=20,R=8,ih=H-T-B,iw=W-L-R;
  const mx=Math.max(...F.map(d=>Math.max(d.sales,d.svc)),1);
  const step=[1e3,2e3,5e3,1e4,2e4,25e3,5e4,1e5,2e5,5e5].find(s=>mx/s<=5)||1e6,top=Math.ceil(mx/step)*step;
  const y=v=>T+ih-(v/top)*ih,gw=iw/F.length,bw=Math.max(8,Math.min(26,gw*.3));
  const bar=(x,v,c)=>{if(v<=0)return'';const h=Math.max(1,(v/top)*ih),r=Math.min(4,h);return `<path d="M${x} ${T+ih}V${T+ih-h+r}q0 ${-r} ${r} ${-r}h${bw-2*r}q${r} 0 ${r} ${r}V${T+ih}z" fill="${c}"/>`;};
  let g='';
  for(let v=0;v<=top;v+=step)g+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#e9e5dd" stroke-width="1"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end" fill="#6b6560" font-size="11">${v>=1e4?(v/1e4)+' 萬':v.toLocaleString('zh-TW')}</text>`;
  F.forEach((d,i)=>{
    const cx=L+gw*i+gw/2;
    g+=bar(cx-bw-1,d.sales,DASH_REV_COLORS[0])+bar(cx+1,d.svc,DASH_REV_COLORS[1])
      +`<text x="${cx}" y="${H-9}" text-anchor="middle" fill="#6b6560" font-size="11">${+d.ym.slice(5)} 月</text>`
      +`<rect x="${L+gw*i}" y="${T}" width="${gw}" height="${ih}" fill="transparent" onmousemove="dashRevTip(event,${i})" onmouseleave="dashRevTip()" onclick="dashRevTip(event,${i})"/>`;
  });
  box.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="近六個月銷售與服務營收長條圖" style="display:block;max-width:100%">${g}</svg>`
    +`<div id="dash-rev-tip" style="display:none;position:absolute;pointer-events:none;background:var(--sf);border:1px solid var(--bd);border-radius:var(--r);box-shadow:0 8px 24px rgba(0,0,0,.15);padding:7px 10px;font-size:12px;white-space:nowrap;z-index:5"></div>`;
}
function dashRevTip(e,i){
  const tip=$('dash-rev-tip');if(!tip)return;
  const d=(window._dashRev||[])[i];
  if(!e||!d){tip.style.display='none';return;}
  const dot=c=>`<i style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;background:${c}"></i>`;
  tip.innerHTML=`<div style="color:var(--tx3)">${d.ym}</div><div>${dot(DASH_REV_COLORS[0])}銷售營收 <b>${fM(d.sales)}</b></div><div>${dot(DASH_REV_COLORS[1])}服務營收 <b>${fM(d.svc)}</b></div><div style="border-top:1px solid var(--bd);margin-top:4px;padding-top:4px">合計 <b>${fM(d.sales+d.svc)}</b></div>`;
  tip.style.display='block';
  const box=tip.parentElement.getBoundingClientRect();
  tip.style.left=Math.max(6,Math.min(e.clientX-box.left+12,box.width-tip.offsetWidth-6))+'px';
  tip.style.top=Math.max(6,e.clientY-box.top-tip.offsetHeight-10)+'px';
}
window.dashRevTip=dashRevTip;
// 視窗寬度改變（例如手機轉向）時重畫，讓圖表寬度跟著版面走
let _dashRevRz;
window.addEventListener('resize',()=>{clearTimeout(_dashRevRz);_dashRevRz=setTimeout(dashDrawRevenue,150);});
async function dashboard(){
  try{
    const[r1,r2,r3,r4,r5,r6,r7,r8,r9]=await Promise.all([
      sb.from('products').select('*',{count:'exact',head:true}).not('product_no','is',null),
      sb.from('sales_orders').select('*',{count:'exact',head:true}),
      sb.from('customers').select('*',{count:'exact',head:true}),
      sb.from('products').select('name,spec,stock').lte('stock',5).gt('stock',0).order('stock').limit(8),
      sb.from('products').select('name,spec').eq('stock',0).not('product_no','is',null).limit(8),
      sb.from('sales_orders').select('order_no,order_date,customer_name,total,payment_done').order('order_date',{ascending:false}).limit(6),
      sb.from('sales_orders').select('year_month,order_date,payment_date,total,payment_done,order_type'),
      sb.from('purchase_orders').select('year_month,total').not('year_month','is',null),
      sb.from('service_orders').select('order_date,total'),
    ]);
    const oos=r5.data||[],ls=r4.data||[],rec=r6.data||[];
    // 從銷售和進貨直接計算月度收支
    const _normYM=ym=>ym?ym.replace(/\//g,'-').replace(/^(\d{4})-(\d)$/,'$1-0$2'):'';
    const _monMap={};
    // 已收款訂單一律用「收款日期」的月份分類，未收款才退回訂單自己的 year_month——
    // 跟「財務報表」（finance.js accounts()）用的是同一套規則，不要只讀 sales_orders.year_month
    // 就把已收款訂單分月：這欄位以前在建立/修改訂單時沒有正確寫入，會讓這裡看起來一路是0，
    // 但正式財務報表其實是對的（因為它是直接照收款日期分月，沒有這個依賴）。
    (r7.data||[]).forEach(o=>{
      const k=o.payment_done?_normYM((o.payment_date||o.order_date||'').slice(0,7)):_normYM(o.year_month);
      if(!k)return;_monMap[k]=_monMap[k]||{in:0,out:0};if(o.payment_done)_monMap[k].in+=Number(o.total||0);
    });
    (r8.data||[]).forEach(p=>{const k=_normYM(p.year_month);if(!k)return;_monMap[k]=_monMap[k]||{in:0,out:0};_monMap[k].out+=Number(p.total||0);});
    const mon=Object.entries(_monMap).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,6).map(([k,v])=>({month:k,income:v.in,expense:v.out,total:v.in-v.out}));
    $('main').innerHTML=`
    <div class="ph"><div><div class="pt">總覽儀表板</div><div class="ps">即時同步中</div></div></div>
    <div class="pc">
      <div class="mg">
        <div class="mc"><div class="ml">商品種類</div><div class="mv cg">${r1.count||0}</div><div class="ms">項</div></div>
        <div class="mc"><div class="ml">歷史訂單</div><div class="mv cb">${r2.count||0}</div><div class="ms">張</div></div>
        <div class="mc"><div class="ml">客戶數</div><div class="mv cbr">${r3.count||0}</div><div class="ms">位</div></div>
        <div class="mc" onclick="showRestockList()" style="cursor:pointer;border:1px solid var(--rd)" title="點擊查看補貨清單">
          <div class="ml">需補貨</div>
          <div class="mv cr">${oos.length+ls.length}</div>
          <div class="ms">項 ▸ 點擊查看</div>
        </div>
      </div>
      <div class="tc" style="margin-bottom:16px">
        <div class="tb"><span class="tt">近六個月營收</span>
          <div style="display:flex;gap:14px;font-size:12px;color:var(--tx2);flex-wrap:wrap">
            <span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px;background:${DASH_REV_COLORS[0]}"></i>銷售營收（已收款）</span>
            <span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px;background:${DASH_REV_COLORS[1]}"></i>服務營收</span>
          </div>
          <button class="btn btn-s" onclick="window._accTab='total';go('accounts')">總財報</button>
        </div>
        <div id="dash-rev-chart" style="padding:12px 14px 14px;position:relative"></div>
      </div>
      ${oos.length?`<div class="al al-e"><b>庫存歸零（${oos.length}）：</b>${oos.map(p=>p.name+(p.spec?` (${p.spec})`:'')).join('、')}</div>`:''}
      ${ls.length?`<div class="al al-w"><b>低庫存（${ls.length}）：</b>${ls.map(p=>`${p.name} <b>${p.stock}</b>件`).join('、')}</div>`:''}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
        <div class="tc"><div class="tb"><span class="tt">最近訂單</span><button class="btn btn-s" onclick="go('orders')">全部</button></div>
          <div class="tw"><table><tr><th>訂單號</th><th>客戶</th><th>金額</th><th>收款</th></tr>
          ${rec.map(o=>`<tr style="cursor:pointer" onclick="showOrder('${o.order_no}')"><td style="font-size:11px;color:var(--tx2)">${o.order_no}</td><td>${o.customer_name||'—'}</td><td class="num">${fM(o.total)}</td><td><span class="badge ${o.payment_done?'bg':'br2'}">${o.payment_done?'已收':'未收'}</span></td></tr>`).join('')}
          </table></div></div>
        <div class="tc"><div class="tb"><span class="tt">月度收支</span><button class="btn btn-s" onclick="go('accounts')">全部</button></div>
          <div class="tw"><table><tr><th>月份</th><th>收入</th><th>支出</th><th>結餘</th></tr>
          ${mon.map(m=>`<tr><td>${m.month}</td><td class="num ok">${fM(m.income)}</td><td class="num cr">${fM(m.expense)}</td><td class="num" style="font-weight:600">${fM(m.total)}</td></tr>`).join('')}
          </table></div></div>
      </div>
    </div>`;
    window._dashRev=dashRevenueData(r7.data,r9.data);
    dashDrawRevenue();
  }catch(e){$('main').innerHTML=`<div class="ld" style="color:var(--rd)">載入失敗：${e.message}</div>`;}
}

// ── PRODUCTS ──
var pS='',pP=1,pShowInactive=false,pSrc='';


// ── ORDERS ──
var oS='',oP=1,oF='all';


// 列印出貨單


// 新增訂單
var _items=[], _allProds=[], _allCusts=[];


window.filterItemDrop=(id,q)=>{
  const drop=$('idrop-'+id);if(!drop)return;
  const fil=q?_allProds.filter(p=>p.name.includes(q)||(p.product_no||'').includes(q)||(p.spec||'').includes(q)):_allProds;
  drop.style.display='block';
  drop.innerHTML=fil.slice(0,30).map(p=>`<div style="padding:6px 9px;font-size:12px;cursor:pointer" onmouseover="this.style.background='var(--acl)'" onmouseout="this.style.background=''" onmousedown="pickItem(${id},'${p.product_no.replace(/'/g,"\\'")}','${p.name.replace(/'/g,"\\'")}')">
    ${p.name}${p.spec?` (${p.spec})`:''} <span style="color:var(--tx3)">庫存:${p.stock}</span>
  </div>`).join('')||'<div style="padding:6px 9px;font-size:12px;color:var(--tx3)">無結果</div>';
};
window.closeItemDrop=id=>{const d=$('idrop-'+id);if(d)d.style.display='none';};
window.pickItem=(id,pno,name)=>{
  const it=_items.find(x=>x.id===id);if(!it)return;
  it.pno=pno; it._pname=name;
  const p=_allProds.find(x=>x.product_no===pno);
  if(p){
    const lv=v('oalv')||'零售';
    const col=LEVEL_COLS[lv]||'price_retail';
    it.price=p[col]||p.price_retail||0;
  }
  it.amt=it.qty*(it.price||0);
  // 只更新搜尋框文字和金額，不整個重繪（避免焦點跳掉）
  const srch=$('isrch-'+id);
  if(srch) srch.value=name;
  const amtEl=$('iamt-'+id);
  if(amtEl) amtEl.textContent=fM(it.amt);
  closeItemDrop(id);
  updAmt();
};
window.addItem=()=>{_items.push({id:Date.now(),pno:'',_pname:'',qty:1,price:0,giftQty:0,amt:0});renderItems();};
window.rmItem=id=>{
  const it=_items.find(x=>x.id===id);
  if(it && it.bundle_group){
    if(!confirm('這是套組裡的一項，要把整個套組（含贈品/折扣）一起移除嗎？'))return;
    _items=_items.filter(x=>x.bundle_group!==it.bundle_group);
  } else {
    _items=_items.filter(x=>x.id!==id);
  }
  renderItems();
};
window.setIQ=(id,val)=>{const it=_items.find(x=>x.id===id);if(it){it.qty=Math.max(0,+val||0);it.amt=it.qty*it.price;}renderItems();};
window.setIV=(id,val)=>{const it=_items.find(x=>x.id===id);if(it){it.price=+val||0;it.amt=it.qty*it.price;}renderItems();};
window.setIG=(id,val)=>{const it=_items.find(x=>x.id===id);if(it)it.giftQty=Math.max(0,+val||0);};


// ── PURCHASE ──
var puP=1, _poItems=[], _poProds=[], _vends2=[];


window.pickVend=vno=>{const v=_vends2.find(x=>x.vendor_no===vno);if(v)$('f-povname').value=v.name;};

window._getPoItems=()=>_poItems;
window._setPoItems=(v)=>{_poItems=v;};
window._renderPOItems=()=>renderPOItems();
// vendors/brands expose 已在 vendors.js 內


window.filterPODrop=(id,q)=>{const drop=$('podrop-'+id);if(!drop)return;drop.style.display='block';const fil=q?_poProds.filter(p=>p.name.includes(q)||(p.product_no||'').includes(q)):_poProds;drop.innerHTML=fil.slice(0,30).map(p=>`<div style="padding:6px 9px;font-size:12px;cursor:pointer" onmouseover="this.style.background='var(--acl)'" onmouseout="this.style.background=''" onmousedown="pickPOItem(${id},'${p.product_no.replace(/'/g,"\\'")}','${p.name.replace(/'/g,"\\'")}',${p.cost||0})">${p.name}${p.spec?` (${p.spec})`:''}</div>`).join('')||'<div style="padding:6px 9px;font-size:12px;color:var(--tx3)">無結果</div>';};
window.closePODrop=id=>{const d=$('podrop-'+id);if(d)d.style.display='none';};
window.pickPOItem=(id,pno,name,cost)=>{
  const it=_poItems.find(x=>x.id===id);if(!it)return;
  it.pno=pno; it._pname=name; it.price=cost||0; it.amt=it.qty*it.price;
  const srch=$('posrch-'+id);
  if(srch) srch.value=name;
  closePODrop(id);
  updPOAmt();
};
window.addPOItem=()=>{_poItems.push({id:Date.now(),pno:'',qty:1,price:0,amt:0});renderPOItems();};
window.rmPOItem=id=>{
  const it=_poItems.find(x=>x.id===id);
  if(it && it.bundle_group){
    if(!confirm('這是套組裡的一項，要把整個套組（含贈品/折扣）一起移除嗎？'))return;
    _poItems=_poItems.filter(x=>x.bundle_group!==it.bundle_group);
  } else {
    _poItems=_poItems.filter(x=>x.id!==id);
  }
  renderPOItems();
};
window.setPOIQ=(id,val)=>{const it=_poItems.find(x=>x.id===id);if(it){it.qty=Math.max(0,+val||0);it.amt=it.qty*it.price;}renderPOItems();};
window.setPOIV=(id,val)=>{const it=_poItems.find(x=>x.id===id);if(it){it.price=+val||0;it.amt=it.qty*it.price;}renderPOItems();};
window.setPOIG=(id,val)=>{const it=_poItems.find(x=>x.id===id);if(it){it.giftQty=Math.max(0,+val||0);}updPOAmt();};


// ── CUSTOMERS ──
var cS='',cP=1,cLv='';


// ── VENDORS ──


// ── LOANS ──
var _loanItems=[], _loanProds=[];
var lFilter='all';


window.filterLoanDrop=(id,q)=>{const drop=$('ldrop-'+id);if(!drop)return;drop.style.display='block';const fil=q?_loanProds.filter(p=>p.name.includes(q)||(p.product_no||'').includes(q)):_loanProds;drop.innerHTML=fil.slice(0,30).map(p=>`<div style="padding:6px 9px;font-size:12px;cursor:pointer" onmouseover="this.style.background='var(--acl)'" onmouseout="this.style.background=''" onmousedown="pickLoanItem(${id},'${p.product_no.replace(/'/g,"\\'")}','${p.name.replace(/'/g,"\\'")}')">
  ${p.name}${p.spec?` (${p.spec})`:''} <span style="color:var(--tx3)">庫存:${p.stock}</span></div>`).join('')||'<div style="padding:6px 9px;font-size:12px;color:var(--tx3)">無結果</div>';};
window.closeLoanDrop=id=>{const d=$('ldrop-'+id);if(d)d.style.display='none';};
window.pickLoanItem=(id,pno,name)=>{const it=_loanItems.find(x=>x.id===id);if(it){it.pno=pno;}renderLoanItems();const inp=document.querySelector(`#ldrop-${id}`)?.previousElementSibling;if(inp)inp.value=name;closeLoanDrop(id);};
window.addLoanItem=()=>{_loanItems.push({id:Date.now(),pno:'',qty:1});renderLoanItems();};
window.rmLoanItem=id=>{
  const it=_loanItems.find(x=>x.id===id);
  if(it && it.bundle_group){
    if(!confirm('這是套組裡的一項，要把整個套組一起移除嗎？'))return;
    _loanItems=_loanItems.filter(x=>x.bundle_group!==it.bundle_group);
  } else {
    _loanItems=_loanItems.filter(x=>x.id!==id);
  }
  renderLoanItems();
};
window.setLoanIQ=(id,val)=>{const it=_loanItems.find(x=>x.id===id);if(it)it.qty=Math.max(1,+val||1);};


// ── BONUS ──
var bnP=1;


// ── ACCOUNTS ──


async function loadPayMethods(){
  const{data}=await sb.from('payment_methods').select('name').eq('is_active',true).order('sort_order');
  if(data&&data.length) _payMethods=data.map(x=>x.name);
}

function payMethodSel(id,val){
  return `<div class="fl"><label>付款方式</label><select id="f-${id}">${_payMethods.map(m=>`<option value="${m}" ${m===val?'selected':''}>${m}</option>`).join('')}</select></div>`;
}

var _shipMethods = ['郵寄','超商取貨','親送','自取'];
async function loadShipMethods(){
  const{data}=await sb.from('shipping_methods').select('name').eq('is_active',true).order('sort_order');
  if(data&&data.length) _shipMethods=data.map(x=>x.name);
}

function shipMethodSel(id,val){
  return `<div class="fl"><label>寄送方式</label><select id="f-${id}">${_shipMethods.map(m=>`<option value="${m}" ${m===val?'selected':''}>${m}</option>`).join('')}</select></div>`;
}

var _brandNames = [];
async function loadBrandNames(){
  const{data}=await sb.from('brands').select('name').eq('is_active',true).order('sort_order').order('name');
  if(data) _brandNames=data.map(x=>x.name);
}

// expose for inline — 已移至各模組自行 expose


// ═══════════════════════════════════════════
//  手機版商品詳情：獨立頁面（Responsive Modal）
// ═══════════════════════════════════════════


// ════════════════════════════════════════
//  套組/活動系統 (Promotions Module)
// ════════════════════════════════════════

// ── 套組管理頁面 ──


// ── 新增/編輯套組 ──
var _promoItems = [], _allProdsForPromo = [];


// updatePromoFields moved to promotions.js


var _promoDropBrand = {}; // 記住每個品項目前選的品牌篩選（id -> 品牌名稱，'' 代表全部）
window.filterPromoDrop = (id, q) => {
  const drop = $('prodrop-' + id); if (!drop) return;
  const brands = _brandNames.filter(b => _allProdsForPromo.some(p => p.source === b));
  const curBrand = _promoDropBrand[id] || '';
  let fil = q ? _allProdsForPromo.filter(p => p.name.includes(q) || (p.product_no || '').includes(q)) : _allProdsForPromo;
  if (curBrand) fil = fil.filter(p => p.source === curBrand);
  drop.style.display = 'block';
  const tabsHtml = brands.length ? `
    <div style="display:flex;gap:4px;overflow-x:auto;padding:5px 6px;border-bottom:1px solid var(--bd);background:var(--sf2)">
      <span onmousedown="event.preventDefault();setPromoDropBrand(${id},'','${q ? q.replace(/'/g, "\\'") : ''}')"
        style="flex-shrink:0;font-size:11px;padding:3px 8px;border-radius:10px;cursor:pointer;white-space:nowrap;${!curBrand ? 'background:var(--ac);color:#fff' : 'background:var(--sf);color:var(--tx2)'}">全部</span>
      ${brands.map(b => `<span onmousedown="event.preventDefault();setPromoDropBrand(${id},'${b.replace(/'/g, "\\'")}','${q ? q.replace(/'/g, "\\'") : ''}')"
        style="flex-shrink:0;font-size:11px;padding:3px 8px;border-radius:10px;cursor:pointer;white-space:nowrap;${curBrand === b ? 'background:var(--ac);color:#fff' : 'background:var(--sf);color:var(--tx2)'}">${b}</span>`).join('')}
    </div>` : '';
  drop.innerHTML = tabsHtml + `<div style="max-height:180px;overflow-y:auto">` + (fil.map(p =>
    `<div style="padding:6px 9px;font-size:12px;cursor:pointer" onmouseover="this.style.background='var(--acl)'" onmouseout="this.style.background=''"
      onmousedown="pickPromoItem(${id},'${p.product_no.replace(/'/g,"\\'")}','${p.name.replace(/'/g,"\\'")}')">
      ${p.name}${p.spec ? ` (${p.spec})` : ''} <span style="color:var(--tx3)">庫存:${p.stock}</span>
    </div>`).join('') || '<div style="padding:6px 9px;font-size:12px;color:var(--tx3)">無結果</div>') + `</div>`;
};
window.setPromoDropBrand = (id, brand, q) => {
  _promoDropBrand[id] = brand;
  filterPromoDrop(id, q || '');
};
// removed (moved to module) if (d) d.style.display = 'none'; };
// removed (moved to module)
// addPromoItem moved to module renderPromoItems(); };
// removed (moved to module)
// removed (moved to module)
// removed (moved to module)
// removed (moved to module)


// ── 在訂單/進貨/借貨新增表單中：選用套組 ──


// window.addPromoItem — 已在 promotions.js expose
// window.updatePromoFields — 已在 promotions.js expose


// ════════════════════════
//  盤點單列印功能
// ════════════════════════


// ════════════════════════════
//  拆袋/拆箱作業
// ════════════════════════════
var _splitItems = [], _splitProds = [];


window.filterSplitDrop = (id, q) => {
  const drop = $('sdrop-'+id); if(!drop) return;
  const fil = q ? _splitProds.filter(p=>p.name.includes(q)||(p.product_no||'').includes(q)) : _splitProds;
  drop.style.display = 'block';
  drop.innerHTML = fil.slice(0,30).map(p=>
    `<div style="padding:6px 9px;font-size:12px;cursor:pointer"
      onmouseover="this.style.background='var(--acl)'" onmouseout="this.style.background=''"
      onmousedown="pickSplitItem(${id},'${p.product_no.replace(/'/g,"\\'")}','${p.name.replace(/'/g,"\\'")}')">
      ${p.name}${p.spec?` (${p.spec})`:''} <span style="color:var(--tx3)">庫存:${p.stock}</span>
    </div>`
  ).join('') || '<div style="padding:6px 9px;font-size:12px;color:var(--tx3)">無結果</div>';
};
// removed (moved to module) if(d) d.style.display='none'; };
// removed (moved to module)
// addSplitItem moved to module renderSplitItems(); };
// removed (moved to module)
// removed (moved to module)


// ── 漢堡選單 / 手機側欄 ──
function openSidebar(){
  document.querySelector('.sdb')?.classList.add('open');
  document.getElementById('sdbOverlay')?.classList.add('open');
  document.body.style.overflow='hidden';
}
function closeSidebar(){
  document.querySelector('.sdb')?.classList.remove('open');
  document.getElementById('sdbOverlay')?.classList.remove('open');
  document.body.style.overflow='';
}
// 點選選單項目後自動關閉側欄
document.querySelectorAll('.ni').forEach(el=>{
  el.addEventListener('click',()=>{ if(window.innerWidth<=768) closeSidebar(); });
});

// 在 page header 插入漢堡按鈕（手機版才顯示）
const _origGo = window.go;
// 覆寫 go，每次渲染後插入漢堡按鈕
// 漢堡按鈕已改為固定位置 #mobile-topbar，不再動態注入

// CM2/OM2 已在本檔案定義，delCust/confirmBadDebt/toggleBadDebt 已在各自模組 expose
window.openSidebar=openSidebar;
window.closeSidebar=closeSidebar;


// ════════════════════════════
//  商品查看詳情 (showProd)
// ════════════════════════════


// 手機版獨立頁面（直接 fetch + 渲染）


// switchProdTab 已移至 products.js


// ════════════════════════════
//  LOGO 管理（存在 localStorage）
// ════════════════════════════
function changeLogo(){
  document.getElementById('logo-file')?.click();
}
function handleLogoUpload(input){
  const file=input.files[0]; if(!file)return;
  const reader=new FileReader();
  reader.onload=async e=>{
    const src=e.target.result;
    applyLogo(src);
    // 同步存到 Supabase（所有裝置都能用）
    try{
      await sb.from('settings').upsert({key:'logo',value:src,updated_at:new Date().toISOString()});
      toast('LOGO 已儲存並同步到所有裝置');
    }catch(err){
      // fallback: 只存 localStorage
      localStorage.setItem('mls_logo', src);
      toast('LOGO 已儲存（僅此裝置）','w');
    }
  };
  reader.readAsDataURL(file);
}
function applyLogo(src){
  if(!src) return;
  console.log('[Logo] applyLogo called, src length:', src?.length);
  // 側欄 logo
  const img=document.getElementById('logo-img');
  const ph=document.getElementById('logo-placeholder');
  if(img){ img.src=src; img.style.display='block'; if(ph) ph.style.display='none'; }
  // 手機頂部 logo
  const mImg=document.getElementById('mobile-logo-img');
  const mTxt=document.getElementById('mobile-logo-text');
  if(mImg){ mImg.src=src; mImg.style.display='block'; if(mTxt) mTxt.style.display='none'; }
}
// 從 Supabase 載入 LOGO（跨裝置同步）
async function initLogo(){
  try{
    const{data}=await sb.from('settings').select('value').eq('key','logo').single();
    if(data?.value) applyLogo(data.value);
  }catch(e){
    // fallback: localStorage
    const saved=localStorage.getItem('mls_logo');
    if(saved) applyLogo(saved);
  }
}
// initLogo 由 boot 在 sb 初始化後呼叫

window.changeLogo=changeLogo;
window.handleLogoUpload=handleLogoUpload;


// ════════════════════════════════
//  借貨對象名單 (loanParties)
// ════════════════════════════════


// ════════════════════════════════════════
//  進貨退回 + 整筆刪除 + 操作記錄
// ════════════════════════════════════════

// ── 進貨退回 ──


// ── 整筆刪除進貨單 ──


// ── 操作記錄查看頁面 ──
var alP = 1;


function saveOpName() {
  const name = $('op-name')?.value?.trim();
  if (name) { localStorage.setItem('mls_operator', name); toast('操作者名稱已儲存：' + name); }
}


window.saveOpName = saveOpName;


// ═══════════════════════════════
//  獎金查看 / 編輯
// ═══════════════════════════════


// ═══════════════════════════
//  補貨清單功能
// ═══════════════════════════


// window._createRestockPO — 已在 restock.js expose


// ════════════════════════════
//  品牌商管理
// ════════════════════════════


 // window.addBrand — 已在 vendors.js expose // window.editBrand — 已在 vendors.js expose
 // window.setBrandSort — 已在 vendors.js expose
 // window.deleteBrand — 已在 vendors.js expose


// ════════════════════════
//  商品頁來源順序設定
// ════════════════════════


// ══════════════════════════════
//  類別管理 + 商品類別下拉選單
// ══════════════════════════════

// 全域類別快取
window._cats = [];


// 類別管理頁面


// 讓商品編輯表單的類別欄改成下拉選單
// 攔截 fi('cat',...) 改為 select
const _origFi = window.fi || null;
window.makeCatSelect = (currentVal) => {
  const cats = window._cats || [];
  const opts = [...new Set([...cats, currentVal||''].filter(Boolean))].sort();
  return `<div class="fl"><label>類別</label><select id="f-cat"
    style="width:100%;padding:7px 8px;border:1px solid var(--bd);border-radius:var(--r);font-size:13px;background:var(--sf);outline:none">
    <option value="">— 選擇類別 —</option>
    ${opts.map(c=>`<option value="${c}" ${c===currentVal?'selected':''}>${c}</option>`).join('')}
    <option value="__new__">＋ 新增類別…</option>
  </select></div>`;
};


// loadCats 由 categories() 頁面或 prodForm 需要時才呼叫


// 進貨廠商排序設定

// ════════════════════════════════════════
//  簡單密碼登入（不依賴 Supabase Auth）
// ════════════════════════════════════════

function isLoggedIn() {
  const token = localStorage.getItem('mls_token');
  const exp   = localStorage.getItem('mls_token_exp');
  if (!token || !exp) return false;
  if (Date.now() > parseInt(exp)) {
    localStorage.removeItem('mls_token');
    localStorage.removeItem('mls_token_exp');
    return false;
  }
  return true;
}

function showLoginPage(errMsg) {
  document.body.style.cssText = 'margin:0;padding:0;font-family:Microsoft JhengHei,sans-serif;background:#f7f5f0;';
  document.body.innerHTML = `
  <div style="min-height:100vh;display:flex;align-items:center;justify-content:center">
    <div style="width:340px;background:#fff;border-radius:16px;padding:40px;box-shadow:0 8px 32px rgba(0,0,0,.12)">
      <div style="text-align:center;margin-bottom:32px">
        <div style="font-size:26px;font-weight:800;color:#5c7a5c;letter-spacing:2px">慢樂仙坊</div>
        <div style="font-size:12px;color:#9e9890;margin-top:6px">進銷存管理系統</div>
      </div>
      <div style="margin-bottom:24px">
        <label style="font-size:13px;color:#6b6560;font-weight:600;display:block;margin-bottom:6px">存取密碼</label>
        <input type="password" id="login-pw" placeholder="請輸入密碼"
          onkeydown="if(event.key==='Enter')doLogin()"
          style="width:100%;padding:11px 14px;border:1.5px solid #e2ddd5;border-radius:7px;font-size:14px;outline:none;box-sizing:border-box">
      </div>
      <button id="login-btn" onclick="doLogin()"
        style="width:100%;padding:13px;background:#5c7a5c;color:#fff;border:none;border-radius:7px;font-size:15px;font-weight:700;cursor:pointer">
        進入系統
      </button>
      ${errMsg ? `<div style="margin-top:12px;color:#c0392b;font-size:13px;text-align:center;background:#fdf0ef;padding:8px;border-radius:7px">${errMsg}</div>` : ''}
    </div>
  </div>`;
}

// 比對密碼：連線失敗會自動重試，回傳 'ok' | 'wrong' | 'offline'
async function checkPasswordHash(hash, onRetry) {
  const waits = [0, 1500, 3000, 5000];
  for (let i = 0; i < waits.length; i++) {
    if (waits[i]) {
      if (onRetry) onRetry(i);
      await new Promise(r => setTimeout(r, waits[i]));
    }
    try {
      const { data, error } = await sb.from('settings').select('value')
        .eq('key','access_password').eq('value', hash).maybeSingle();
      if (!error) return data ? 'ok' : 'wrong';
    } catch (e) { /* 網路錯誤，重試 */ }
  }
  return 'offline';
}

async function doLogin() {
  const pw  = document.getElementById('login-pw')?.value?.trim();
  const btn = document.getElementById('login-btn');
  if (!pw) { showLoginPage('請輸入密碼'); return; }
  if (btn) { btn.disabled = true; btn.textContent = '驗證中…'; }
  // 計算 MD5，比對 DB（連線失敗自動重試）
  const result = await checkPasswordHash(pgMd5(pw), n => {
    if (btn) btn.textContent = `連線中，重試第 ${n} 次…`;
  });
  if (result === 'offline') {
    showLoginPage('暫時連不上資料庫，請稍等一兩分鐘再試');
    return;
  }
  if (result === 'wrong') {
    showLoginPage('密碼錯誤，請再試一次');
    return;
  }
  // 正確 → 存 token（12小時）
  localStorage.setItem('mls_token', 'mls_ok_' + Date.now());
  localStorage.setItem('mls_token_exp', Date.now() + 12*60*60*1000);
  location.reload();
}

function pgMd5(str) {
  function safeAdd(x,y){var l=(x&0xFFFF)+(y&0xFFFF),m=(x>>16)+(y>>16)+(l>>16);return(m<<16)|(l&0xFFFF);}
  function rol(n,c){return(n<<c)|(n>>>(32-c));}
  function cmn(q,a,b,x,s,t){return safeAdd(rol(safeAdd(safeAdd(a,q),safeAdd(x,t)),s),b);}
  function ff(a,b,c,d,x,s,t){return cmn((b&c)|((~b)&d),a,b,x,s,t);}
  function gg(a,b,c,d,x,s,t){return cmn((b&d)|(c&(~d)),a,b,x,s,t);}
  function hh(a,b,c,d,x,s,t){return cmn(b^c^d,a,b,x,s,t);}
  function ii(a,b,c,d,x,s,t){return cmn(c^(b|(~d)),a,b,x,s,t);}
  var x=[],i,n=str.length,s2=[1732584193,-271733879,-1732584194,271733878];
  for(i=0;i<n;i++)x[i>>2]|=str.charCodeAt(i)<<((i%4)*8);
  x[n>>2]|=0x80<<((n%4)*8);x[(((n+8)>>6)<<4)+14]=n*8;
  for(i=0;i<x.length;i+=16){
    var a=s2[0],b=s2[1],c=s2[2],d=s2[3];
    a=ff(a,b,c,d,x[i],7,-680876936);d=ff(d,a,b,c,x[i+1],12,-389564586);c=ff(c,d,a,b,x[i+2],17,606105819);b=ff(b,c,d,a,x[i+3],22,-1044525330);
    a=ff(a,b,c,d,x[i+4],7,-176418897);d=ff(d,a,b,c,x[i+5],12,1200080426);c=ff(c,d,a,b,x[i+6],17,-1473231341);b=ff(b,c,d,a,x[i+7],22,-45705983);
    a=ff(a,b,c,d,x[i+8],7,1770035416);d=ff(d,a,b,c,x[i+9],12,-1958414417);c=ff(c,d,a,b,x[i+10],17,-42063);b=ff(b,c,d,a,x[i+11],22,-1990404162);
    a=ff(a,b,c,d,x[i+12],7,1804603682);d=ff(d,a,b,c,x[i+13],12,-40341101);c=ff(c,d,a,b,x[i+14],17,-1502002290);b=ff(b,c,d,a,x[i+15],22,1236535329);
    a=gg(a,b,c,d,x[i+1],5,-165796510);d=gg(d,a,b,c,x[i+6],9,-1069501632);c=gg(c,d,a,b,x[i+11],14,643717713);b=gg(b,c,d,a,x[i],20,-373897302);
    a=gg(a,b,c,d,x[i+5],5,-701558691);d=gg(d,a,b,c,x[i+10],9,38016083);c=gg(c,d,a,b,x[i+15],14,-660478335);b=gg(b,c,d,a,x[i+4],20,-405537848);
    a=gg(a,b,c,d,x[i+9],5,568446438);d=gg(d,a,b,c,x[i+14],9,-1019803690);c=gg(c,d,a,b,x[i+3],14,-187363961);b=gg(b,c,d,a,x[i+8],20,1163531501);
    a=gg(a,b,c,d,x[i+13],5,-1444681467);d=gg(d,a,b,c,x[i+2],9,-51403784);c=gg(c,d,a,b,x[i+7],14,1735328473);b=gg(b,c,d,a,x[i+12],20,-1926607734);
    a=hh(a,b,c,d,x[i+5],4,-378558);d=hh(d,a,b,c,x[i+8],11,-2022574463);c=hh(c,d,a,b,x[i+11],16,1839030562);b=hh(b,c,d,a,x[i+14],23,-35309556);
    a=hh(a,b,c,d,x[i+1],4,-1530992060);d=hh(d,a,b,c,x[i+4],11,1272893353);c=hh(c,d,a,b,x[i+7],16,-155497632);b=hh(b,c,d,a,x[i+10],23,-1094730640);
    a=hh(a,b,c,d,x[i+13],4,681279174);d=hh(d,a,b,c,x[i],11,-358537222);c=hh(c,d,a,b,x[i+3],16,-722521979);b=hh(b,c,d,a,x[i+6],23,76029189);
    a=hh(a,b,c,d,x[i+9],4,-640364487);d=hh(d,a,b,c,x[i+12],11,-421815835);c=hh(c,d,a,b,x[i+15],16,530742520);b=hh(b,c,d,a,x[i+2],23,-995338651);
    a=ii(a,b,c,d,x[i],6,-198630844);d=ii(d,a,b,c,x[i+7],10,1126891415);c=ii(c,d,a,b,x[i+14],15,-1416354905);b=ii(b,c,d,a,x[i+5],21,-57434055);
    a=ii(a,b,c,d,x[i+12],6,1700485571);d=ii(d,a,b,c,x[i+3],10,-1894986606);c=ii(c,d,a,b,x[i+10],15,-1051523);b=ii(b,c,d,a,x[i+1],21,-2054922799);
    a=ii(a,b,c,d,x[i+8],6,1873313359);d=ii(d,a,b,c,x[i+15],10,-30611744);c=ii(c,d,a,b,x[i+6],15,-1560198380);b=ii(b,c,d,a,x[i+13],21,1309151649);
    a=ii(a,b,c,d,x[i+4],6,-145523070);d=ii(d,a,b,c,x[i+11],10,-1120210379);c=ii(c,d,a,b,x[i+2],15,718787259);b=ii(b,c,d,a,x[i+9],21,-343485551);
    s2[0]=safeAdd(a,s2[0]);s2[1]=safeAdd(b,s2[1]);s2[2]=safeAdd(c,s2[2]);s2[3]=safeAdd(d,s2[3]);
  }
  var hex='';
  for(i=0;i<4;i++){var w=s2[i];for(var j=0;j<4;j++){hex+=(((w>>(j*8+4))&0xF).toString(16)+((w>>(j*8))&0xF).toString(16));}}
  return hex;
}

async function logout() {
  if (!confirm('確定要登出嗎？')) return;
  localStorage.removeItem('mls_token');
  localStorage.removeItem('mls_token_exp');
  location.reload();
}

window.doLogin  = doLogin;
window.checkPasswordHash = checkPasswordHash;
window.logout   = logout;

async function changePassword() {
  OM('修改密碼', `
  <div style="margin-bottom:12px">
    <label style="font-size:13px;color:var(--tx3);font-weight:600;display:block;margin-bottom:6px">目前密碼</label>
    <input type="password" id="pw-old" placeholder="輸入目前密碼"
      style="width:100%;padding:10px 12px;border:1.5px solid var(--bd);border-radius:var(--r);font-size:14px;outline:none;box-sizing:border-box">
  </div>
  <div style="margin-bottom:12px">
    <label style="font-size:13px;color:var(--tx3);font-weight:600;display:block;margin-bottom:6px">新密碼</label>
    <input type="password" id="pw-new" placeholder="輸入新密碼（至少6字元）"
      style="width:100%;padding:10px 12px;border:1.5px solid var(--bd);border-radius:var(--r);font-size:14px;outline:none;box-sizing:border-box">
  </div>
  <div>
    <label style="font-size:13px;color:var(--tx3);font-weight:600;display:block;margin-bottom:6px">確認新密碼</label>
    <input type="password" id="pw-new2" placeholder="再輸入一次新密碼"
      style="width:100%;padding:10px 12px;border:1.5px solid var(--bd);border-radius:var(--r);font-size:14px;outline:none;box-sizing:border-box">
  </div>`,
  `<button class="btn" onclick="CM()">取消</button>
   <button class="btn btn-p" onclick="savePassword()">確認修改</button>`);
}

async function savePassword() {
  const oldPw  = document.getElementById('pw-old')?.value;
  const newPw  = document.getElementById('pw-new')?.value;
  const newPw2 = document.getElementById('pw-new2')?.value;
  if (!oldPw || !newPw || !newPw2) { toast('請填寫所有欄位','e'); return; }
  if (newPw.length < 6) { toast('新密碼至少需要6個字元','e'); return; }
  if (newPw !== newPw2) { toast('兩次新密碼不一致','e'); return; }
  // 驗證目前密碼
  const chk = await checkPasswordHash(pgMd5(oldPw));
  if (chk === 'offline') { toast('暫時連不上資料庫，請稍後再試','e'); return; }
  if (chk === 'wrong') { toast('目前密碼錯誤','e'); return; }
  // 更新新密碼
  const { error:upErr } = await sb.from('settings').update({ value: pgMd5(newPw), updated_at: new Date().toISOString() })
    .eq('key','access_password');
  if (upErr) { toast('密碼沒有改成功（連線問題），請稍後再試','e'); return; }
  toast('✅ 密碼已修改，下次登入請用新密碼');
  CM();
}

window.changePassword = changePassword;
window.savePassword = savePassword;