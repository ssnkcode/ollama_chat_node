/**
 * Módulo de Reconocimiento de Voz para SSNKcode Terminal
 * Este módulo funciona de forma independiente y puede ser enlazado
 */

const VoiceModule = (() => {
    // Variables internas del módulo
    let isRecording = false;
    let recognition = null;
    let timeoutId = null;
    let inactivityTimeout = 30000; // 30 segundos de timeout automático
    let silenceTimeout = 5000; // 5 segundos de silencio para auto-detener
    let lastSpeechTime = 0;
    let currentTranscript = '';
    let config = {};
    let isInitialized = false;

    // Configuración por defecto
    const defaultConfig = {
        inputElement: null,
        onTextReceived: (text) => console.log('Voice text:', text),
        onStatusChange: (recording, message) => {},
        onError: (error) => console.error('Voice error:', error),
        language: 'es-ES',
        continuous: true,
        interimResults: true,
        maxRecordingTime: 30000,
        autoStopOnSilence: true,
        silenceThreshold: 5000
    };

    /**
     * Inicializar el módulo de voz
     * @param {Object} userConfig - Configuración personalizada
     */
    function initialize(userConfig = {}) {
        if (!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
            console.warn('Speech recognition not supported in this browser');
            config.onError?.('Speech recognition not supported');
            return false;
        }

        config = { ...defaultConfig, ...userConfig };
        inactivityTimeout = config.maxRecordingTime;
        silenceTimeout = config.silenceThreshold;

        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        recognition = new SpeechRecognition();

        recognition.continuous = config.continuous;
        recognition.interimResults = config.interimResults;
        recognition.lang = config.language;
        recognition.maxAlternatives = 1;

        // Configurar eventos
        recognition.onstart = handleRecognitionStart;
        recognition.onresult = handleRecognitionResult;
        recognition.onerror = handleRecognitionError;
        recognition.onend = handleRecognitionEnd;
        recognition.onspeechstart = handleSpeechStart;
        recognition.onspeechend = handleSpeechEnd;

        isInitialized = true;
        console.log('Voice module initialized successfully');
        return true;
    }

    /**
     * Alternar entre grabar y detener
     */
    function toggleRecording() {
        if (!isInitialized) {
            console.warn('Voice module not initialized');
            return;
        }

        if (isRecording) {
            stopRecording();
        } else {
            startRecording();
        }
    }

    /**
     * Iniciar grabación
     */
    function startRecording() {
        if (!isInitialized || !recognition) {
            config.onError?.('Voice module not properly initialized');
            return;
        }

        if (isRecording) {
            return;
        }

        try {
            recognition.start();
            currentTranscript = '';
            lastSpeechTime = Date.now();
            
            // Configurar timeout automático
            setupInactivityTimeout();
            
            console.log('Voice recording started');
        } catch (error) {
            console.error('Failed to start voice recording:', error);
            config.onError?.(error.message || 'Failed to start recording');
        }
    }

    /**
     * Detener grabación
     */
    function stopRecording() {
        if (!isRecording || !recognition) {
            return;
        }

        try {
            if (recognition && recognition.abort) {
                recognition.abort();
            }
            
            clearTimeout(timeoutId);
            isRecording = false;
            
            // Procesar el texto final
            if (currentTranscript.trim()) {
                processFinalTranscript(currentTranscript);
            }
            
            config.onStatusChange?.(false, 'Voice recording stopped');
            console.log('Voice recording stopped');
        } catch (error) {
            console.error('Error stopping recording:', error);
        }
    }

    /**
     * Configurar timeout por inactividad
     */
    function setupInactivityTimeout() {
        clearTimeout(timeoutId);
        
        timeoutId = setTimeout(() => {
            if (isRecording) {
                console.log('Auto-stopping after inactivity timeout');
                stopRecording();
                config.onStatusChange?.(false, 'Voice recording stopped (30s timeout)');
            }
        }, inactivityTimeout);
    }

    /**
     * Resetear timeout de inactividad
     */
    function resetInactivityTimeout() {
        if (config.autoStopOnSilence) {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => {
                if (isRecording) {
                    console.log('Auto-stopping due to silence');
                    stopRecording();
                    config.onStatusChange?.(false, 'Voice recording stopped (silence detected)');
                }
            }, silenceTimeout);
        }
    }

    /**
     * Procesar transcripción final
     */
    function processFinalTranscript(text) {
        if (!text.trim()) {
            return;
        }

        // Limpiar y normalizar texto
        const cleanedText = text
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/ punto$/, '.')
            .replace(/ coma$/, ',')
            .replace(/ signo de interrogación$/, '?')
            .replace(/ signo de exclamación$/, '!');

        // Enviar texto al elemento de entrada si está configurado
        if (config.inputElement) {
            config.inputElement.value = cleanedText;
            
            // Disparar evento de cambio para que otros scripts lo detecten
            const event = new Event('input', { bubbles: true });
            config.inputElement.dispatchEvent(event);
        }

        // Llamar al callback
        config.onTextReceived?.(cleanedText);
        
        console.log('Final transcription:', cleanedText);
    }

    /**
     * Manejador de inicio de reconocimiento
     */
    function handleRecognitionStart() {
        isRecording = true;
        currentTranscript = '';
        config.onStatusChange?.(true, 'Listening... Speak now');
        console.log('Recognition started');
    }

    /**
     * Manejador de resultados de reconocimiento
     */
    function handleRecognitionResult(event) {
        if (!isRecording) return;

        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            
            if (event.results[i].isFinal) {
                finalTranscript += transcript;
                
                // Actualizar transcripción actual
                if (finalTranscript.trim()) {
                    currentTranscript += finalTranscript + ' ';
                    processFinalTranscript(currentTranscript);
                }
            } else {
                interimTranscript += transcript;
                
                // Mostrar transcripción provisional si hay un elemento de entrada
                if (config.inputElement && interimTranscript.trim()) {
                    config.inputElement.value = currentTranscript + interimTranscript;
                }
            }
        }

        // Resetear timeout si hay actividad
        if (finalTranscript.trim() || interimTranscript.trim()) {
            resetInactivityTimeout();
        }
    }

    /**
     * Manejador de inicio de habla
     */
    function handleSpeechStart() {
        lastSpeechTime = Date.now();
        console.log('Speech detected');
    }

    /**
     * Manejador de fin de habla
     */
    function handleSpeechEnd() {
        console.log('Speech ended');
        
        // Si no hay actividad reciente, considerar detener
        if (config.autoStopOnSilence && Date.now() - lastSpeechTime > silenceTimeout) {
            setTimeout(() => {
                if (isRecording && !currentTranscript.trim()) {
                    stopRecording();
                    config.onStatusChange?.(false, 'No speech detected');
                }
            }, silenceTimeout);
        }
    }

    /**
     * Manejador de errores
     */
    function handleRecognitionError(event) {
        console.error('Speech recognition error:', event.error);
        
        let errorMessage = 'Speech recognition error';
        switch (event.error) {
            case 'no-speech':
                errorMessage = 'No speech detected';
                break;
            case 'audio-capture':
                errorMessage = 'No microphone found';
                break;
            case 'not-allowed':
                errorMessage = 'Microphone access denied';
                break;
            case 'network':
                errorMessage = 'Network error';
                break;
            default:
                errorMessage = event.error;
        }
        
        config.onError?.(errorMessage);
        
        // Detener si hay error
        if (isRecording) {
            isRecording = false;
            config.onStatusChange?.(false, `Error: ${errorMessage}`);
        }
    }

    /**
     * Manejador de fin de reconocimiento
     */
    function handleRecognitionEnd() {
        if (isRecording) {
            // Intentar reiniciar si se detuvo inesperadamente
            setTimeout(() => {
                if (isRecording) {
                    try {
                        recognition.start();
                        console.log('Recognition restarted');
                    } catch (error) {
                        console.error('Failed to restart recognition:', error);
                        isRecording = false;
                        config.onStatusChange?.(false, 'Recording stopped unexpectedly');
                    }
                }
            }, 100);
        } else {
            console.log('Recognition ended normally');
        }
    }

    /**
     * Verificar si está grabando
     */
    function isRecordingActive() {
        return isRecording;
    }

    /**
     * Cambiar configuración en tiempo de ejecución
     */
    function updateConfig(newConfig) {
        config = { ...config, ...newConfig };
        
        if (recognition) {
            if (newConfig.language) recognition.lang = newConfig.language;
            if (newConfig.continuous !== undefined) recognition.continuous = newConfig.continuous;
        }
        
        if (newConfig.maxRecordingTime !== undefined) {
            inactivityTimeout = newConfig.maxRecordingTime;
        }
        
        if (newConfig.silenceThreshold !== undefined) {
            silenceTimeout = newConfig.silenceThreshold;
        }
    }

    /**
     * Obtener estado actual del módulo
     */
    function getStatus() {
        return {
            isRecording,
            isInitialized,
            currentTranscript,
            config: { ...config }
        };
    }

    /**
     * Limpiar recursos
     */
    function cleanup() {
        if (recognition) {
            try {
                recognition.stop();
                recognition.abort();
            } catch (error) {
                // Ignorar errores al limpiar
            }
            recognition = null;
        }
        
        clearTimeout(timeoutId);
        isRecording = false;
        isInitialized = false;
        currentTranscript = '';
        
        console.log('Voice module cleaned up');
    }

    // API pública del módulo
    return {
        initialize,
        toggleRecording,
        startRecording,
        stopRecording,
        isRecording: isRecordingActive,
        updateConfig,
        getStatus,
        cleanup,
        isInitialized: () => isInitialized
    };
})();

// Hacer disponible globalmente
window.voiceModule = VoiceModule;

// Exportar para uso con módulos ES6
if (typeof module !== 'undefined' && module.exports) {
    module.exports = VoiceModule;
}

console.log('Voice Module loaded successfully');