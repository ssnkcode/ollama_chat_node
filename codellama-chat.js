const readline = require('readline');
const axios = require('axios');

// Configuración
const OLLAMA_URL = 'http://localhost:11434';
const MODEL = 'codellama:7b';

// Crear interfaz de lectura
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

// Función para enviar mensaje a CodeLlama
async function sendToCodeLlama(prompt) {
    try {
        const response = await axios.post(`${OLLAMA_URL}/api/generate`, {
            model: MODEL,
            prompt: prompt,
            stream: false,
            options: {
                temperature: 0.7,
                top_p: 0.9,
                top_k: 40,
                num_predict: 2048
            }
        });
        
        return response.data.response;
    } catch (error) {
        console.error('Error al comunicar con Ollama:', error.message);
        return 'Lo siento, hubo un error al procesar tu solicitud.';
    }
}

// Función principal de chat
async function chat() {
    console.log('════════════════════════════════════════');
    console.log('🤖 Chat con CodeLlama 7b');
    console.log('════════════════════════════════════════');
    console.log('Escribe "salir" para terminar el chat.');
    console.log('════════════════════════════════════════\n');
    
    while (true) {
        const userInput = await new Promise(resolve => {
            rl.question('\n👤 Tú: ', resolve);
        });
        
        if (userInput.toLowerCase() === 'salir') {
            console.log('\n👋 ¡Hasta luego!');
            break;
        }
        
        if (userInput.trim() === '') continue;
        
        console.log('\n🤖 CodeLlama está pensando...');
        
        const response = await sendToCodeLlama(userInput);
        console.log('\n🤖 CodeLlama:', response);
    }
    
    rl.close();
}

// Verificar si Ollama está ejecutándose
async function checkOllama() {
    try {
        await axios.get(`${OLLAMA_URL}/api/tags`);
        return true;
    } catch (error) {
        return false;
    }
}

// Iniciar la aplicación
async function start() {
    console.log('🔍 Verificando conexión con Ollama...');
    
    const isOllamaRunning = await checkOllama();
    
    if (!isOllamaRunning) {
        console.log('❌ Ollama no está ejecutándose.');
        console.log('Por favor, ejecuta: ollama serve');
        console.log('En otra terminal, ejecuta: ollama pull codellama:7b');
        process.exit(1);
    }
    
    // Verificar si el modelo está disponible
    try {
        const models = await axios.get(`${OLLAMA_URL}/api/tags`);
        const hasCodeLlama = models.data.models.some(m => m.name.includes('codellama'));
        
        if (!hasCodeLlama) {
            console.log('⚠️  CodeLlama 7b no está instalado.');
            console.log('Para instalarlo, ejecuta:');
            console.log('ollama pull codellama:7b');
            console.log('\n¿Quieres instalarlo ahora? (s/n)');
            
            const answer = await new Promise(resolve => {
                rl.question('> ', resolve);
            });
            
            if (answer.toLowerCase() === 's') {
                console.log('⏳ Descargando CodeLlama 7b...');
                // Aquí podrías integrar la descarga automática
                // usando child_process.exec
            } else {
                console.log('Usando otro modelo disponible...');
            }
        }
    } catch (error) {
        console.log('⚠️  No se pudo verificar los modelos.');
    }
    
    await chat();
}

start();