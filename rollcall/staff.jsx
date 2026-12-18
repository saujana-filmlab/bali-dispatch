(function(){
  const {useState,useEffect,useRef}=React;
  const AUTH='saujana-auth',KEY='saujana-contact-sheets-admin-key';
  const DEVICE='saujana-roll-call-session';
  const remembered=()=>{try{return localStorage.getItem(DEVICE)||'';}catch{return '';}};
  const remember=token=>{try{if(token)localStorage.setItem(DEVICE,token);else localStorage.removeItem(DEVICE);}catch{}};
  const ENDPOINT=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?'/api':'https://bali-dispatch-api.saujanalab-bali.workers.dev';
  const appearances=['safelight','original','daylight'];
  function OfficeIcon({name,size=16}){
    const nodes=window.lucide?.icons?.[name]||[];
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{nodes.map(([tag,attrs],index)=>React.createElement(tag,{...attrs,key:index}))}</svg>;
  }
  async function api(action,data={}){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    try{
      const response=await fetch(`${ENDPOINT}?action=${encodeURIComponent(action)}`,{
        method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal:controller.signal,
        body:JSON.stringify({...((remembered()&&!data.adminKey)?{rollCallSession:remembered()}:{adminKey:sessionStorage.getItem(KEY)||''}),...data})
      });
      const result=await response.json();
      if(response.status===401){remember('');window.dispatchEvent(new Event('roll-call-sign-in-required'));}
      if(!response.ok||result?.error)throw Error(result?.error||'Could not connect. Try again.');
      return result;
    }catch(error){if(error.name==='AbortError')throw Error('Connection timed out. Please try again.');throw error;}
    finally{clearTimeout(timer);}
  }
  function App(){
    const [appearance,setAppearance]=useState(()=>{
      const saved=localStorage.getItem('roll-call-office-appearance')||localStorage.getItem('dispatch-refresh-appearance');
      return appearances.includes(saved)?saved:'safelight';
    });
    const [signedIn,setSignedIn]=useState(!!remembered()||(sessionStorage.getItem(AUTH)==='1'&&!!sessionStorage.getItem(KEY)));
    const [password,setPassword]=useState(''),[loginBusy,setLoginBusy]=useState(false),[loginError,setLoginError]=useState('');
    const [search,setSearch]=useState(''),[membersOnly,setMembersOnly]=useState(false),[offset,setOffset]=useState(0);
    const [result,setResult]=useState({customers:[],total:0}),[loading,setLoading]=useState(false),[error,setError]=useState('');
    const [selected,setSelected]=useState(null),[revision,setRevision]=useState(0),[officeView,setOfficeView]=useState('customers');
    const sequence=useRef(0),searchInput=useRef(null),sessionEpoch=useRef(0);
    useEffect(()=>{document.documentElement.dataset.appearance=appearance;localStorage.setItem('roll-call-office-appearance',appearance);},[appearance]);
    useEffect(()=>{
      const epoch=sessionEpoch.current;
      const expired=()=>{sessionEpoch.current++;sessionStorage.removeItem(KEY);sessionStorage.removeItem(AUTH);setSignedIn(false);setSelected(null);setOfficeView('customers');setResult({customers:[],total:0});setLoginError('Please sign in again.');};
      window.addEventListener('roll-call-sign-in-required',expired);
      const renewal=remembered()?api('verifyRollCallStaff'):sessionStorage.getItem(KEY)?api('verifyContactSheetAdmin',{rememberRollCall:true}):null;
      renewal?.then(result=>{if(epoch===sessionEpoch.current)remember(result.rollCallSession);}).catch(()=>{});
      return()=>{sessionEpoch.current++;window.removeEventListener('roll-call-sign-in-required',expired);};
    },[]);
    useEffect(()=>{
      if(!signedIn)return;
      const current=++sequence.current;
      setLoading(true);setError('');
      const timer=setTimeout(async()=>{
        try{const value=await api('getRollCallCustomers',{search,membersOnly,offset});if(current===sequence.current)setResult(value);}
        catch(error){if(current===sequence.current)setError(error.message);}
        finally{if(current===sequence.current)setLoading(false);}
      },180);
      return()=>{clearTimeout(timer);sequence.current++;};
    },[signedIn,search,membersOnly,offset,revision]);
    async function login(event){
      event.preventDefault();if(loginBusy)return;setLoginBusy(true);setLoginError('');
      try{const result=await api('verifyContactSheetAdmin',{adminKey:password,rememberRollCall:true});remember(result.rollCallSession);sessionStorage.setItem(KEY,password);sessionStorage.setItem(AUTH,'1');setPassword('');setSignedIn(true);}
      catch(error){setLoginError(error.message);}
      finally{setLoginBusy(false);}
    }
    function logout(){sessionEpoch.current++;remember('');sessionStorage.removeItem(KEY);sessionStorage.removeItem(AUTH);setSelected(null);setOfficeView('customers');setResult({customers:[],total:0});setSignedIn(false);}
    function tabKey(event){
      const keys={ArrowLeft:officeView==='customers'?'roll-call':'customers',ArrowRight:officeView==='customers'?'roll-call':'customers',Home:'customers',End:'roll-call'};
      const next=keys[event.key];
      if(!next)return;
      event.preventDefault();setOfficeView(next);document.getElementById('office-tab-'+next)?.focus();
    }
    function selectCustomer(customer){
      setSelected(customer);setOfficeView('roll-call');
      requestAnimationFrame(()=>document.getElementById('office-tab-roll-call')?.focus());
    }
    return <>
      <header className="phone-header"><div className="phone-header-inner">
        <a href="./" className="phone-brand" aria-label="Roll Call Office home"><img src={appearance==='daylight'?'../refresh/brand/lockup-light.png':'../refresh/brand/lockup-dark.png'} alt="Saujana Film Lab / Darkroom Dispatch"/></a>
        <div className="phone-header-actions">
          <select aria-label="Office appearance" value={appearance} onChange={event=>setAppearance(event.target.value)}><option value="safelight">Safelight</option><option value="original">Original</option><option value="daylight">Daylight</option></select>
          <a className="phone-dispatch" href="../"><OfficeIcon name="ArrowLeft" size={14}/>Dispatch</a>
        </div>
      </div></header>
      {!signedIn?<main className="phone-login"><p className="phone-eyebrow">BALI / STAFF ACCESS</p><h1>Roll Call Office</h1><form onSubmit={login}><label htmlFor="passcode">Dispatch passcode</label><input autoComplete="current-password" id="passcode" type="password" value={password} onChange={event=>setPassword(event.target.value)} required/>{loginError&&<p role="alert">{loginError}</p>}<button className="phone-primary" disabled={loginBusy}>{loginBusy?'Checking...':'Enter Roll Call Office'}<OfficeIcon name="ArrowRight"/></button></form></main>:
      <main className="phone-main">
        <div className="phone-office-title"><p className="phone-eyebrow">CANGGU FILM CLUB / BALI</p><h1>Roll Call Office</h1></div>
        <div className="phone-office-tabs" role="tablist" aria-label="Office views">{[['customers','Customers'],['roll-call','Roll Call']].map(([key,label])=>
          <button type="button" key={key} role="tab" id={'office-tab-'+key} aria-controls={'office-panel-'+key} aria-selected={officeView===key}
            tabIndex={officeView===key?0:-1} onClick={()=>setOfficeView(key)} onKeyDown={tabKey}>{label}</button>)}</div>
        <section role="tabpanel" id="office-panel-customers" aria-labelledby="office-tab-customers" hidden={officeView!=='customers'} className="phone-registry">
          <div className="phone-toolbar"><label className="phone-search" htmlFor="customer-search"><OfficeIcon name="Search"/><input ref={searchInput} id="customer-search" type="search" autoComplete="off" placeholder="Name, email or member number" aria-label="Find customer" value={search} onChange={event=>{setSearch(event.target.value);setOffset(0);}}/></label><button className="phone-icon" aria-label="Refresh customers" title="Refresh customers" onClick={()=>setRevision(value=>value+1)}><OfficeIcon name="RefreshCw"/></button></div>
          <div className="phone-title"><div className="phone-filters" role="group" aria-label="Customer filter"><button aria-pressed={!membersOnly} onClick={()=>{setMembersOnly(false);setOffset(0);}}>All customers</button><button aria-pressed={membersOnly} onClick={()=>{setMembersOnly(true);setOffset(0);}}>Roll Call members</button></div><div className="phone-results" role="status">{loading?'Loading...':`${result.total} ${result.total===1?'customer':'customers'}`}</div></div>
          {error?<div className="phone-error" role="alert">{error}<button onClick={()=>setRevision(value=>value+1)}>Try again</button></div>:<ul className="phone-customers" aria-busy={loading}>{!loading&&result.customers.map(customer=><li key={customer.id}><button onClick={()=>selectCustomer(customer)}><span className="phone-avatar" aria-hidden="true"><OfficeIcon name="ContactRound"/></span><span className="phone-customer"><strong>{customer.name}</strong><span className="phone-email">{customer.email||'No email recorded'}</span></span><span className={customer.memberNumber?'phone-member-id':'phone-not-enrolled'}>{customer.memberNumber||'Not enrolled'}</span><OfficeIcon name="ChevronRight" size={16}/></button></li>)}</ul>}
          {!loading&&!error&&!result.customers.length&&<p className="phone-empty">No customers found.</p>}
          {result.total>100&&<nav className="phone-pagination" aria-label="Customer pages"><button disabled={offset===0||loading} onClick={()=>setOffset(Math.max(0,offset-100))}>Previous</button><span>{offset+1}–{Math.min(offset+100,result.total)}</span><button disabled={offset+100>=result.total||loading} onClick={()=>setOffset(offset+100)}>Next</button></nav>}
        </section>
        <section role="tabpanel" id="office-panel-roll-call" aria-labelledby="office-tab-roll-call" hidden={officeView!=='roll-call'} className="phone-member">
          {selected?<><SaujanaRollCall.CustomerPanel key={selected.id} customer={selected} api={api} office/><SaujanaRollCall.AccessControls key={'access:'+selected.id} customerId={selected.id} api={api}/></>:<p className="phone-empty">Select a customer in the Customers tab.</p>}
        </section>
        <details className="rc-disclosure"><summary>System controls</summary><SaujanaRollCall.AccessControls api={api}/></details>
        <footer className="phone-footer"><span>ROLL CALL OFFICE <span aria-hidden="true">/</span> BALI</span><button onClick={logout}>Sign out</button></footer>
      </main>}
    </>;
  }
  ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
})();
