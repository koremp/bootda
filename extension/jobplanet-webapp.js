// The web app supplies a company label, never an account id or a credential.
document.addEventListener('click',async event=>{
 const link=event.target instanceof Element?event.target.closest('a[data-boot-da-company],a[data-boot-da-good-job-company],a[data-job-ledger-company]'):null;
 if(!link||event.button!==0||!event.isTrusted)return;
 const company=link.getAttribute('data-boot-da-company')||link.getAttribute('data-boot-da-good-job-company')||link.getAttribute('data-job-ledger-company');if(!company)return;
 event.preventDefault();
 try{const response=await chrome.runtime.sendMessage({type:'startJobplanetLink',company});if(response?.error)throw Error(response.error);if(!response?.ok)throw Error('확장을 새로고침해주세요.');}
 catch(error){let notice=document.getElementById('boot-da-link-notice');if(!notice){notice=document.createElement('div');notice.id='boot-da-link-notice';notice.setAttribute('role','alert');Object.assign(notice.style,{position:'fixed',bottom:'24px',right:'24px',zIndex:'2147483647',maxWidth:'360px',background:'#fff',border:'1px solid #dce4e2',borderRadius:'12px',padding:'20px',boxShadow:'0 8px 30px #0002',fontSize:'14px',color:'#203424'});document.body.append(notice);}notice.textContent=error.message||String(error);setTimeout(()=>notice.remove(),8000);}
},true);
