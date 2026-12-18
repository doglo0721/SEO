import {mkdir,readFile,writeFile} from 'node:fs/promises';
import articles, {photos} from './articles.mjs';

const origin='https://fuqi-records-1118.yushy535300.chatgpt.site';
const brand='黑曼巴先生';
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const route=slug=>'/knowledge/'+slug;
const root='dist/client';
const cover=key=>{
  const photo=photos[key];
  return `<img src="${photo.src}" width="${photo.width}" height="${photo.height}" alt="${photo.alt}" loading="lazy" decoding="async">`;
};
const credit=key=>{
  const photo=photos[key];
  return `${escape(photo.author)}／Wikimedia Commons · ${escape(photo.license)}${photo.licenseUrl?'（'+escape(photo.licenseUrl)+'）':''}`;
};

export async function buildKnowledge() {
  const notes=await readFile('dist/notes.html','utf8');
  const header=notes.match(/<header>.*?<\/header>/s)[0].replaceAll(/href="(?!\/)/g,'href="/');
  const footer=notes.match(/<footer>.*?<\/footer>/s)[0];
  await mkdir(root+'/knowledge',{recursive:true});
  for (const [slug,title,description,category,source,sections,photo] of articles) {
    const path=route(slug);
    const canonical=origin+path;
    const pageTitle=title+'｜'+brand;
    const related=articles.filter(row=>row[0]!==slug);
    const structuredData={
      '@context':'https://schema.org','@type':'Article',headline:title,description,inLanguage:'zh-Hant',
      mainEntityOfPage:canonical,citation:source[1],image:photos[photo].src,publisher:{'@type':'Organization',name:brand,url:origin+'/about'}
    };
    const content=sections.map(([heading,body])=>'<section><h2>'+escape(heading)+'</h2><p>'+escape(body)+'</p></section>').join('');
    const evidence=`<figure>${cover(photo)}<figcaption>配圖 ${credit(photo)}</figcaption></figure>`;
    const html=`<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(pageTitle)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="article">
<meta property="og:image" content="${photos[photo].src}">
<meta property="og:title" content="${escape(pageTitle)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="zh_TW">
<script type="application/ld+json">${JSON.stringify(structuredData)}</script>
<link rel="icon" href="/art/portrait.png">
<link rel="stylesheet" href="/base.css">
<link rel="stylesheet" href="/studio.css?v=4">
<link rel="stylesheet" href="/knowledge.css?v=2">
<script src="/app.js?v=4" defer></script><script src="/experience.js?v=4" defer></script><script src="/chest-model.js?v=2" defer></script>
</head>
<body>
${header}
<main class="wrap inner-page"><article class="lesson knowledge-article">
<nav aria-label="麵包屑"><a href="/notes">百家樂知識</a> <span aria-hidden="true">／</span> ${escape(category)}</nav>
<h1>${escape(title)}</h1><p class="knowledge-description">${escape(description)}</p>
${evidence}${content}
<section><h2>資料來源</h2><p>${escape(source[0])}</p></section>
<section><h2>延伸閱讀</h2><ul>${related.map(row=>'<li><a href="'+route(row[0])+'">'+escape(row[1])+'</a></li>').join('')}</ul><p><a href="/quiz">開啟隨堂小考</a></p></section>
</article></main>
${footer}</body></html>`;
    await writeFile(root+path+'.html',html);
  }
  const groups=[...new Set(articles.map(row=>row[3]))].map(category=>{
    const cards=articles.filter(row=>row[3]===category).map(([slug,title,description,,,,photo])=>
      `<article class="lesson"><figure>${cover(photo)}<figcaption>${credit(photo)}</figcaption></figure><h3><a href="${route(slug)}">${escape(title)}</a></h3><p>${escape(description)}</p></article>`);
    return `<section><h2>${category}</h2><div class="knowledge-grid">${cards.join('')}</div></section>`;
  }).join('');

  await writeFile(root+'/notes.html',notes.replace('<!-- knowledge-articles -->',groups));
  const urls=['/','/records','/daily','/about','/notes','/quiz',...articles.map(row=>route(row[0]))];
  await writeFile(root+'/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(path=>'  <url><loc>'+origin+path+'</loc></url>').join('\n')+'\n</urlset>\n');
}
