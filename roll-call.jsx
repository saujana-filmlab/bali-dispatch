(function () {
  const {useState,useEffect,useRef}=React;
  const cardLink=(token,gift=false)=>`${window.ROLL_CALL_BASE || 'https://bali-scans.saujanalab.com'}/roll-call/${gift?'?theme=christmas&gift=1':''}#token=${encodeURIComponent(token)}`;
  const available=snapshot=>(snapshot?.rewards||[]).filter(reward=>reward.displayStatus==='available');
  const when=value=>new Date(value).toLocaleString('en-GB',{timeZone:'Asia/Makassar',dateStyle:'medium',timeStyle:'short'});
  const voucherDate=value=>value?new Date(value).toLocaleDateString('en-GB',{timeZone:'Asia/Makassar',day:'2-digit',month:'2-digit',year:'numeric'}):'';
  const voucherSource=item=>item.christmasGift?'Christmas gift 2026':`${item.paperCardNumber?'Paper card':'Card'} ${String(item.paperCardNumber??item.cardNumber).padStart(3,'0')} / Stamp ${String(item.paperAtStamp??item.atStamp).padStart(2,'0')}`;
  const blankPaper=()=>({stamps:'',stamp5Used:null,stamp10Used:null});
  function parseVoucherDate(value){
    const match=String(value).trim().replace(/^(\d{2})(\d{2})(\d{4})$/,'$1/$2/$3').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if(!match)return null;
    const [,day,month,year]=match.map(Number),date=new Date(Date.UTC(year,month-1,day));
    if(year<1900||date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return null;
    return date.toISOString().slice(0,10);
  }
  function voucherExpiry(day){const date=new Date(day+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+30);return voucherDate(date);}
  function VoucherDateEditor({item,busy,onConfirm,onCancel,startOpen=false}){
    const [editing,setEditing]=useState(startOpen||!item.earnedAt),[draft,setDraft]=useState(voucherDate(item.earnedAt)),[error,setError]=useState('');
    useEffect(()=>{setDraft(voucherDate(item.earnedAt));setError('');setEditing(startOpen||!item.earnedAt);},[item.id,item.earnedAt,startOpen]);
    const parsed=parseVoucherDate(draft);
    function changeDate(event){
      const input=event.target;
      const digits=input.value.replace(/\D/g,'').slice(0,8);
      const before=input.value.slice(0,input.selectionStart).replace(/\D/g,'').length;
      const formatted=[digits.slice(0,2),digits.slice(2,4),digits.slice(4)].filter(Boolean).join('/');
      let caret=0;
      for(let count=0;caret<formatted.length&&count<before;caret++)if(formatted[caret]!=='/')count++;
      setDraft(formatted);setError('');
      requestAnimationFrame(()=>{if(document.activeElement===input&&input.value===formatted)input.setSelectionRange(caret,caret);});
    }
    async function confirm(){
      setError('');
      if(!parsed)return setError('Enter a valid date as DD/MM/YYYY.');
      const today=parseVoucherDate(voucherDate(new Date()));
      if(parsed>today)return setError('Voucher stamp date cannot be in the future.');
      if(await onConfirm(parsed))setEditing(false);
    }
    if(!editing)return <div className="rc-voucher-date"><span>Stamp date: {voucherDate(item.earnedAt)}</span><button type="button" disabled={busy} onClick={()=>{setDraft(voucherDate(item.earnedAt));setEditing(true);}}>Edit date</button></div>;
    return <div className="rc-voucher-date rc-date-editor">
      <label>Voucher stamp date<input type="text" inputMode="numeric" autoComplete="off" spellCheck="false" placeholder="DD/MM/YYYY" aria-label={`Voucher stamp date for ${voucherSource(item)}`} aria-invalid={!!error} value={draft} disabled={busy} onChange={changeDate} onBlur={()=>{if(parsed)setDraft(voucherDate(parsed+'T00:00:00Z'));}} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();event.stopPropagation();confirm();}}}/></label>
      {parsed&&<small>Valid until {voucherExpiry(parsed)}</small>}
      <div className="rc-date-actions"><button type="button" className="rc-primary" disabled={busy} onClick={confirm}>{busy?'Saving...':'Confirm date'}</button>{(item.earnedAt||onCancel)&&<button type="button" disabled={busy} onClick={()=>{setDraft(voucherDate(item.earnedAt));setError('');setEditing(false);onCancel?.();}}>Cancel</button>}</div>
      {error&&<p className="rc-error" role="alert">{error}</p>}
    </div>;
  }
  function useRecord(customerId,orderId,api) {
    const [record,setRecord]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
    const sequence=useRef(0);
    async function load() {
      const current=++sequence.current;setLoading(true);setError('');
      try {const value=await api('getRollCall',{customerId,orderId});if(value?.error) throw Error(value.error);if(current===sequence.current)setRecord(value);}
      catch(error){if(current===sequence.current)setError(error.message);}
      finally{if(current===sequence.current)setLoading(false);}
    }
    useEffect(()=>{setRecord(null);load();return()=>{sequence.current++;};},[customerId,orderId]);
    return {record,setRecord,error,setError,loading,load};
  }
  function Summary({snapshot,children}) {
    return <div className="rc-summary"><strong>{snapshot.member.number}</strong><span>Card {snapshot.currentCard.number} · {snapshot.currentCard.stamps}/10 stamps</span><span>{snapshot.completedCards} completed · {available(snapshot).length} {available(snapshot).length===1?'reward':'rewards'} available</span>{children}<div className="rc-mini" aria-label={`${snapshot.currentCard.stamps} of 10 stamps`}>{Array.from({length:10},(_,index)=><span key={index} className={index<snapshot.currentCard.stamps?'filled':''}>{index+1}</span>)}</div></div>;
  }
  function Pager({label,page,count,size,onPage}) {
    if(count<=size)return null;
    return <nav className="rc-voucher-pager" aria-label={label}>
      <button type="button" aria-label="Previous vouchers" disabled={page===0} onClick={()=>onPage(page-1)}>&lsaquo;</button>
      <span>{page*size+1}&ndash;{Math.min(count,(page+1)*size)} of {count}</span>
      <button type="button" aria-label="Next vouchers" disabled={(page+1)*size>=count} onClick={()=>onPage(page+1)}>&rsaquo;</button>
    </nav>;
  }
  function ChristmasShare({member,phone,gift,issue,busy,error,onClose}){
    const [confirming,setConfirming]=useState(false);
    const inSeason=Date.now()>=Date.parse('2026-12-01T00:00:00+08:00')&&Date.now()<Date.parse('2027-01-01T00:00:00+08:00');
    const ready=gift?.displayStatus==='available';
    const dialog=useRef(null);
    const [notice,setNotice]=useState('');
    const url=cardLink(member.cardToken,true);
    const firstName=member.name.trim().split(/\s+/)[0];
    const greeting=firstName?`Merry Christmas, ${firstName}!`:'Merry Christmas!';
    const message=`${greeting}\n\nWe wrapped your Roll Call card for Christmas.${ready?' There’s a complimentary C-41 develop + scan inside, valid until '+voucherDate(gift.expiresAt)+'.':''} Every paid roll we develop and scan earns you a stamp. Thanks for keeping film alive with us.\n\n${url}\n\nSuksma,\nSaujana Film Lab Bali`;
    const number=String(phone||'').replace(/\D/g,'').replace(/^0/,'62');
    const canWhatsApp=/^[1-9]\d{7,14}$/.test(number);
    useEffect(()=>{dialog.current.showModal();},[]);
    async function copy(value,label){
      try{await navigator.clipboard.writeText(value);setNotice(label+' copied.');}
      catch{setNotice('Could not copy. You can select the message above.');}
    }
    return <dialog ref={dialog} className="rc-share-dialog" aria-label="Share Christmas card" onClose={onClose}>
      <header><h3>Share Christmas card</h3><button type="button" onClick={()=>dialog.current.close()}>Done</button></header>
      <p className="rc-share-recipient">{member.name}</p>
      {(inSeason||gift)&&<section className="rc-present">
        <strong>Christmas gift &middot; One free C-41 develop + scan</strong>
        {gift?<span>{ready?'Added to card · Valid until '+voucherDate(gift.expiresAt):gift.displayStatus==='expired'?'Expired':'Redeemed'}</span>:
          confirming?<><span>Issue to {member.name} now? Valid for 30 days. No stamps added.</span>
            <div className="rc-actions"><button type="button" disabled={busy} onClick={async()=>{setNotice('');if(await issue())setConfirming(false);}}>{busy?'Adding...':'Confirm gift'}</button>
            <button type="button" disabled={busy} onClick={()=>setConfirming(false)}>Cancel</button></div>
            {error&&<span role="alert">{error}</span>}</>:
          <button type="button" disabled={busy} onClick={()=>setConfirming(true)}>Add Christmas voucher</button>}
      </section>}
      <label>Message preview<textarea rows="8" readOnly value={message}/></label>
      <div className="rc-actions">
        {!busy&&canWhatsApp&&<a className="rc-share-primary" href={`https://wa.me/${number}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">Open WhatsApp</a>}
        <button disabled={busy} className={canWhatsApp?'':'rc-primary'} type="button" onClick={()=>copy(message,'Message and link')}>Copy message + link</button>
        <button disabled={busy} type="button" onClick={()=>copy(url,'Christmas gift link')}>Copy link</button>
      </div>
      <p role="status">{notice}</p>
    </dialog>;
  }
  function CustomerPanel({customer,api,office=false}) {
    const state=useRecord(customer.id,null,api),snapshot=state.record?.snapshot;
    const [open,setOpen]=useState(false),[paper,setPaper]=useState(blankPaper),[transferred,setTransferred]=useState(false);
    const [quantity,setQuantity]=useState(1),[removeQuantity,setRemoveQuantity]=useState(1),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
    const [redeeming,setRedeeming]=useState(null),[editingVoucher,setEditingVoucher]=useState(null);
    const [readyPage,setReadyPage]=useState(0),[historyPage,setHistoryPage]=useState(0);
    const [sharingGift,setSharingGift]=useState(false);
    const running=useRef(false),pending=useRef(null);
    async function copyCardLink(){
      try{
        await navigator.clipboard.writeText(cardLink(snapshot.member.cardToken));
        setNotice('Card link copied.');
      }catch{
        setNotice('Could not copy the card link.');
      }
    }
    useEffect(()=>{setOpen(false);setNotice('');setQuantity(1);setRemoveQuantity(1);setRedeeming(null);setEditingVoucher(null);setReadyPage(0);setHistoryPage(0);setTransferred(false);setSharingGift(false);pending.current=null;setPaper(blankPaper());},[customer.id]);
    async function command(operation,input,message) {
      if(running.current)return;
      running.current=true;setBusy(true);state.setError('');setNotice('');
      const payload={memberId:snapshot?.member.id,...input};
      if(operation==='reverse')payload.expectedUsedAt=snapshot.rewards.find(item=>item.id===input.rewardId)?.usedAt||null;
      const signature=JSON.stringify({operation,payload});
      try {
        if(pending.current?.signature!==signature)pending.current={signature,id:crypto.randomUUID()};
        const result=await api('rollCallCommand',{operation,requestId:pending.current.id,input:payload});
        if(result?.error)throw Error(result.error);
        pending.current=null;state.setRecord({snapshot:result.snapshot,attached:false});
        setNotice(message);setQuantity(1);setRemoveQuantity(1);
        if(window.BroadcastChannel){const updates=new BroadcastChannel('roll-call-updates');updates.postMessage({memberNumber:result.snapshot.member.number});updates.close();}
        return true;
      }catch(error){state.setError(error.message);return false;}
      finally{running.current=false;setBusy(false);}
    }
    async function enrollAndShare(){
      if(await command('enroll',{customerId:customer.id},'Roll Call enabled.'))setSharingGift(true);
    }
    function addStamps() {
      const count=Number(quantity);
      if(!Number.isInteger(count)||count<1||count>200)return state.setError('Choose between 1 and 200 stamps.');
      command('add_stamps',{quantity:count,expectedVersion:snapshot.member.version},`${count} ${count===1?'stamp':'stamps'} added.`);
    }
    const paperStamps=Number(paper.stamps);
    const paperValid=Number.isInteger(paperStamps)&&paperStamps>=1&&paperStamps<=10;
    const milestones=paperValid?[5,10].filter(stamp=>paperStamps>=stamp):[];
    const canSavePaper=paperValid&&milestones.every(stamp=>typeof paper[`stamp${stamp}Used`]==='boolean');
    function setPaperStamps(value){
      const count=Number(value);
      setPaper(old=>({stamps:value,stamp5Used:count>=5?old.stamp5Used:null,stamp10Used:count===10?old.stamp10Used:null}));
    }
    function resetPaper(nextOpen){setPaper(blankPaper());setTransferred(false);setOpen(nextOpen);}
    async function savePaper() {
      if(!canSavePaper)return;
      const input={expectedVersion:snapshot.member.version,stamps:paperStamps};
      milestones.forEach(stamp=>{input[`stamp${stamp}Used`]=paper[`stamp${stamp}Used`];});
      if(await command('transfer_paper_card',input,`Paper card transferred. ${paperStamps} ${paperStamps===1?'stamp':'stamps'} added.`)){
        setPaper(blankPaper());setTransferred(true);
      }
    }
    function removeStamps() {
      const count=Number(removeQuantity);
      if(!Number.isInteger(count)||count<1||count>Math.min(200,snapshot.totalStamps))return state.setError('Choose how many stamps to remove, up to the current total.');
      command('remove_stamps',{quantity:count,expectedVersion:snapshot.member.version},`${count} ${count===1?'stamp':'stamps'} removed.`);
    }
    const rewards=snapshot?.rewards.filter(item=>item.status!=='void')||[];
    const ready=rewards.filter(item=>item.displayStatus==='available').sort((a,b)=>new Date(a.expiresAt)-new Date(b.expiresAt));
    const needsDate=rewards.filter(item=>item.displayStatus==='verify');
    const used=rewards.filter(item=>['redeemed','used_on_paper','expired'].includes(item.displayStatus)).reverse()
      .sort((a,b)=>new Date(b.usedAt||b.expiresAt||0)-new Date(a.usedAt||a.expiresAt||0));
    const activeReadyPage=Math.min(readyPage,Math.max(0,Math.ceil(ready.length/3)-1));
    const activeHistoryPage=Math.min(historyPage,Math.max(0,Math.ceil(used.length/8)-1));
    async function redeemVoucher(item){
      if(await command('redeem',{rewardId:item.id},`Voucher redeemed: ${voucherSource(item)}.`))setRedeeming(null);
    }
    function rewardRow(item) {
      const status=item.displayStatus,isReady=status==='available',confirming=isReady&&redeeming===item.id;
      const statusText=status==='verify'?'Date needed':status==='used_on_paper'?'Used on paper':status==='expired'?'Expired':'Redeemed';
      const date=item.usedAt||(['available','expired'].includes(status)?item.expiresAt:null);
      return <article key={item.id} className={`rc-ledger-row ${isReady?'rc-ledger-ready':''}`} data-gift={item.christmasGift} data-voucher={status}>
        {isReady?<div className="rc-ledger-ticket">
          <div className="rc-ticket-copy"><span>{voucherSource(item)}</span><strong>Free C-41<br/>develop + scan</strong><small>One roll at Saujana Film Lab Bali.</small></div><div className="rc-ticket-stub"><b>Ready</b></div>
        </div>:<div className="rc-ledger-source">{voucherSource(item)}<small>{statusText}</small></div>}
        {date&&<div className="rc-ledger-date"><span>{isReady?'Valid until':statusText}</span><strong>{voucherDate(date)}</strong></div>}
        <div className="rc-ledger-actions">
          {isReady&&!confirming&&<button type="button" className="rc-primary" disabled={busy} onClick={()=>setRedeeming(item.id)}>Redeem voucher</button>}
          {status==='verify'?<button type="button" disabled={busy} onClick={()=>setEditingVoucher(editingVoucher===item.id?null:item.id)}>Add stamp date</button>:
            item.christmasGift&&item.status!=='redeemed'?null:<details className="rc-voucher-options"><summary aria-label={`Voucher actions for ${voucherSource(item)}`} title="Voucher actions">&#8943;</summary>
              <div>{!item.christmasGift&&<button type="button" disabled={busy} onClick={()=>setEditingVoucher(item.id)}>Edit stamp date</button>}
              {['redeemed','used_on_paper'].includes(item.status)&&<button type="button" disabled={busy} onClick={()=>command('reverse',{rewardId:item.id},'Voucher restored. Original expiry retained.')}>Restore voucher</button>}</div>
            </details>}
        </div>
        {editingVoucher===item.id&&<VoucherDateEditor item={item} busy={busy} startOpen onCancel={()=>setEditingVoucher(null)}
          onConfirm={async earnedOn=>{const ok=await command('set_reward_date',{rewardId:item.id,earnedOn,expectedVersion:snapshot.member.version},'Voucher date confirmed. Expiry updated.');if(ok)setEditingVoucher(null);return ok;}}/>}
        {confirming&&<div className="rc-voucher-confirm" role="group" aria-label="Confirm voucher redemption">
          <p>Apply one free C-41 develop + scan first. Confirming records the voucher as redeemed; it does not change the order total.</p>
          <div className="rc-actions"><button type="button" className="rc-primary" disabled={busy} onClick={()=>redeemVoucher(item)}>{busy?'Recording...':'Confirm redemption'}</button><button type="button" disabled={busy} onClick={()=>setRedeeming(null)}>Cancel</button></div>
        </div>}
      </article>;
    }
    return <section className="rc-staff" aria-label="Customer Roll Call">
      {office&&!snapshot&&<div className="rc-office-member"><h2>{customer.name}</h2>{(customer.email||customer.phone)&&<p>{customer.email||customer.phone}</p>}</div>}
      {(!office||!snapshot)&&<div className="rc-title"><h3>ROLL CALL</h3><span>{state.loading?'Loading…':snapshot?'MEMBER':'NOT ENROLLED'}</span></div>}
      {state.error&&<p role="alert" className="rc-error">{state.error} <button onClick={state.load}>Refresh card</button></p>}
      {notice&&<p role="status" className="rc-notice">{notice}</p>}
      {snapshot&&<div className={`rc-office-workspace${office?' is-office':''}`}>
        <div className="rc-stamp-pane">
        {office&&<div className="rc-office-member"><h2>{customer.name}</h2>{(customer.email||customer.phone)&&<p>{customer.email||customer.phone}</p>}</div>}
        <Summary snapshot={snapshot}>
          <div className="rc-actions rc-card-links">
            <a href={cardLink(snapshot.member.cardToken)} target="_blank" rel="noopener noreferrer">View card</a>
            <button type="button" onClick={()=>copyCardLink()}>Copy card link</button>
            <button type="button" className="rc-gift-link" aria-haspopup="dialog" onClick={()=>setSharingGift(true)}>
              <span className="rc-gift-tree" aria-hidden="true">&#x1F384;</span>
              Share Christmas card
            </button>
          </div>
        </Summary>
        <div className="rc-add-stamps">
          <label htmlFor="rc-stamp-count">Stamps to add</label>
          <div className="rc-stamp-controls">
            <button type="button" aria-label="One fewer stamp" disabled={busy||Number(quantity)<=1} onClick={()=>setQuantity(Math.max(1,Number(quantity)-1))}>−</button>
            <input id="rc-stamp-count" type="number" min="1" max="200" step="1" value={quantity} disabled={busy} onChange={event=>setQuantity(event.target.value)}/>
            <button type="button" aria-label="One more stamp" disabled={busy||Number(quantity)>=200} onClick={()=>setQuantity(Math.min(200,Number(quantity)+1))}>+</button>
            <button className="rc-primary rc-add-stamp-button" disabled={busy} onClick={addStamps}><span aria-hidden="true" className="rc-stamp-character"/>{busy?'Saving...':'Add stamps'}</button>
          </div>
          <p className="rc-muted">1 paid roll = 1 stamp. Complimentary rolls do not count.</p>
        </div>
        <details className="rc-transfer-paper" open={open} onToggle={event=>setOpen(event.currentTarget.open)}>
          <summary><span>Transfer paper card?</span><span className="rc-transfer-cue" aria-hidden="true">Click here</span></summary>
          {transferred?<div className="rc-actions"><button type="button" className="rc-primary" onClick={()=>resetPaper(true)}>Transfer another card</button><button type="button" onClick={()=>resetPaper(false)}>Done</button></div>:
          <div className="rc-form">
            <label>How many stamps are on the physical card?<input type="number" min="1" max="10" step="1" inputMode="numeric" value={paper.stamps} onChange={event=>setPaperStamps(event.target.value)} disabled={busy}/></label>
            {milestones.map(stamp=><fieldset className="rc-paper-question" key={stamp}><legend>Was the stamp {stamp} voucher already used?</legend>
              {[true,false].map(usedOnPaper=><button type="button" key={String(usedOnPaper)} aria-pressed={paper[`stamp${stamp}Used`]===usedOnPaper} disabled={busy} onClick={()=>setPaper(current=>({...current,[`stamp${stamp}Used`]:usedOnPaper}))}>{usedOnPaper?'Yes':'No'}</button>)}
            </fieldset>)}
            <div className="rc-actions"><button type="button" className="rc-primary" disabled={busy||!canSavePaper} onClick={savePaper}>{busy?'Saving...':'Save card'}</button><button type="button" disabled={busy} onClick={()=>resetPaper(false)}>Cancel</button></div>
          </div>}
        </details>
        </div>
        <section className="rc-voucher-ledger" aria-label="Vouchers">
          <div className="rc-ledger-title"><h3>Vouchers</h3><span>{ready.length} ready to redeem</span></div>
          {ready.length?<>
            {ready.slice(activeReadyPage*3,(activeReadyPage+1)*3).map(rewardRow)}
            <Pager label="Ready vouchers" page={activeReadyPage} count={ready.length} size={3} onPage={setReadyPage}/>
          </>:<p className="rc-muted">No vouchers ready. Next reward at stamp 5 or 10.</p>}
          {!!needsDate.length&&<details className="rc-disclosure" open={needsDate.some(item=>item.id===editingVoucher)||undefined}>
            <summary>Date needed <span>{needsDate.length}</span></summary>{needsDate.map(rewardRow)}
          </details>}
          {!!used.length&&<details className="rc-disclosure">
            <summary>History <span>{used.filter(item=>item.displayStatus!=='expired').length} redeemed / {used.filter(item=>item.displayStatus==='expired').length} expired</span></summary>
            {used.slice(activeHistoryPage*8,(activeHistoryPage+1)*8).map(rewardRow)}
            <Pager label="Voucher history" page={activeHistoryPage} count={used.length} size={8} onPage={setHistoryPage}/>
          </details>}
        </section>
        <div className="rc-card-maintenance">
          <details className="rc-disclosure rc-manage"><summary>Correct stamp count</summary>
            <label htmlFor="rc-remove-count">Stamps to remove</label>
            <div className="rc-remove-controls"><input id="rc-remove-count" type="number" min="1" max={Math.min(200,snapshot.totalStamps)} value={removeQuantity} onChange={event=>setRemoveQuantity(event.target.value)} disabled={busy||!snapshot.totalStamps}/><button disabled={busy||!snapshot.totalStamps} onClick={removeStamps}>Remove stamps</button></div>
          </details>
          <details className="rc-disclosure"><summary>Activity</summary>
            <ul className="rc-audit">{snapshot.audit.map(event=><li key={event.id}><strong>{event.action==='add_stamps'?`+${event.after?.input?.quantity||''} stamps`:event.action==='remove_stamps'?`-${event.after?.input?.quantity||''} stamps`:event.action==='redeem'?'Reward marked used':event.action==='undo_stamps'?'Stamps removed':event.action==='reverse'?'Reward restored':event.action==='set_reward_date'?'Voucher date confirmed':event.action}</strong><br/><time>{when(event.createdAt)}</time>{event.action==='set_reward_date'&&<p>Stamp date: {voucherDate(event.after?.earnedAt)}<br/>Valid until: {voucherDate(event.after?.expiresAt)}</p>}{event.reason&&<p>{event.reason}</p>}</li>)}</ul>
          </details>
        </div>
      </div>}
      {!snapshot&&!state.loading&&(!state.error||pending.current)&&<div className="rc-actions rc-enroll-actions">
        <button type="button" className="rc-primary" disabled={busy} onClick={()=>command('enroll',{customerId:customer.id},'Roll Call enabled.')}>{busy?'Enabling...':'Enable Roll Call'}</button>
        <button type="button" disabled={busy} onClick={enrollAndShare}>Enroll &amp; share Christmas card</button>
      </div>}
      {snapshot&&sharingGift&&<ChristmasShare gift={rewards.find(item=>item.christmasGift)} busy={busy} error={state.error}
        issue={()=>command('christmas_gift',{expectedVersion:snapshot.member.version},'Christmas voucher saved.')} member={snapshot.member} phone={customer.phone} onClose={()=>setSharingGift(false)}/>}
    </section>;
  }

  const reportDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Makassar',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const usedTime=value=>new Date(value).toLocaleString('en-GB',{timeZone:'Asia/Makassar',dateStyle:'medium',timeStyle:'short'});
  function redemptionText(item) {
    return `${item.name}\n${item.email||'No email recorded'}\n${item.memberNumber} / ${voucherSource(item)}\n1 free C-41 develop + scan · USED\nUsed ${usedTime(item.usedAt)} (Bali)\nVoucher ${item.rewardId}`;
  }
  function dailyReportText(report) {
    return `ROLL CALL · FREE DEVSCAN\n${report.items.length} ${report.items.length===1?'voucher':'vouchers'} used\n`+
      report.items.map(redemptionText).join('\n\n');
  }
  async function loadDailyReport(api) {
    const result=await api('getRollCallReport',{date:reportDay()});
    if(result?.error||!Array.isArray(result?.items))throw Error(result?.error||'Could not load Roll Call redemptions.');
    return result;
  }
  let proofAssets;
  async function createProof(item) {
    const script=document.querySelector('script[src*="roll-call.jsx"]');
    const loadImage=src=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Could not load card artwork.'));image.src=new URL(src,script?.src||location.href).href;});
    const [art,stamp]=await (proofAssets ||= Promise.all([loadImage('roll-call-assets/roll-call-back.png'),loadImage('roll-call-assets/stamp.png')]).catch(error=>{proofAssets=null;throw error;}));
    const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=1900;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#f4eee2';ctx.fillRect(0,0,1000,1900);
    const line=(text,y,size=24,color='#173a70')=>{let font=size;do{ctx.font=`bold ${font}px Arial`;if(ctx.measureText(text).width<=880)break;font--;}while(font>10);ctx.fillStyle=color;ctx.fillText(text,60,y);};
    line('ROLL CALL / REDEMPTION RECORD',55,22);line(item.name,104,36);line(item.email||'No email recorded',142,22);
    line(`${item.memberNumber} / ${voucherSource(item).toUpperCase()}`,181,24);
    const x=110,y=220,w=780,h=w*2000/1223;if(item.christmasGift){
      ctx.fillStyle='#19392c';ctx.fillRect(x,y,w,h);
      ctx.fillStyle='#f7ead8';ctx.textAlign='center';ctx.font='bold 52px Arial';
      ctx.fillText('CHRISTMAS GIFT',500,795);ctx.font='bold 30px monospace';
      ctx.fillText('C-41 / REDEEMED',500,865);ctx.textAlign='left';
    }else ctx.drawImage(art,x,y,w,h);
    for(let i=1;i<=(item.paperStamps??item.cardStamps);i++){
      let hash=2166136261;for(const c of `${item.memberNumber}:${item.cardNumber}:${i}`)hash=Math.imul(hash^c.charCodeAt(0),16777619);
      const channel=shift=>(hash>>>shift)&15;
      const sw=w*.164,sh=sw*243/206;
      const sx=x+([.044,.238,.432,.626,.82][(i-1)%5])*w,sy=y+(i>5?.48:.185)*h;
      const cx=sx+sw/2+(channel(0)-7.5)*.0062*sw,cy=sy+h*.1+(channel(4)-7.5)*.005*sh;
      const tinted=document.createElement('canvas');tinted.width=stamp.width;tinted.height=stamp.height;
      const ink=tinted.getContext('2d');ink.drawImage(stamp,0,0);ink.globalCompositeOperation='source-in';ink.fillStyle=i===5||i===10?'#215283':'#ec424e';ink.fillRect(0,0,tinted.width,tinted.height);
      ctx.save();ctx.translate(cx,cy);ctx.rotate((channel(8)-7.5)*1.16*Math.PI/180);ctx.scale(.93+channel(12)*.005,.93+channel(12)*.005);ctx.globalAlpha=.74+channel(16)*.011;ctx.globalCompositeOperation='multiply';ctx.drawImage(tinted,-sw/2,-sh/2,sw,sh);ctx.restore();
      if(i===(item.paperAtStamp??item.atStamp)){ctx.save();ctx.translate(cx,cy);ctx.rotate(-8*Math.PI/180);ctx.fillStyle='#f4eee2';ctx.fillRect(-58,-23,116,46);ctx.strokeStyle='#215283';ctx.lineWidth=4;ctx.strokeRect(-58,-23,116,46);ctx.fillStyle='#215283';ctx.font='bold 30px monospace';ctx.textAlign='center';ctx.fillText('USED',0,10);ctx.restore();}
    }
    line('FREE C-41 DEVELOP + SCAN / USED',1580,30);
    line(`Recorded ${usedTime(item.usedAt)} (Bali)`,1628,23);
    line('Voucher '+item.rewardId,1670,18);
    line('One complimentary C-41 develop + scan.',1720,23,'#191919');
    line('Saujana Film Lab Bali',1815,24);
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not create proof image.')),'image/png'));
  }
  async function createDailyProof(report,page=0) {
    const pages=Math.max(1,Math.ceil(report.items.length/6)),current=Math.min(Math.max(0,page),pages-1);
    const items=report.items.slice(current*6,current*6+6),portrait=items.length>3;
    const canvas=document.createElement('canvas');canvas.width=portrait?1700:2400;canvas.height=portrait?2400:1700;
    const ctx=canvas.getContext('2d'),width=canvas.width,height=canvas.height;
    ctx.fillStyle='#f4eee2';ctx.fillRect(0,0,width,height);
    ctx.fillStyle='#173a70';ctx.font='bold 48px Arial';ctx.fillText('ROLL CALL / DAILY REDEMPTIONS',70,85);
    ctx.font='26px Arial';ctx.fillText(`${report.date} · Bali · ${new Set(report.items.map(item=>item.memberNumber)).size} members · ${report.items.length} vouchers used`,70,135);
    ctx.strokeStyle='#173a70';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(70,165);ctx.lineTo(width-70,165);ctx.stroke();
    const tileWidth=portrait?500:720,tileHeight=tileWidth*1.9,columns=Math.min(3,items.length);
    for(let index=0;index<items.length;index++){
      const row=Math.floor(index/3),column=index%3,rowCount=Math.min(3,items.length-row*3);
      const x=(width-rowCount*tileWidth-(rowCount-1)*35)/2+column*(tileWidth+35),y=195+row*(tileHeight+45);
      const bitmap=await createImageBitmap(await createProof(items[index]));ctx.drawImage(bitmap,x,y,tileWidth,tileHeight);bitmap.close();
    }
    if(!items.length){ctx.font='32px Arial';ctx.fillText('No Roll Call vouchers used on this day.',70,260);}
    ctx.fillStyle='#173a70';ctx.font='22px Arial';ctx.fillText('Saujana Film Lab Bali / Internal redemption record',70,height-45);
    ctx.textAlign='right';ctx.fillText(`Page ${current+1} / ${pages}`,width-70,height-45);
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not create daily report image.')),'image/png'));
  }
  function ReportPanel({api,report,onChange}) {
    const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
    const [page,setPage]=useState(0),[preview,setPreview]=useState('');
    useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
    const pages=Math.max(1,Math.ceil((report?.items.length||0)/6));
    const currentPage=Math.min(page,pages-1);
    async function refresh(){setBusy(true);setError('');try{onChange(await loadDailyReport(api));}catch(error){setError(error.message);}finally{setBusy(false);}}
    useEffect(()=>{refresh();},[]);
    async function daily(mode) {
      setBusy(true);setError('');setNotice('');
      try {
        const fresh=loadDailyReport(api).then(value=>{onChange(value);return value;});
        const image=fresh.then(value=>createDailyProof(value,currentPage));
        if(mode==='copy'){await navigator.clipboard.write([new ClipboardItem({'image/png':image})]);setNotice('Daily report copied as one image. Paste it into the team chat.');return;}
        const blob=await image;
        if(mode==='share'){
          const file=new File([blob],`roll-call-${(await fresh).date}-page-${currentPage+1}.png`,{type:'image/png'});
          if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Roll Call daily report'});return;}
          await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);setNotice('Daily report image copied.');return;
        }
        setPreview(URL.createObjectURL(blob));
      } catch(error){if(error.name!=='AbortError')setError(error.message);}finally{setBusy(false);}
    }
    async function proof(item,share=false){
      setBusy(true);setError('');setNotice('');
      try{
        if(!share){await navigator.clipboard.write([new ClipboardItem({'image/png':createProof(item)})]);setNotice('Card proof copied. Paste it into your report.');return;}
        const blob=await createProof(item),name=item.christmasGift?`${item.memberNumber}-christmas-2026-used.png`:`${item.memberNumber}-${item.paperCardNumber?'paper-card':'card'}-${item.paperCardNumber??item.cardNumber}-stamp-${item.paperAtStamp??item.atStamp}-used.png`;
        const file=new File([blob],name,{type:'image/png'});
        if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Roll Call voucher used',text:redemptionText(item)});return;}
        await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);setNotice('Card proof copied. Paste it into your report.');
      }catch(error){if(error.name!=='AbortError')setError(error.message);}finally{setBusy(false);}
    }
    return <section className="rc-staff rc-daily-report" aria-label="Roll Call daily report">
      <div className="rc-title"><h3>ROLL CALL · FREE DEVSCAN</h3><button onClick={refresh} disabled={busy}>Refresh vouchers</button></div>
      <p className="rc-muted">{report?.date||reportDay()} · Bali · {report?report.items.length+' used':'Loading…'}</p>
      <div className="rc-actions rc-daily-actions">
        <button disabled={busy||!report} onClick={()=>daily('preview')}>Preview daily report</button>
        <button className="rc-primary" disabled={busy||!report} onClick={()=>daily('copy')}>Copy daily report image</button>
        {navigator.share&&<button disabled={busy||!report} onClick={()=>daily('share')}>Share daily report</button>}
        {pages>1&&<label>Report page<select aria-label="Report page" value={currentPage} onChange={event=>{setPage(Number(event.target.value));setPreview('');}}>{Array.from({length:pages},(_,index)=><option key={index} value={index}>{index+1} / {pages}</option>)}</select></label>}
      </div>
      {preview&&<div className="rc-daily-preview"><div><strong>Daily report · page {currentPage+1}</strong><button onClick={()=>setPreview('')}>Close preview</button></div><img src={preview} alt={`Roll Call daily redemption report, page ${currentPage+1}`}/></div>}
      {error&&<p role="alert" className="rc-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
      {report?.items.length===0&&<p>No Roll Call vouchers used today.</p>}
      {report?.items.map(item=><div key={item.rewardId} className="rc-report-row">
        <strong>{item.name}</strong><span>{item.email}</span><span>{item.memberNumber} / {voucherSource(item)} / USED</span><small>{usedTime(item.usedAt)} (Bali)</small>
        <div className="rc-actions"><button disabled={busy} onClick={async()=>{try{await navigator.clipboard.writeText(redemptionText(item));setNotice('Voucher details copied.');}catch{setError('Could not copy. Please try again.');}}}>Copy details</button><button disabled={busy} onClick={()=>proof(item)}>Copy card proof</button>{navigator.share&&<button disabled={busy} onClick={()=>proof(item,true)}>Share proof</button>}</div>
      </div>)}
    </section>;
  }
  function OrderPanel({order,customerId,api,onCard}) {
    const state=useRecord(customerId,null,api),snapshot=state.record?.snapshot;
    const callback=useRef(onCard);callback.current=onCard;
    useEffect(()=>{if(snapshot)callback.current(snapshot.member.cardToken);},[snapshot?.member.id,snapshot?.member.cardToken]);
    return null;
  }
  function AccessControls({api,customerId}){
    const [state,setState]=useState(null),[memberId,setMemberId]=useState(null),[error,setError]=useState(''),[open,setOpen]=useState(false),[password,setPassword]=useState(''),[busy,setBusy]=useState(false);
    const sequence=useRef(0);
    async function refresh(){
      const current=++sequence.current;setError('');
      try{
        let id=null;
        if(customerId){const record=await api('getRollCall',{customerId});if(record?.error)throw Error(record.error);id=record.snapshot?.member.id;if(!id){if(current===sequence.current)setState(null);return;}}
        const value=await api('getRollCallAccess',{memberId:id});if(value?.error)throw Error(value.error);
        if(current===sequence.current){setMemberId(id);setState(value);}
      }catch(error){if(current===sequence.current)setError(error.message);}
    }
    useEffect(()=>{setState(null);setOpen(false);setPassword('');refresh();return()=>{sequence.current++;};},[customerId]);
    useEffect(()=>{if(!window.BroadcastChannel)return;const updates=new BroadcastChannel('roll-call-updates');updates.onmessage=()=>refresh();return()=>updates.close();},[customerId]);
    const enabled=customerId?state?.memberEnabled:state?.systemEnabled;
    async function confirm(event){
      event.preventDefault();if(busy)return;
      const current=sequence.current;setBusy(true);setError('');
      const secret=password;setPassword('');
      try{
        const result=await api('setRollCallAccess',{memberId,enabled:!enabled,expectedVersion:customerId?state.memberVersion:state.systemVersion,requestId:crypto.randomUUID(),masterPassword:secret});
        if(result?.error)throw Error(result.error);
        if(current===sequence.current){setState({...result,masterConfigured:true});setOpen(false);}
      }catch(error){if(current===sequence.current)setError(error.message);}
      finally{if(current===sequence.current)setBusy(false);}
    }
    if(!state&&!error)return null;
    return <section className="rc-staff" aria-label={customerId?'Member access controls':'System access controls'}>
      <div className="rc-title"><h3>{customerId?'CUSTOMER ACCESS':'SYSTEM ACCESS'}</h3><span>{state?(enabled?'VISIBLE':'HIDDEN'):''}</span></div>
      {state&&<>
        <p className="rc-muted">{customerId?'This member’s card and delivery-page access. Stamps, rewards, history and links are preserved. Reward expiry dates stay unchanged.':'Don’t worry about this part. Cheers! -Ed'}</p>
        {customerId&&!state.systemEnabled&&<p className="rc-notice">The whole system is hidden. Enabling this member will not override it.</p>}
        {!state.masterConfigured&&<p className="rc-notice">Master password setup is required before changing access.</p>}
        {!open?<button type="button" disabled={!state.masterConfigured} onClick={()=>{setOpen(true);setError('');}}>{enabled?'Disable customer access':'Re-enable customer access'}</button>:
        <form className="rc-form" onSubmit={confirm}>
          <p>{enabled?'Hide':'Restore'} {customerId?'this member’s':'ALL members’'} customer access?</p>
          <label>Master PIN / password<input aria-label="Master PIN / password" type="password" autoComplete="off" maxLength="256" value={password} disabled={busy} onChange={event=>setPassword(event.target.value)} required/></label>
          <div className="rc-actions"><button className="rc-primary" disabled={busy||!password}>{busy?'Saving...':enabled?'Confirm disable':'Confirm re-enable'}</button><button type="button" disabled={busy} onClick={()=>{setOpen(false);setPassword('');}}>Cancel</button></div>
        </form>}
      </>}
      {error&&<p className="rc-error" role="alert">{error}</p>}
      <button type="button" disabled={busy} onClick={refresh}>Refresh access status</button>
    </section>;
  }
  window.SaujanaRollCall={CustomerPanel,OrderPanel,ReportPanel,AccessControls,cardLink,reportDay,redemptionText,dailyReportText,loadDailyReport,createProof,createDailyProof};
}());
