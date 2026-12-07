// Qads liquid look — the promise made before the page's first paint (inline script in
// app/qads/page.tsx): "liquid will pour into the wordmark", so its CSS fallback text must not flash
// first (qads-liquid.css hides it under html[data-qlq]). Only the hero stage is hidden: every other
// heading shows its CSS text until its metal is drawn, ahead of time. Kept only when the browser can
// do WebGL2 and motion is allowed; withdrawn by itself after 4 s if the wordmark never poured (broken
// script, no GPU), so it can never stay invisible. Plain module: the server page imports the string.

export const LIQUID_PROMISE_SCRIPT =
  "try{var d=document.documentElement;if(window.WebGL2RenderingContext&&d.dataset.motion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){d.dataset.qlq='1';setTimeout(function(){if(!document.querySelector('[data-scene=hero][data-liquid-on]'))delete d.dataset.qlq},4000)}}catch(e){}"
