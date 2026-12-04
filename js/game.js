import { SALON_BOUNDS } from './utils.js';


/* =====================================================
   PRACTICA 3.3 - INTERACCION VIRTUAL
   MODULO: GAME.JS

   Sistema de juego y clasificación.

   Funciones:
   - Validar recipientes.
   - Registrar aciertos y errores.
   - Controlar cronómetro.
   - Calcular precisión.
   - Gestionar progreso.
   - Recuperar objetos.
   - Reiniciar práctica.
===================================================== */


// =============================================
// CONFIGURACIÓN
// =============================================

const GAME_CONFIG = {

    totalObjects: 20,

    stableVelocity: 0.18,

    stableTime: 0.8,

    containerMargin: 0.12,

    minimumContainerHeight: 0.08,

    maximumContainerHeight: 1.15,

    // Si una figura cae al nivel del piso, se devuelve a su mesa de origen.
    // El centro del objeto se recupera antes de que quede perdida en el suelo.
    fallLimit: 0.45,

    boundaryLimit: 9,

    resetHeight: 1.2,

    objectMasses: {

        sphere: 0.75,

        cube: 0.95,

        pyramid: 0.85,

        hexagonalPrism: 0.90

    }

};


// =============================================
// CREAR SISTEMA DE JUEGO
// =============================================

export function createGameSystem({

    objects,

    containers,

    physics,

    onUpdate = null,

    onComplete = null

}) {

    console.log('[GAME] Inicializando sistema de juego...');


    if (!objects || !containers || !physics) {

        throw new Error(
            '[GAME] Faltan dependencias obligatorias.'
        );

    }


    // =================================
    // ESTADO GENERAL
    // =================================

    let started = false;

    let paused = false;

    let completed = false;

    let elapsedTime = 0;

    let lastReportedSecond = -1;

    let correctCount = 0;

    let errorCount = 0;

    let disposed = false;


    // =================================
    // ESTADO INDIVIDUAL DE FIGURAS
    // =================================

    const objectStates = new Map();


    objects.forEach(object => {

        objectStates.set(object.id, {

            wasGrabbed: false,

            stableTime: 0,

            attemptResolved: false,

            lastContainer: null,

            attempts: 0,

            correct: false

        });

    });


    // =================================
    // ESTADÍSTICAS POR CATEGORÍA
    // =================================

    // Las cantidades se calculan desde los objetos reales.
    const categoryStats = {};

    objects.forEach(object => {

        if (!categoryStats[object.category]) {

            categoryStats[object.category] = {
                correct: 0,
                errors: 0,
                total: 0
            };

        }

        categoryStats[object.category].total++;

    });


    // =================================
    // UTILIDADES
    // =================================

    function clamp(value, min, max) {

        return Math.max(

            min,

            Math.min(max, value)

        );

    }


    function getObjectSpeed(object) {

        return object.body.velocity.length();

    }


    // =================================
    // IDENTIFICAR RECIPIENTE
    // =================================

    /**
     * Comprueba si el centro de una figura
     * se encuentra dentro de un recipiente.
     */

        function findContainer(object) {

        const p = object?.body?.position;

        if (!p || ![p.x, p.y, p.z].every(Number.isFinite)) {
            return null;
        }

        // Usa las mismas medidas con las que scene.js construye cada caja
        return containers.find(c =>
            Math.abs(p.x - c.position.x) <= c.width / 2 &&
            Math.abs(p.z - c.position.z) <= c.depth / 2 &&
            p.y >= c.position.y - 0.1 &&
            p.y <= c.position.y + c.height + 0.15
        ) || null;
    }
    // Convertir identificadores/códigos a una clave única de categoría.
    // El prefijo del código (ESF/CUB/PIR/HEX) prevalece sobre etiquetas visibles.
    function normalizeCategory(value) {
        if (value === null || value === undefined) return null;

        const raw = String(value).trim().toLowerCase();
        const compact = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]/g, '');

        const aliases = {
            esf: 'sphere', esfera: 'sphere', esferas: 'sphere', sphere: 'sphere', spheres: 'sphere',
            cub: 'cube', cubo: 'cube', cubos: 'cube', cube: 'cube', cubes: 'cube',
            pir: 'pyramid', piramide: 'pyramid', piramides: 'pyramid', pyramid: 'pyramid', pyramids: 'pyramid',
            hex: 'hexagonalPrism', prismahexagonal: 'hexagonalPrism', prismashexagonales: 'hexagonalPrism',
            hexagonalprism: 'hexagonalPrism', hexagonalprisms: 'hexagonalPrism'
        };

        return aliases[compact] || null;
    }

    function getObjectCategory(object) {
        const codePrefix = String(object?.code || object?.id || '').trim().toUpperCase().split('-')[0];
        const fromCode = normalizeCategory(codePrefix);
        return fromCode || normalizeCategory(object?.category) || normalizeCategory(object?.categoryName);
    }

    function getContainerCategory(container) {
        return normalizeCategory(container?.category) ||
            normalizeCategory(container?.categoryName) ||
            normalizeCategory(container?.physics?.name);
    }

    // =================================
    // VALIDAR CLASIFICACIÓN
    // =================================

    function validateClassification(object, container) {

        if (!object || !container) {

            return {

                valid: false,

                reason: 'outside-container'

            };

        }


        const objectCategory = getObjectCategory(object);
        const containerCategory = getContainerCategory(container);

        console.log('[GAME] Validando clasificación:', {
            objeto: object.code || object.id,
            categoriaObjeto: objectCategory,
            contenedor: container.categoryName || container.id,
            categoriaContenedor: containerCategory
        });

        if (objectCategory && containerCategory && objectCategory === containerCategory) {

            return {

                valid: true,

                reason: 'correct-category'

            };

        }


        return {

            valid: false,

            reason: objectCategory && containerCategory ? 'incorrect-category' : 'unknown-category'

        };

    }


    // =================================
    // REGISTRAR ACIERTO
    // =================================

    function registerCorrect(object, container) {

        if (object.isClassified) {

            return false;

        }


        object.isClassified = true;

        object.isCorrect = true;

        object.isGrabbed = false;


        correctCount++;


        const stats = categoryStats[object.category];

        if (stats) {

            stats.correct++;

        }


        const state = objectStates.get(object.id);

        state.correct = true;

        state.attemptResolved = true;

        state.lastContainer = container.category;


        // Registrar figura en el recipiente.
        if (!container.objectsInside.includes(object.id)) {

            container.objectsInside.push(object.id);

        }


        // Mantener el objeto en reposo.
        object.body.velocity.set(0, 0, 0);

        object.body.angularVelocity.set(0, 0, 0);

        object.body.sleep();


        console.log(

            `[GAME] ACIERTO: ${object.categoryName} en ${container.categoryName}`

        );


        emitUpdate('correct', {

            object,

            container,

            correctCount,

            errorCount

        });


        checkCompletion();


        return true;

    }


    // =================================
    // REGISTRAR ERROR
    // =================================

    function registerError(object, container) {

        const state = objectStates.get(object.id);


        if (state.attemptResolved) {

            return false;

        }


        errorCount++;


        const stats = categoryStats[object.category];

        if (stats) {

            stats.errors++;

        }


        state.attemptResolved = true;

        state.lastContainer = container.category;

        state.stableTime = 0;


        console.warn(

            `[GAME] ERROR: ${object.categoryName} en ${container.categoryName}`

        );


        emitUpdate('error', {

            object,

            container,

            correctCount,

            errorCount

        });

        // Una clasificación incorrecta se contabiliza y después la figura
        // regresa inmediatamente a su mesa de origen para volver a intentarlo.
        recoverObject(object);

        return true;

    }


    // =================================
    // RECUPERAR OBJETO
    // =================================

    function recoverObject(object) {

        if (!object || object.isGrabbed || object.isClassified) {

            return;

        }


        const body = object.body;


        // Recuperar su masa.
        physics.setDynamic(

            body,

            GAME_CONFIG.objectMasses[object.category] || 1

        );


        // Regresar a la posición inicial.
        body.position.set(

            object.initialPosition.x,

            object.initialPosition.y,

            object.initialPosition.z

        );


        // Restaurar rotación.
        body.quaternion.set(0, 0, 0, 1);


        // Eliminar velocidades.
        body.velocity.set(0, 0, 0);

        body.angularVelocity.set(0, 0, 0);


        body.force.set(0, 0, 0);

        body.torque.set(0, 0, 0);


        // Sincronizar posiciones anteriores e interpoladas para evitar
        // que Cannon conserve la posición del suelo durante el siguiente frame.
        if (body.previousPosition?.copy) {
            body.previousPosition.copy(body.position);
        }

        if (body.interpolatedPosition?.copy) {
            body.interpolatedPosition.copy(body.position);
        }

        if (body.initPosition?.copy) {
            body.initPosition.copy(body.position);
        }

        body.aabbNeedsUpdate = true;
        body.wakeUp();

        // Sincronizar inmediatamente la representación visual.
        if (object.mesh) {
            object.mesh.position.copy(body.position);
            object.mesh.quaternion.set(
                body.quaternion.x,
                body.quaternion.y,
                body.quaternion.z,
                body.quaternion.w
            );
        }

        // Limpiar estado.
        const state = objectStates.get(object.id);

        state.stableTime = 0;

        state.attemptResolved = false;

        state.lastContainer = null;


        object.isGrabbed = false;


        console.log(

            `[GAME] Objeto recuperado: ${object.categoryName}`

        );

    }


    // =================================
    // DETECTAR OBJETOS FUERA DEL ÁREA
    // =================================

    function checkOutOfBounds(object) {

        const position = object.body.position;


        const outside =

            position.y < GAME_CONFIG.fallLimit ||

            position.x < SALON_BOUNDS.minX ||

            position.x > SALON_BOUNDS.maxX ||

            position.z < SALON_BOUNDS.minZ ||

            position.z > SALON_BOUNDS.maxZ;


        if (outside) {

            recoverObject(object);

            return true;

        }


        return false;

    }


    // =================================
    // PROCESAR CLASIFICACIÓN
    // =================================

        function processObject(object, deltaTime) {

        if (object.isClassified) return;

        const state = objectStates.get(object.id);

        // Mientras la tengas en la mano no se valida
        if (object.isGrabbed) {
            state.stableTime = 0;
            state.attemptResolved = false;
            return;
        }

        const container = findContainer(object);

        if (!container) {
            state.stableTime = 0;
            state.attemptResolved = false;
            return;
        }

        state.stableTime += deltaTime;

        if (state.stableTime < GAME_CONFIG.containerDwellTime) return;

        const result = validateClassification(object, container);
        const playing = started && !paused;

        if (!result.valid) {
            if (playing) {
                registerError(object, container);   // cuenta el error y la regresa
            } else {
                recoverObject(object);              // solo la regresa
            }
            return;
        }

        if (playing) {
            registerCorrect(object, container);
        }
    }

    // =================================
    // CRONÓMETRO
    // =================================

    function start() {

        if (completed || started) {

            return;

        }


        started = true;

        paused = false;
        lastReportedSecond = Math.floor(elapsedTime);

        console.log('[GAME] Práctica iniciada.');

        emitUpdate('start');

    }


    function pause() {

        if (!started || paused || completed) {

            return;

        }


        paused = true;

        console.log('[GAME] Práctica pausada.');

        emitUpdate('pause');

    }


    function resume() {

        if (!started || !paused || completed) {

            return;

        }


        paused = false;

        console.log('[GAME] Práctica reanudada.');

        emitUpdate('resume');

    }


    function updateTimer(deltaTime) {

        if (!started || paused || completed) {

            return;

        }


        elapsedTime += deltaTime;

        const currentSecond = Math.floor(elapsedTime);
        if (currentSecond !== lastReportedSecond) {
            lastReportedSecond = currentSecond;
            emitUpdate('tick');
        }

    }


    // =================================
    // CALCULAR PRECISIÓN
    // =================================

    function getAccuracy() {

        const attempts = correctCount + errorCount;


        if (attempts === 0) {

            return 0;

        }


        return Math.round(

            (correctCount / attempts) * 100

        );

    }


    // =================================
    // FORMATO DEL CRONÓMETRO
    // =================================

    function getFormattedTime() {

        const totalSeconds = Math.floor(elapsedTime);


        const minutes = Math.floor(

            totalSeconds / 60

        );


        const seconds = totalSeconds % 60;


        return [

            String(minutes).padStart(2, '0'),

            String(seconds).padStart(2, '0')

        ].join(':');

    }


    // =================================
    // PROGRESO
    // =================================

    function getProgress() {

        return {

            correct: correctCount,

            total: objects.length,

            percentage: Math.round(

                (correctCount / objects.length) * 100

            )

        };

    }


    // =================================
    // COMPROBAR FINALIZACIÓN
    // =================================

    function checkCompletion() {

        if (

            completed ||

            correctCount < objects.length

        ) {

            return;

        }


        completed = true;

        paused = true;


        const results = getStats();


        console.log(

            '[GAME] ¡PRÁCTICA COMPLETADA!'

        );


        console.log(results);


        emitUpdate('complete', results);


        if (typeof onComplete === 'function') {

            onComplete(results);

        }

    }


    // =================================
    // EMITIR ACTUALIZACIONES
    // =================================

    function emitUpdate(event, data = null) {

        if (typeof onUpdate === 'function') {

            onUpdate({

                event,

                data,

                stats: getStats()

            });

        }

    }


    // =================================
    // ACTUALIZAR SISTEMA
    // =================================

       function update(deltaTime = 1 / 60) {

        if (disposed) return;

        const safeDelta = clamp(deltaTime, 0, 0.05);

        updateTimer(safeDelta);   // ya ignora pausa y juego sin iniciar

        objects.forEach(object => {

            if (object.isClassified) return;

            // Figuras caídas fuera de los contenedores
            if (!object.isGrabbed && !findContainer(object)) {
                if (checkOutOfBounds(object)) return;
            }

            processObject(object, safeDelta);
        });
    }


    // =================================
    // ESTADÍSTICAS COMPLETAS
    // =================================

    function getStats() {

        return {

            started,

            paused,

            completed,

            elapsedTime,

            formattedTime: getFormattedTime(),

            correct: correctCount,

            errors: errorCount,

            total: objects.length,

            accuracy: getAccuracy(),

            progress: getProgress(),

            remaining:

                objects.length - correctCount,

            categories: structuredClone(categoryStats)

        };

    }


    // =================================
    // REINICIAR PRÁCTICA
    // =================================

    function reset() {

        console.log('[GAME] Reiniciando práctica...');


        // Reiniciar cronómetro y puntuación.
        started = false;

        paused = false;

        completed = false;

        elapsedTime = 0;
        lastReportedSecond = -1;

        correctCount = 0;

        errorCount = 0;


        // Reiniciar estadísticas.
        Object.keys(categoryStats).forEach(category => {

            categoryStats[category].correct = 0;

            categoryStats[category].errors = 0;

        });


        // Reiniciar recipientes.
        containers.forEach(container => {

            if (Array.isArray(container.objectsInside)) {

                container.objectsInside.length = 0;

            }

        });


        // Reiniciar figuras.
        objects.forEach(object => {

            object.isClassified = false;

            object.isCorrect = false;

            object.isGrabbed = false;


            const state = objectStates.get(object.id);


            state.wasGrabbed = false;

            state.stableTime = 0;

            state.attemptResolved = false;

            state.lastContainer = null;

            state.attempts = 0;

            state.correct = false;


            recoverObject(object);

        });


        console.log('[GAME] Práctica reiniciada.');

        emitUpdate('reset');

    }


    // =================================
    // LIBERAR RECURSOS
    // =================================

    function dispose() {

        if (disposed) {

            return;

        }


        paused = true;

        disposed = true;


        console.log('[GAME] Sistema liberado.');

    }


    // =================================
    // API PÚBLICA
    // =================================

    console.log(

        '[GAME] Sistema de clasificación preparado.'

    );


    return {

        start,

        pause,

        resume,

        update,

        reset,

        getStats,

        getProgress,

        getAccuracy,

        getFormattedTime,

        findContainer,

        validateClassification,

        recoverObject,

        dispose

    };

}
