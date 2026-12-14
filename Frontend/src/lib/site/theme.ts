// Shared by the standalone HTML storefront and React pages before first paint.
export const bootScript = `(function(){try{var d=document.documentElement,t=localStorage.getItem('theme'),dark=t==='dark'||(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);d.classList.toggle('dark',dark);d.style.colorScheme=dark?'dark':'light';}catch(e){}})();`;
