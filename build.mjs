import {cpSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
const url=new URL(process.env.SITE_URL||(process.env.VERCEL_PROJECT_PRODUCTION_URL||process.env.VERCEL_URL?'https://'+(process.env.VERCEL_PROJECT_PRODUCTION_URL||process.env.VERCEL_URL):'http://localhost:3588')).origin;
mkdirSync('dist',{recursive:true});
for(const name of ['assets','js','style.css','credits.html'])cpSync(name,'dist/'+name,{recursive:true});
const meta=`<link rel="canonical" href="${url}/"><meta property="og:url" content="${url}/"><meta property="og:image" content="${url}/assets/share.png"><meta name="twitter:image" content="${url}/assets/share.png">`;
writeFileSync('dist/index.html',readFileSync('index.html','utf8').replace('<!-- page-url -->',meta));
writeFileSync('dist/robots.txt','User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: '+url+'/sitemap.xml\n');
writeFileSync('dist/sitemap.xml','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+url+'/</loc></url></urlset>');
