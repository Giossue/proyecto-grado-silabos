export declare const COOKIE_NAME = "ueb-a11y";
/** Clave antigua (<= 0.5): se migra a la cookie en la primera visita. */
export declare const LEGACY_STORAGE_KEY = "ueb-accessibility-preferences";
export type CookieDomain = "auto" | "host" | (string & {});
export declare function readStoredPreferences(): unknown;
export declare function writeStoredPreferences(value: unknown, domain: CookieDomain): void;
export declare const PREFERENCES_SCRIPT = "(function(){try{var m=document.cookie.match(/(?:^|; )ueb-a11y=([^;]*)/);var raw=m?decodeURIComponent(m[1]):localStorage.getItem(\"ueb-accessibility-preferences\");if(!raw)return;var p=JSON.parse(raw),r=document.documentElement;if([\"deuteranopia\",\"protanopia\",\"tritanopia\",\"high-contrast\"].indexOf(p.theme)>-1)r.setAttribute(\"data-a11y-theme\",p.theme);var f=Number(p.fontScale);if(f>=0.8&&f<=1.5)r.style.setProperty(\"--font-scale\",String(f));if(p.readingMode===true)r.setAttribute(\"data-a11y-reading-mode\",\"true\");if(p.textSpacing===true)r.setAttribute(\"data-a11y-text-spacing\",\"true\");if(p.reduceEffects===true)r.setAttribute(\"data-a11y-reduce-effects\",\"true\")}catch(e){}})()";
