
/* =====================================================
   PRACTICA 3.3 - INTERACCION VIRTUAL
   MODULO: HUD.JS
   Panel de pizarrón con cronómetro y controles 3D.
===================================================== */

import * as THREE from 'three';


// =============================================
// CONFIGURACIÓN
// =============================================

const HUD_CONFIG = {

    panelDistance: 1.45,

    panelWidth: 1.05,

    panelHeight: 0.72,

    updateInterval: 0.15,

    pinchDistance: 0.13,

    exitDwellSeconds: 1.5

};


// =============================================
// CREAR TEXTURA DE PANEL
// =============================================

function createPanelTexture() {

    const canvas = document.createElement('canvas');

    canvas.width = 1024;

    canvas.height = 700;

    const context = canvas.getContext('2d');

    return { canvas, context };

}


// =============================================
// DIBUJAR PANEL
// =============================================

function drawPanel(context, stats, width, height) {

    context.clearRect(0, 0, width, height);

    // Fondo claro coordinado con el aula y el HUD
    const background = context.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, '#F4F8FC');
    background.addColorStop(1, '#DCEAF4');

    context.fillStyle = background;
    context.beginPath();
    context.roundRect(8, 8, width - 16, height - 16, 28);
    context.fill();

    context.strokeStyle = '#28A9C7';
    context.lineWidth = 9;
    context.beginPath();
    context.roundRect(10, 10, width - 20, height - 20, 26);
    context.stroke();

    // Encabezado.
    context.fillStyle = '#14243D';
    context.font = 'bold 43px Arial';
    context.fillText('Salon Interactivo  ·  3.3', 48, 72);

    context.fillStyle = '#52677F';
    context.font = 'bold 25px Arial';
    context.fillText('PANEL DE CLASIFICACIÓN', 48, 112);

    // Progreso general.
    context.fillStyle = '#14243D';
    context.font = 'bold 36px Arial';
    context.fillText(`PROGRESO  ${stats.correct} / ${stats.total}`, 48, 190);

    const barX = 48;
    const barY = 218;
    const barWidth = 928;
    const barHeight = 25;

    context.fillStyle = '#C5D5E2';
    context.beginPath();
    context.roundRect(barX, barY, barWidth, barHeight, 12);
    context.fill();

    const percentage = Math.max(0, Math.min(100, stats.progress?.percentage || 0));
    context.fillStyle = '#20AFCB';
    context.beginPath();
    context.roundRect(barX, barY, barWidth * percentage / 100, barHeight, 12);
    context.fill();

    // Tarjeta central del cronómetro: siempre visible y con alto contraste.
    context.fillStyle = '#FFFFFF';
    context.beginPath();
    context.roundRect(300, 285, 424, 205, 24);
    context.fill();

    context.strokeStyle = '#7865FF';
    context.lineWidth = 5;
    context.beginPath();
    context.roundRect(300, 285, 424, 205, 24);
    context.stroke();

    context.textAlign = 'center';
    context.fillStyle = '#52677F';
    context.font = 'bold 30px Arial';
    context.fillText('TIEMPO TRANSCURRIDO', 512, 338);

    context.fillStyle = '#14243D';
    context.font = 'bold 104px Arial';
    context.fillText(stats.formattedTime || '00:00', 512, 445);
    context.textAlign = 'left';

    // Indicadores inferiores.
    context.fillStyle = '#16865F';
    context.font = 'bold 34px Arial';
    context.fillText(`ACIERTOS: ${stats.correct}`, 55, 555);

    context.fillStyle = '#C34462';
    context.fillText(`ERRORES: ${stats.errors}`, 540, 555);

    context.fillStyle = '#52677F';
    context.font = 'bold 28px Arial';
    context.fillText(`PRECISIÓN: ${stats.accuracy}%`, 55, 625);

    let status = 'PULSA COMENZAR PARA INICIAR';
    if (stats.completed) status = 'PRÁCTICA COMPLETADA';
    else if (stats.paused) status = 'PRÁCTICA EN PAUSA';
    else if (stats.started) status = 'PRÁCTICA EN CURSO';

    context.textAlign = 'right';
    context.fillStyle = stats.completed ? '#16865F' : '#52677F';
    context.font = 'bold 24px Arial';
    context.fillText(status, 970, 625);
    context.textAlign = 'left';
}


// =============================================
// CREAR TEXTURA DE BOTÓN
// =============================================

function createButtonTexture(label, color) {

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 164;

    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);

    const gradient = context.createLinearGradient(0, 0, 512, 164);
    gradient.addColorStop(0, '#F8FBFE');
    gradient.addColorStop(1, '#DCEAF4');

    context.fillStyle = gradient;
    context.beginPath();
    context.roundRect(7, 7, 498, 150, 24);
    context.fill();

    context.shadowColor = color;
    context.shadowBlur = 10;
    context.strokeStyle = color;
    context.lineWidth = 8;
    context.beginPath();
    context.roundRect(10, 10, 492, 144, 21);
    context.stroke();
    context.shadowBlur = 0;

    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = 'bold 46px Arial';
    context.fillStyle = '#14243D';
    context.fillText(label, 256, 84);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

// =============================================
// CREAR SISTEMA HUD
// =============================================

export function createHUD(camera, {

    scene = null,

    onStart = null,

    onReset = null,

    onExit = null

} = {}) {

    console.log('[HUD] Creando panel tridimensional...');


    const group = new THREE.Group();

    group.name = 'VR-HUD';


    // Panel y botones quedan juntos en el pizarrón, frente al usuario.
    // El grupo está en la pared opuesta a los contenedores.
    const buttonGroup = new THREE.Group();
    buttonGroup.name = 'VR-Classroom-Controls';
    buttonGroup.position.set(0, 1.68, 4.02);
    buttonGroup.rotation.y = Math.PI;

    if (scene) {
        scene.add(buttonGroup);
    } else {
        console.warn('[HUD] No se proporcionó scene; los controles no podrán montarse en la pared.');
    }

    // El panel es hijo del grupo del pizarrón, no de la cámara.
    // Así el cronómetro queda visible junto a los botones en el aula.
    buttonGroup.add(group);


    // =================================
    // PANEL PRINCIPAL
    // =================================

    const textureData = createPanelTexture();

    const panelTexture = new THREE.CanvasTexture(
        textureData.canvas
    );

    panelTexture.colorSpace = THREE.SRGBColorSpace;


    const panelMaterial = new THREE.MeshBasicMaterial({

        map: panelTexture,

        transparent: true,

        side: THREE.DoubleSide,

        depthTest: false

    });


    const panel = new THREE.Mesh(

        new THREE.PlaneGeometry(

            2.50,

            1.18

        ),

        panelMaterial

    );


    panel.position.set(
        0,
        0.66,
        0.10
    );


    panel.renderOrder = 1000;

    group.add(panel);


    // =================================
    // BOTONES 3D EN LA PARED DEL PIZARRÓN
    // =================================

    function createButton(label, color, x, action) {

        const texture = createButtonTexture(label, color);
        const material = new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            side: THREE.DoubleSide,
            depthWrite: false,
            toneMapped: false
        });

        const mesh = new THREE.Mesh(
            new THREE.PlaneGeometry(0.78, 0.25),
            material
        );

        // Mismo tamaño y distribución horizontal del proyecto de referencia.
        mesh.position.set(x, -0.43, 0.11);
        mesh.renderOrder = 1100;
        mesh.userData.action = action;
        mesh.userData.type = 'vr-button';
        mesh.userData.label = label;
        mesh.userData.cooldown = false;
        mesh.userData.baseColor = 0xffffff;
        mesh.userData.hoverColor = 0xbde9ff;
        mesh.userData.texture = texture;

        buttonGroup.add(mesh);
        return mesh;
    }

    const startButton = createButton(
        'COMENZAR',
        '#28D9FF',
        -0.88,
        'start'
    );

    const resetButton = createButton(
        'REINICIAR',
        '#7865FF',
        0,
        'reset'
    );

    const exitButton = createButton(
        'SALIR VR',
        '#A78BFA',
        0.88,
        'exit'
    );

    const buttons = [startButton, resetButton, exitButton];

    let exitRequestInProgress = false;

    function resetSessionState() {
        if (disposed) return;

        exitTriggered = false;
        exitRequestInProgress = false;
        gazeElapsed = 0;

        buttons.forEach(button => {
            button.userData.cooldown = false;
            button.material.color.setHex(0xffffff);
        });

        console.log('[HUD] Estado de controles restablecido para una nueva sesión.');
    }

    function requestExit() {
        if (disposed || exitRequestInProgress) return false;

        exitRequestInProgress = true;
        exitTriggered = true;
        exitButton.userData.cooldown = true;
        exitButton.material.color.setHex(0xbde9ff);

        console.log('[HUD] Solicitando salida de VR...');

        try {
            const result = typeof onExit === 'function' ? onExit() : null;

            // main.js usa exitVR() async; esperar a que session.end() termine.
            if (result && typeof result.then === 'function') {
                result.then(
                    () => resetSessionState(),
                    error => {
                        console.error('[HUD] No se pudo completar la salida VR:', error);
                        resetSessionState();
                    }
                );
            } else {
                // Respaldo para callbacks síncronos.
                setTimeout(resetSessionState, 800);
            }
        } catch (error) {
            console.error('[HUD] Error al solicitar salida VR:', error);
            resetSessionState();
        }

        return true;
    }

    function activateButton(button) {
        if (!button || button.userData.cooldown || disposed) return false;

        const action = button.userData.action;

        if (action === 'exit') {
            button.userData.cooldown = true;
            button.material.color.setHex(0xbde9ff);
            console.log(`[HUD] Botón activado: ${button.userData.label}`);
            return requestExit();
        }

        button.userData.cooldown = true;
        button.material.color.setHex(0xbde9ff);

        console.log(`[HUD] Botón activado: ${button.userData.label}`);

        if (action === 'start' && typeof onStart === 'function') onStart();
        if (action === 'reset' && typeof onReset === 'function') onReset();

        setTimeout(() => {
            if (!disposed) {
                button.userData.cooldown = false;
                button.material.color.setHex(0xffffff);
            }
        }, 650);

        return true;
    }

    function setHoveredButton(chosen) {
        buttons.forEach(button => {
            if (button.userData.cooldown) return;
            button.material.color.setHex(chosen === button ? 0xbde9ff : 0xffffff);
        });
    }

    // =================================
    // ESTADO
    // =================================

    let currentStats = {

        correct: 0,

        errors: 0,

        total: 20,

        accuracy: 0,

        formattedTime: '00:00',

        progress: {

            percentage: 0

        },

        completed: false,

        started: false,

        paused: false

    };


    let updateAccumulator = 0;

    let previousPinching = {

        left: false,

        right: false

    };


    let disposed = false;
    let gazeElapsed = 0;
    let exitTriggered = false;
    const gazeRaycaster = new THREE.Raycaster();
    const gazeOrigin = new THREE.Vector3();
    const gazeDirection = new THREE.Vector3();


    // =================================
    // ACTUALIZAR ESTADÍSTICAS
    // =================================

    function updateStats(stats) {
        if (!stats || disposed) return;

        const previous = currentStats;
        currentStats = { ...currentStats, ...stats };

        const visibleStateChanged =
            previous.formattedTime !== currentStats.formattedTime ||
            previous.correct !== currentStats.correct ||
            previous.errors !== currentStats.errors ||
            previous.total !== currentStats.total ||
            previous.accuracy !== currentStats.accuracy ||
            previous.completed !== currentStats.completed ||
            previous.started !== currentStats.started ||
            previous.paused !== currentStats.paused ||
            previous.progress?.percentage !== currentStats.progress?.percentage;

        // Refrescar al instante al iniciar/reiniciar y cuando cambia el
        // segundo mostrado. No depende de que ocurra una clasificación.
        if (visibleStateChanged) {
            refreshPanel();
            updateAccumulator = 0;
        }
    }


    // =================================
    // ACTUALIZAR TEXTURA
    // =================================

    function refreshPanel() {

        drawPanel(

            textureData.context,

            currentStats,

            textureData.canvas.width,

            textureData.canvas.height

        );


        panelTexture.needsUpdate = true;

    }


    // =============================================
    // ACTIVAR SALIDA MEDIANTE LA MIRADA
    // =============================================

    function updateGazeExit(deltaTime = 1 / 60) {

        if (disposed || !group.visible || exitTriggered) {
            gazeElapsed = 0;
            return;
        }

        // El rayo parte del centro de la cámara y sigue su dirección.
        // El usuario debe mirar directamente el botón SALIR VR.
        camera.getWorldPosition(gazeOrigin);
        camera.getWorldDirection(gazeDirection);
        gazeRaycaster.set(gazeOrigin, gazeDirection);

        const intersections = gazeRaycaster.intersectObject(exitButton, true);
        const isLookingAtExit = intersections.length > 0;

        if (!isLookingAtExit) {
            gazeElapsed = 0;
            return;
        }

        gazeElapsed += Math.max(0, deltaTime);

        if (gazeElapsed >= HUD_CONFIG.exitDwellSeconds) {
            console.log('[HUD] Salida VR activada mediante la mirada.');
            requestExit();
        }

    }


    function update(deltaTime = 1 / 60, xr = null) {

        if (disposed) {

            return;

        }


        updateAccumulator += deltaTime;


        if (

            updateAccumulator >=

            HUD_CONFIG.updateInterval

        ) {

            refreshPanel();

            updateAccumulator = 0;

        }


        updateGazeExit(deltaTime, xr);

    }


    // =================================
    // MOSTRAR / OCULTAR
    // =================================

    function setVisible(visible) {

        const show = Boolean(visible);
        group.visible = show;
        buttonGroup.visible = show;

        // main.js vuelve a mostrar el HUD al entrar y al salir de VR.
        // En ambos puntos limpiamos estados de salida/cooldown anteriores.
        if (show) resetSessionState();

    }


    // =================================
    // LIMPIAR RECURSOS
    // =================================

    function dispose() {

        if (disposed) {

            return;

        }


        disposed = true;

        buttonGroup.remove(group);
        if (scene) scene.remove(buttonGroup);

        const resourceGroups = [group, buttonGroup];
        resourceGroups.forEach(resourceGroup => resourceGroup.traverse(object => {

            if (object.geometry) {

                object.geometry.dispose();

            }


            if (object.material) {

                const materials = Array.isArray(object.material)

                    ? object.material

                    : [object.material];


                materials.forEach(material => {

                    if (material.map) {

                        material.map.dispose();

                    }

                    material.dispose();

                });

            }

        }));


        console.log('[HUD] Recursos liberados.');

    }


    // =================================
    // API PÚBLICA
    // =================================

    refreshPanel();


    return {

        group,

        buttonGroup,

        buttons,

        activateButton,

        setHoveredButton,

        update,

        updateStats,

        setVisible,

        resetSessionState,

        dispose

    };

}
