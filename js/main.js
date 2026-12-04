/* =====================================================
   PRACTICA 3.3 - INTERACCION VIRTUAL
   MODULO PRINCIPAL: MAIN.JS

   Integración general:
   Three.js + Cannon-es + WebXR + Hand Tracking
===================================================== */


import * as THREE from 'three';

import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { VRButton } from 'three/addons/webxr/VRButton.js';

import { createPhysicsWorld } from './physics.js';

import { createLaboratoryScene } from './scene.js';

import { createXRSystem } from './xr.js?v=20261202-pinch-timer-fix-1';

import { createInteractionSystem } from './interaction.js?v=20261202-pinch-timer-fix-1';

import { createGameSystem } from './game.js';

import { createHUD } from './hud.js?v=20261202-pinch-timer-fix-1';

import { createAudioSystem } from './audio.js';

import { createEffectsSystem } from './effects.js';

import { SALON_BOUNDS } from './utils.js';
import {
    startRemoteAttempt,
    registerRemoteClassification,
    finishRemoteAttempt,
    cancelRemoteAttempt,
    isApiConfigured
} from './api.js?v=20261202-vercel-proxy-1';


// =============================================
// ELEMENTOS HTML
// =============================================

const container = document.getElementById(
    'scene-container'
);

const loadingScreen = document.getElementById(
    'loading-screen'
);

const compatibilityStatus = document.getElementById(
    'compatibility-status'
);

const errorMessage = document.getElementById(
    'error-message'
);

const vrButtonContainer = document.getElementById(
    'vr-button-container'
);


// =============================================
// VALIDAR CONTENEDOR
// =============================================

if (!container) {

    throw new Error(
        'No se encontró el elemento scene-container.'
    );

}


// =============================================
// VARIABLES GENERALES
// =============================================

let scene;

let camera;

let renderer;

let controls;

let clock;

let physics;

let laboratory;

let xr;

let interaction;

let game;

let hud;

let audio;

let effects;

let tableCounters;

let initialized = false;

let disposed = false;

let xrCanvasOriginalParent = null;
let xrCanvasOriginalNextSibling = null;
let xrCanvasOriginalStyle = null;

// =============================================
// DIAGNOSTICO TEMPORAL WEBXR / WEBGL
// =============================================
const XR_DIAGNOSTICS = {
    enabled: true,
    frameCount: 0,
    lastReport: 0,
    lastRenderError: null,
    contextLost: false,
    session: null
};

function getXRDiagnosticState() {
    const gl = renderer?.getContext?.();
    const session = renderer?.xr?.getSession?.() || XR_DIAGNOSTICS.session;
    const drawingBuffer = gl ? {
        width: gl.drawingBufferWidth,
        height: gl.drawingBufferHeight,
        contextLost: gl.isContextLost()
    } : null;

    return {
        presenting: Boolean(renderer?.xr?.isPresenting),
        sessionActive: Boolean(session),
        visibilityState: session?.visibilityState || 'no-session',
        inputSources: session?.inputSources?.length ?? 0,
        handSources: session ? Array.from(session.inputSources).filter(source => Boolean(source.hand)).length : 0,
        animationFrames: XR_DIAGNOSTICS.frameCount,
        rendererCalls: renderer?.info?.render?.calls ?? null,
        triangles: renderer?.info?.render?.triangles ?? null,
        drawingBuffer
    };
}

function reportXRDiagnostic(label, extra = {}) {
    if (!XR_DIAGNOSTICS.enabled) return;
    console.log(`[XR DIAGNOSTIC] ${label}`, {
        time: new Date().toISOString(),
        ...getXRDiagnosticState(),
        ...extra
    });
}

function installXRDiagnostics() {
    if (!renderer?.domElement) return;

    const canvas = renderer.domElement;
    const gl = renderer.getContext();

    canvas.addEventListener('webglcontextlost', event => {
        XR_DIAGNOSTICS.contextLost = true;
        console.error('[XR DIAGNOSTIC] WEBGL CONTEXT LOST', {
            statusMessage: event.statusMessage || 'sin mensaje',
            state: getXRDiagnosticState()
        });
        // No se llama preventDefault: no alteramos el comportamiento de recuperación.
    }, false);

    canvas.addEventListener('webglcontextrestored', () => {
        XR_DIAGNOSTICS.contextLost = false;
        reportXRDiagnostic('WEBGL CONTEXT RESTORED');
    }, false);

    document.addEventListener('visibilitychange', () => {
        reportXRDiagnostic('DOCUMENT VISIBILITY CHANGE', {
            documentVisibility: document.visibilityState
        });
    });

    window.addEventListener('error', event => {
        console.error('[XR DIAGNOSTIC] WINDOW ERROR', {
            message: event.message,
            filename: event.filename,
            line: event.lineno,
            column: event.colno
        });
    });

    window.addEventListener('unhandledrejection', event => {
        console.error('[XR DIAGNOSTIC] UNHANDLED PROMISE REJECTION', event.reason);
    });

    // Consultas puntuales al contexto; no modifican el estado gráfico.
    reportXRDiagnostic('DIAGNOSTICS INSTALLED', {
        webglVersion: gl ? (gl instanceof WebGL2RenderingContext ? 'WebGL2' : 'WebGL1') : 'unknown',
        renderer: gl?.getParameter?.(gl.RENDERER) || 'unknown',
        vendor: gl?.getParameter?.(gl.VENDOR) || 'unknown'
    });
}


// =============================================
// CONFIGURACIÓN GENERAL
// =============================================

const APP_CONFIG = {

    background: 0x080D1B,

    // Inicio centrado en el pasillo libre entre las mesas.
    cameraPosition: {

        x: 0,

        y: 1.65,

        z: 1.55

    },

    cameraTarget: {

        x: 0,

        y: 1.15,

        z: -1.25

    },

    maxPixelRatio: 2,

    enableShadows: true

};


// =============================================
// MENSAJES
// =============================================

function showError(message) {

    console.error('[MAIN]', message);


    if (errorMessage) {

        errorMessage.textContent = message;

    }

}


function setStatus(message) {

    if (compatibilityStatus) {

        compatibilityStatus.textContent = message;

    }

}


// =============================================
// CREAR ESCENA
// =============================================

function initializeScene() {

    scene = new THREE.Scene();

    scene.background = new THREE.Color(
        APP_CONFIG.background
    );


    // Cámara.
    camera = new THREE.PerspectiveCamera(

        70,

        container.clientWidth /
        container.clientHeight,

        0.05,

        100

    );


    camera.position.set(

        APP_CONFIG.cameraPosition.x,

        APP_CONFIG.cameraPosition.y,

        APP_CONFIG.cameraPosition.z

    );


    camera.lookAt(

        APP_CONFIG.cameraTarget.x,

        APP_CONFIG.cameraTarget.y,

        APP_CONFIG.cameraTarget.z

    );


    // Renderer.
    renderer = new THREE.WebGLRenderer({

        antialias: true,

        alpha: false,

        powerPreference: 'high-performance'

    });


    renderer.setPixelRatio(

        Math.min(

            window.devicePixelRatio,

            APP_CONFIG.maxPixelRatio

        )

    );


    renderer.setSize(

        container.clientWidth,

        container.clientHeight

    );


    renderer.outputColorSpace = THREE.SRGBColorSpace;

    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    renderer.toneMappingExposure = 0.85;


    renderer.shadowMap.enabled =

        APP_CONFIG.enableShadows;

    renderer.shadowMap.type =

        THREE.PCFShadowMap;


    // Habilitar WebXR.
    renderer.xr.enabled = true;

    renderer.xr.setReferenceSpaceType('local-floor');


    renderer.domElement.setAttribute(

        'aria-label',

        'Vista tridimensional del laboratorio virtual'

    );


    renderer.domElement.id = 'vr-renderer-canvas';
    xrCanvasOriginalParent = container;
    xrCanvasOriginalNextSibling = null;
    xrCanvasOriginalStyle = renderer.domElement.getAttribute('style') || '';
    container.appendChild(renderer.domElement);

    installXRDiagnostics();


    // Controles de escritorio.
    controls = new OrbitControls(

        camera,

        renderer.domElement

    );


    controls.enableDamping = true;

    controls.dampingFactor = 0.06;

    controls.target.set(

        APP_CONFIG.cameraTarget.x,

        APP_CONFIG.cameraTarget.y,

        APP_CONFIG.cameraTarget.z

    );


    controls.enablePan = false;

    controls.screenSpacePanning = false;

    controls.minDistance = 1.8;

    controls.maxDistance = 4.1;

    controls.minPolarAngle = 0.7;

    controls.maxPolarAngle = 1.45;


    clock = new THREE.Timer();


    clampDesktopCamera();

    console.log('[MAIN] Escena y renderer preparados.');

}


// =============================================
// CREAR MOTOR FÍSICO
// =============================================

function initializePhysics() {

    physics = createPhysicsWorld();


    console.log(

        '[MAIN] Motor físico conectado.',

        physics.getStats()

    );

}


// =============================================
// CONSTRUIR LABORATORIO
// =============================================

async function initializeLaboratory() {

    laboratory = await createLaboratoryScene(

        scene,

        physics

    );
    // ==========================================
    // DIAGNOSTICO DE CONTENEDORES Y FIGURAS
    // ==========================================

    window.__VR_DEBUG__ = {
        containers: laboratory.containers,
        objects: laboratory.objects
    };

    console.log(
        "[VR DIAGNOSTIC] Contenedores:",
        laboratory.containers
    );

    console.log(
        "[VR DIAGNOSTIC] Figuras:",
        laboratory.objects
    );

    console.log("[VR DIAGNOSTIC] Diagnóstico disponible.");


    // Se retiran los letreros flotantes de las mesas.
    // Las etiquetas se conservan únicamente sobre los recipientes.

    console.log('[MAIN] Laboratorio con pasillo central y recipientes etiquetados.');

}


// =============================================
// INICIALIZAR XR
// =============================================

function initializeXR() {

    xr = createXRSystem(

        renderer,

        scene

    );


    console.log('[MAIN] Seguimiento XR preparado.');

}


// =============================================
// INICIALIZAR AUDIO
// =============================================

function initializeAudio() {

    audio = createAudioSystem();


    console.log('[MAIN] Audio preparado.');

}


// =============================================
// INICIALIZAR EFECTOS
// =============================================

function initializeEffects() {

    effects = createEffectsSystem(scene);


    console.log('[MAIN] Efectos preparados.');

}


// =============================================
// INICIALIZAR HUD
// =============================================

function initializeHUD() {

    hud = createHUD(camera, {

        scene,

        onStart: () => {
            if (!game) return;
            const stats = game.getStats();
            if (stats.started) {
                game.resume();
            } else {
                game.start();
            }
        },

        onReset: () => {

            resetApplication();

        },


        onExit: () => {

            exitVR();

        }

    });


    console.log('[MAIN] HUD conectado.');

}


// =============================================
// INICIALIZAR INTERACCIÓN
// =============================================

function initializeInteraction() {

    interaction = createInteractionSystem({

        xr,

        physics,

        objects: laboratory.objects,

        camera,

        hud

    });


    console.log('[MAIN] Interacción conectada.');

}


// =============================================
// INICIALIZAR JUEGO
// =============================================

function initializeGame() {

    const containerIds = {
        sphere: 1,
        cube: 2,
        pyramid: 3,
        hexagonalPrism: 4
    };

    game = createGameSystem({

        objects: laboratory.objects,

        containers: laboratory.containers,

        physics,


        onUpdate: event => {

            const {

                event: eventType,

                data,

                stats

            } = event;

            // Sincronización remota opcional. La URL de api.js permanece
            // vacía hasta que FastAPI/Vercel esté desplegado.
            if (eventType === 'start' && isApiConfigured()) {
                startRemoteAttempt().catch(error =>
                    console.error('[API] No se pudo iniciar el intento remoto:', error)
                );
            }

            if ((eventType === 'correct' || eventType === 'error') && data?.object && data?.container) {
                const object = data.object;
                const category = object.category;
                const codigo = object.code || object.id;
                const idContenedor = containerIds[data.container.category];

                if (codigo && idContenedor) {
                    registerRemoteClassification({
                        codigo,
                        idContenedor,
                        claveEvento: crypto.randomUUID()
                    }).catch(error =>
                        console.error('[API] Clasificación pendiente/no confirmada:', error)
                    );
                }
            }

            if (eventType === 'complete' && isApiConfigured()) {
                finishRemoteAttempt().catch(error =>
                    console.error('[API] No se pudo finalizar el intento remoto:', error)
                );
            }

            if (eventType === 'reset' && isApiConfigured()) {
                cancelRemoteAttempt().catch(error =>
                    console.warn('[API] No se pudo cancelar el intento remoto:', error)
                );
            }

            // Actualizar HUD.
            if (hud) {

                hud.updateStats(stats);

            }

            if (tableCounters) {

                tableCounters.update(stats.categories);

            }


            // Acierto.
            if (eventType === 'correct') {

                audio.playCorrect();


                if (data?.object) {

                    const position = new THREE.Vector3(

                        data.object.body.position.x,

                        data.object.body.position.y,

                        data.object.body.position.z

                    );


                    effects.correct(position);

                }

            }


            // Error.
            if (eventType === 'error') {

                audio.playError();


                if (data?.object) {

                    const position = new THREE.Vector3(

                        data.object.body.position.x,

                        data.object.body.position.y,

                        data.object.body.position.z

                    );


                    effects.error(position);

                }

            }


            // Reinicio.
            if (eventType === 'reset') {

                effects.clear();

                hud.updateStats(stats);

            }


            // Finalización.
            if (eventType === 'complete') {

                audio.playComplete();

                console.log(

                    '[MAIN] Resultados finales:',

                    data

                );

            }

        },


        onComplete: results => {

            console.log(

                '[MAIN] ¡Laboratorio completado!',

                results

            );

        }

    });


    const initialStats = game.getStats();

    hud.updateStats(initialStats);

    tableCounters?.update(initialStats.categories);


    console.log('[MAIN] Sistema de juego conectado.');

}


// =============================================
// CANVAS A PANTALLA COMPLETA DURANTE WEBXR
// =============================================

function placeCanvasForXR() {
    if (!renderer?.domElement) return;

    const canvas = renderer.domElement;

    // Sacar el canvas de contenedores Bootstrap/overflow que puedan limitarlo.
    if (canvas.parentElement !== document.body) {
        xrCanvasOriginalParent = canvas.parentElement || container;
        xrCanvasOriginalNextSibling = canvas.nextSibling;
        xrCanvasOriginalStyle = canvas.getAttribute('style') || '';
        document.body.appendChild(canvas);
    }

    canvas.id = 'vr-renderer-canvas';
    canvas.style.setProperty('position', 'fixed', 'important');
    canvas.style.setProperty('left', '0', 'important');
    canvas.style.setProperty('top', '0', 'important');
    canvas.style.setProperty('right', '0', 'important');
    canvas.style.setProperty('bottom', '0', 'important');
    canvas.style.setProperty('width', '100vw', 'important');
    canvas.style.setProperty('height', '100vh', 'important');
    canvas.style.setProperty('height', '100dvh', 'important');
    canvas.style.setProperty('max-width', 'none', 'important');
    canvas.style.setProperty('max-height', 'none', 'important');
    canvas.style.setProperty('margin', '0', 'important');
    // Mantener el canvas debajo de las capas de controles del emulador.
    canvas.style.setProperty('z-index', '0', 'important');
    canvas.style.setProperty('display', 'block', 'important');
    canvas.style.setProperty('pointer-events', 'auto', 'important');

    document.documentElement.classList.add('xr-active');
    document.body.classList.add('xr-active');

    console.log('[MAIN] Canvas XR colocado a pantalla completa:', {
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        canvas: `${canvas.clientWidth}x${canvas.clientHeight}`,
        parent: canvas.parentElement?.tagName
    });
}

function restoreCanvasAfterXR() {
    const canvas = renderer?.domElement;
    if (!canvas) return;

    document.documentElement.classList.remove('xr-active');
    document.body.classList.remove('xr-active');

    const parent = xrCanvasOriginalParent || container;
    if (parent && canvas.parentElement !== parent) {
        if (xrCanvasOriginalNextSibling && xrCanvasOriginalNextSibling.parentElement === parent) {
            parent.insertBefore(canvas, xrCanvasOriginalNextSibling);
        } else {
            parent.appendChild(canvas);
        }
    }

    if (xrCanvasOriginalStyle) {
        canvas.setAttribute('style', xrCanvasOriginalStyle);
    } else {
        canvas.removeAttribute('style');
    }

    console.log('[MAIN] Canvas restaurado al contenedor del laboratorio.');
}


// =============================================
// CONFIGURAR BOTÓN WEBXR
// =============================================

function initializeVRButton() {

    if (!navigator.xr) {

        setStatus(

            'WebXR no está disponible en este navegador. Puedes explorar el laboratorio en modo escritorio.'

        );


        return;

    }


    const button = VRButton.createButton(

        renderer,

        {

            requiredFeatures: [

                'hand-tracking'

            ],

            optionalFeatures: [

                'local-floor',

                'bounded-floor'

            ]

        }

    );


    button.id = 'enter-vr-button';


    vrButtonContainer.appendChild(button);


    setStatus(

        'WebXR disponible. Utiliza Meta Quest Browser para entrar en VR.'

    );


    // =================================
    // SESIÓN INICIADA
    // =================================

    renderer.xr.addEventListener(

        'sessionstart',

        () => {

            console.log(

                '[MAIN] Sesión inmersiva iniciada.'

            );

            XR_DIAGNOSTICS.session = renderer.xr.getSession();
            reportXRDiagnostic('XR SESSION START');

            XR_DIAGNOSTICS.session?.addEventListener('visibilitychange', () => {
                reportXRDiagnostic('XR SESSION VISIBILITY CHANGE');
            });
            XR_DIAGNOSTICS.session?.addEventListener('end', () => {
                reportXRDiagnostic('XR SESSION END EVENT');
                XR_DIAGNOSTICS.session = null;
            }, { once: true });

            // Cambiar de la página web al modo inmersivo de pantalla completa.
            placeCanvasForXR();

            audio.initialize();


            // La sesión VR no inicia automáticamente la práctica.
            // El usuario pulsa COMENZAR en el panel físico del pizarrón.
            if (game.getStats().started && game.getStats().paused) {
                game.resume();
            } else if (!game.getStats().started) {
                console.log('[MAIN] Esperando que se pulse COMENZAR en el pizarrón.');
            }


            controls.enabled = false;

            hud.setVisible(true);


            setStatus(

                'Experiencia VR activa. Seguimiento de manos habilitado.'

            );

        }

    );


    // =================================
    // SESIÓN FINALIZADA
    // =================================

    renderer.xr.addEventListener(

        'sessionend',

        () => {

            console.log(

                '[MAIN] Sesión inmersiva finalizada.'

            );

            reportXRDiagnostic('XR SESSION END HANDLER');
            XR_DIAGNOSTICS.session = null;

            // Restaurar la navegación y el diseño normal de la página.
            restoreCanvasAfterXR();

            interaction.releaseAll();

            game.pause();


            controls.enabled = true;

            hud.setVisible(true);


            // Recuperar las dimensiones de escritorio después de salir
            // de la sesión inmersiva. Se difiere al siguiente frame para
            // permitir que WebXR termine de liberar la presentación.
            requestAnimationFrame(() => {

                handleResize();

            });


            setStatus(

                'Sesión VR finalizada. El laboratorio continúa disponible en modo escritorio.'

            );

        }

    );

}


// =============================================
// REINICIAR APLICACIÓN
// =============================================

function resetApplication() {

    if (!game || !interaction) {

        return;

    }


    console.log('[MAIN] Reiniciando laboratorio...');


    interaction.releaseAll();

    game.reset();


    // Actualizar sincronización.
    physics.syncAll(laboratory.objects);


    hud.updateStats(

        game.getStats()

    );


    console.log('[MAIN] Reinicio completado.');

}


// =============================================
// SALIR DE VR
// =============================================

async function exitVR() {

    if (!renderer || !renderer.xr) {

        return;

    }


    try {

        const session = renderer.xr.getSession();


        if (session) {

            await session.end();

            console.log('[MAIN] Salida de VR solicitada.');

        }

    } catch (error) {

        console.error(

            '[MAIN] Error al salir de VR:',

            error

        );

    }

}


// =============================================
// COMPATIBILIDAD WEBXR
// =============================================

async function checkXRCompatibility() {

    if (!navigator.xr) {

        setStatus(

            'Este navegador no ofrece WebXR. Modo escritorio disponible.'

        );

        return false;

    }


    try {

        const supported = await navigator.xr.isSessionSupported(

            'immersive-vr'

        );


        if (supported) {

            setStatus(

                'Dispositivo compatible con realidad virtual.'

            );

        } else {

            setStatus(

                'No se detectó soporte VR en este dispositivo. Puedes explorar el modo escritorio.'

            );

        }


        return supported;

    } catch (error) {

        console.warn(

            '[MAIN] No fue posible comprobar WebXR:',

            error

        );


        return false;

    }

}


// =============================================
// INICIAR PRÁCTICA EN ESCRITORIO
// =============================================

function setupDesktopStart() {

    renderer.domElement.addEventListener(

        'pointerdown',

        () => {

            if (!renderer.xr.isPresenting) {

                audio.initialize();

                if (!game.getStats().started) {

                    game.start();

                }

            }

        }

    );

}


// =============================================
// LIMITAR CÁMARA DE ESCRITORIO AL INTERIOR DEL SALÓN
// =============================================

function clampDesktopCamera() {

    if (!camera || !controls || renderer.xr.isPresenting) {

        return;

    }


    camera.position.x = THREE.MathUtils.clamp(
        camera.position.x,
        SALON_BOUNDS.minX + 0.25,
        SALON_BOUNDS.maxX - 0.25
    );

    camera.position.y = THREE.MathUtils.clamp(
        camera.position.y,
        1.05,
        2.45
    );

    camera.position.z = THREE.MathUtils.clamp(
        camera.position.z,
        SALON_BOUNDS.minZ + 0.25,
        SALON_BOUNDS.maxZ - 0.25
    );


    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -0.9, 0.9);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.95, 1.45);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -0.9, 0.9);

    controls.update();

}


// =============================================
// AJUSTAR TAMAÑO
// =============================================

function handleResize() {

    if (!camera || !renderer || !container) {

        return;

    }


    // Durante una sesión inmersiva, WebXR administra el tamaño
    // del framebuffer y el viewport de cada ojo. No llamar a
    // setSize() ni setPixelRatio() mientras VR está activo.
    if (renderer.xr && renderer.xr.isPresenting) {

        return;

    }


    const width = container.clientWidth;

    const height = container.clientHeight;


    // Evitar dimensiones inválidas cuando el contenedor está oculto.
    if (width <= 0 || height <= 0) {

        return;

    }


    camera.aspect = width / height;

    camera.updateProjectionMatrix();


    renderer.setSize(

        width,

        height

    );


    // El pixel ratio se configura una sola vez al crear el renderer.
    // No es necesario modificarlo en cada evento resize.

    console.log(

        '[MAIN] Dimensiones de escritorio actualizadas:',

        width,

        'x',

        height

    );

}


// =============================================
// CICLO PRINCIPAL
// =============================================

function animate() {
    if (disposed) return;

    XR_DIAGNOSTICS.frameCount++;

    // THREE.Timer reemplaza a THREE.Clock en versiones recientes.
    clock.update();
    const deltaTime = Math.min(clock.getDelta(), 0.05);

    try {
        // INTERACCIÓN DE MANOS
        interaction.update(deltaTime);

        // MOTOR FÍSICO
        physics.step(deltaTime);

        // SINCRONIZAR MALLAS
        physics.syncAll(laboratory.objects);

        // SISTEMA DE JUEGO
        game.update(deltaTime);
        hud.updateStats(game.getStats());

        // ACTUALIZAR HUD Y EFECTOS
        hud.update(deltaTime, xr);
        effects.update(deltaTime);

        // CONTROLES DE ESCRITORIO
        if (!renderer.xr.isPresenting) {
            controls.update();
            clampDesktopCamera();
        }

        // RENDERIZAR
        renderer.render(scene, camera);

    } catch (error) {
        if (XR_DIAGNOSTICS.lastRenderError !== error) {
            XR_DIAGNOSTICS.lastRenderError = error;
            console.error('[XR DIAGNOSTIC] ERROR DURANTE EL CICLO ANIMATE', error, getXRDiagnosticState());
        }
        // Se vuelve a lanzar para conservar el comportamiento original y hacer visible el error.
        throw error;
    }

    // Informe limitado a uno cada dos segundos para no saturar la consola.
    const now = performance.now();
    if (XR_DIAGNOSTICS.enabled && now - XR_DIAGNOSTICS.lastReport >= 2000) {
        XR_DIAGNOSTICS.lastReport = now;
        reportXRDiagnostic('ANIMATION LOOP HEARTBEAT', {
            deltaTime,
            canvasConnected: renderer.domElement.isConnected,
            canvasRect: (() => {
                const rect = renderer.domElement.getBoundingClientRect();
                return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
            })()
        });
    }
}


// =============================================
// LIBERAR RECURSOS
// =============================================

function cleanup() {

    if (disposed) {

        return;

    }


    disposed = true;

    document.documentElement.classList.remove('xr-active');
    document.body.classList.remove('xr-active');

    document.documentElement.classList.remove('xr-active');
    document.body.classList.remove('xr-active');

    console.log('[MAIN] Liberando recursos...');


    renderer.setAnimationLoop(null);


    interaction?.dispose();

    xr?.dispose();

    game?.dispose();

    hud?.dispose();

    tableCounters?.dispose();

    effects?.dispose();

    audio?.dispose();

    physics?.dispose();


    controls?.dispose();


    renderer?.dispose();


    if (renderer?.domElement.parentElement) {

        renderer.domElement.remove();

    }


    window.removeEventListener(

        'resize',

        handleResize

    );


    console.log('[MAIN] Aplicación finalizada.');

}


// =============================================
// INICIALIZAR APLICACIÓN
// =============================================

async function initializeApplication() {

    try {

        console.log(

            '===================================='

        );

        console.log(

            'PRACTICA 3.3 - INTERACCION VIRTUAL'

        );

        console.log(

            'INICIALIZANDO LABORATORIO'

        );

        console.log(

            '===================================='

        );


        // 1. Escena.
        initializeScene();


        // 2. Física.
        initializePhysics();


        // 3. Laboratorio.
        await initializeLaboratory();


        // 4. Seguimiento de manos.
        initializeXR();


        // 5. Audio.
        initializeAudio();


        // 6. Efectos.
        initializeEffects();


        // 7. HUD.
        initializeHUD();


        // 8. Interacción.
        initializeInteraction();


        // 9. Juego.
        initializeGame();


        // 10. Botón VR.
        initializeVRButton();


        // 11. Inicio de escritorio.
        setupDesktopStart();


        // 12. Eventos de ventana.
        window.addEventListener(

            'resize',

            handleResize

        );


        window.addEventListener(

            'beforeunload',

            cleanup

        );


        // 13. Compatibilidad.
        await checkXRCompatibility();


        // 14. Ocultar pantalla de carga.
        if (loadingScreen) {

            loadingScreen.classList.add('hidden');

        }


        // 15. Activar animación.
        renderer.setAnimationLoop(animate);

        reportXRDiagnostic('ANIMATION LOOP STARTED');


        initialized = true;


        console.log(

            '===================================='

        );

        console.log(

            'INTEGRACION DEL LABORATORIO VERIFICADA'

        );

        console.log(

            'Objetos:', laboratory.objects.length

        );

        console.log(

            'Recipientes:', laboratory.containers.length

        );

        console.log(

            'Mesas:', laboratory.tables.length

        );

        console.log(

            'Cuerpos físicos:', physics.getStats().bodies

        );

        console.log(

            '===================================='

        );


    } catch (error) {

        console.error(

            '[MAIN] Error al inicializar:',

            error

        );


        showError(

            error.message || 'Error al iniciar el laboratorio.'

        );


        if (loadingScreen) {

            loadingScreen.classList.add('hidden');

        }

    }

}


// =============================================
// ARRANQUE
// =============================================

initializeApplication();
