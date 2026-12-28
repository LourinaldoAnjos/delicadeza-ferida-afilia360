/* Regras compartilhadas pelo navegador e pelo build estático. */
(function(root,factory){
  const api=factory();
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.RegrasSite=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
const oficiais={kiwify:"pay.kiwify.com.br",celetus:"pay.celetus.com",afilia360:"go.afilia360.com.br"};
const hostValido=/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
const atributosPermitidos=new Set(["data-utmify-prevent-xcod-sck","data-utmify-prevent-subids","data-utmify-plus-signal","data-utmify-ignore-iframe","data-utmify-is-cartpanda","data-utmify-is-click-bank","data-utmify-is-maxweb"]);
const segredo=/^(?:authorization|token|access[_-]?token|api[_-]?key|secret|password|senha|credencial|private[_-]?key)$/i;
const pii=/^(?:e-?mail|cpf|cnpj|telefone|phone|name|nome|endereco|address|card|cartao)$/i;
const str=v=>typeof v==="string"&&v.trim().length>0;
const assert=(v,m)=>{if(!v)throw Error(m)};
const key=v=>String(v||"").trim().toLowerCase();
function validarURL(raw,label){
  let u;try{u=new URL(raw)}catch{throw Error(label+": URL inválida.")}
  assert(u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&hostValido.test(u.hostname),label+": use um endereço HTTPS válido sem credenciais.");
  return u;
}
function conferirSegredos(v){
 if(!v||typeof v!=="object")return;
 for(const [k,x] of Object.entries(v)){assert(!segredo.test(k),"Não coloque credenciais privadas no config.js.");conferirSegredos(x)}
}
function centavos(v){
 assert(typeof v==="string"&&/^R\$\s?\d+(?:\.\d{3})*,\d{2}$/.test(v),"Preço inválido; use, por exemplo, R$10,90.");
 const n=Number(v.replace(/[^0-9]/g,""));
 assert(Number.isSafeInteger(n)&&n>0,"Preço deve ser maior que zero.");
 return n;
}
function validar(c){
 assert(c&&typeof c==="object","config.js não foi carregado.");
 conferirSegredos(c);
 const id=key(c.plataforma);
 assert(c.perfis&&Object.hasOwn(c.perfis,id),"Plataforma não configurada: "+String(c.plataforma||""));
 const p=c.perfis[id];
 assert(p.verificado===true&&str(p.nome),"Perfil "+p.nome+" ainda não verificado. Complete as informações oficiais antes de ativá-lo.");
 assert(Array.isArray(p.hostsCheckout)&&p.hostsCheckout.length>0&&p.hostsCheckout.every(h=>typeof h==="string"&&hostValido.test(h)),"Hosts de checkout inválidos.");
 if(Object.hasOwn(oficiais,id))assert(p.hostsCheckout.length===1&&p.hostsCheckout[0]===oficiais[id],"Domínio incorreto para "+p.nome+".");
 assert(Array.isArray(p.instrucoes)&&p.instrucoes.length&&p.instrucoes.every(str),"Instruções de acesso incompletas.");
 for(const field of ["pagamento","privacidade","reembolso"])assert(str(p[field]),"Falta "+field+" em "+p.nome+".");
 const u=validarURL(c.checkout,"Checkout");
 assert(p.hostsCheckout.includes(u.hostname)&&u.pathname!=="/"&&!u.hash,"O checkout não pertence à plataforma "+p.nome+", falta o código da oferta ou há fragmento.");
 const seen=new Set();
 for(const [k] of u.searchParams){
  const n=key(k);
  assert(!seen.has(n)&&!segredo.test(n)&&!pii.test(n),"Parâmetro de checkout duplicado ou privado: "+k);
  seen.add(n);
 }
 assert(str(c.produto),"Nome do produto obrigatório.");
 assert(centavos(c.preco)<=centavos(c.precoAnterior),"Preço original não pode ser menor que o promocional.");
 assert(Number.isSafeInteger(c.garantiaDias)&&c.garantiaDias>=7&&c.garantiaDias<=365,"Confira o prazo de garantia.");
 assert(str(c.responsavel)&&typeof c.documento==="string"&&typeof c.enderecoComercial==="string","Confira os dados do fornecedor.");
 assert(typeof c.contato==="string"&&/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(c.contato),"E-mail de atendimento inválido.");
 assert(typeof c.metaPixelId==="string"&&(c.metaPixelId===""||/^\d{10,25}$/.test(c.metaPixelId)),"ID Meta Pixel inválido.");
 assert(["checkout","pagina"].includes(c.origemInitiateCheckout??"checkout"),"Origem de InitiateCheckout inválida: use checkout ou pagina.");
 assert(typeof c.ativarRastreamento==="boolean"&&typeof c.ativarUtmify==="boolean","Configurações de rastreamento devem ser true/false.");
 assert(Array.isArray(c.atributosUtmify)&&c.atributosUtmify.every(x=>atributosPermitidos.has(x)),"Atributo UTMify inválido.");
 assert(Array.isArray(c.parametrosAdicionais)&&c.parametrosAdicionais.every(x=>typeof x==="string"&&/^[a-z][a-z0-9_-]{0,39}$/.test(x)&&!segredo.test(x)&&!pii.test(x)),"Parâmetros de rastreamento inválidos.");
 assert(str(c.chaveConsentimento)&&/^[a-z0-9_-]{3,100}$/i.test(c.chaveConsentimento),"Chave de consentimento inválida.");
 const dominio=validarURL(c.dominio,"Domínio");
 assert(dominio.pathname==="/"&&!dominio.search&&!dominio.hash,"O domínio deve ser a origem do site.");
 assert(Array.isArray(c.hostsRastreamentoAdicionais)&&c.hostsRastreamentoAdicionais.every(h=>typeof h==="string"&&hostValido.test(h)&&!h.endsWith(".pages.dev")&&!h.endsWith(".netlify.app")),"Host adicional de rastreamento inválido (prévias não são autorizadas).");
 assert(typeof c.dadosFornecedorEOfertaConferidos==="boolean","dadosFornecedorEOfertaConferidos deve ser true/false.");
 return {id,perfil:p,checkout:u,dominio,hosts:[dominio.hostname,...c.hostsRastreamentoAdicionais]};
}
function passos(c,perfil){return perfil.instrucoes.map(x=>x.replaceAll("{produto}",c.produto))}
function parametros(c,base,...origens){
 const result=new URL(base.href||base);
 const seen=new Set([...result.searchParams.keys()].map(key));
 const allow=new Set(c.parametrosAdicionais);
 for(const origem of origens){
  if(!origem)continue;
  for(const [nome,valor] of origem){
   const n=key(nome);
   if(!seen.has(n)&&(allow.has(n)||/^utm_[a-z0-9_]{1,35}$/.test(n))&&valor.length<=2048&&!/[\u0000-\u001f\u007f]/.test(valor)){
    result.searchParams.append(n,valor);seen.add(n);
   }
  }
 }
 return result;
}
return {validar,passos,parametros};
});
