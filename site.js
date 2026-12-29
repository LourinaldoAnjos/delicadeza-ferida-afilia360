(function(){
"use strict";
if(window.__delicadezaSiteIniciado)return;
window.__delicadezaSiteIniciado=true;
const qs=s=>document.querySelectorAll(s);
const set=(s,v)=>qs(s).forEach(e=>e.textContent=v);
let cfg, dados;
function bloquearCompra(){
 qs(".checkout-link").forEach(a=>{
  a.setAttribute("href","#oferta");
  a.setAttribute("aria-disabled","true");
  a.addEventListener("click",e=>{e.preventDefault();alert("O checkout ainda está sendo configurado. Por favor, tente novamente mais tarde.");});
 });
}
try{
 cfg=CONFIGURACAO;
 dados=RegrasSite.validar(cfg);
}catch(e){console.error("Configuração do checkout:",e.message);bloquearCompra();return;}
const perfil=dados.perfil;
// Informações variáveis: os textos e o visual da página não dependem da plataforma.
set("[data-preco]",cfg.preco);
set("[data-preco-label]","Agora apenas");
qs("[data-preco-anterior]").forEach(e=>{e.textContent="De "+cfg.precoAnterior;e.hidden=false;});
set("[data-garantia]",cfg.garantiaDias);
set("[data-responsavel]",cfg.responsavel);
set("[data-documento]",cfg.documento);
set("[data-endereco]",cfg.enderecoComercial);
qs("[data-documento-linha]").forEach(e=>e.hidden=!cfg.documento.trim());
qs("[data-endereco-linha]").forEach(e=>e.hidden=!cfg.enderecoComercial.trim());
qs("[data-email]").forEach(e=>{e.hidden=false;e.textContent=cfg.contato;e.href="mailto:"+cfg.contato;});
qs("[data-sem-email]").forEach(e=>e.hidden=true);
set("[data-pagamento]",perfil.pagamento);
set("[data-privacidade]",perfil.privacidade);
set("[data-reembolso]",perfil.reembolso);
qs("[data-acesso]").forEach(el=>{
 const itens=RegrasSite.passos(cfg,perfil).map(texto=>{
  const li=document.createElement("li");li.textContent=texto;return li;
 });
 el.replaceChildren(...itens);
});
// A medição é inicializada na entrada; recusas anteriores continuam respeitadas.
// Não registrar aceite fictício: a chave existente conserva escolhas explícitas.
const key=cfg.chaveConsentimento;
function leitura(){try{const v=localStorage.getItem(key);return ["aceito","recusado"].includes(v)?v:null;}catch(e){return null;}}
function gravar(v){try{localStorage.setItem(key,v);}catch(e){}}
const publicado=location.protocol==="https:"&&dados.hosts.includes(location.hostname);
// UTMs nativas independentes de assinaturas, Pixel e script UTMify.
const utmNativa=cfg.ativarUtmNativa!==false;
const podeRastrear=publicado&&cfg.ativarRastreamento&&(utmNativa||!!cfg.metaPixelId||cfg.ativarUtmify);
const vendas=!!document.getElementById("vendas");
let preferencia=leitura(),iniciou=false,metaProprio=false,checkoutRegistrado=false;
const metaSrc="https://connect.facebook.net/en_US/fbevents.js";
const utmSrc="https://cdn.utmify.com.br/scripts/utms/latest.js";
function medicaoAtiva(){return podeRastrear&&preferencia!=="recusado";}
function dadosEvento(){
 return {content_name:cfg.produto,content_type:"product",currency:"BRL",value:Number(cfg.preco.replace(/[^0-9]/g,""))/100};
}
function disparar(nome,params){
 if(!medicaoAtiva()||!metaProprio||typeof window.fbq!=="function")return;
 if(params)window.fbq("track",nome,params);else window.fbq("track",nome);
}
function carregar(){
 if(iniciou||!medicaoAtiva())return;
 iniciou=true;
 // A fila oficial permite registrar eventos imediatamente, sem esperar o script remoto.
 // Se outro integrador já criou um Pixel, não o reinicialize nem duplique os eventos.
 if(/^\d+$/.test(String(cfg.metaPixelId||""))){
  if(!window.fbq&&!window._fbq&&!document.querySelector('script[src*="connect.facebook.net"][src*="fbevents.js"]')){
   const f=window;const n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments);};
   if(!f._fbq)f._fbq=n;n.push=n;n.loaded=true;n.version="2.0";n.queue=[];
   metaProprio=true;
   // Evita a configuração automática de eventos que poderia conflitar com o checkout.
   n("set","autoConfig",false,String(cfg.metaPixelId));
   n("init",String(cfg.metaPixelId));
   disparar("PageView");
   if(vendas)disparar("ViewContent",dadosEvento());
   const s=document.createElement("script");s.async=true;s.src=metaSrc;document.head.appendChild(s);
  }else console.warn("Meta Pixel já presente; inicialização duplicada evitada.");
 }
 if(cfg.ativarUtmify&&!document.querySelector('script[src="'+utmSrc+'"]')){
  const u=document.createElement("script");u.async=true;u.defer=true;u.src=utmSrc;
  cfg.atributosUtmify.forEach(x=>u.setAttribute(x,""));document.head.appendChild(u);
 }
}
function atualizarPreferencia(){
 qs("[data-cookie-choice]").forEach(b=>{
  b.disabled=false;
  b.setAttribute("aria-pressed",String(b.dataset.cookieChoice===preferencia));
 });
 set("[data-cookie-status]",preferencia==="recusado"?"Medição desativada neste navegador.":"Medição ativa.");
}
// A entrada no domínio publicado já inicia a medição, sem solicitar aceite.
// Remove o painel antigo, caso exista, sem alterar a estrutura comercial.
document.getElementById("cookie-panel")?.remove?.();
if(medicaoAtiva())carregar();

// Checkout: o destino comercial continua disponível para todas as escolhas de privacidade.
// A URL contém os parâmetros de campanha enquanto a medição estiver ativa.
// Quando houver recusa, não encaminhar identificadores publicitários.
const incoming=new URLSearchParams(location.search);
const base=dados.checkout;
// O Meta já envia nome da campanha, conjunto e anúncio. Preserva também
// placement e utm_id e preenche src com o anúncio se não vier explícito.
// Sem armazenamento adicional: parâmetros ficam na URL da sessão/navegação.
const cfgUtm={...cfg,parametrosAdicionais:[...new Set([...cfg.parametrosAdicionais,"placement","src"])]};
function origemNativa(parametros=incoming){
 const p=new URLSearchParams();
 for(const [k,v] of parametros){
  const n=k.toLowerCase();
  const valor=v.trim();
  if(!valor||/\{\{[^}]+\}\}/.test(valor)||/^(null|undefined)$/i.test(valor))continue;
  p.append(n,valor);
 }
 return p;
}
function urlNativa(extra){
 const origem=origemNativa();
 const u=RegrasSite.parametros(cfgUtm,base,origem,extra&&origemNativa(extra));
 // src é um campo auxiliar usado por alguns checkouts. Nunca substitui
 // um src explícito; utm_content continua sendo o identificador principal.
 if(!u.searchParams.get("src")&&u.searchParams.get("utm_content")){
  u.searchParams.set("src",u.searchParams.get("utm_content"));
 }
 return u;
}
function checkout(a){
 let extra;
 const permitir=medicaoAtiva();
 if(permitir){
  try{
   const atual=new URL(a.href,location.href);
   if(atual.origin===base.origin&&atual.pathname===base.pathname)extra=atual.searchParams;
  }catch(e){}
 }
 const u=permitir&&utmNativa?urlNativa(extra)
  :permitir&&cfg.ativarUtmify?RegrasSite.parametros(cfg,base,extra)
  :new URL(base.href);
 a.href=u.href;
 if(!permitir)a.setAttribute("referrerpolicy","no-referrer");else a.removeAttribute("referrerpolicy");
 a.removeAttribute("aria-disabled");
}
function atualizarCheckout(){qs(".checkout-link").forEach(checkout);}
atualizarCheckout();
for(const evento of ["pointerdown","focusin","click","auxclick"]){
 document.addEventListener(evento,e=>{
  const a=e.target.closest?.("a.checkout-link");
  if(!a)return;
  checkout(a);
  // Padrão: a plataforma registra InitiateCheckout na chegada real ao checkout.
  // Somente se essa emissão estiver desativada no checkout e confirmada pelo produtor,
  // use origemInitiateCheckout="pagina" para medir um clique real, nunca hover/foco.
  const clique=evento==="click"&&(e.button===undefined||e.button===0)||evento==="auxclick"&&e.button===1;
  if(clique&&e.isTrusted===true&&!e.defaultPrevented&&vendas&&medicaoAtiva()&&metaProprio&&!checkoutRegistrado&&cfg.origemInitiateCheckout==="pagina"){
   checkoutRegistrado=true;
   disparar("InitiateCheckout",{...dadosEvento(),num_items:1});
  }
 },true);
}
// Conserva a identificação na navegação interna.
// Não use isso para transmitir dados a terceiros quando a preferência for negativa.
const localPages=new Set(["","index","index.html","contato","contato.html","termos","termos.html","privacidade","privacidade.html"]);
qs("a:not(.checkout-link)").forEach(a=>{
 const href=a.getAttribute("href");
 if(!href||href.startsWith("#"))return;
 try{
  const u=new URL(href,location.href),caminho=u.pathname.split("/").pop();
  if(u.origin!==location.origin||!localPages.has(caminho))return;
  const novo=RegrasSite.parametros(cfgUtm,u,origemNativa());
  a.href=location.protocol==="file:"?novo.href:novo.pathname+novo.search+novo.hash;
 }catch(e){}
});
function escolher(v,{persistir=true}={}){
 if(v!==null&&!["aceito","recusado"].includes(v))return;
 preferencia=v;
 if(persistir&&v!==null)gravar(v);
 atualizarPreferencia();atualizarCheckout();
 if(v!=="recusado"){carregar();return;}
 // Revoga imediatamente antes de recarregar para descarregar os scripts opcionais.
 if(iniciou){
  if(metaProprio&&typeof window.fbq==="function")window.fbq("consent","revoke");
  location.reload();
 }
}
qs("[data-cookie-choice]").forEach(b=>b.addEventListener("click",()=>escolher(b.dataset.cookieChoice)));
window.addEventListener("storage",e=>{
 if(e.key===key||e.key===null){const v=leitura();if(v!==preferencia)escolher(v,{persistir:false});}
});
window.addEventListener("pageshow",e=>{
 if(e.persisted){const v=leitura();if(v!==preferencia)escolher(v,{persistir:false});}
});
atualizarPreferencia();
// Purchase não é disparado neste site. Pertence somente à confirmação real de pagamento no checkout.
})();
