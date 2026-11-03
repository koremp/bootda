let lastKey='',host=null,busy=false,renderVersion=0;
async function renderLinkPanel(){
 const name=document.querySelector('h1')?.textContent?.trim()||document.title;
 const key=location.href+'|'+name;if(key===lastKey)return;lastKey=key;const version=++renderVersion,renderUrl=location.href;const expectedCompanyId=location.pathname.match(/^\/companies\/(\d+)(?:\/|$)/)?.[1];
 let context;try{context=await chrome.runtime.sendMessage({type:'jobplanetLinkContext'});}catch{return;}
 if(!context?.ok||version!==renderVersion||location.href!==renderUrl)return;
 host?.remove();host=document.createElement('div');host.id='boot-da-good-job-company-link';const root=host.attachShadow({mode:'open'});
 root.innerHTML=`<style>:host{all:initial;position:fixed;right:20px;bottom:20px;z-index:2147483647;width:min(360px,calc(100vw - 40px));font:13px system-ui,sans-serif;color:#203424}section{background:white;border:1px solid #dce4e2;padding:20px;border-radius:16px;box-shadow:0 10px 45px #0003}h2{font-size:15px;margin:0 0 12px}p{font-size:12px;line-height:1.7;overflow-wrap:anywhere}small{color:#768078}button{border:1px solid #345439;background:#345439;color:#fff;border-radius:8px;padding:10px 12px;cursor:pointer;font:inherit}button:disabled{opacity:.5;cursor:wait}.close{float:right;background:white;border:0;color:#768078;padding:0 4px}button:focus-visible{outline:3px solid #a6c88e;outline-offset:2px}.spin{display:inline-block;width:10px;height:10px;border:2px solid #fff6;border-top-color:white;border-radius:50%;animation:spin .7s linear infinite;margin-right:6px}@keyframes spin{to{transform:rotate(360deg)}}</style><section><button class="close" aria-label="연결 패널 닫기">×</button><h2>붙다-굿잡 · 기업 연결</h2><p id="target"></p><p id="page"></p><small id="account"></small><p id="status" role="status"></p><button id="connect"></button></section>`;
 root.querySelector('#target').textContent='연결 대상: '+context.company;
 root.querySelector('#account').textContent='붙다-굿잡에서 확인한 계정으로 연결합니다.';
 const isCompany=/^\/companies\/\d+(?:\/|$)/.test(location.pathname),button=root.querySelector('#connect'),status=root.querySelector('#status');
 root.querySelector('#page').textContent=isCompany?'현재 기업: '+name:'검색 결과에서 해당 기업 페이지를 열어주세요.';
 button.textContent=isCompany?'이 기업 페이지 연결하기':'기업 페이지를 먼저 선택해주세요';button.disabled=!isCompany;
 root.querySelector('.close').onclick=()=>host.remove();
 button.onclick=async event=>{if(!event.isTrusted||busy)return;busy=true;button.disabled=true;button.innerHTML='<span class="spin"></span>연결 중…';status.textContent='';try{const response=await chrome.runtime.sendMessage({type:'linkJobplanetCompany',expectedCompanyId});if(response?.error)throw Error(response.error);if(!response?.ok)throw Error('연결 응답을 받지 못했습니다.');status.textContent='연결 완료 · 붙다-굿잡에서 기업 정보를 확인해주세요.';button.textContent='연결 완료';}catch(error){status.textContent=error.message||String(error);button.textContent='다시 연결하기';button.disabled=false;}finally{busy=false;void renderLinkPanel();}};
 document.body.append(host);
}
void renderLinkPanel();let timer;new MutationObserver(()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!busy)void renderLinkPanel();},200);}).observe(document.documentElement,{childList:true,subtree:true});
