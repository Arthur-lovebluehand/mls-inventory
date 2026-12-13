// ═══════════════════════════════════════
// orders.js
// ═══════════════════════════════════════

async function orders(){
  try{
    let q=sb.from('sales_orders').select('order_no,order_date,customer_name,agent_level,order_type,subtotal,total,payment_done,is_return,status,ship_status,actual_ship_date',{count:'exact'}).order('order_date',{ascending:false}).order('order_no',{ascending:false});
    if(oS) q=q.or(`order_no.ilike.%${oS}%,customer_name.ilike.%${oS}%`);
    if(oF==='unpaid') q=q.eq('payment_done',false);
    if(oF==='unshipped') q=q.neq('ship_status','全部出貨');
    if(oF==='selfuse') q=q.eq('order_type','自用');
    if(oF==='return') q=q.eq('is_return',true);
    const{data,count}=await q.range((oP-1)*30,oP*30-1);
    const tp=Math.ceil((count||0)/30);
    $('main').innerHTML=`
    <div class="ph"><div><div class="pt">銷售訂單</div><div class="ps">${count||0} 張</div></div>
      <div class="ha"><button class="btn btn-p btn-s" onclick="addOrder()">＋ 新增訂單</button></div></div>
    <div class="pc">
      <div class="tab-bar">
        <div class="tab ${oF==='all'?'on':''}" onclick="oF='all';oP=1;orders()">全部</div>
        <div class="tab ${oF==='unpaid'?'on':''}" onclick="oF='unpaid';oP=1;orders()">未收款</div>
        <div class="tab ${oF==='unshipped'?'on':''}" onclick="oF='unshipped';oP=1;orders()">未出貨</div>
        <div class="tab ${oF==='return'?'on':''}" onclick="oF='return';oP=1;orders()">退貨</div>
        <div class="tab ${oF==='selfuse'?'on':''}" onclick="oF='selfuse';oP=1;orders()">自用</div>
      </div>
      <div class="tc">
        <div class="tb"><span class="tt">訂單列表</span>
          <div class="si"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
          <input placeholder="訂單號/客戶名稱…（輸入後按 Enter 搜尋）" value="${oS}" onkeydown="if(event.key==='Enter'){oS=this.value;oP=1;orders();}"></div>
        </div>
        <div class="tw"><table>
          <tr><th>訂單號</th><th>日期</th><th>客戶</th><th>位階</th><th>小計</th><th>總金額</th><th>收款</th><th>出貨狀態</th><th>操作</th></tr>
          ${(data||[]).map(o=>`<tr>
            <td style="font-size:11px;font-family:monospace;color:var(--tx2)">${o.order_no}</td>
            <td style="font-size:12px">${fD(o.order_date)}</td>
            <td style="font-weight:500">${o.customer_name||'—'}${o.order_type&&o.order_type!=='一般訂單'?`<div><span class="badge ${orderTypeColor(o.order_type)}" style="font-size:10px">${o.order_type}</span></div>`:''}</td>
            <td>${lvBadge(o.agent_level)}</td>
            <td class="num">${fM(o.subtotal)}</td>
            <td class="num" style="font-weight:600">${fM(o.total)}</td>
            <td><span class="badge ${o.payment_done?'bg':'br2'}">${o.payment_done?'已收':'未收'}</span></td>
            <td><span class="badge ${o.ship_status==='全部出貨'?'bg':o.ship_status==='部分出貨'?'ba':'br2'}">${o.ship_status||'待出貨'}</span>${o.actual_ship_date?`<div style="font-size:10px;color:var(--tx3);margin-top:2px">出貨 ${fD(o.actual_ship_date)}</div>`:''}</td>
            <td><div style="display:flex;gap:3px">
              <button class="btn btn-s" onclick="showOrder('${o.order_no}')">明細</button>
              <button class="btn btn-s" onclick="editOrder('${o.order_no}')">修改</button>
              <button class="btn btn-s" onclick="quickInvoiceSO('${o.order_no}')">發票</button>
              <button class="btn btn-s" onclick="recordShipment('${o.order_no}')">出貨記錄</button>
              <button class="btn btn-s" onclick="printOrder('${o.order_no}')">列印</button>
              <button class="btn btn-s" onclick="togglePay('${o.order_no}',${o.payment_done})">${o.payment_done?'取消收款':'標記收款'}</button>
            </div></td>
          </tr>`).join('')}
        </table></div>
        <div class="pg"><span class="pi">第${oP}/${tp}頁</span>
          <div style="display:flex;gap:5px">
            ${oP>1?`<button class="btn btn-s" onclick="oP--;orders()">上一頁</button>`:''}
            ${oP<tp?`<button class="btn btn-s" onclick="oP++;orders()">下一頁</button>`:''}${pageJump('oP',tp,'orders')}
          </div></div>
      </div>
    </div>`;
  }catch(e){$('main').innerHTML=`<div class="ld" style="color:var(--rd)">載入失敗：${e.message}</div>`;}
}
async function showOrder(no){
  const[{data:o},{data:its}]=await Promise.all([
    sb.from('sales_orders').select('*').eq('order_no',no).single(),
    sb.from('sales_order_items').select('*').eq('order_no',no),
  ]);
  let curBalance = null, txBalance = null, walletLabel = '';
  if(o?.payment_method?.includes('儲值')) {
    const custNo = o.customer_no || await resolveCustNoByName(o.customer_name);
    if(custNo) {
      // 先查這筆訂單實際扣款記錄本身標的是哪個帳戶，兩個數字都用「同一個」帳戶去抓，
      // 避免客戶後來改了錢包模式、或帳戶判斷邏輯前後版本不一致，導致兩個數字來自不同帳戶而看起來對不上
      const { data:txRec } = await sb.from('store_credit_records').select('balance_after,wallet_type').eq('order_no',no).eq('type','deduct').maybeSingle();
      const walletType = txRec?.wallet_type || '共用';
      walletLabel = walletType;
      const { data:cr } = await sb.from('store_credits').select('balance').eq('customer_no',custNo).eq('wallet_type',walletType).maybeSingle();
      curBalance = cr?.balance ?? 0;
      txBalance = txRec?.balance_after ?? null;
    }
  }
  OM(`訂單：${no}`,`
  <div class="dg" style="margin-bottom:13px">
    <div class="dr"><span class="dlb">日期</span><span class="dv">${fD(o?.order_date)}</span></div>
    <div class="dr"><span class="dlb">客戶</span><span class="dv">${o?.customer_name||'—'}</span></div>
    <div class="dr"><span class="dlb">位階</span><span class="dv">${lvBadge(o?.agent_level)}</span></div>
    <div class="dr"><span class="dlb">手機</span><span class="dv">${o?.phone||'—'}</span></div>
    <div class="dr"><span class="dlb">寄送方式</span><span class="dv">${o?.shipping_method||'—'}</span></div>
    <div class="dr"><span class="dlb">付款方式</span><span class="dv">${o?.payment_method||'—'}</span></div>
    <div class="dr"><span class="dlb">收款</span><span class="dv"><span class="badge ${o?.payment_done?'bg':'br2'}">${o?.payment_done?'已收款':'未收款'}</span></span></div>
    <div class="dr"><span class="dlb">出貨狀態</span><span class="dv"><span class="badge ${o?.ship_status==='全部出貨'?'bg':o?.ship_status==='部分出貨'?'ba':'br2'}">${o?.ship_status||'待出貨'}</span></span></div>
    <div class="dr"><span class="dlb">出貨日期</span><span class="dv">${o?.actual_ship_date?fD(o.actual_ship_date):'—'}</span></div>
    <div class="dr"><span class="dlb">促銷</span><span class="dv">${o?.promo_name||'—'}</span></div>
    <div class="dr"><span class="dlb">發票號碼</span><span class="dv" style="font-family:monospace">${o?.invoice_no||'—'}</span></div>
    ${txBalance!=null?`<div class="dr" style="grid-column:1/-1"><span class="dlb">扣款帳戶（${walletLabel}）本筆後餘額</span><span class="dv" style="font-weight:700;color:${txBalance>0?'var(--ac)':'var(--rd)'}">${fM(txBalance)}</span></div>`:''}
    ${curBalance!=null?`<div class="dr" style="grid-column:1/-1"><span class="dlb">${walletLabel}帳戶目前（現在）餘額</span><span class="dv" style="color:var(--tx3)">${fM(curBalance)}</span></div>`:''}
    <div class="dr" style="grid-column:1/-1"><span class="dlb">送貨地址</span><span class="dv">${o?.ship_address||'—'}</span></div>
    <div class="dr" style="grid-column:1/-1"><span class="dlb">備註</span><span class="dv">${o?.note||'—'}</span></div>
  </div>
  <table class="itb"><tr><th>#</th><th>商品</th><th>單價</th><th>銷售數</th><th style="color:var(--am)">贈品數</th><th>訂購合計</th><th class="ok">已出貨</th><th>金額</th></tr>
  ${(()=>{
    let html='', prevBG='', idx=0;
    (its||[]).forEach(i=>{
      idx++;
      if(i.bundle_group && i.bundle_group!==prevBG){
        prevBG=i.bundle_group;
        const bItems=(its||[]).filter(x=>x.bundle_group===i.bundle_group);
        const bTotal=bItems.reduce((s,x)=>s+(x.amount||0),0);
        html+=`<tr><td colspan="8" style="background:var(--bll);padding:6px 10px;font-weight:600;color:var(--bl);font-size:12px">📦 ${i.bundle_name||i.promo_code||'套組'}${bTotal?`（合計 ${fM(bTotal)}）`:''}</td></tr>`;
      } else if(!i.bundle_group){ prevBG=''; }
      html+=`<tr${i.bundle_group?' style="border-left:3px solid var(--bl)"':''}>
        <td style="color:var(--tx3);font-size:12px">${idx}</td>
        <td>${i.product_name||'—'}</td>
        <td class="num">${i.unit_price?'$'+Math.round(Number(i.unit_price)).toLocaleString('zh-TW'):'贈品'}</td>
        <td class="num">${fN(i.qty)}</td>
        <td class="num" style="color:var(--am);font-weight:600">${i.gift_qty?fN(i.gift_qty):'—'}</td>
        <td class="num" style="font-weight:600">${fN((i.qty||0)+(i.gift_qty||0))}</td>
        <td class="num ok">${fN(i.shipped_qty||0)}</td>
        <td class="num">${i.amount?'$'+Math.round(Number(i.amount)).toLocaleString('zh-TW'):'—'}</td>
      </tr>`;
    });
    return html||'<tr><td colspan="8" style="text-align:center;color:var(--tx3)">無明細</td></tr>';
  })()}
  </table>
  <div style="background:var(--sf2);border-radius:var(--r);padding:10px;margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:7px;font-size:13px">
    <span>小計（稅前參考）</span><span class="num" style="text-align:right">${fM(o?.subtotal)}</span>
    <span>運費</span><span class="num" style="text-align:right">${fM(o?.shipping_fee)}</span>
    <span>稅（已含，拆算參考）</span><span class="num" style="text-align:right">${o?.tax?'$'+Math.round(Number(o.tax)).toLocaleString('zh-TW'):'—'}</span>
    <span style="font-weight:700">總金額</span><span class="num" style="text-align:right;font-weight:700;color:var(--ac)">${o?.total?'$'+Math.round(Number(o.total)).toLocaleString('zh-TW'):'—'}</span>
    <span>淨利</span><span class="num" style="text-align:right">${o?.total_profit?'$'+Math.round(Number(o.total_profit)).toLocaleString('zh-TW'):'—'}</span>
  </div>`,
  `<button class="btn" onclick="CM()">關閉</button>
   <button class="btn" onclick="CM();quickInvoiceSO('${no}')">補發票</button>
   <button class="btn" onclick="printOrder('${no}')">🖨 列印出貨單</button>
   ${o?.is_return?'<span class="badge br2" style="padding:8px 12px">已退貨</span>':'<button class="btn btn-r" style="background:var(--am);border-color:var(--am)" onclick="startReturn(this.dataset.no)" data-no="'+no+'">↩ 退貨</button>'}
   <button class="btn btn-r" onclick="dOrder('${no}')">刪除</button>`);
}
// 補發票號碼（快速編輯）：只更新 sales_orders.invoice_no 這一個欄位，完全不碰 sales_order_items，
// 避免月底統一補發票號碼時，每張都要走「修改訂單」整批刪除重建品項的流程，把套組分組/出貨進度洗掉
// （2026-09：跟進貨單同一個道理，見 purchase.js 的 quickInvoicePO）。
async function quickInvoiceSO(no){
  const {data:o}=await sb.from('sales_orders').select('order_no,invoice_no').eq('order_no',no).single();
  OM(`補發票號碼：${no}`,
    fi('qinvso','發票號碼','text',o?.invoice_no||''),
    `<button class="btn" onclick="CM()">取消</button><button class="btn btn-p" onclick="saveQuickInvoiceSO('${no}')">儲存</button>`
  );
}
async function saveQuickInvoiceSO(no){
  const inv=v('qinvso')?.trim()||null;
  const {error}=await sb.from('sales_orders').update({invoice_no:inv}).eq('order_no',no);
  if(error){toast('儲存失敗：'+error.message,'e');return;}
  toast('發票號碼已更新！');CM();orders();
}
window.quickInvoiceSO=quickInvoiceSO;
window.saveQuickInvoiceSO=saveQuickInvoiceSO;
async function printOrder(no){
  const[{data:o},{data:its}]=await Promise.all([
    sb.from('sales_orders').select('*').eq('order_no',no).single(),
    sb.from('sales_order_items').select('*').eq('order_no',no),
  ]);
  // 規格未存在訂單明細裡（品項只存商品名稱），額外查商品表補上規格，
  // 讓客戶看列印出貨單時，同名但不同大小/包裝的商品也能分辨清楚
  const pnos=[...new Set((its||[]).map(i=>i.product_no).filter(Boolean))];
  let specMap={};
  if(pnos.length){
    const{data:prods}=await sb.from('products').select('product_no,spec').in('product_no',pnos);
    (prods||[]).forEach(p=>{specMap[p.product_no]=p.spec;});
  }
  // 出貨單表頭 logo：優先用側欄已載入的 logo，沒有再去 settings 讀
  let logoSrc=document.getElementById('logo-img')?.getAttribute('src')||'';
  if(!logoSrc.startsWith('data:')){
    try{
      const{data:lg}=await sb.from('settings').select('value').eq('key','logo').maybeSingle();
      logoSrc=lg?.value||localStorage.getItem('mls_logo')||'';
    }catch(e){ logoSrc=localStorage.getItem('mls_logo')||''; }
  }
  const win=window.open('','_blank','width=800,height=600');
  win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>出貨單 ${no}</title>
  <style>
  body{font-family:'Noto Sans TC',system-ui,sans-serif;padding:24px;color:#111;font-size:13px;max-width:600px;margin:0 auto}
  .hd{display:flex;align-items:center;gap:16px;padding-bottom:14px;margin-bottom:18px;border-bottom:3px solid #8b6a4a}
  .hd img{width:84px;height:84px;object-fit:contain;border-radius:10px}
  .hd-t{flex:1}
  h1{font-size:22px;font-weight:700;margin:0 0 4px;letter-spacing:6px;color:#5a4330}
  .sub{color:#8b6a4a;font-size:13px;font-weight:600;letter-spacing:2px}
  .hd-no{text-align:right;font-size:11px;color:#8b7d70}
  .hd-no b{display:block;font-size:14px;color:#5a4330;margin-top:2px}
  .row{display:flex;justify-content:space-between;margin-bottom:6px}
  .lbl{color:#9a8470;font-size:11px;font-weight:600;text-transform:uppercase}
  table{width:100%;border-collapse:collapse;margin:16px 0}
  th{border-bottom:2px solid #8b6a4a;color:#5a4330;padding:6px 8px;text-align:left;font-size:11px;font-weight:700;text-transform:uppercase}
  td{border-bottom:1px solid #e8e0d6;padding:6px 8px;font-size:13px}
  .tot{border-top:2px solid #8b6a4a;padding-top:8px;margin-top:4px}
  .footer{margin-top:30px;padding-top:14px;border-top:1px solid #e8e0d6;font-size:12px;color:#8b6a4a;text-align:center;letter-spacing:1px}
  @media print{button{display:none}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style></head><body>
  <button onclick="window.print()" style="position:fixed;top:12px;right:12px;padding:6px 14px;cursor:pointer">🖨 列印</button>
  <div class="hd">
    ${logoSrc?`<img src="${logoSrc}" alt="logo">`:''}
    <div class="hd-t"><h1>出貨單</h1><div class="sub">慢樂仙坊</div></div>
    <div class="hd-no">訂單編號<b>${no}</b><div style="margin-top:6px">出貨日期<b>${fD(o?.actual_ship_date||today())}</b></div></div>
  </div>
  <div class="row"><div><div class="lbl">客戶</div><div>${o?.customer_name||'—'}</div></div><div><div class="lbl">手機</div><div>${o?.phone||'—'}</div></div></div>
  <div class="row"><div class="lbl">送貨地址</div></div><div>${o?.ship_address||'—'}</div>
  <div class="row"><div><div class="lbl">寄送方式</div><div>${o?.shipping_method||'—'}</div></div><div><div class="lbl">付款方式</div><div>${o?.payment_method||'—'}</div></div></div>
  <table>
    <tr><th style="text-align:center;width:28px">#</th><th>商品名稱</th><th>規格</th><th style="text-align:right">單價</th><th style="text-align:right">數量</th><th style="text-align:right">金額</th></tr>
    ${(()=>{
      let html='', prevBG='', idx=0;
      const list=its||[];
      list.forEach((i,arrIdx)=>{
        idx++;
        if(i.bundle_group && i.bundle_group!==prevBG){
          prevBG=i.bundle_group;
          html+=`<tr><td colspan="6" style="background:#dbe6f5;padding:5px 8px;font-weight:700;font-size:12px;color:#2c4a75">📦 ${i.bundle_name||i.promo_code||'套組'}</td></tr>`;
        } else if(!i.bundle_group){ prevBG=''; }
        const rowBg = i.bundle_group ? 'background:#f0f4fa' : '';
        html+=`<tr style="${rowBg}"><td style="text-align:center;color:#888">${idx}</td><td>${i.product_name||'—'}${i.gift_qty&&i.gift_qty>0?` <span style="background:#fef9e7;color:#b8860b;font-size:10px;padding:1px 5px;border-radius:3px;margin-left:4px">含贈品×${i.gift_qty}</span>`:''}</td><td style="font-size:12px;color:#666">${specMap[i.product_no]||'—'}</td><td style="text-align:right">${i.unit_price?'$'+Math.round(Number(i.unit_price)).toLocaleString():''}</td><td style="text-align:right">${(i.qty||0)+(i.gift_qty||0)}${i.gift_qty&&i.gift_qty>0?`<span style="font-size:10px;color:#b8860b;display:block">（贈${i.gift_qty}）</span>`:''}</td><td style="text-align:right">${i.amount?'$'+Math.round(Number(i.amount)).toLocaleString():'贈品'}</td></tr>`;
        // 套組結束、下一項不是同套組（或是最後一項）時，補一條分隔線讓套組跟接下來的單獨商品明顯分開
        const next = list[arrIdx+1];
        if(i.bundle_group && (!next || next.bundle_group!==i.bundle_group)){
          html+=`<tr><td colspan="6" style="border-bottom:2px solid #c3d3ea;padding:0"></td></tr>`;
        }
      });
      return html;
    })()}
    <tr><td colspan="4" style="text-align:right;font-size:11px;color:#888;border:none">共 ${(its||[]).length} 項</td><td style="border:none"></td><td style="border:none"></td></tr>
  </table>
  <div class="tot">
    <div class="row"><span>小計</span><span>${o?.subtotal?'$'+Number(o.subtotal).toLocaleString():''}</span></div>
    ${o?.shipping_fee?`<div class="row"><span>運費</span><span>$${Number(o.shipping_fee).toLocaleString()}</span></div>`:''}
    ${o?.tax?`<div class="row"><span>營業稅</span><span>$${Number(o.tax).toLocaleString()}</span></div>`:''}
    <div class="row" style="font-weight:700;font-size:16px;margin-top:6px"><span>總金額</span><span>${o?.total?'$'+Number(o.total).toLocaleString():''}</span></div>
  </div>
  ${o?.note?`<div style="margin-top:14px;padding:10px;background:#f9f9f9;border-radius:6px"><div class="lbl">備註</div><div>${o.note}</div></div>`:''}
  <div class="footer">感謝您的訂購・如有問題請聯繫我們</div>
  </body></html>`);
  win.document.close();
}
function onOrderTypeChange(type) {
  const payEl = $('f-opay');
  if(!payEl) return;
  if(type==='自用') {
    payEl.value = '自用（無金流）';
    payEl.disabled = true;
  } else {
    payEl.disabled = false;
    if(payEl.value==='自用（無金流）') payEl.value = _payMethods[0]||'';
  }
}
window.onOrderTypeChange = onOrderTypeChange;

async function addOrder(){
  const[{data:pr},{data:cu}]=await Promise.all([
    sb.from('products').select('product_no,name,spec,stock,source,category,price_founder,price_region,price_city,price_dealer,price_vip,price_retail').not('product_no','is',null).eq('is_active',true).order('product_no'),
    sb.from('customers').select('customer_no,name,agent_level,phone,ship_full_address,wallet_mode').order('name'),
  ]);
  _allProds=pr||[]; _allCusts=cu||[];
  _items=[{id:1,pno:'',qty:1,price:0,giftQty:0,amt:0}];
  const td=today(), no=await genNo('SO','sales_orders','order_no');
  const custOpts=_allCusts.map(c=>({value:c.customer_no,label:`${c.name} (${c.agent_level||'—'})`,data:c}));
  OM('新增銷售訂單',`
  <div class="fg" style="margin-bottom:13px">
    ${fi('ono','訂單編號','text',no)} <div class="fl"><label>日期</label><input id="f-odate" type="date" value="${td}" onchange="regenNoOnDateChange('odate','ono','SO','sales_orders','order_no')" style="width:100%;padding:7px 8px;border:1px solid var(--bd);border-radius:var(--r);font-size:13px;outline:none"></div>
    <div class="fl"><label>選擇客戶</label>
      <div style="display:flex;gap:6px">
        <div class="ss-wrap" id="ss-cust" style="flex:1">
          <input class="ss-input" id="ss-inp-cust" placeholder="輸入姓名搜尋…" autocomplete="off" oninput="ssFilterCust(this.value)" onfocus="ssFilterCust(this.value)" onblur="setTimeout(()=>$('ss-drop-cust')?.classList.remove('open'),200)">
          <input type="hidden" id="ss-val-cust">
          <div class="ss-drop" id="ss-drop-cust"></div>
        </div>
        <button type="button" class="btn btn-s" style="flex-shrink:0" onclick="quickAddCustomer()">＋ 新增客戶</button>
      </div>
    </div>
    ${fi('oname','客戶名稱 *')} ${fi('ophone','手機')}
    ${shipMethodSel('oshp','郵寄')}
    ${fi('oaddr','送貨地址')}
    ${payMethodSel('opay','')}
    ${fi('ofee','運費','number','0')}
    ${fi('oinv','發票號碼','text')}
    <div class="fl"><label>位階（決定商品自動售價）</label><select id="f-oalv" onchange="updateItemPricesByLevel(this.value)">${LEVELS.map(l=>`<option>${l}</option>`).join('')}</select></div>
    <div class="fl"><label>訂單類型</label><select id="f-otype" onchange="onOrderTypeChange(this.value)">${orderTypeNames().map(t=>`<option ${t==='一般訂單'?'selected':''}>${t}</option>`).join('')}</select></div>
  </div>
  <div style="margin-bottom:10px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px">
      <span style="font-size:12px;font-weight:600;color:var(--tx3)">訂購品項</span>
      <div style="display:flex;gap:5px">
        <button class="btn btn-s" style="background:var(--bll);color:var(--bl);border-color:var(--bl)" onclick="openBundlePicker('order')">＋ 加入套組</button>
        <button class="btn btn-s" onclick="addItem()">＋ 單品</button>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:26px 3fr 60px 90px 60px 70px 28px;gap:6px;padding:4px 8px;font-size:10px;font-weight:600;color:var(--tx3);text-transform:uppercase;letter-spacing:.5px">
      <span>#</span><span>商品</span><span>銷售數</span><span>單價</span><span style="color:var(--am)">贈品數</span><span>金額</span><span></span>
    </div>
    <div id="itemsArea"></div>
    <div id="oAmt" style="text-align:right;font-weight:600;padding-top:8px;border-top:1px solid var(--bd);margin-top:6px;font-size:13px"></div>
  </div>
  ${fa('onote','備註','')}`,
  `<button class="btn" onclick="CM()">取消</button><button class="btn btn-p" onclick="saveOrder(false)">建立訂單</button>`,true);
  // init customer search
  window.ssFilterCust=q=>{
    const fil=q?_allCusts.filter(c=>c.name.includes(q)||(c.phone||'').includes(q)):_allCusts;
    const drop=$('ss-drop-cust'); if(!drop)return;
    drop.classList.add('open');
    drop.style.maxHeight='280px';
    drop.innerHTML=fil.map(c=>`<div class="ss-opt" onmousedown="pickCust('${c.customer_no}')">${c.name} · ${c.agent_level||'—'} · ${c.phone||'—'}</div>`).join('')||`<div class="ss-opt no">無結果</div>`;
  };
  window.pickCust=cno=>{
    const c=_allCusts.find(x=>x.customer_no===cno);
    if(!c)return;
    $('ss-inp-cust').value=c.name;
    $('ss-val-cust').value=cno;
    $('f-oname').value=c.name;
    $('f-ophone').value=c.phone||'';
    $('f-oaddr').value=c.ship_full_address||'';
    if(c.agent_level) $('f-oalv').value=c.agent_level;
    $('ss-drop-cust')?.classList.remove('open');
    updateItemPricesByLevel(c.agent_level||'零售');
    // 顯示這位客戶的儲值餘額（依她的錢包模式抓對應帳戶），方便建單當下直接看，不用另外跑去儲值記錄查
    const walletType = c.wallet_mode==='separate' ? '產品' : '共用';
    sb.from('store_credits').select('balance').eq('customer_no',cno).eq('wallet_type',walletType).maybeSingle()
      .then(({data})=>{
        const bal = data?.balance||0;
        let hint = document.getElementById('o-credit-hint');
        if(!hint){ hint=document.createElement('div'); hint.id='o-credit-hint';
          $('ss-inp-cust').parentNode.parentNode.appendChild(hint); }
        const label = c.wallet_mode==='separate' ? '產品儲值餘額' : '共用儲值餘額';
        hint.innerHTML=`<div style="font-size:11px;color:${bal>0?'var(--ac)':'var(--tx3)'};margin-top:4px">${label}：${fM(bal)}</div>`;
      });
  };
  renderItems();
}
window.quickAddCustomer = function(){
  OM2('新增客戶（快速）', `
  <div class="fg">
    ${fi('qc-name','姓名 *')}
    ${fi('qc-phone','手機')}
    <div class="fl"><label>位階</label><select id="f-qc-lv">${LEVELS.map(l=>`<option>${l}</option>`).join('')}</select></div>
    ${shipMethodSel('qc-shp','郵寄')}
    <div class="fl fw">${fi('qc-addr','送貨地址')}</div>
  </div>`,
  `<button class="btn" onclick="CM2()">取消</button>
   <button class="btn btn-p" onclick="saveQuickCustomer()">新增並帶入訂單</button>`);
};
window.saveQuickCustomer = async function(){
  const nm=v('qc-name');
  if(!nm){ toast('請填寫姓名','e'); return; }
  const{data:last}=await sb.from('customers').select('customer_no').like('customer_no','C-0____').order('customer_no',{ascending:false}).limit(5);
  let nextNo='C-00001';
  if(last&&last.length){
    const nums=last.map(r=>{const m=r.customer_no?.match(/^C-0(\d{4})$/);return m?parseInt('0'+m[1]):0;}).filter(n=>n>0&&n<10000);
    if(nums.length){const mx=Math.max(...nums);nextNo='C-'+String(mx+1).padStart(5,'0');}
  }
  const addr=v('qc-addr');
  const obj={customer_no:nextNo,name:nm,agent_level:v('qc-lv'),phone:v('qc-phone'),shipping_method:v('qc-shp')||null,ship_address:addr,ship_full_address:addr};
  const{error}=await sb.from('customers').insert(obj);
  if(error){ toast('新增客戶失敗：'+error.message,'e'); return; }
  toast('✅ 客戶已新增');
  _allCusts.push({customer_no:nextNo,name:nm,agent_level:obj.agent_level,phone:obj.phone,ship_full_address:addr});
  CM2();
  pickCust(nextNo);
};
function updateItemPricesByLevel(lv){
  const col=LEVEL_COLS[lv]||'price_retail';
  _items.forEach(item=>{
    if(item.pno){const p=_allProds.find(x=>x.product_no===item.pno);if(p&&p[col])item.price=p[col];item.amt=item.qty*item.price;}
  });
  renderItems();
}
function getItemProdOpts(selPno){
  return `<option value="">搜尋商品…</option>`+_allProds.map(p=>`<option value="${p.product_no}" ${p.product_no===selPno?'selected':''}>${p.name}${p.spec?` (${p.spec})`:''} [庫${p.stock}]</option>`).join('');
}
function renderItems(){
  const area=$('itemsArea');if(!area)return;
  // 套組分組 header + item rows
  let _html='', _prevBG='', _idx=0;
  _items.forEach(item=>{
    _idx++;
    if(item.bundle_group && item.bundle_group!==_prevBG){
      _prevBG=item.bundle_group;
      const bname=item.bundle_name||item.promo_code||'套組';
      const bItems=_items.filter(x=>x.bundle_group===item.bundle_group);
      const bTotal=bItems.reduce((s,x)=>s+(x.amt||0),0);
      _html+='<div style="grid-column:1/-1;background:var(--bll);border-radius:var(--r);padding:5px 10px;font-size:12px;font-weight:600;color:var(--bl);display:flex;justify-content:space-between;margin-bottom:3px">'
        +'<span>📦 '+bname+'</span><span style="font-weight:400;font-size:11px">合計 '+fM(bTotal)+'</span></div>';
    } else if(!item.bundle_group){ _prevBG=''; }
    const borderStyle=item.bundle_group?'border-left:3px solid var(--bl);padding-left:10px':'';
    const giftLabel=item.is_gift?'<div style="grid-column:1/-1;font-size:10px;color:var(--am);font-weight:600;margin-bottom:2px">🎁 贈品（不計費）</div>':'';
    _html+='<div class="ir ir-order" style="'+borderStyle+'">'+giftLabel;
    _html+='<span style="font-size:12px;color:var(--tx3);text-align:center">'+_idx+'</span>';
    // 以下繼續加各欄內容（用同樣的 template，但改成字串拼接）
    // 搜尋框
    const pname=item._pname||(item.pno?(_allProds.find(p=>p.product_no===item.pno)?.name||item.pno):'');
    _html+='<div style="position:relative"><input type="text" id="isrch-'+item.id+'" value="'+pname.replace(/"/g,'&quot;')+'" placeholder="輸入關鍵字搜尋商品…" style="font-size:12px;padding:5px 24px 5px 7px;border:1px solid var(--bd);border-radius:var(--r);background:var(--sf);width:100%;outline:none" oninput="filterItemDrop('+item.id+',this.value)" onfocus="filterItemDrop('+item.id+',this.value)" onblur="if(!window._ime)setTimeout(()=>closeItemDrop('+item.id+'),400)" oncompositionstart="window._ime=true" oncompositionend="window._ime=false" autocomplete="off">'
      +'<button type="button" title="瀏覽商品（依品牌選，不用打字）" onmousedown="event.preventDefault();openProductBrowser(_allProds,function(p){pickItem('+item.id+',p.product_no,p.name);})" style="position:absolute;right:1px;top:1px;bottom:1px;background:none;border:none;cursor:pointer;color:var(--tx3);font-size:13px;padding:0 5px">📋</button>'
      +'<div id="idrop-'+item.id+'" style="position:absolute;top:100%;left:0;right:0;background:var(--sf);border:1px solid var(--bd);border-radius:var(--r);max-height:160px;overflow-y:auto;z-index:500;display:none;box-shadow:0 4px 12px rgba(0,0,0,.1)"></div></div>';
    _html+='<input type="number" value="'+item.qty+'" min="0" onchange="setIQ('+item.id+',this.value)" style="font-size:12px;padding:5px 7px;border:1px solid var(--bd);border-radius:var(--r);width:100%;outline:none" title="銷售數量">';
    _html+='<input type="number" value="'+(item.price||'')+'" placeholder="單價" onchange="setIV('+item.id+',this.value)" style="font-size:12px;padding:5px 7px;border:1px solid var(--bd);border-radius:var(--r);width:100%;outline:none">';
    _html+='<input type="number" value="'+(item.giftQty||0)+'" min="0" onchange="setIG('+item.id+',this.value)" style="font-size:12px;padding:5px 7px;border:1px solid var(--bd);border-radius:var(--r);width:100%;outline:none;background:var(--aml);color:var(--am)" title="贈品數量（免費）">';
    _html+='<span id="iamt-'+item.id+'" style="font-size:13px;font-weight:500">'+fM(item.amt)+'</span>';
    _html+='<button onclick="rmItem('+item.id+')" style="background:none;border:none;cursor:pointer;color:var(--rd);font-size:18px;line-height:1">×</button>';
    _html+='</div>';
  });
  area.innerHTML=_html;
  updAmt();
}
function updAmt(){
  const el=$('oAmt');if(!el)return;
  const sub=_items.reduce((s,i)=>s+i.amt,0);
  const fee=parseFloat($('f-ofee')?.value)||0;
  const totalQty=_items.reduce((s,i)=>s+(i.qty||0)+(i.giftQty||0),0);
  el.innerHTML=`共 ${_items.length} 項品項，數量合計 ${totalQty} 件　｜　商品小計 ${fM(sub)} + 運費 ${fM(fee)} = <span style="color:var(--ac)">${fM(sub+fee)}</span>（已含稅）`;
}
async function saveOrder(editNo){
  const no=editNo||v('ono'), nm=v('oname'), dt=v('odate');
  if(!no||!nm){toast('請填寫訂單號和客戶名稱','e');return;}
  const its=_items.filter(i=>i.pno&&((i.qty||0)+(i.giftQty||0))>0);
  if(!its.length){toast('請至少選一項商品','e');return;}
  const sub=its.reduce((s,i)=>s+i.amt,0),fee=n('ofee')||0,tax=0,total=sub+fee;
  const otype = v('otype')||'一般訂單';
  // 修改模式下，日期欄位如果沒被使用者實際改動過，就不要送出去覆蓋資料庫（避免任何前置渲染上的小差異
  // 把原本正確的日期洗掉）；只有真的跟原始值不一樣時才更新，比照 payment_done/payment_date 的做法。
  const origDate = editNo ? fD(window._editOrderOrig?.order_date) : null;
  // year_month 這裡一定要設：這是銷售單「表頭」自己的欄位（跟品項列各自的 year_month 是分開的兩份資料），
  // 2026-09 發現這欄位從系統上線以來就從沒在這裡寫入過，只有品項列有寫，導致總覽儀表板「月度收支」的
  // 收入欄位一路是空的（那個小工具直接讀這個欄位分月，沒有像正式財務報表那樣改抓收款日期）。
  // 不管 order_date 這次是否有改動，year_month 都照 dt 重新算一次寫進去，順便修好舊資料缺這個欄位的問題。
  const payload={order_date:(editNo && dt===origDate)?undefined:dt,year_month:ym(dt),customer_name:nm,phone:v('ophone'),ship_address:v('oaddr'),payment_method:v('opay'),shipping_method:v('oshp'),shipping_fee:fee,note:v('onote'),agent_level:v('oalv'),order_type:otype,invoice_no:v('oinv')||null,subtotal:sub,tax,total,payment_done:editNo?undefined:(otype==='自用'?true:false),payment_date:editNo?undefined:(otype==='自用'?dt:null),products_summary:its.map(i=>(_allProds.find(p=>p.product_no===i.pno)?.name||i.pno)).join('、')};
  const custNoEl=document.getElementById('ss-val-cust');
  if(custNoEl) payload.customer_no=custNoEl.value||null; // 只有新增畫面才有搜尋框，避免修改時誤把已存的客戶編號覆蓋掉
  if(editNo){
    await sb.from('sales_order_items').delete().eq('order_no',editNo);
    const{error}=await sb.from('sales_orders').update(payload).eq('order_no',editNo);
    if(error){toast('修改失敗：'+error.message,'e');return;}
    await syncOrderCreditDeduction(editNo);
    window._editOrderOrig=null;
  } else {
    payload.order_no=no;
    payload.payment_done = otype==='自用' ? true : false;
    payload.stock_deducted_at_creation=false;
    if(otype==='自用') { payload.ship_status='全部出貨'; payload.actual_ship_date=dt; }
    const{error}=await sb.from('sales_orders').insert(payload);
    if(error){toast('建立失敗：'+error.message,'e');return;}
  }
  const rows=its.map(i=>{
    const p=_allProds.find(x=>x.product_no===i.pno);
    const actualOut=(i.qty||0)+(i.giftQty||0);
    return {
      order_no:no, product_no:i.pno, product_name:i._pname||p?.name||i.pno,
      unit_price:i.is_gift?0:i.price,
      qty:i.qty||0,
      gift_qty:i.giftQty||0,
      actual_qty:actualOut,
      // 新建自用訂單：視同當下已全部出貨。修改既有訂單：延用原本記錄的已出貨數量，
      // 不能整批刪除重建品項時漏帶，不然出貨進度會被無聲清成0（用 min 夾住，避免使用者把訂購數量
      // 改少到比已出貨數量還低時，出現「已出貨」比「訂購合計」還多的不合理畫面）。
      shipped_qty: !editNo ? (otype==='自用'?actualOut:undefined) : Math.min(i.shipped_qty||0,actualOut),
      amount:i.amt||0,
      year_month:ym(dt),
      promo_code:i.promo_code||null,
      bundle_group:i.bundle_group||null,
      bundle_name:i.bundle_name||null,
      is_bundle_item:!!(i.promo_code),
      is_gift:i.is_gift||false
    };
  });
  const{error:itemsErr}=await sb.from('sales_order_items').insert(rows);
  if(itemsErr){
    toast('⚠️ 訂單已建立，但品項儲存失敗：'+itemsErr.message+'（請立即修改此訂單重新加入品項！）','e');
    CM();orders();return;
  }
  // 自用訂單：東西已經被拿走了，直接當下扣庫存，不用等出貨記錄
  if(!editNo && otype==='自用') {
    for(const i of its) {
      const actualOut=(i.qty||0)+(i.giftQty||0);
      if(actualOut<=0) continue;
      const{data:p}=await sb.from('products').select('stock').eq('product_no',i.pno).single();
      if(p) await sb.from('products').update({stock:Math.max(0,(p.stock||0)-actualOut)}).eq('product_no',i.pno);
    }
    toast('✅ 自用訂單建立成功，庫存已直接扣除');CM();orders();return;
  }
  toast(editNo?'訂單已修改！':'訂單建立成功！請至「出貨記錄」登記實際出貨數量，庫存會在出貨時才扣除');CM();orders();
}
async function editOrder(no){
  const[{data:o},{data:its},{data:pr},{data:cu}]=await Promise.all([
    sb.from('sales_orders').select('*').eq('order_no',no).single(),
    sb.from('sales_order_items').select('*').eq('order_no',no),
    sb.from('products').select('product_no,name,spec,stock,source,category,price_founder,price_region,price_city,price_dealer,price_vip,price_retail').not('product_no','is',null).eq('is_active',true).order('product_no'),
    sb.from('customers').select('customer_no,name,agent_level,phone,ship_full_address,wallet_mode').order('name'),
  ]);
  _allProds=pr||[]; _allCusts=cu||[];
  window._editOrderOrig=o||null; // 記住修改前的原始訂單資料，saveOrder() 用來判斷日期欄位有沒有被真的改動過
  // 套組資訊（promo_code/bundle_group/bundle_name）跟贈品標記（is_gift）、已出貨進度（shipped_qty）
  // 一定要一起帶進來，不然修改訂單存檔時會用這份 _items 整批刪除重建品項，
  // 少帶到的欄位全部變成 null/預設值——這是 2026-09 使用者實測發現的 bug：
  // 訂單一經修改，明細/出貨單就會失去套組的分組顯示（📦 標題不見了），
  // 且已經記錄過的出貨進度也會被悄悄清成 0。
  _items=(its||[]).map((i,idx)=>({id:idx+1,pno:i.product_no,_pname:i.product_name||'',qty:i.qty||0,price:i.unit_price||0,giftQty:i.gift_qty||0,amt:i.amount||0,promo_code:i.promo_code||null,bundle_group:i.bundle_group||null,bundle_name:i.bundle_name||null,is_gift:i.is_gift||false,shipped_qty:i.shipped_qty||0}));
  const custOpts=_allCusts.map(c=>({value:c.customer_no,label:`${c.name} (${c.agent_level||'—'})`,data:c}));
  OM(`修改訂單：${no}`,`
  <div class="fg" style="margin-bottom:13px">
    ${fi('ono','訂單編號','text',no)} ${fi('odate','日期','date',fD(o?.order_date))}
    ${fi('oname','客戶名稱 *','text',o?.customer_name)} ${fi('ophone','手機','text',o?.phone)}
    ${shipMethodSel('oshp',o?.shipping_method||'')}
    ${fi('oaddr','送貨地址','text',o?.ship_address)}
    ${payMethodSel('opay',o?.payment_method||'')}
    ${fi('ofee','運費','number',o?.shipping_fee||0)}
    ${fi('oinv','發票號碼','text',o?.invoice_no||'')}
    <div class="fl"><label>位階</label><select id="f-oalv" onchange="updateItemPricesByLevel(this.value)">${LEVELS.map(l=>`<option ${l===o?.agent_level?'selected':''}>${l}</option>`).join('')}</select></div>
    <div class="fl"><label>訂單類型</label><select id="f-otype" onchange="onOrderTypeChange(this.value)">${orderTypeNames().map(t=>`<option ${t===(o?.order_type||'一般訂單')?'selected':''}>${t}</option>`).join('')}</select></div>
  </div>
  <div style="margin-bottom:10px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px">
      <span style="font-size:12px;font-weight:600;color:var(--tx3)">訂購品項</span>
      <div style="display:flex;gap:5px">
        <button class="btn btn-s" style="background:var(--bll);color:var(--bl);border-color:var(--bl)" onclick="openBundlePicker('order')">＋ 加入套組</button>
        <button class="btn btn-s" onclick="addItem()">＋ 單品</button>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:26px 3fr 60px 90px 60px 70px 28px;gap:6px;padding:4px 8px;font-size:10px;font-weight:600;color:var(--tx3);text-transform:uppercase;letter-spacing:.5px">
      <span>#</span><span>商品</span><span>銷售數</span><span>單價</span><span style="color:var(--am)">贈品數</span><span>金額</span><span></span>
    </div>
    <div id="itemsArea"></div>
    <div id="oAmt" style="text-align:right;font-weight:600;padding-top:8px;border-top:1px solid var(--bd);margin-top:6px;font-size:13px"></div>
  </div>
  ${fa('onote','備註',o?.note||'')}`,
  `<button class="btn" onclick="CM()">取消</button><button class="btn btn-p" onclick="saveOrder('${no}')">儲存修改</button>`,true);
  renderItems();
}
// 舊訂單如果沒存customer_no，用姓名去客戶清單比對一次
async function resolveCustNoByName(name) {
  if(!name) return null;
  const { data } = await sb.from('customers').select('customer_no').eq('name',name).maybeSingle();
  return data?.customer_no || null;
}

// 統一處理：確保「已收款 + 儲值扣款」跟「儲值記錄」永遠一致。
// 不管是標記收款、取消收款、還是單純編輯改了付款方式，存檔後都呼叫這個來對齊。
async function syncOrderCreditDeduction(no) {
  const { data:o } = await sb.from('sales_orders').select('payment_method,payment_done,customer_no,customer_name,total,payment_date,order_date').eq('order_no',no).single();
  if(!o) return;
  const custNoEarly = o.customer_no || await resolveCustNoByName(o.customer_name);
  let walletMode = 'shared';
  if(custNoEarly) {
    const { data:custRow } = await sb.from('customers').select('wallet_mode').eq('customer_no',custNoEarly).maybeSingle();
    walletMode = custRow?.wallet_mode || 'shared';
  }
  const WALLET = walletMode==='separate' ? '產品' : '共用'; // 共用模式的客戶，銷售訂單扣她唯一的「共用」帳戶
  const { data:existing } = await sb.from('store_credit_records').select('id,wallet_type').eq('order_no',no).maybeSingle();
  const shouldDeduct = o.payment_done && (o.payment_method||'').includes('儲值');

  if(shouldDeduct && !existing) {
    // 應該扣但還沒扣：補扣
    const custNo = custNoEarly;
    if(!custNo) { toast('⚠️ 這位客戶在客戶清單裡找不到對應資料，儲值金無法自動扣款，請手動處理','e'); return; }
    const { data:cr } = await sb.from('store_credits').select('balance').eq('customer_no',custNo).eq('wallet_type',WALLET).maybeSingle();
    const newBal = (cr?.balance||0)-(o.total||0);
    if(cr) await sb.from('store_credits').update({balance:newBal,updated_at:new Date().toISOString()}).eq('customer_no',custNo).eq('wallet_type',WALLET);
    else await sb.from('store_credits').insert({customer_no:custNo,customer_name:o.customer_name,wallet_type:WALLET,balance:newBal});
    await sb.from('store_credit_records').insert({
      customer_no:custNo, wallet_type:WALLET, record_date:o.payment_date||o.order_date||today(), type:'deduct',
      amount:-(o.total||0), balance_after:newBal, note:`銷售單 ${no}`, order_no:no
    });
    if(custNo) await window.recomputeCreditChain?.(custNo, WALLET);
  } else if(!shouldDeduct && existing) {
    // 不該扣了（取消收款，或改成別的付款方式）但之前扣過：用「這筆記錄實際標的帳戶」還原，不用重新判斷客戶模式（避免客戶模式事後被改，導致還原到錯的帳戶）
    const custNo = custNoEarly;
    const refundWallet = existing.wallet_type || WALLET;
    if(custNo) {
      const { data:cr } = await sb.from('store_credits').select('balance').eq('customer_no',custNo).eq('wallet_type',refundWallet).maybeSingle();
      if(cr) await sb.from('store_credits').update({balance:(cr.balance||0)+(o.total||0),updated_at:new Date().toISOString()}).eq('customer_no',custNo).eq('wallet_type',refundWallet);
      await sb.from('store_credit_records').delete().eq('order_no',no);
      await window.recomputeCreditChain?.(custNo, refundWallet);
    }
  }
  // 兩種都不成立（該扣的已經扣了、不該扣的也沒扣）就什麼都不用做
}
window.syncOrderCreditDeduction = syncOrderCreditDeduction;

async function togglePay(no,done){
  if(done){
    // 取消收款：如果這張單已經因為「同階代理下家分潤」自動建立過分潤記錄（分潤觸發點是確認收款），
    // 取消收款代表這筆訂單其實還沒真的成立，分潤記錄不該繼續掛著沒人管——先提醒使用者，讓她選擇要不要一併刪除
    const{data:ord}=await sb.from('sales_orders').select('passthrough_bonus_created').eq('order_no',no).single();
    if(ord?.passthrough_bonus_created){
      const{data:bn}=await sb.from('bonus_records').select('id,record_no,amount,recipient').eq('passthrough_order_no',no).maybeSingle();
      if(bn){
        const delBn=confirm(`這張訂單已經建立過下家分潤記錄（${bn.record_no}，分潤給 ${bn.recipient}，$${Math.round(bn.amount)}）。\n\n取消收款後這筆訂單還沒真的成立，這筆分潤記錄要不要一併刪除？\n\n按「確定」會連同分潤記錄一起刪除；按「取消」則只取消收款，分潤記錄先保留，之後要處理再自己去獎金/分潤頁面刪。`);
        if(delBn){
          await sb.from('bonus_records').delete().eq('id',bn.id);
          await sb.from('sales_orders').update({passthrough_bonus_created:false}).eq('order_no',no);
        }
      }
    }
    await sb.from('sales_orders').update({payment_done:false,payment_date:null}).eq('order_no',no);
    await syncOrderCreditDeduction(no);
    orders(); return;
  }
  // 標記收款：先問收款日期（預設訂單日期）
  const { data:o } = await sb.from('sales_orders').select('order_date').eq('order_no',no).single();
  const defaultDate = o?.order_date || today();
  OM('確認收款日期',`
    <div style="margin-bottom:8px;color:var(--tx3);font-size:13px">訂單：${no}</div>
    <div class="fl">
      <label>實際收款日期</label>
      <input type="date" id="pay-date" value="${defaultDate}"
        style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r);font-size:14px;outline:none">
    </div>
    <div style="font-size:12px;color:var(--tx3);margin-top:8px">補錄舊訂單請修改為實際收款日期</div>`,
    `<button class="btn" onclick="CM()">取消</button>
     <button class="btn btn-p" onclick="confirmPay('${no}')">確認收款</button>`);
}

async function confirmPay(no){
  const payDate = document.getElementById('pay-date')?.value || today();
  await sb.from('sales_orders').update({payment_done:true,payment_date:payDate}).eq('order_no',no);
  await syncOrderCreditDeduction(no);
  toast('已標記收款');
  CM(); orders();
}
async function dOrder(no){
  const{data:o}=await sb.from('sales_orders').select('*').eq('order_no',no).single();
  const{data:its}=await sb.from('sales_order_items').select('*').eq('order_no',no);
  // 這張單如果已經扣過庫存（建單時扣，或已經記錄過出貨），直接刪除不會把扣掉的庫存加回來——
  // 正確流程是先「退貨」（會自動回補庫存），刪除單本身從來就不會動庫存。這裡刪除前先判斷、換成更明確的警告文字，
  // 避免使用者以為刪單跟退貨效果一樣，事後庫存對不起來才發現。
  const stockTouched = o?.stock_deducted_at_creation===true || (its||[]).some(i=>(i.shipped_qty||0)>0);
  const msg = stockTouched
    ? `⚠️ 這張訂單已經扣過庫存了（${o?.stock_deducted_at_creation?'建單時扣的':'已出貨的部分扣的'}）。\n\n直接刪除訂單「不會」把扣掉的庫存加回來，庫存之後會對不起來。\n\n正確做法：先按「退貨」把商品退回（會自動回補庫存），確認庫存沒問題後，要不要再刪除這張單都可以。\n\n如果您很確定要跳過退貨、直接刪除（之後要自己手動調整庫存），請按確定。`
    : `確定刪除訂單 ${no}？\n\n這張單目前還沒扣過庫存，刪除不會影響庫存。\n操作記錄將被保留。`;
  if(!confirm(msg))return;
  await sb.from('sales_order_items').delete().eq('order_no',no);
  await sb.from('sales_orders').delete().eq('order_no',no);
  await logAction('delete','sales_orders',no,'刪除銷售訂單 '+no,{order:o,items:its});
  toast('訂單已刪除，操作已記錄');CM();orders();
}
async function recordShipment(no){
  const[{data:o},{data:its}]=await Promise.all([
    sb.from('sales_orders').select('ship_status,stock_deducted_at_creation').eq('order_no',no).single(),
    sb.from('sales_order_items').select('*').eq('order_no',no),
  ]);
  const td=today();
  if(!its || !its.length){
    OM('記錄出貨：'+no,
      '<div class="al al-w" style="font-size:12px;color:var(--rd)">⚠️ 這張訂單目前沒有任何品項資料，無法記錄出貨。請按「修改」重新加入商品品項後再來出貨。</div>',
      '<button class="btn" onclick="CM()">關閉</button>');
    return;
  }
  // 品項表只存商品名稱沒存規格，同名但不同大小/色號的商品在這裡會分不出來、容易點錯，
  // 所以額外查商品表把規格補在名稱下面（2026-10 使用者反映）。
  const _pn=[...new Set((its||[]).map(i=>i.product_no).filter(Boolean))];
  const _specMap={};
  if(_pn.length){ const{data:_pr}=await sb.from('products').select('product_no,spec').in('product_no',_pn); (_pr||[]).forEach(x=>{_specMap[x.product_no]=x.spec;}); }
  const rows=(its||[]).map(i=>{
    const total=(i.qty||0)+(i.gift_qty||0), shipped=i.shipped_qty||0, pending=total-shipped;
    const _spec=i.spec||_specMap[i.product_no]||'';
    return '<tr>'
      +'<td style="font-size:12px">'+( i.product_name||'—')+((i.gift_qty>0&&!i.qty)?'<span class="badge ba" style="margin-left:4px;font-size:10px">贈品</span>':'')+(_spec?'<div style="font-size:11px;color:var(--tx3)">'+_spec+'</div>':'')+'</td>'
      +'<td class="num">'+fN(i.qty)+'</td>'
      +'<td class="num" style="color:var(--am)">'+(i.gift_qty?fN(i.gift_qty):'—')+'</td>'
      +'<td class="num" style="font-weight:700">'+fN(total)+'</td>'
      +'<td class="num ok">'+fN(shipped)+'</td>'
      +'<td><input type="number" id="f-ship-'+i.id+'" value="'+pending+'" min="0" max="'+pending+'"'
      +(pending<=0?' disabled':'')+' style="width:65px;padding:4px 6px;border:1px solid var(--bd);border-radius:var(--r);font-size:13px;outline:none'+(pending<=0?';opacity:.4':'')+'">'+'</td>'
      +'<td class="num '+(pending>0?'cr':'')+'" >'+fN(pending)+'</td>'
      +'</tr>';
  }).join('');
  OM('記錄出貨：'+no,
    '<div class="al al-w" style="font-size:12px">填入本次實際出貨的數量（含贈品），可分批記錄。'+(o?.stock_deducted_at_creation?'（這張單建立時已扣過庫存，這裡只更新出貨進度，不會再扣庫存）':'（庫存會依這次實際出貨量扣除）')+'</div>'
    +'<div class="fl" style="margin-bottom:12px"><label>出貨日期</label><input id="f-sdt" type="date" value="'+td+'" style="width:180px;padding:7px 8px;border:1px solid var(--bd);border-radius:var(--r);font-size:13px;outline:none"></div>'
    +'<table class="itb"><tr><th>商品</th><th>訂購</th><th>贈品</th><th>已出</th><th>本次出貨</th><th>未出</th></tr>'
    +rows+'</table>',
    '<button class="btn" onclick="CM()">取消</button>'
    +'<button class="btn btn-p" onclick="doShipment()">確認出貨</button>');
  window._shipNo=no; window._shipIts=its; window._shipDeductAtCreation=o?.stock_deducted_at_creation!==false;
}
async function doShipment(no,its){
  no=no||window._shipNo; its=its||window._shipIts;
  const deductAtCreation=window._shipDeductAtCreation!==false;
  const sdt=v('sdt')||today();
  let allShipped=true, anyShipped=false, stockShort=false;
  for(const i of its){
    const shipQty=parseFloat($('f-ship-'+i.id)?.value)||0;
    if(shipQty<=0) continue;
    anyShipped=true;
    const newShipped=Math.min((i.qty||0)+(i.gift_qty||0),(i.shipped_qty||0)+shipQty);
    await sb.from('sales_order_items').update({shipped_qty:newShipped}).eq('id',i.id);
    // 舊訂單建單時已經扣過庫存，這裡不再重複扣；新訂單改成出貨當下才扣
    if(!deductAtCreation && i.product_no){
      const{data:p}=await sb.from('products').select('stock').eq('product_no',i.product_no).single();
      if(p){
        if((p.stock||0)<shipQty) stockShort=true;
        await sb.from('products').update({stock:Math.max(0,(p.stock||0)-shipQty)}).eq('product_no',i.product_no);
      }
    }
    // 再查一次確認是否全部出完
    if(newShipped<(i.qty||0)+(i.gift_qty||0)) allShipped=false;
  }
  // 重新確認所有 items
  const{data:updatedIts}=await sb.from('sales_order_items').select('qty,gift_qty,shipped_qty').eq('order_no',no);
  const allDone=(updatedIts||[]).every(i=>(i.shipped_qty||0)>=(i.qty||0)+(i.gift_qty||0));
  const partDone=(updatedIts||[]).some(i=>(i.shipped_qty||0)>0);
  const status=allDone?'全部出貨':partDone?'部分出貨':'待出貨';
  // 出貨日期一律記錄「這次實際操作出貨記錄當下填的日期」，不管這次是全部出貨還是部分出貨——
  // 原本只有 allDone 才寫日期、部分出貨會把日期洗回 null，導致「出貨單」列印時抓不到真正的出貨日，
  // 誤顯示成訂單建立日期（2026-09 使用者發現回報）。
  await sb.from('sales_orders').update({ship_status:status,actual_ship_date:sdt}).eq('order_no',no);
  toast(stockShort?'⚠️ 出貨記錄已更新，但部分商品庫存不足（已扣至0）':'出貨記錄已更新！');CM();orders();
}
async function applyPromo(code, mode, sets) {
  sets = Math.max(1, parseInt(sets) || 1);
  const [{ data: p }, { data: its }] = await Promise.all([
    sb.from('promotions').select('*').eq('promo_code', code).single(),
    sb.from('promotion_items').select('*').eq('promo_code', code).order('is_gift'),
  ]);
  if (!its || !its.length) { toast('此套組尚無商品設定', 'w'); return; }

  const today_s = today();
  if (p.end_date && p.end_date < today_s) { toast('此套組已過有效期！', 'e'); return; }

  const bundleGroup = 'BG-' + Date.now();

  if (mode === 'order') {
    // 取得客戶位階決定售價
    const lv = $('f-oalv')?.value || '零售';
    const col = LEVEL_COLS[lv] || 'price_retail';

    for (const i of its) {
      const { data: prod } = await sb.from('products').select('product_no,name,spec,stock,' + col).eq('product_no', i.product_no).single();
      const unitPrice = i.is_gift ? 0 : (i.price_override || prod?.[col] || 0);
      const itemQty = (i.qty || 1) * sets;       // 數量 × 組數
      const newItem = {
        id: Date.now() + Math.random(),
        pno: i.product_no,
        qty: i.is_gift ? 0 : itemQty,
        price: unitPrice,
        giftQty: i.is_gift ? itemQty : 0,
        amt: i.is_gift ? 0 : (itemQty * unitPrice),
        is_gift: i.is_gift,
        promo_code: code,
        bundle_name: p.name + (sets > 1 ? ' ×' + sets : ''),
        bundle_group: bundleGroup,
        _pname: i.product_name || prod?.name || i.product_no,
      };
      _items.push(newItem);
    }
    // 套組折扣
    if (p.discount_amount) {
      _items.push({ id: Date.now(), pno: 'DISCOUNT', qty: 1, price: -p.discount_amount, giftQty: 0, amt: -p.discount_amount, _pname: `套組折扣 (${p.name})`, promo_code: code, bundle_group: bundleGroup });
    }
    CM2();
    renderItems();
    toast('套組已展開，請確認品項！');
  } else if (mode === 'po') {
    for (const i of its) {
      const pQty = (i.qty || 1) * sets;
      // 從已載入的商品清單取進貨成本，若套組有設定 price_override 則優先使用
      const prodInfo = _poProds.find(x => x.product_no === i.product_no);
      const price = i.is_gift ? 0 : (i.price_override || prodInfo?.cost || 0);
      _poItems.push({ id: Date.now() + Math.random(), pno: i.product_no, qty: i.is_gift ? 0 : pQty, price, giftQty: i.is_gift ? pQty : 0, amt: i.is_gift ? 0 : pQty * price, _pname: i.product_name || prodInfo?.name || i.product_no, promo_code: code, bundle_name: p.name + (sets > 1 ? ' ×' + sets : ''), bundle_group: bundleGroup });
    }
    CM2();
    renderPOItems();
    toast('套組已展開至進貨品項！');
  } else if (mode === 'loan') {
    for (const i of its) {
      const lQty = (i.qty || 1) * sets;
      _loanItems.push({ id: Date.now() + Math.random(), pno: i.product_no, qty: lQty, _pname: i.product_name || i.product_no, promo_code: code, bundle_group: bundleGroup, is_gift: i.is_gift });
    }
    CM2();
    renderLoanItems();
    toast('套組已展開至借貨品項！');
  }
}
window.applyPromo = applyPromo;

// ══════════════════════════════════════
//  退貨機制
// ══════════════════════════════════════
async function startReturn(btnOrNo) {
  const no = typeof btnOrNo === 'string' ? btnOrNo : btnOrNo?.dataset?.no;
  if (!no) { toast('無法取得訂單號', 'e'); return; }
  const [{ data: o }, { data: its }] = await Promise.all([
    sb.from('sales_orders').select('*').eq('order_no', no).single(),
    sb.from('sales_order_items').select('*').eq('order_no', no),
  ]);
  if (!o) { toast('找不到訂單', 'e'); return; }

  const items = (its || []).filter(i => (i.qty || 0) + (i.gift_qty || 0) > 0);

  const rows = items.map(i => {
    const total = (i.qty || 0) + (i.gift_qty || 0);
    return `<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--bd)">
      <input type="checkbox" class="ret-cb" data-no="${i.product_no}" data-name="${(i.product_name||'').replace(/"/g,'&quot;')}"
        data-max="${total}" checked style="width:15px;height:15px;flex-shrink:0">
      <div style="flex:1">
        <div style="font-weight:500">${i.product_name || '—'}</div>
        <div style="font-size:12px;color:var(--tx3)">售出 ${i.qty||0} 件${i.gift_qty?` + 贈品 ${i.gift_qty} 件`:''} · ${fM(i.unit_price)}/件</div>
      </div>
      <div style="display:flex;align-items:center;gap:6px">
        <span style="font-size:12px;color:var(--tx3)">退貨數：</span>
        <input type="number" class="ret-qty" data-no="${i.product_no}" value="${total}" min="1" max="${total}"
          style="width:60px;padding:4px 6px;border:1px solid var(--bd);border-radius:var(--r);font-size:13px;text-align:center;outline:none">
      </div>
    </div>`;
  }).join('');

  OM(`退貨：${no}`, `
  <div class="al al-w" style="font-size:12px;margin-bottom:12px">
    勾選要退貨的品項，確認退貨數量。退貨後庫存會自動回補。
  </div>
  <div style="margin-bottom:14px">${rows}</div>
  <div class="fl fw">
    <label style="font-size:13px;font-weight:600;margin-bottom:6px;display:block">退貨原因</label>
    <textarea id="ret-reason" rows="2" placeholder="例如：商品有瑕疵、客戶不滿意…"
      style="width:100%;padding:8px;border:1px solid var(--bd);border-radius:var(--r);font-size:13px;outline:none;resize:vertical"></textarea>
  </div>
  <div style="margin-top:10px;display:flex;align-items:center;gap:8px">
    <input type="checkbox" id="ret-restore" checked style="width:15px;height:15px">
    <label for="ret-restore" style="font-size:13px;cursor:pointer">退貨後自動回補庫存</label>
  </div>`,
  `<button class="btn" onclick="CM()">取消</button>
   <button class="btn btn-r" style="background:var(--am);border-color:var(--am)" onclick="confirmReturn('${no}')">確認退貨</button>`
  );
}

async function confirmReturn(no) {
  const reason = document.getElementById('ret-reason')?.value?.trim() || '';
  const restoreStock = document.getElementById('ret-restore')?.checked ?? true;

  // 收集勾選的退貨品項
  const retItems = [];
  document.querySelectorAll('.ret-cb:checked').forEach(cb => {
    const pno = cb.dataset.no;
    const name = cb.dataset.name;
    const qty = parseInt(document.querySelector(`.ret-qty[data-no="${pno}"]`)?.value) || 0;
    if (qty > 0) retItems.push({ pno, name, qty });
  });

  if (!retItems.length) { toast('請勾選至少一項退貨品項', 'e'); return; }

  // 1. 標記訂單為退貨
  const { error: e1 } = await sb.from('sales_orders').update({
    is_return: true,
    return_date: today(),
    return_reason: reason || null,
    status: '已退貨',
  }).eq('order_no', no);
  if (e1) { toast('更新訂單失敗：' + e1.message, 'e'); return; }

  // 2. 回補庫存（若勾選）
  if (restoreStock) {
    for (const item of retItems) {
      const { data: prod } = await sb.from('products').select('stock').eq('product_no', item.pno).single();
      if (prod) {
        const newStock = (prod.stock || 0) + item.qty;
        await sb.from('products').update({ stock: newStock }).eq('product_no', item.pno);
      }
    }
  }

  // 3. 記錄操作
  await logAction('return', 'sales_orders', no,
    `退貨 ${no}：${retItems.map(i => `${i.name}×${i.qty}`).join('、')}${reason ? '，原因：' + reason : ''}${restoreStock ? '（已回補庫存）' : '（未回補庫存）'}`,
    null, { is_return: true, items: retItems }
  );

  toast(`✅ 退貨完成，已退 ${retItems.length} 項商品${restoreStock ? '，庫存已回補' : ''}`);
  CM();
  orders();
}

window.startReturn = startReturn;
window.confirmReturn = confirmReturn;

window.confirmPay = confirmPay;