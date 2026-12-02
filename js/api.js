/*
 * PRACTICA 3.3 - CLIENTE REST
 * La URL permanece vacía hasta desplegar FastAPI/Vercel.
 * Mientras esté vacía, el aula funciona en modo local sin bloquear el juego.
 */

export const API_CONFIG = {
    // Ejemplo futuro: https://TU-PROYECTO.vercel.app/api
    baseUrl: '',
    timeoutMs: 12000
};

let remoteAttempt = null;
let enabled = false;
let sequence = Promise.resolve();
let pendingStart = null;

function apiUrl(path) {
    return `${API_CONFIG.baseUrl.replace(/\/$/, '')}${path}`;
}

async function request(path, { method = 'GET', token = null, body = undefined } = {}) {
    if (!enabled || !API_CONFIG.baseUrl.trim()) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_CONFIG.timeoutMs);

    try {
        const response = await fetch(apiUrl(path), {
            method,
            signal: controller.signal,
            headers: {
                ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
                ...(token ? { Authorization: `Bearer ${token}` } : {})
            },
            ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
            cache: 'no-store'
        });

        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(payload.detail || `HTTP ${response.status}`);
        }
        return payload;
    } finally {
        clearTimeout(timer);
    }
}

export function isApiConfigured() {
    return Boolean(API_CONFIG.baseUrl.trim());
}

export function getRemoteAttempt() {
    return remoteAttempt ? { ...remoteAttempt } : null;
}

export async function startRemoteAttempt() {
    if (!isApiConfigured()) {
        enabled = false;
        console.info('[API] URL pendiente. El laboratorio funciona en modo local; no se envían datos todavía.');
        return null;
    }

    enabled = true;
    pendingStart = request('/intentos', { method: 'POST' }).then(result => {
        if (!result?.id_intento || !result?.token) {
            throw new Error('FastAPI no devolvió id_intento y token.');
        }
        remoteAttempt = { id: Number(result.id_intento), token: result.token };
        console.info('[API] Intento remoto iniciado:', remoteAttempt.id);
        return remoteAttempt.id;
    }).finally(() => { pendingStart = null; });
    return pendingStart;
}

export function registerRemoteClassification({ codigo, idContenedor, claveEvento }) {
    if (!enabled) return Promise.resolve(null);

    // Serializa las escrituras para conservar el orden de los depósitos.
    sequence = sequence.then(async () => {
        if (pendingStart) await pendingStart;
        if (!remoteAttempt) return null;
        return request(
        `/intentos/${remoteAttempt.id}/eventos`,
        {
            method: 'POST',
            token: remoteAttempt.token,
            body: {
                codigo,
                id_contenedor: idContenedor,
                clave_evento: claveEvento
            }
        }
    );
    });
    return sequence;
}

export async function finishRemoteAttempt() {
    if (!enabled || !remoteAttempt) return null;
    await sequence;
    const result = await request(
        `/intentos/${remoteAttempt.id}/finalizar`,
        { method: 'PUT', token: remoteAttempt.token }
    );
    remoteAttempt = null;
    enabled = false;
    return result;
}

export async function cancelRemoteAttempt() {
    if (!enabled || !remoteAttempt) return null;
    await sequence;
    const result = await request(
        `/intentos/${remoteAttempt.id}/cancelar`,
        { method: 'PUT', token: remoteAttempt.token }
    );
    remoteAttempt = null;
    enabled = false;
    return result;
}

export function clearRemoteAttempt() {
    remoteAttempt = null;
    enabled = false;
    sequence = Promise.resolve();
}
