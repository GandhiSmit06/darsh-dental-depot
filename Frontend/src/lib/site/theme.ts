import { intro } from "../mobile-version.generated";
// Shared by the standalone HTML storefront and React pages before first paint.
export const bootScript =
  `(function(){try{var d=document.documentElement,t=localStorage.getItem('theme'),dark=t==='dark'||(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);d.classList.toggle('dark',dark);d.style.colorScheme=dark?'dark':'light';}catch(e){}})();
(function(){
 if(!window.matchMedia)return;
 if(matchMedia('(display-mode: standalone)').matches||navigator.standalone||document.referrer.startsWith("android-app://in.darshdentaldepot.app")){
 var script=document.createElement('script');script.src='/mobile/launch.js';document.head.appendChild(script)
 }
})();` + intro;
