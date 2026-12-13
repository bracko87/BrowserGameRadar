// Opt-in local-only homepage experiment. Not imported by the hosted application.
export function homepagePreview(html){
 const marker='<div class="home-content">';
 if(!html.includes(marker)||!html.includes('</head>'))return html;
 const toolbar='<nav class="wrap local-discovery-bar" aria-label="Homepage discovery"><div class="local-discovery-heading"><strong>Find your next game</strong><small>Explore, follow and vote.</small></div><div class="local-discovery-links"><a href="#categories">Browse genres</a><a href="#recent">Recently added</a><a href="#coming-soon">Coming soon</a><a href="#rankings">Top games</a><a href="#news">Latest news</a></div><div class="local-preview-control"><span>Local preview</span><a href="/">Original homepage</a></div></nav>';
 return html.replace('</head>','<link rel="stylesheet" href="/__homepage-preview.css"></head>').replace(marker,'<div class="home-content bgr-home-preview">'+toolbar);
}
