import test from "node:test";
import assert from "node:assert/strict";
import { homepagePreview } from "../scripts/homepage-preview.mjs";
const html='<!doctype html><html><head><title>Radar</title></head><body><section class="hero">Hero 13 games</section><div class="home-content"><section id="game-of-the-day">Featured</section><section id="rankings">Top games</section><section class="home-promotions-band">Existing ad</section><section id="categories">Genres</section><section id="recent">Recent <form>Vote</form></section><section id="coming-soon">Upcoming</section><section id="news">News</section></div></body></html>';
test("preview adds only scoped style and navigation, preserving all original content and order",()=>{
 const out=homepagePreview(html);
 assert.match(out,/href="\/__homepage-preview.css"/);
 assert.match(out,/class="home-content bgr-home-preview"/);
 for(const id of ["categories","recent","coming-soon","rankings","news"])assert.ok(out.includes('href="#'+id+'"'));
 assert.match(out,/href="\/">Original homepage/);
 const restored=out.replace('<link rel="stylesheet" href="/__homepage-preview.css">','').replace(/<nav class="wrap local-discovery-bar"[\s\S]*?<\/nav>/,'').replace('class="home-content bgr-home-preview"','class="home-content"');
 assert.equal(restored,html);
});
test("unexpected HTML is unchanged",()=>assert.equal(homepagePreview("<html>Other page</html>"),"<html>Other page</html>"));
