/**
 * Shared zero-dependency runtime helpers for Anchor's Website Builder features:
 * - Semantic HTML tags
 * - Modern Framer/Webflow-style CSS + IntersectionObserver animations (~1.5KB runtime)
 *   with bulletproof visibility checks so elements NEVER get stuck at opacity: 0
 * - No-code click interactions (smooth FAQ accordions with chevron rotation, modals,
 *   variation switch, smooth anchor scrolling)
 * - Mobile export hints & slug helpers
 */

export const SEMANTIC_TAGS = [
  "div",
  "header",
  "nav",
  "main",
  "section",
  "article",
  "aside",
  "footer",
  "form",
  "ul",
  "li",
];

export const ANIMATION_TRIGGERS = [
  { id: "scroll", label: "On Scroll" },
  { id: "parallax", label: "Parallax (Scroll)" },
  { id: "load", label: "On Load" },
  { id: "loop", label: "Loop" },
];

export const ANIMATION_PRESETS = [
  { id: "fade-up", label: "Slide Up" },
  { id: "fade-down", label: "Slide Down" },
  { id: "fade-left", label: "Slide Left" },
  { id: "fade-right", label: "Slide Right" },
  { id: "fade-in", label: "Fade In" },
  { id: "scale-in", label: "Scale In (Pop)" },
  { id: "blur-reveal", label: "Blur Reveal" },
  { id: "clip-wipe", label: "Clip Wipe" },
  { id: "parallax-y", label: "Parallax Vertical (Scroll)" },
  { id: "parallax-x", label: "Parallax Horizontal (Scroll)" },
  { id: "parallax-scale", label: "Parallax Zoom (Scroll)" },
  { id: "parallax-rotate", label: "Parallax Tilt (Scroll)" },
  { id: "scroll-scrub", label: "Scroll Scrub (GSAP)" },
  { id: "gsap-reveal", label: "GSAP Stagger / Motion" },
  { id: "gradient-shift", label: "Animated Gradient (Loop)" },
  { id: "shimmer", label: "Shimmer Sheen (Loop)" },
  { id: "glow-pulse", label: "Glow Aura (Loop)" },
  { id: "ken-burns", label: "Ken Burns Zoom (Loop)" },
  { id: "spin-slow", label: "Orbit Spin (Loop)" },
  { id: "float", label: "Float (Loop)" },
  { id: "pulse", label: "Pulse (Loop)" },
  { id: "marquee", label: "Marquee (Loop)" },
];

export const GSAP_EASINGS = [
  { id: "power2.out", label: "Power2 Out" },
  { id: "power3.out", label: "Power3 Out" },
  { id: "power4.out", label: "Power4 Out" },
  { id: "expo.out", label: "Expo Out" },
  { id: "back.out(1.7)", label: "Back Spring" },
  { id: "elastic.out(1, 0.4)", label: "Elastic" },
  { id: "sine.inOut", label: "Sine In-Out" },
  { id: "none", label: "Linear (Scrub)" },
];

export const ANIMATION_EASINGS = [
  { id: "cubic-bezier(0.22, 1, 0.36, 1)", label: "Smooth Out" },
  { id: "cubic-bezier(0.34, 1.56, 0.64, 1)", label: "Spring" },
  { id: "cubic-bezier(0.16, 1, 0.3, 1)", label: "Expo Out" },
  { id: "ease-in-out", label: "Ease In-Out" },
  { id: "ease-out", label: "Ease Out" },
  { id: "linear", label: "Linear" },
];

export const INTERACTION_ACTIONS = [
  { id: "toggle_visibility", label: "Toggle Visibility" },
  { id: "show", label: "Show Layer" },
  { id: "hide", label: "Hide Layer" },
  { id: "open_modal", label: "Open Modal" },
  { id: "close_modal", label: "Close Modal" },
  { id: "switch_variation", label: "Switch Variation" },
];

export function slugifyPageName(name = "") {
  const s = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return s || "page";
}

const LOOP_PRESETS = new Set([
  "float",
  "pulse",
  "marquee",
  "gradient-shift",
  "shimmer",
  "glow-pulse",
  "ken-burns",
  "spin-slow",
]);
const PARALLAX_PRESETS = new Set(["parallax-y", "parallax-x", "parallax-scale", "parallax-rotate"]);
const GSAP_PRESETS = new Set(["scroll-scrub", "gsap-reveal"]);

export function normalizeAnimation(raw) {
  if (!raw || typeof raw !== "object") return null;
  const preset = ANIMATION_PRESETS.some((p) => p.id === raw.preset) ? raw.preset : "fade-up";
  const trigger =
    raw.trigger === "load" || raw.trigger === "scroll" || raw.trigger === "loop" || raw.trigger === "parallax"
      ? raw.trigger
      : PARALLAX_PRESETS.has(preset) || preset === "scroll-scrub"
        ? "parallax"
        : LOOP_PRESETS.has(preset)
          ? "loop"
          : "scroll";
  const rawSpeed = Number(raw.speed);
  const speed = Number.isFinite(rawSpeed) ? Math.max(-2.5, Math.min(2.5, rawSpeed)) : 0.35;
  const direction = raw.direction === "ltr" || raw.direction === "left-to-right" ? "ltr" : "rtl";
  const numOr = (v, fb) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : fb);
  return {
    enabled: raw.enabled !== false,
    trigger,
    preset,
    duration: Math.max(80, Math.min(300000, Number(raw.duration) || (trigger === "loop" ? (preset === "gradient-shift" ? 8000 : preset === "ken-burns" ? 14000 : preset === "spin-slow" ? 18000 : 3200) : 650))),
    delay: Math.max(0, Math.min(5000, Number(raw.delay) || 0)),
    stagger: Math.max(0, Math.min(1000, Number(raw.stagger) || 0)),
    easing: typeof raw.easing === "string" && raw.easing.trim() ? raw.easing.trim() : "cubic-bezier(0.22, 1, 0.36, 1)",
    distance: raw.distance != null ? Number(raw.distance) : 24,
    speed,
    direction,
    once: raw.once !== false,
    // GSAP / ScrollTrigger properties
    useGsap: Boolean(raw.useGsap || GSAP_PRESETS.has(preset)),
    fromX: numOr(raw.fromX, preset === "parallax-x" ? -Math.round(speed * 220) : 0),
    toX: numOr(raw.toX, preset === "parallax-x" ? Math.round(speed * 220) : 0),
    fromY: numOr(raw.fromY, preset === "parallax-y" ? -Math.round(speed * 180) : preset === "gsap-reveal" ? 32 : 0),
    toY: numOr(raw.toY, preset === "parallax-y" ? Math.round(speed * 180) : 0),
    fromScale: numOr(raw.fromScale, preset === "parallax-scale" ? 0.9 : 1),
    toScale: numOr(raw.toScale, preset === "parallax-scale" ? 1.12 : 1),
    fromRotate: numOr(raw.fromRotate, preset === "parallax-rotate" ? -12 : 0),
    toRotate: numOr(raw.toRotate, preset === "parallax-rotate" ? 12 : 0),
    fromOpacity: numOr(raw.fromOpacity, preset === "gsap-reveal" ? 0 : 1),
    toOpacity: numOr(raw.toOpacity, 1),
    fromBlur: numOr(raw.fromBlur, 0),
    toBlur: numOr(raw.toBlur, 0),
    scrub: raw.scrub === false ? false : (raw.scrub != null && Number.isFinite(Number(raw.scrub)) ? Math.max(0, Math.min(5, Number(raw.scrub))) : (trigger === "parallax" || preset === "scroll-scrub" ? 0.6 : false)),
    pin: Boolean(raw.pin),
    start: typeof raw.start === "string" && raw.start.trim() ? raw.start.trim() : "top 85%",
    end: typeof raw.end === "string" && raw.end.trim() ? raw.end.trim() : "bottom 15%",
    gsapEase: typeof raw.gsapEase === "string" && raw.gsapEase.trim() ? raw.gsapEase.trim() : (trigger === "parallax" || preset === "scroll-scrub" ? "none" : "power3.out"),
    markers: Boolean(raw.markers),
  };
}

export function getAnimationKeyframes(preset = "fade-up", distance = 24) {
  const d = Math.max(4, Math.min(200, Number(distance) || 24));
  switch (preset) {
    case "fade-in":
      return { from: "opacity: 0;", to: "opacity: 1;" };
    case "fade-up":
      return {
        from: `opacity: 0; transform: translate3d(0, ${d}px, 0);`,
        to: "opacity: 1; transform: translate3d(0, 0, 0);",
      };
    case "fade-down":
      return {
        from: `opacity: 0; transform: translate3d(0, -${d}px, 0);`,
        to: "opacity: 1; transform: translate3d(0, 0, 0);",
      };
    case "fade-left":
      return {
        from: `opacity: 0; transform: translate3d(${d}px, 0, 0);`,
        to: "opacity: 1; transform: translate3d(0, 0, 0);",
      };
    case "fade-right":
      return {
        from: `opacity: 0; transform: translate3d(-${d}px, 0, 0);`,
        to: "opacity: 1; transform: translate3d(0, 0, 0);",
      };
    case "scale-in":
      return {
        from: "opacity: 0; transform: scale(0.92);",
        to: "opacity: 1; transform: scale(1);",
      };
    case "blur-reveal":
      return {
        from: `opacity: 0; filter: blur(10px); transform: translate3d(0, ${Math.round(d * 0.5)}px, 0);`,
        to: "opacity: 1; filter: blur(0px); transform: translate3d(0, 0, 0);",
      };
    case "clip-wipe":
      return {
        from: "opacity: 0; clip-path: inset(0 0 100% 0);",
        to: "opacity: 1; clip-path: inset(0 0 0% 0);",
      };
    case "float":
      return {
        loop: `@keyframes anchor-float { 0%, 100% { transform: translate3d(0, 0, 0); } 50% { transform: translate3d(0, -${Math.round(d * 0.45)}px, 0); } }`,
      };
    case "pulse":
      return {
        loop: `@keyframes anchor-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.72; transform: scale(1.04); } }`,
      };
    case "marquee":
      return {
        loop: `@keyframes anchor-marquee { 0% { transform: translate3d(0, 0, 0); } 100% { transform: translate3d(-50%, 0, 0); } }`,
      };
    default:
      return {
        from: `opacity: 0; transform: translate3d(0, ${d}px, 0);`,
        to: "opacity: 1; transform: translate3d(0, 0, 0);",
      };
  }
}

/**
 * Shared CSS emitted once in standalone HTML/Tailwind exports and Preview mode
 * for modern animations, smooth FAQ accordions, and reduced-motion accessibility.
 */
export function buildSharedWebsiteCss() {
  return `
    @keyframes anchor-fade-in { from { opacity: 0; } to { opacity: 1; } }
    @keyframes anchor-fade-up { from { opacity: 0; transform: translate3d(0, 26px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
    @keyframes anchor-fade-down { from { opacity: 0; transform: translate3d(0, -26px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
    @keyframes anchor-fade-left { from { opacity: 0; transform: translate3d(26px, 0, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
    @keyframes anchor-fade-right { from { opacity: 0; transform: translate3d(-26px, 0, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
    @keyframes anchor-scale-in { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
    @keyframes anchor-blur-reveal { from { opacity: 0; filter: blur(12px); transform: translate3d(0, 14px, 0); } to { opacity: 1; filter: blur(0px); transform: translate3d(0, 0, 0); } }
    @keyframes anchor-clip-wipe { from { opacity: 0; clip-path: inset(0 0 100% 0); } to { opacity: 1; clip-path: inset(0 0 0% 0); } }
    @keyframes anchor-float { 0%, 100% { transform: translate3d(0, 0, 0); } 50% { transform: translate3d(0, -10px, 0); } }
    @keyframes anchor-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.72; transform: scale(1.04); } }
    @keyframes anchor-marquee { 0% { transform: translate3d(0, 0, 0); } 100% { transform: translate3d(-50%, 0, 0); } }
    @keyframes anchor-marquee-reverse { 0% { transform: translate3d(-50%, 0, 0); } 100% { transform: translate3d(0, 0, 0); } }
    @keyframes anchor-gradient-shift { 0%, 100% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } }
    @keyframes anchor-shimmer { 0% { transform: translate3d(-140%, 0, 0) skewX(-20deg); } 100% { transform: translate3d(260%, 0, 0) skewX(-20deg); } }
    @keyframes anchor-glow-pulse { 0%, 100% { filter: brightness(1) drop-shadow(0 0 18px rgba(99, 102, 241, 0.25)); transform: scale(1); } 50% { filter: brightness(1.12) drop-shadow(0 0 36px rgba(99, 102, 241, 0.55)); transform: scale(1.03); } }
    @keyframes anchor-ken-burns { 0% { transform: scale(1) translate3d(0, 0, 0); } 50% { transform: scale(1.08) translate3d(-1.5%, -1%, 0); } 100% { transform: scale(1) translate3d(0, 0, 0); } }
    @keyframes anchor-spin-slow { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
    @keyframes anchor-reveal-panel { from { opacity: 0; transform: translate3d(0, -6px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
    [data-anchor-anim] { will-change: opacity, transform; }
    [data-anchor-trigger="parallax"], [data-anchor-gsap] { will-change: transform, opacity; animation: none !important; }
    [data-anchor-trigger="parallax"]:not([data-anchor-gsap]) { opacity: 1 !important; }
    [data-anchor-anim="gradient-shift"] { background-size: 240% 240% !important; animation-name: anchor-gradient-shift !important; animation-timing-function: ease-in-out !important; animation-iteration-count: infinite !important; }
    [data-anchor-anim="shimmer"] { position: relative; overflow: hidden; animation: none !important; }
    [data-anchor-anim="shimmer"]::after { content: ""; position: absolute; inset: 0; width: 45%; background: linear-gradient(90deg, transparent, rgba(255,255,255,0.28), transparent); pointer-events: none; animation: anchor-shimmer var(--anchor-anim-dur, 3200ms) ease-in-out var(--anchor-anim-delay, 0ms) infinite; }
    [data-anchor-anim="ken-burns"] { transform-origin: center center; }
    [data-anchor-anim="spin-slow"] { animation-timing-function: linear !important; }
    [data-anchor-anim="marquee"] { animation: none !important; overflow-x: clip !important; overflow-y: visible !important; width: 100% !important; max-width: 100% !important; height: auto !important; min-height: fit-content !important; display: block !important; will-change: auto !important; }
    [data-anchor-anim="marquee"][data-anchor-direction="ltr"] .anchor-marquee-track { animation-name: anchor-marquee-reverse !important; }
    .anchor-marquee-track { display: flex !important; flex-direction: row !important; align-items: stretch !important; flex-wrap: nowrap !important; width: max-content !important; height: auto !important; gap: var(--anchor-marquee-gap, 0px) !important; padding-right: var(--anchor-marquee-gap, 0px) !important; will-change: transform; animation: anchor-marquee var(--anchor-anim-dur, 20000ms) linear infinite !important; }
    .anchor-marquee-track > * { flex-shrink: 0 !important; }
    [data-anchor-anim="marquee"]:hover .anchor-marquee-track { animation-play-state: paused !important; }
    [data-anchor-anim][data-anchor-trigger="scroll"]:not(.anchor-in) { opacity: 0; }
    [data-anchor-anim].anchor-in, [data-anchor-anim][data-anchor-trigger="load"] {
      animation-name: var(--anchor-anim-name);
      animation-duration: var(--anchor-anim-dur, 650ms);
      animation-timing-function: var(--anchor-anim-ease, cubic-bezier(0.22, 1, 0.36, 1));
      animation-delay: var(--anchor-anim-delay, 0ms);
      animation-fill-mode: both;
    }
    [data-anchor-anim][data-anchor-trigger="loop"] {
      animation-name: var(--anchor-anim-name);
      animation-duration: var(--anchor-anim-dur, 3200ms);
      animation-timing-function: var(--anchor-anim-ease, ease-in-out);
      animation-delay: var(--anchor-anim-delay, 0ms);
      animation-iteration-count: infinite;
    }
    [data-anchor-interactions] { cursor: pointer; }
    [data-anchor-interactions] svg { transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1); }
    [data-anchor-interactions][data-anchor-open="true"][data-anchor-rotate-icon="true"] svg { transform: rotate(180deg); }
    [data-anchor-hidden="true"] { display: none !important; }
    [data-anchor-hidden="false"] { animation: anchor-reveal-panel 260ms cubic-bezier(0.22, 1, 0.36, 1) both; }
    header { position: relative; z-index: 50; }
    .anchor-select-trigger { width: 100%; height: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 36px 0 12px; background: transparent; border: none; outline: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
    .anchor-select-menu { position: absolute; left: 0; right: 0; top: calc(100% + 6px); z-index: 10000; padding: 6px; border-radius: 12px; border: 1px solid rgba(148,163,184,0.22); box-shadow: 0 18px 42px -12px rgba(0,0,0,0.42); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); display: none; flex-direction: column; gap: 2px; max-height: 240px; overflow-y: auto; animation: anchor-reveal-panel 180ms cubic-bezier(0.22, 1, 0.36, 1) both; }
    .anchor-select-menu[data-open="true"] { display: flex; }
    .anchor-select-opt { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 8px; border: none; background: transparent; color: inherit; font: inherit; font-size: 13.5px; text-align: left; cursor: pointer; transition: background 140ms ease, color 140ms ease; }
    .anchor-select-opt:hover { background: rgba(99,102,241,0.16); }
    .anchor-select-opt[data-selected="true"] { background: rgba(99,102,241,0.22); font-weight: 500; }
    .anchor-select-wrap[data-open="true"] > span[aria-hidden="true"] svg { transform: rotate(180deg); }
    .anchor-select-wrap > span[aria-hidden="true"] svg { transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1); }
    @media (max-width: 768px) {
      html, body { max-width: 100% !important; overflow-x: clip !important; }
      body > * { max-width: 100% !important; overflow-x: clip !important; }
      [data-anchor-stack-mobile="true"] { flex-direction: column !important; align-items: stretch !important; }
      :where([data-anchor-stack-mobile="true"] > *) { flex: 0 0 auto !important; max-width: 100% !important; min-height: auto !important; }
      :where([data-anchor-stack-mobile="true"] > .flex-1, [data-anchor-stack-mobile="true"] > .w-full) { width: 100% !important; }
      [data-anchor-hide-mobile="true"] { display: none !important; }
    }
    @media (min-width: 769px) {
      [data-anchor-hide-desktop="true"] { display: none !important; }
    }
    @media (prefers-reduced-motion: reduce) {
      [data-anchor-anim], [data-anchor-anim="shimmer"]::after, .anchor-marquee-track { animation: none !important; opacity: 1 !important; transform: none !important; filter: none !important; clip-path: none !important; }
      [data-anchor-interactions] svg { transition: none !important; }
    }
  `.trim();
}

/**
 * Lightweight zero-dependency vanilla JS runtime embedded in exported HTML/Tailwind
 * documents. Uses IntersectionObserver (threshold: 0.01) PLUS immediate viewport
 * check + passive scroll fallback so scroll reveals NEVER get stuck hidden, and
 * powers smooth FAQ accordion toggles with chevron rotation.
 */
export function buildSharedWebsiteScript() {
  return `(function(){
  if(window.__anchorRuntimeInit)return;window.__anchorRuntimeInit=true;
  var scrollEls=Array.prototype.slice.call(document.querySelectorAll('[data-anchor-anim][data-anchor-trigger="scroll"]'));
  function revealIfVisible(){
    var vh=window.innerHeight||document.documentElement.clientHeight||900;
    scrollEls.forEach(function(el){
      var r=el.getBoundingClientRect();
      var inView=(r.top<vh*1.04 && r.bottom>-40);
      if(inView){
        el.classList.add('anchor-in');
      }else if(r.top<0){
        el.classList.add('anchor-in');
      }else if(el.getAttribute('data-anchor-once')==='false'){
        el.classList.remove('anchor-in');
      }
    });
  }
  if(scrollEls.length){
    if('IntersectionObserver' in window){
      var io=new IntersectionObserver(function(entries){
        entries.forEach(function(e){
          var el=e.target;
          if(e.isIntersecting){
            el.classList.add('anchor-in');
            if(el.getAttribute('data-anchor-once')!=='false')io.unobserve(el);
          }else if(el.getAttribute('data-anchor-once')==='false'){
            el.classList.remove('anchor-in');
          }
        });
      },{threshold:0.01,rootMargin:'0px 0px -10px 0px'});
      scrollEls.forEach(function(el){io.observe(el);});
    }
    revealIfVisible();
    window.addEventListener('load',revealIfVisible);
    window.addEventListener('scroll',revealIfVisible,{passive:true});
    window.addEventListener('resize',revealIfVisible,{passive:true});
    setTimeout(revealIfVisible,250);
  }
  var parallaxEls=Array.prototype.slice.call(document.querySelectorAll('[data-anchor-trigger="parallax"]:not([data-anchor-gsap])'));
  var prefersReduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(parallaxEls.length&&!prefersReduced){
    var pBases=parallaxEls.map(function(el){
      var t=getComputedStyle(el).transform;
      return (t&&t!=='none')?t+' ':'';
    });
    var pTicking=false;
    function updateParallax(){
      pTicking=false;
      var vh=window.innerHeight||document.documentElement.clientHeight||900;
      parallaxEls.forEach(function(el,idx){
        var r=el.getBoundingClientRect();
        var center=r.top+r.height*0.5;
        var p=Math.max(-1.2,Math.min(1.2,(vh*0.5-center)/(vh+r.height)));
        var speed=parseFloat(el.getAttribute('data-anchor-speed')||'0.35');
        if(!isFinite(speed))speed=0.35;
        var preset=el.getAttribute('data-anchor-anim')||'parallax-y';
        var base=pBases[idx]||'';
        if(preset==='parallax-scale'){
          var sc=Math.max(0.75,Math.min(1.4,1+p*speed*0.4));
          el.style.transform=base+'scale('+sc.toFixed(4)+')';
        }else if(preset==='parallax-rotate'){
          el.style.transform=base+'rotate('+(p*speed*24).toFixed(2)+'deg)';
        }else if(preset==='parallax-x'){
          el.style.transform=base+'translate3d('+(p*speed*220).toFixed(2)+'px,0,0)';
        }else{
          el.style.transform=base+'translate3d(0,'+(p*speed*220).toFixed(2)+'px,0)';
        }
      });
    }
    function scheduleParallax(){if(!pTicking){pTicking=true;requestAnimationFrame(updateParallax);}}
    updateParallax();
    window.addEventListener('scroll',scheduleParallax,{passive:true,capture:true});
    document.addEventListener('scroll',scheduleParallax,{passive:true,capture:true});
    window.addEventListener('resize',scheduleParallax,{passive:true});
    window.addEventListener('load',scheduleParallax);
  }
  var gsapEls=Array.prototype.slice.call(document.querySelectorAll('[data-anchor-gsap]'));
  if(gsapEls.length&&!prefersReduced){
    var findScroller=function(el){
      var cur=el.parentElement;
      while(cur&&cur!==document.body&&cur!==document.documentElement){
        var ov=getComputedStyle(cur).overflowY;
        if((ov==='auto'||ov==='scroll')&&cur.scrollHeight>cur.clientHeight+4)return cur;
        cur=cur.parentElement;
      }
      return undefined;
    };
    var initNativeGsapFallback=function(){
      var gTick=false;
      var runNativeGsap=function(){
        gTick=false;
        var vh=window.innerHeight||document.documentElement.clientHeight||900;
        gsapEls.forEach(function(el){
          var cfg={};
          try{cfg=JSON.parse(el.getAttribute('data-anchor-gsap')||'{}');}catch(_){}
          var r=el.getBoundingClientRect();
          var progress=Math.max(0,Math.min(1,(vh*0.9-r.top)/(vh*0.85+r.height)));
          var lerp=function(a,b){return a+(b-a)*progress;};
          var x=lerp(cfg.fromX||0,cfg.toX||0);
          var y=lerp(cfg.fromY||0,cfg.toY||0);
          var sc=lerp(cfg.fromScale!=null?cfg.fromScale:1,cfg.toScale!=null?cfg.toScale:1);
          var rot=lerp(cfg.fromRotate||0,cfg.toRotate||0);
          var op=lerp(cfg.fromOpacity!=null?cfg.fromOpacity:1,cfg.toOpacity!=null?cfg.toOpacity:1);
          var bl=lerp(cfg.fromBlur||0,cfg.toBlur||0);
          el.style.transform='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0) scale('+sc.toFixed(4)+') rotate('+rot.toFixed(2)+'deg)';
          el.style.opacity=String(op.toFixed(3));
          if(bl>0.05||(cfg.fromBlur||0)>0)el.style.filter='blur('+bl.toFixed(2)+'px)';
        });
      };
      var schedNative=function(){if(!gTick){gTick=true;requestAnimationFrame(runNativeGsap);}};
      runNativeGsap();
      window.addEventListener('scroll',schedNative,{passive:true,capture:true});
      document.addEventListener('scroll',schedNative,{passive:true,capture:true});
      window.addEventListener('resize',schedNative,{passive:true});
    };
    var initGsap=function(){
      if(!window.gsap||!window.ScrollTrigger){initNativeGsapFallback();return;}
      window.gsap.registerPlugin(window.ScrollTrigger);
      gsapEls.forEach(function(el){
        if(el.getAttribute('data-anchor-gsap-init')==='1')return;
        el.setAttribute('data-anchor-gsap-init','1');
        var cfg={};
        try{cfg=JSON.parse(el.getAttribute('data-anchor-gsap')||'{}');}catch(_){}
        var trig=el.getAttribute('data-anchor-trigger')||'parallax';
        var targets=(cfg.stagger>0&&el.children&&el.children.length>1)?Array.prototype.slice.call(el.children):el;
        var fromVars={x:cfg.fromX||0,y:cfg.fromY||0,scale:cfg.fromScale!=null?cfg.fromScale:1,rotation:cfg.fromRotate||0,opacity:cfg.fromOpacity!=null?cfg.fromOpacity:1};
        var toVars={x:cfg.toX||0,y:cfg.toY||0,scale:cfg.toScale!=null?cfg.toScale:1,rotation:cfg.toRotate||0,opacity:cfg.toOpacity!=null?cfg.toOpacity:1,ease:cfg.gsapEase||(trig==='parallax'?'none':'power3.out'),duration:(cfg.duration||650)/1000,delay:(cfg.delay||0)/1000};
        if((cfg.fromBlur||0)>0||(cfg.toBlur||0)>0){
          fromVars.filter='blur('+(cfg.fromBlur||0)+'px)';
          toVars.filter='blur('+(cfg.toBlur||0)+'px)';
        }
        if(cfg.stagger>0&&Array.isArray(targets))toVars.stagger=cfg.stagger/1000;
        if(trig==='load'){
          window.gsap.fromTo(targets,fromVars,toVars);
        }else{
          var scroller=findScroller(el);
          toVars.scrollTrigger={
            trigger:el,
            start:cfg.start||'top 85%',
            end:cfg.end||'bottom 15%',
            scrub:trig==='parallax'?(cfg.scrub===false?0.6:cfg.scrub):false,
            pin:Boolean(cfg.pin),
            markers:Boolean(cfg.markers),
            once:trig==='scroll'&&cfg.once!==false,
            toggleActions:(trig==='scroll'&&cfg.once===false)?'play reverse play reverse':'play none none none'
          };
          if(scroller)toVars.scrollTrigger.scroller=scroller;
          window.gsap.fromTo(targets,fromVars,toVars);
        }
      });
    };
    if(window.gsap&&window.ScrollTrigger){initGsap();}
    else{
      var waitCount=0;
      var waitTimer=setInterval(function(){
        waitCount++;
        if(window.gsap&&window.ScrollTrigger){clearInterval(waitTimer);initGsap();}
        else if(waitCount>40){clearInterval(waitTimer);initNativeGsapFallback();}
      },75);
    }
  }
  document.querySelectorAll('[data-anchor-anim="marquee"]').forEach(function(box){
    if(box.getAttribute('data-anchor-marquee-init')==='1')return;
    var items=Array.prototype.slice.call(box.children);
    if(!items.length)return;
    box.setAttribute('data-anchor-marquee-init','1');
    var cs=getComputedStyle(box);
    var gap=(cs.columnGap&&cs.columnGap!=='normal')?cs.columnGap:((cs.gap&&cs.gap!=='normal')?cs.gap:'0px');
    var prevDisplay=box.style.display;
    box.style.setProperty('display','flex','important');
    box.style.setProperty('flex-direction','row','important');
    items.forEach(function(child){child.style.setProperty('flex-shrink','0','important');});
    var widths=items.map(function(child){
      var ccs=getComputedStyle(child);
      var m=Math.round(child.getBoundingClientRect().width);
      var mw=parseFloat(ccs.maxWidth);
      if(Number.isFinite(mw)&&mw>0&&mw<2000&&m<mw&&window.innerWidth>768){m=Math.round(mw);}
      var isCard=Boolean(child.querySelector('img,[style*="background-image"]')||child.children.length>1);
      var minW=isCard?240:128;
      return m<minW?minW:m;
    });
    box.style.display=prevDisplay||'';
    box.style.flexDirection='';
    var track=document.createElement('div');
    track.className='anchor-marquee-track';
    track.style.setProperty('--anchor-marquee-gap',gap);
    var dur=box.style.getPropertyValue('--anchor-anim-dur')||'20000ms';
    track.style.setProperty('--anchor-anim-dur',dur);
    items.forEach(function(child,idx){
      var w=widths[idx];
      if(w>0){child.style.flex='0 0 '+w+'px';child.style.width=w+'px';}
      else{child.style.flexShrink='0';}
      track.appendChild(child);
    });
    var cloneItems=items.map(function(child){var c=child.cloneNode(true);c.setAttribute('aria-hidden','true');return c;});
    cloneItems.forEach(function(c){track.appendChild(c);});
    box.appendChild(track);
    requestAnimationFrame(function(){
      var bw=box.clientWidth||window.innerWidth||1440;
      var guard=0;
      while(track.scrollWidth<bw*2.2&&guard<6){
        guard++;
        items.forEach(function(child){var c=child.cloneNode(true);c.setAttribute('aria-hidden','true');c.style.flexShrink='0';track.appendChild(c);});
      }
    });
  });
  document.querySelectorAll('video[data-anchor-playback-rate]').forEach(function(v){
    var r=parseFloat(v.getAttribute('data-anchor-playback-rate')||'1');
    if(isFinite(r)&&r>0)v.playbackRate=r;
  });
  var scrollVideos=Array.prototype.slice.call(document.querySelectorAll('video[data-anchor-video-scroll]'));
  if(scrollVideos.length){
    var findVidScroller=function(el){
      var cur=el.parentElement;
      while(cur&&cur!==document.body&&cur!==document.documentElement){
        var ov=getComputedStyle(cur).overflowY;
        if((ov==='auto'||ov==='scroll')&&cur.scrollHeight>cur.clientHeight+4)return cur;
        cur=cur.parentElement;
      }
      return undefined;
    };
    scrollVideos.forEach(function(vid){
      try{vid.pause();}catch(_){}
      var cfg={};
      try{cfg=JSON.parse(vid.getAttribute('data-anchor-video-scroll')||'{}');}catch(_){}
      var wrap=vid.parentElement||vid;
      var setupScrollVideo=function(){
        var dur=vid.duration;
        if(!isFinite(dur)||dur<=0)return;
        if(vid.getAttribute('data-anchor-vscroll-init')==='1')return;
        vid.setAttribute('data-anchor-vscroll-init','1');
        var sPct=Math.max(0,Math.min(100,cfg.startPct!=null?Number(cfg.startPct):0))/100;
        var ePct=Math.max(0,Math.min(100,cfg.endPct!=null?Number(cfg.endPct):100))/100;
        if(cfg.reverse){var tmp=sPct;sPct=ePct;ePct=tmp;}
        var tStart=dur*sPct;
        var tEnd=dur*ePct;
        try{vid.currentTime=tStart;}catch(_){}
        var targetTime=tStart;
        var smoothOn=cfg.smooth!==false;
        var scrubSec=Math.max(0.05,Math.min(3,cfg.scrub!=null?Number(cfg.scrub):1.0));
        var easeFactor=smoothOn?Math.max(0.04,Math.min(0.45,0.18/Math.max(0.25,scrubSec))):1;
        var rafActive=false;
        var pumpSeek=function(){
          if(Math.abs(targetTime-vid.currentTime)<0.008){rafActive=false;return;}
          if(!vid.seeking){
            var nextT=smoothOn?(vid.currentTime+(targetTime-vid.currentTime)*easeFactor):targetTime;
            try{vid.currentTime=nextT;}catch(_){}
          }
          requestAnimationFrame(pumpSeek);
        };
        var setProgress=function(p){
          var cp=Math.max(0,Math.min(1,p));
          targetTime=tStart+(tEnd-tStart)*cp;
          if(!rafActive){rafActive=true;requestAnimationFrame(pumpSeek);}
        };
        var vh0=window.innerHeight||document.documentElement.clientHeight||900;
        var rect0=wrap.getBoundingClientRect();
        var startStr=cfg.start||'top bottom';
        var endStr=cfg.end||'bottom top';
        if(cfg.pin){
          if(startStr==='top bottom')startStr='top top';
          if(endStr==='bottom top')endStr='+=1500';
        }else if(startStr==='top bottom'&&rect0.top<vh0*0.85){
          startStr='clamp(top bottom)';
        }
        if(window.gsap&&window.ScrollTrigger){
          window.gsap.registerPlugin(window.ScrollTrigger);
          var scroller=findVidScroller(wrap);
          var st={
            trigger:wrap,
            start:startStr,
            end:endStr,
            scrub:smoothOn?scrubSec:true,
            pin:Boolean(cfg.pin),
            onUpdate:function(self){setProgress(self.progress);}
          };
          if(scroller)st.scroller=scroller;
          window.ScrollTrigger.create(st);
        }else{
          var tick=false;
          var baseTop=Math.min(rect0.top,vh0);
          var updateVid=function(){
            tick=false;
            var vh=window.innerHeight||document.documentElement.clientHeight||900;
            var r=wrap.getBoundingClientRect();
            var startY=baseTop<vh*0.85?baseTop:vh;
            var p=Math.max(0,Math.min(1,(startY-r.top)/(startY+r.height)));
            setProgress(p);
          };
          var sched=function(){if(!tick){tick=true;requestAnimationFrame(updateVid);}};
          updateVid();
          window.addEventListener('scroll',sched,{passive:true,capture:true});
          document.addEventListener('scroll',sched,{passive:true,capture:true});
        }
      };
      if(vid.readyState>=1&&isFinite(vid.duration)&&vid.duration>0){setupScrollVideo();}
      else{vid.addEventListener('loadedmetadata',setupScrollVideo,{once:true});}
    });
  }
  function findTarget(btn,targetId){
    var el=targetId?document.querySelector('[data-node-id="'+targetId+'"]'):null;
    if(!el&&btn&&btn.nextElementSibling)el=btn.nextElementSibling;
    return el;
  }
  document.addEventListener('click',function(ev){
    var a=ev.target.closest&&ev.target.closest('a[href^="#"]');
    if(a){
      var raw=a.getAttribute('href')||'';
      if(raw&&raw!=='#'&&raw.indexOf('#page:')!==0){
        var sid=raw.indexOf('#section:')===0?raw.slice(9):raw.slice(1);
        var t=document.getElementById(sid)||document.querySelector('[data-node-id="'+sid+'"]');
        if(t){ev.preventDefault();t.scrollIntoView({behavior:'smooth',block:'start'});return;}
      }
    }
    var btn=ev.target.closest&&ev.target.closest('[data-anchor-interactions]');
    if(!btn)return;
    var list=[];
    try{list=JSON.parse(btn.getAttribute('data-anchor-interactions')||'[]');}catch(_){}
    list.forEach(function(it){
      if(!it||it.trigger!=='click')return;
      var target=findTarget(btn,it.targetId);
      if(!target)return;
      if(it.action==='toggle_visibility'){
        var hidden=target.getAttribute('data-anchor-hidden')==='true'||getComputedStyle(target).display==='none';
        target.setAttribute('data-anchor-hidden',hidden?'false':'true');
        target.style.display=hidden?'':'none';
        if(hidden){
          if(getComputedStyle(target).opacity==='0')target.style.opacity='1';
          var hdr=target.closest&&target.closest('header');
          if(hdr){if(getComputedStyle(hdr).position==='static')hdr.style.position='relative';hdr.style.zIndex='9990';}
          target.style.zIndex='9999';
        }
        btn.setAttribute('data-anchor-open',hidden?'true':'false');
        btn.setAttribute('aria-expanded',hidden?'true':'false');
      }else if(it.action==='show'||it.action==='open_modal'){
        var hdr2=target.closest&&target.closest('header');
        if(hdr2){if(getComputedStyle(hdr2).position==='static')hdr2.style.position='relative';hdr2.style.zIndex='9990';}
        target.style.zIndex='9999';
        target.setAttribute('data-anchor-hidden','false');
        target.style.display='';
        if(getComputedStyle(target).opacity==='0')target.style.opacity='1';
        btn.setAttribute('data-anchor-open','true');
        btn.setAttribute('aria-expanded','true');
      }else if(it.action==='hide'||it.action==='close_modal'){
        target.setAttribute('data-anchor-hidden','true');
        target.style.display='none';
        btn.setAttribute('data-anchor-open','false');
        btn.setAttribute('aria-expanded','false');
      }
    });
  });
  document.addEventListener('keydown',function(ev){
    if(ev.key!=='Escape')return;
    document.querySelectorAll('[data-anchor-modal="true"]').forEach(function(m){
      m.setAttribute('data-anchor-hidden','true');
      m.style.display='none';
    });
  });
  document.querySelectorAll('form[data-anchor-form]').forEach(function(form){
    form.addEventListener('submit',function(ev){
      var action=form.getAttribute('action')||'';
      if(action&&/^https?:\\/\\//i.test(action))return;
      ev.preventDefault();
      var msg=form.getAttribute('data-anchor-success')||'Thank you! Your submission has been received.';
      var redir=form.getAttribute('data-anchor-redirect')||'';
      if(redir){window.location.href=redir;return;}
      var note=form.querySelector('.anchor-form-success');
      if(!note){
        note=document.createElement('div');
        note.className='anchor-form-success';
        note.style.cssText='margin-top:10px;padding:10px 14px;border-radius:10px;background:rgba(16,185,129,0.12);color:#059669;font-size:13px;font-weight:500;';
        form.appendChild(note);
      }
      note.textContent=msg;
      form.reset();
    });
  });
  function isDarkRgb(str){
    var m=String(str||'').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
    if(!m)return null;
    if(m[4]!==undefined&&parseFloat(m[4])<0.15)return null;
    return (0.299*+m[1]+0.587*+m[2]+0.114*+m[3])/255<0.58;
  }
  function detectDarkTheme(el){
    var cur=el;
    while(cur&&cur!==document.documentElement){
      var cs=getComputedStyle(cur);
      var d=isDarkRgb(cs.backgroundColor);
      if(d!==null)return d;
      if(cs.backgroundImage&&cs.backgroundImage!=='none'){
        var dg=isDarkRgb(cs.backgroundImage);
        if(dg!==null)return dg;
      }
      cur=cur.parentElement;
    }
    return false;
  }
  document.querySelectorAll('select').forEach(function(sel){
    if(sel.getAttribute('data-anchor-enhanced')==='1')return;
    var wrap=sel.parentElement;
    if(!wrap)return;
    sel.setAttribute('data-anchor-enhanced','1');
    wrap.classList.add('anchor-select-wrap');
    if(getComputedStyle(wrap).position==='static')wrap.style.position='relative';
    var dark=detectDarkTheme(wrap);
    if(dark){
      var curColor=getComputedStyle(wrap).color;
      if(isDarkRgb(curColor)===true)wrap.style.color='#F4F4F5';
      sel.style.colorScheme='dark';
    }
    sel.style.position='absolute';
    sel.style.opacity='0';
    sel.style.pointerEvents='none';
    sel.style.width='1px';
    sel.style.height='1px';
    sel.tabIndex=-1;
    var trigger=document.createElement('button');
    trigger.type='button';
    trigger.className='anchor-select-trigger';
    trigger.setAttribute('aria-haspopup','listbox');
    trigger.setAttribute('aria-expanded','false');
    var labelSpan=document.createElement('span');
    labelSpan.style.cssText='overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    var menu=document.createElement('div');
    menu.className='anchor-select-menu';
    menu.setAttribute('role','listbox');
    var cBg=wrap.getAttribute('data-anchor-select-bg');
    var cColor=wrap.getAttribute('data-anchor-select-color');
    var cBorder=wrap.getAttribute('data-anchor-select-border');
    var cHover=wrap.getAttribute('data-anchor-select-hover')||'rgba(99,102,241,0.18)';
    var cRad=wrap.getAttribute('data-anchor-select-radius');
    var iconPos=wrap.getAttribute('data-anchor-icon-pos')==='right'?'right':'left';
    var iconColor=wrap.getAttribute('data-anchor-icon-color')||'';
    menu.style.background=cBg||(dark?'rgba(17,20,29,0.96)':'rgba(255,255,255,0.98)');
    menu.style.color=cColor||(dark?'#F4F4F5':'#0F172A');
    menu.style.borderColor=cBorder||(dark?'rgba(255,255,255,0.12)':'rgba(15,23,42,0.12)');
    if(cRad!==null&&cRad!=='')menu.style.borderRadius=cRad+'px';
    var trigContent=document.createElement('span');
    trigContent.style.cssText='display:inline-flex;align-items:center;gap:8px;min-width:0;overflow:hidden;';
    function makeIcon(svg){
      var s=document.createElement('span');
      s.style.cssText='display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;flex-shrink:0;opacity:0.95;'+(iconColor?'color:'+iconColor+';':'');
      s.innerHTML=svg;
      var el=s.querySelector('svg');
      if(el){el.setAttribute('width','15');el.setAttribute('height','15');el.style.display='block';if(iconColor){el.style.color=iconColor;if(el.getAttribute('stroke')&&el.getAttribute('stroke')!=='none')el.setAttribute('stroke','currentColor');}}
      return s;
    }
    function sync(){
      var opt=sel.options[sel.selectedIndex];
      trigContent.innerHTML='';
      var ic=opt?opt.getAttribute('data-icon-svg'):'';
      var txt=document.createElement('span');
      txt.style.cssText='overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      txt.textContent=opt?opt.textContent:'Select...';
      if(ic&&iconPos==='left')trigContent.appendChild(makeIcon(ic));
      trigContent.appendChild(txt);
      if(ic&&iconPos==='right')trigContent.appendChild(makeIcon(ic));
      Array.prototype.slice.call(menu.children).forEach(function(item){
        var isSel=Number(item.getAttribute('data-opt-idx'))===sel.selectedIndex;
        item.setAttribute('data-selected',isSel?'true':'false');
        item.style.background=isSel?cHover:'transparent';
      });
    }
    Array.prototype.slice.call(sel.options).forEach(function(opt,idx){
      if(opt.disabled&&!opt.value)return;
      var item=document.createElement('button');
      item.type='button';
      item.className='anchor-select-opt';
      item.setAttribute('role','option');
      item.setAttribute('data-opt-idx',String(idx));
      var left=document.createElement('span');
      left.style.cssText='display:inline-flex;align-items:center;gap:8px;min-width:0;overflow:hidden;';
      var ic=opt.getAttribute('data-icon-svg');
      var t=document.createElement('span');
      t.style.cssText='overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      t.textContent=opt.textContent;
      if(ic&&iconPos==='left')left.appendChild(makeIcon(ic));
      left.appendChild(t);
      if(ic&&iconPos==='right')left.appendChild(makeIcon(ic));
      item.appendChild(left);
      item.addEventListener('mouseenter',function(){if(item.getAttribute('data-selected')!=='true')item.style.background=cHover;});
      item.addEventListener('mouseleave',function(){if(item.getAttribute('data-selected')!=='true')item.style.background='transparent';});
      item.addEventListener('click',function(ev){
        ev.stopPropagation();
        sel.selectedIndex=idx;
        sel.dispatchEvent(new Event('change',{bubbles:true}));
        sync();
        menu.setAttribute('data-open','false');
        wrap.setAttribute('data-open','false');
        trigger.setAttribute('aria-expanded','false');
        wrap.style.zIndex='';
      });
      menu.appendChild(item);
    });
    trigger.appendChild(trigContent);
    wrap.insertBefore(trigger,sel);
    wrap.appendChild(menu);
    sync();
    trigger.addEventListener('click',function(ev){
      ev.stopPropagation();
      var open=menu.getAttribute('data-open')==='true';
      document.querySelectorAll('.anchor-select-menu[data-open="true"]').forEach(function(m){
        m.setAttribute('data-open','false');
        if(m.parentElement){m.parentElement.setAttribute('data-open','false');m.parentElement.style.zIndex='';}
      });
      menu.setAttribute('data-open',open?'false':'true');
      wrap.setAttribute('data-open',open?'false':'true');
      trigger.setAttribute('aria-expanded',open?'false':'true');
      if(!open){wrap.style.zIndex='9998';}else{wrap.style.zIndex='';}
    });
    sel.addEventListener('change',sync);
  });
  document.addEventListener('click',function(){
    document.querySelectorAll('.anchor-select-menu[data-open="true"]').forEach(function(m){
      m.setAttribute('data-open','false');
      if(m.parentElement){m.parentElement.setAttribute('data-open','false');m.parentElement.style.zIndex='';}
    });
  });
  document.addEventListener('keydown',function(ev){
    if(ev.key==='Escape'){
      document.querySelectorAll('.anchor-select-menu[data-open="true"]').forEach(function(m){
        m.setAttribute('data-open','false');
        if(m.parentElement){m.parentElement.setAttribute('data-open','false');m.parentElement.style.zIndex='';}
      });
    }
  });
})();`;
}
