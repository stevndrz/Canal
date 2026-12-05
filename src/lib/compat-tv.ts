/**
 * Lo mínimo para arrancar en teles de 2019 (Chromium 53-63): `globalThis`, que Turbopack usa
 * en cada archivo. Si algún chunk se adelantó a este guion, se reinserta (seguro: falló al principio).
 */
const RED_DE_SEGURIDAD = `if(typeof globalThis==="undefined"){self.globalThis=self;(function(){
var hechos={},ruta=function(s){return String(s).split("?")[0];};
var anotar=function(e){var s=e&&e[0];var src=s&&s.getAttribute?s.getAttribute("src"):typeof s==="string"?s:null;if(src)hechos[ruta(src)]=1;};
var envolver=function(v){if(v&&typeof v.push==="function"){var p=v.push;v.push=function(e){anotar(e);return p.apply(this,arguments);};}return v;};
var actual=envolver([]);
Object.defineProperty(self,"TURBOPACK",{configurable:true,get:function(){return actual;},set:function(v){actual=envolver(v);}});
var p=document.querySelectorAll('script[src*="/_next/static/chunks/"]');
for(var i=0;i<p.length;i++){var src=p[i].getAttribute("src");
if(hechos[ruta(src)]||!performance.getEntriesByName(p[i].src).length)continue;
var n=document.createElement("script");n.src=src;n.async=true;document.head.appendChild(n);}
})();}`.replace(/\n/g, "");

export const GUION_COMPATIBILIDAD = [
  RED_DE_SEGURIDAD,
  // queueMicrotask (Chromium 71).
  `if(typeof queueMicrotask!=="function"){self.queueMicrotask=function(f){Promise.resolve().then(f);};}`,
  // Object.fromEntries (Chromium 73).
  `if(!Object.fromEntries){Object.fromEntries=function(i){var o={};Array.from(i,function(e){o[e[0]]=e[1];});return o;};}`,
  // Array.prototype.flat / flatMap (Chromium 69).
  `if(!Array.prototype.flat){Object.defineProperty(Array.prototype,"flat",{configurable:true,writable:true,value:function(d){d=d===undefined?1:Number(d);return d<1?Array.prototype.slice.call(this):Array.prototype.reduce.call(this,function(a,v){return a.concat(Array.isArray(v)?v.flat(d-1):v);},[]);}});}`,
  `if(!Array.prototype.flatMap){Object.defineProperty(Array.prototype,"flatMap",{configurable:true,writable:true,value:function(f,t){return Array.prototype.map.call(this,f,t).flat(1);}});}`,
  // Object.hasOwn (Chromium 93).
  `if(!Object.hasOwn){Object.hasOwn=function(o,k){return Object.prototype.hasOwnProperty.call(o,k);};}`,
  // String.prototype.replaceAll (Chromium 85).
  `if(!String.prototype.replaceAll){Object.defineProperty(String.prototype,"replaceAll",{configurable:true,writable:true,value:function(a,b){return typeof a==="string"?this.split(a).join(b):this.replace(a,b);}});}`,
].join("");
