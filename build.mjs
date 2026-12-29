import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import regras from './regras.js';

const ROOT=fileURLToPath(new URL('.',import.meta.url));
const PAGES=['index.html','contato.html','termos.html','privacidade.html'];
const TEXT_MAP={preco:'preco',garantia:'garantiaDias',responsavel:'responsavel',documento:'documento',endereco:'enderecoComercial'};
const esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
export async function lerConfig(file=path.join(ROOT,'config.js')){
 const content=await fs.readFile(file,'utf8');
 const match=content.match(/^(?:\s*\/\/[^\n]*\n)*\s*const CONFIGURACAO\s*=\s*(\{[\s\S]*\})\s*;?\s*$/);
 if(!match)throw Error('config.js inválido: mantenha o formato const CONFIGURACAO = { ... };');
 try{return JSON.parse(match[1]);}catch(e){throw Error('config.js inválido: confira as aspas, vírgulas e os valores. '+e.message);}
}
function substituirTexto(s,attribute,value){
 const rx=new RegExp('(<([a-z0-9]+)\\s[^>]*\\bdata-'+attribute+'(?=[\\s=>])[^>]*>)[\\s\\S]*?(</\\2>)','g');
 return s.replace(rx,(_,a,_tag,b)=>a+esc(value)+b);
}
function seo(html,file,c,d){
 const canonical=new URL(file==='index.html'?'/':'/'+file.replace(/\.html$/,''),d.dominio).href;
 const isHome=file==='index.html';
 const title=isHome?c.produto+' — Livro Digital por '+c.preco:html.match(/<title>([^<]+)<\/title>/)?.[1];
 const desc=isHome?c.descricaoSeo:html.match(/<meta name="description" content="([^"]*)"/)?.[1];
 if(isHome){
  html=html.replace(/<title>[^<]*<\/title>/,'<title>'+esc(title)+'</title>');
  html=html.replace(/<meta name="description" content="[^"]*"/,'<meta name="description" content="'+esc(desc)+'"');
 }
 const tags=[
  '<link rel="canonical" href="'+esc(canonical)+'">',
  '<meta name="author" content="'+esc(c.autor)+'">',
  '<meta property="og:locale" content="pt_BR">',
  '<meta property="og:type" content="'+'website'+'">',
  '<meta property="og:title" content="'+esc(title)+'">',
  '<meta property="og:description" content="'+esc(desc)+'">',
  '<meta property="og:url" content="'+esc(canonical)+'">',
  '<meta property="og:image" content="'+esc(new URL('img/capa.webp',d.dominio).href)+'">',
  '<meta property="og:image:width" content="756">',
  '<meta property="og:image:height" content="1344">',
  '<meta name="twitter:card" content="summary">'
 ];
 if(isHome){
  // Apenas informações documentadas do livro; não criar avaliações ou notas artificiais.
  const data={"@context":"https://schema.org","@type":"Book","name":c.produto,"author":{"@type":"Person","name":c.autor},"description":c.descricaoSeo,"inLanguage":"pt-BR","bookFormat":"https://schema.org/EBook","url":canonical,"image":new URL('img/capa.webp',d.dominio).href};
  tags.push('<script type="application/ld+json">'+JSON.stringify(data).replace(/</g,'\\u003c')+'</script>');
 }
 return html.replace('</head>',tags.join('\n')+'\n</head>');
}
function render(s,c,d){
 s=s.replaceAll('class="cta checkout-link" href="#oferta" aria-disabled="true"','class="cta checkout-link" href="'+esc(d.checkout.href)+'"');
 for(const [attribute,field] of Object.entries(TEXT_MAP))s=substituirTexto(s,attribute,c[field]);
 s=substituirTexto(s,'preco-anterior','De '+c.precoAnterior);
 s=substituirTexto(s,'pagamento',d.perfil.pagamento);
 s=substituirTexto(s,'privacidade',d.perfil.privacidade);
 s=substituirTexto(s,'reembolso',d.perfil.reembolso);
 s=s.replace(/(<ol data-acesso>)[\s\S]*?(<\/ol>)/,(_,a,b)=>a+'\n  '+regras.passos(c,d.perfil).map(x=>'<li>'+esc(x)+'</li>').join('\n  ')+'\n'+b);
 s=s.replace(/(<a data-email href=")mailto:[^"]*("[^>]*>)[^<]*(<\/a>)/g,(_,a,b,z)=>a+'mailto:'+esc(c.contato)+b+esc(c.contato)+z);
 if(c.documento.trim())s=s.replaceAll('data-documento-linha hidden','data-documento-linha');
 if(c.enderecoComercial.trim())s=s.replaceAll('data-endereco-linha hidden','data-endereco-linha');
 return s;
}
export async function gerar(c,out,{producao=false}={}){
 const d=regras.validar(c);
 if(typeof c.autor!=='string'||!c.autor.trim()||typeof c.descricaoSeo!=='string'||!c.descricaoSeo.trim())throw Error('Preencha autor e descricaoSeo em config.js.');
 const avisos=[];
 if(!c.documento.trim()||!c.enderecoComercial.trim())avisos.push('Complete os dados públicos aplicáveis do fornecedor (documento e endereço comercial), que vieram vazios no ZIP original.');
 else if(!/^(?:\d{11}|\d{14})$/.test(c.documento.replace(/[.\/-]/g,'')))avisos.push('Confira o formato de CPF/CNPJ do fornecedor.');
 if(!c.dadosFornecedorEOfertaConferidos)avisos.push('Confira a oferta, garantia, identificação do fornecedor e integrações e marque dadosFornecedorEOfertaConferidos: true.');
 if(producao&&avisos.length)throw Error('Publicação bloqueada:\n- '+avisos.join('\n- '));
 await fs.mkdir(out,{recursive:true});
 // URLs de ícones versionadas pelo conteúdo, com nomes novos a cada mudança.
 const icons=['img/favicon.ico','img/favicon-32.png','img/favicon-180.png'];
 const iconNames=[];
 for(const file of icons){
  const bytes=await fs.readFile(path.join(ROOT,file));
  const version=createHash('sha256').update(bytes).digest('hex').slice(0,12);
  const ext=path.extname(file);
  const fingerprint=file.slice(0,-ext.length)+'.'+version+ext;
  await fs.mkdir(path.dirname(path.join(out,fingerprint)),{recursive:true});
  await fs.writeFile(path.join(out,fingerprint),bytes);
  iconNames.push([file,fingerprint]);
 }
 // Fallbacks para navegadores que consultam o ícone diretamente na raiz.
 await fs.copyFile(path.join(ROOT,'img/favicon.ico'),path.join(out,'favicon.ico'));
 await fs.copyFile(path.join(ROOT,'img/favicon-180.png'),path.join(out,'apple-touch-icon.png'));
 const siteVersion=createHash('sha256').update(await fs.readFile(path.join(ROOT,'site.js'))).digest('hex').slice(0,12);
 for(const f of PAGES){
  let html=seo(render(await fs.readFile(path.join(ROOT,f),'utf8'),c,d),f,c,d);
  for(const [file,fingerprint] of iconNames)html=html.replaceAll('href="/'+file+'"','href="/'+fingerprint+'"');
  html=html.replace('src="site.js"','src="site.js?v='+siteVersion+'"');
  if(!producao)html=html.replace('</head>','<meta name="robots" content="noindex, nofollow">\n</head>');
  if(f==='index.html'&&(html.match(/class="cta checkout-link" href="/g)||[]).length!==3)throw Error('Quantidade inesperada de botões de compra.');
  if(f==='contato.html'&&/<a\b[^>]*\bhref="https?:\/\/[^"]+"/i.test(html))throw Error('Contato não deve ter links externos de navegação.');
  await fs.writeFile(path.join(out,f),html);
 }
 for(const f of ['site.js','regras.js'])await fs.copyFile(path.join(ROOT,f),path.join(out,f));
 await fs.writeFile(path.join(out,'config.js'),'const CONFIGURACAO = '+JSON.stringify(c,null,2).replace(/</g,'\\u003c')+';\n');
 await fs.cp(path.join(ROOT,'img'),path.join(out,'img'),{recursive:true});
 const host=d.dominio.href;
 const robots=producao?'User-agent: *\nAllow: /\nSitemap: '+new URL('sitemap.xml',host).href+'\n':'User-agent: *\nAllow: /\n';
 await fs.writeFile(path.join(out,'robots.txt'),robots);
 if(producao){
  const urls=PAGES.map(f=>new URL(f==='index.html'?'/':'/'+f.replace(/\.html$/,''),host).href);
  await fs.writeFile(path.join(out,'sitemap.xml'),'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(u=>'  <url><loc>'+esc(u)+'</loc></url>').join('\n')+'\n</urlset>\n');
 }
 const headers='/favicon.ico\n  Cache-Control: no-cache\n/apple-touch-icon.png\n  Cache-Control: no-cache\n/site.js\n  Cache-Control: no-cache\n/img/*\n  Cache-Control: public, max-age=86400\n/config.js\n  Cache-Control: no-cache\n/*\n  X-Content-Type-Options: nosniff\n'+(!producao?'  X-Robots-Tag: noindex, nofollow\n':'');
 await fs.writeFile(path.join(out,'_headers'),headers);
 await fs.writeFile(path.join(out,'404.html'),'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Página não encontrada</title><h1>Página não encontrada</h1><p><a href="/">Voltar à página do livro</a></p></html>');
 return {plataforma:d.perfil.nome,avisos};
}
async function main(){
 const opts=process.argv.slice(2);if(opts.some(x=>x!=='--producao'))throw Error('Opção inválida.');
 const tmp=await fs.mkdtemp(path.join(ROOT,'.dist-build-'));
 try{
  const r=await gerar(await lerConfig(),tmp,{producao:opts.includes('--producao')&&(!process.env.CF_PAGES_BRANCH||process.env.CF_PAGES_BRANCH==='main')});
  await fs.rm(path.join(ROOT,'dist'),{force:true,recursive:true});
  await fs.rename(tmp,path.join(ROOT,'dist'));
  for(const aviso of r.avisos)console.warn('ATENÇÃO: '+aviso);
  console.log('Site gerado em dist/ — '+r.plataforma+'.');
 }finally{await fs.rm(tmp,{force:true,recursive:true});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exitCode=1;});
