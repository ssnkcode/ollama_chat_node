const express = require('express');
const axios = require('axios');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

// Configuración
const OLLAMA_URL = 'http://localhost:11434';
let currentModel = 'codellama:7b'; // Modelo por defecto, ahora es variable

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));

// MIDDLEWARE IMPORTANTE: Servir archivos estáticos DESDE LA RAIZ
// Esto sirve archivos desde la carpeta 'public' y también archivos en la raíz
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(__dirname)); // Esto permite acceder a archivos en la raíz

// Middleware para logs
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
    next();
});

// Endpoint para chat (AHORA ACEPTA MODELO DINÁMICO)
app.post('/api/chat', async (req, res) => {
    try {
        const { message, history, model } = req.body;
        
        // Usar el modelo especificado o el actual
        const targetModel = model || currentModel;
        
        // Construir prompt con historial
        let fullPrompt = '';
        if (history && history.length > 0) {
            history.forEach(item => {
                fullPrompt += `Usuario: ${item.user}\nAsistente: ${item.assistant}\n`;
            });
        }
        fullPrompt += `Usuario: ${message}\nAsistente:`;
        
        console.log(`Enviando prompt a modelo: ${targetModel}`);
        
        const response = await axios.post(`${OLLAMA_URL}/api/generate`, {
            model: targetModel,
            prompt: fullPrompt,
            stream: false,
            options: {
                temperature: 0.7,
                top_p: 0.9,
                top_k: 40,
                num_predict: 1024
            }
        });
        
        res.json({
            success: true,
            response: response.data.response,
            model: targetModel
        });
    } catch (error) {
        console.error('Error en /api/chat:', error.message);
        
        // Mensajes de error más específicos
        let errorMessage = 'Error al comunicar con el modelo';
        if (error.response) {
            if (error.response.status === 404) {
                errorMessage = 'Modelo no encontrado. ¿Está instalado?';
            } else if (error.response.data && error.response.data.error) {
                errorMessage = error.response.data.error;
            }
        }
        
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
});

// Endpoint para verificar modelos (MEJORADO)
app.get('/api/models', async (req, res) => {
    try {
        const response = await axios.get(`${OLLAMA_URL}/api/tags`, {
            timeout: 5000 // Timeout de 5 segundos
        });
        
        // Formatear respuesta para la interfaz
        const models = response.data.models || [];
        
        res.json({
            success: true,
            models: models.map(m => ({
                name: m.name,
                modified_at: m.modified_at,
                size: m.size || 0
            })),
            count: models.length
        });
    } catch (error) {
        console.error('Error en /api/models:', error.message);
        
        res.status(500).json({
            success: false,
            error: 'No se pudo conectar con Ollama',
            models: [],
            count: 0
        });
    }
});

// Endpoint para descargar modelo (MEJORADO CON STREAMING)
app.post('/api/pull-model', async (req, res) => {
    try {
        const { modelName } = req.body;
        
        if (!modelName) {
            return res.status(400).json({
                success: false,
                error: 'Nombre del modelo requerido'
            });
        }
        
        console.log(`Descargando modelo: ${modelName}`);
        
        // Configurar streaming para mejor feedback
        const response = await axios.post(`${OLLAMA_URL}/api/pull`, {
            name: modelName,
            stream: true
        }, {
            responseType: 'stream'
        });
        
        let downloadData = '';
        
        // Procesar stream
        response.data.on('data', (chunk) => {
            const data = chunk.toString();
            downloadData += data;
            
            // Opcional: enviar progreso en tiempo real
            // Aquí podrías implementar WebSockets para progreso en tiempo real
        });
        
        response.data.on('end', () => {
            console.log(`Modelo ${modelName} descargado exitosamente`);
            
            res.json({
                success: true,
                message: `Modelo ${modelName} descargado exitosamente`,
                model: modelName
            });
        });
        
        response.data.on('error', (error) => {
            console.error('Error en stream de descarga:', error);
            res.status(500).json({
                success: false,
                error: 'Error durante la descarga del modelo'
            });
        });
        
    } catch (error) {
        console.error('Error en /api/pull-model:', error.message);
        
        let errorMessage = 'Error al descargar el modelo';
        if (error.response && error.response.data) {
            try {
                const errorData = JSON.parse(error.response.data.toString());
                errorMessage = errorData.error || errorMessage;
            } catch (e) {
                errorMessage = error.response.data.toString();
            }
        }
        
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
});

// NUEVO: Endpoint para cambiar modelo globalmente
app.post('/api/set-model', async (req, res) => {
    try {
        const { model } = req.body;
        
        if (!model) {
            return res.status(400).json({
                success: false,
                error: 'Nombre del modelo requerido'
            });
        }
        
        // Verificar que el modelo existe
        try {
            const modelsResponse = await axios.get(`${OLLAMA_URL}/api/tags`);
            const modelExists = modelsResponse.data.models?.some(m => m.name === model);
            
            if (!modelExists) {
                return res.status(404).json({
                    success: false,
                    error: 'Modelo no encontrado. Use /api/pull-model para descargarlo.'
                });
            }
        } catch (error) {
            console.log('No se pudo verificar el modelo, continuando...');
        }
        
        // Actualizar modelo actual
        currentModel = model;
        console.log(`Modelo actual cambiado a: ${currentModel}`);
        
        res.json({
            success: true,
            message: `Modelo cambiado a: ${model}`,
            currentModel: model
        });
    } catch (error) {
        console.error('Error en /api/set-model:', error.message);
        res.status(500).json({
            success: false,
            error: 'Error al cambiar el modelo'
        });
    }
});

// NUEVO: Endpoint para obtener información del modelo actual
app.get('/api/current-model', (req, res) => {
    res.json({
        success: true,
        currentModel: currentModel
    });
});

// NUEVO: Endpoint para eliminar modelo
app.delete('/api/delete-model/:modelName', async (req, res) => {
    try {
        const { modelName } = req.params;
        
        if (!modelName) {
            return res.status(400).json({
                success: false,
                error: 'Nombre del modelo requerido'
            });
        }
        
        // No permitir eliminar el modelo actual
        if (modelName === currentModel) {
            return res.status(400).json({
                success: false,
                error: 'No se puede eliminar el modelo actual'
            });
        }
        
        const response = await axios.delete(`${OLLAMA_URL}/api/delete`, {
            data: { name: modelName }
        });
        
        res.json({
            success: true,
            message: `Modelo ${modelName} eliminado`,
            data: response.data
        });
    } catch (error) {
        console.error('Error en /api/delete-model:', error.message);
        res.status(500).json({
            success: false,
            error: 'Error al eliminar el modelo'
        });
    }
});

// NUEVO: Endpoint para información del sistema
app.get('/api/system-info', async (req, res) => {
    try {
        // Obtener información de Ollama
        const [modelsResponse, versionResponse] = await Promise.all([
            axios.get(`${OLLAMA_URL}/api/tags`).catch(() => ({ data: { models: [] } })),
            axios.get(`${OLLAMA_URL}/api/version`).catch(() => ({ data: { version: 'unknown' } }))
        ]);
        
        const models = modelsResponse.data.models || [];
        const ollamaVersion = versionResponse.data.version || 'unknown';
        
        res.json({
            success: true,
            system: {
                server: 'SSNKcode Terminal v2.0',
                ollamaVersion: ollamaVersion,
                currentModel: currentModel,
                installedModels: models.length,
                totalModels: models.map(m => m.name),
                serverTime: new Date().toISOString(),
                uptime: process.uptime()
            }
        });
    } catch (error) {
        console.error('Error en /api/system-info:', error.message);
        res.status(500).json({
            success: false,
            error: 'Error al obtener información del sistema'
        });
    }
});

// NUEVO: Health check endpoint
app.get('/api/health', async (req, res) => {
    try {
        await axios.get(`${OLLAMA_URL}/api/tags`, { timeout: 3000 });
        
        res.json({
            success: true,
            status: 'healthy',
            message: 'Sistema operativo',
            timestamp: new Date().toISOString(),
            currentModel: currentModel
        });
    } catch (error) {
        res.status(503).json({
            success: false,
            status: 'unhealthy',
            message: 'Ollama no responde',
            timestamp: new Date().toISOString()
        });
    }
});

// Ruta ESPECÍFICA para servir voice-module.js desde la raíz
app.get('/voice-module.js', (req, res) => {
    res.sendFile(path.join(__dirname, 'voice-module.js'), (err) => {
        if (err) {
            console.log('voice-module.js no encontrado en la raíz');
            res.status(404).send('Archivo no encontrado');
        }
    });
});

// Servir la página principal
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Servir cualquier archivo estático
app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'Endpoint no encontrado' });
    }
    
    // Intentar servir desde public primero, luego desde raíz
    const publicPath = path.join(__dirname, 'public', req.path);
    const rootPath = path.join(__dirname, req.path);
    
    if (require('fs').existsSync(publicPath)) {
        res.sendFile(publicPath);
    } else if (require('fs').existsSync(rootPath)) {
        res.sendFile(rootPath);
    } else {
        res.status(404).send('Archivo no encontrado');
    }
});

// Manejo de errores global
app.use((err, req, res, next) => {
    console.error('Error global:', err.stack);
    res.status(500).json({
        success: false,
        error: 'Error interno del servidor'
    });
});

// Iniciar servidor
app.listen(PORT, () => {
    console.log('══════════════════════════════════════════════════════════════');
    console.log('🚀 SSNKCODE TERMINAL SERVER v2.0');
    console.log('══════════════════════════════════════════════════════════════');
    console.log(`📡 Servidor ejecutándose en: http://localhost:${PORT}`);
    console.log(`🤖 Modelo actual: ${currentModel}`);
    console.log(`🔗 Conectado a Ollama: ${OLLAMA_URL}`);
    console.log('══════════════════════════════════════════════════════════════');
    console.log('Endpoints disponibles:');
    console.log('• GET  /api/models          - Listar modelos instalados');
    console.log('• POST /api/chat            - Enviar mensaje al modelo');
    console.log('• POST /api/pull-model      - Descargar nuevo modelo');
    console.log('• POST /api/set-model       - Cambiar modelo global');
    console.log('• GET  /api/current-model   - Obtener modelo actual');
    console.log('• GET  /api/system-info     - Información del sistema');
    console.log('• GET  /api/health          - Health check');
    console.log('• DELETE /api/delete-model/:name - Eliminar modelo');
    console.log('• GET  /voice-module.js     - Módulo de voz');
    console.log('══════════════════════════════════════════════════════════════');
});