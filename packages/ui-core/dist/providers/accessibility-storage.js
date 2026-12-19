/*
 * Persistencia de las preferencias de accesibilidad.
 *
 * Se guardan en una cookie (no en localStorage) para que todos los sistemas
 * que usan AccesibilityProvider bajo el mismo dominio institucional compartan
 * las preferencias: quien activa «Alto contraste» en un sistema lo encuentra
 * activo en los demás. Por defecto la cookie se escribe en el dominio
 * registrable más amplio que el navegador acepte (p. ej. ".unbosque.edu.co"
 * desde "sia.unbosque.edu.co"), sin configuración en cada sistema.
 *
 * Las cookies no cruzan dominios registrables distintos: sistemas en dominios
 * diferentes mantienen preferencias independientes.
 */
export const COOKIE_NAME = "ueb-a11y";
/** Clave antigua (<= 0.5): se migra a la cookie en la primera visita. */
export const LEGACY_STORAGE_KEY = "ueb-accessibility-preferences";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
export function readStoredPreferences() {
    try {
        const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_NAME}=([^;]*)`));
        if (match?.[1])
            return JSON.parse(decodeURIComponent(match[1]));
    }
    catch {
        // Cookie corrupta: se ignora.
    }
    try {
        const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacy)
            return JSON.parse(legacy);
    }
    catch {
        // Sin acceso a localStorage.
    }
    return null;
}
function serialize(value, domain) {
    const parts = [
        `${COOKIE_NAME}=${encodeURIComponent(JSON.stringify(value))}`,
        "path=/",
        `max-age=${COOKIE_MAX_AGE}`,
        "samesite=lax",
    ];
    if (domain)
        parts.push(`domain=${domain}`);
    if (window.location.protocol === "https:")
        parts.push("secure");
    return parts.join("; ");
}
/*
 * Prueba de más general a más específico ("edu.co" → "unbosque.edu.co" → …):
 * el navegador rechaza los sufijos públicos, así que el primer dominio que
 * conserva la cookie es el dominio registrable.
 */
let resolvedAutoDomain;
function resolveAutoDomain() {
    if (resolvedAutoDomain !== undefined)
        return resolvedAutoDomain;
    const hostname = window.location.hostname;
    const isIp = /^[\d.]+$/.test(hostname) || hostname.includes(":");
    if (isIp || !hostname.includes(".")) {
        resolvedAutoDomain = null;
        return resolvedAutoDomain;
    }
    // Cookie de prueba propia: no se confunde con una cookie de preferencias previa.
    const probe = `${COOKIE_NAME}-probe`;
    const labels = hostname.split(".");
    for (let index = labels.length - 2; index >= 0; index--) {
        const candidate = labels.slice(index).join(".");
        document.cookie = `${probe}=1; path=/; domain=${candidate}; samesite=lax`;
        const accepted = document.cookie.includes(`${probe}=1`);
        document.cookie = `${probe}=; path=/; domain=${candidate}; max-age=0`;
        if (accepted) {
            resolvedAutoDomain = candidate;
            return resolvedAutoDomain;
        }
    }
    resolvedAutoDomain = null;
    return resolvedAutoDomain;
}
export function writeStoredPreferences(value, domain) {
    try {
        if (domain === "host") {
            document.cookie = serialize(value);
        }
        else if (domain === "auto") {
            document.cookie = serialize(value, resolveAutoDomain() ?? undefined);
        }
        else {
            document.cookie = serialize(value, domain);
        }
    }
    catch {
        // Las preferencias siguen activas en esta página aunque no se guarden.
    }
    try {
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
    catch {
        // Sin acceso a localStorage.
    }
}
/*
 * Script en línea que aplica las preferencias a <html> antes de la primera
 * pintura (evita ver el tema por defecto durante la hidratación). Lo renderiza
 * AccesibilityProvider en el HTML del servidor; debe mantenerse en sincronía
 * con applyPreferences del proveedor.
 */
export const PREFERENCES_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${COOKIE_NAME}=([^;]*)/);var raw=m?decodeURIComponent(m[1]):localStorage.getItem("${LEGACY_STORAGE_KEY}");if(!raw)return;var p=JSON.parse(raw),r=document.documentElement;if(["deuteranopia","protanopia","tritanopia","high-contrast"].indexOf(p.theme)>-1)r.setAttribute("data-a11y-theme",p.theme);var f=Number(p.fontScale);if(f>=0.8&&f<=1.5)r.style.setProperty("--font-scale",String(f));if(p.readingMode===true)r.setAttribute("data-a11y-reading-mode","true");if(p.textSpacing===true)r.setAttribute("data-a11y-text-spacing","true");if(p.reduceEffects===true)r.setAttribute("data-a11y-reduce-effects","true")}catch(e){}})()`;
