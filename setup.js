const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

async function runCommand(command) {
    return new Promise((resolve, reject) => {
        exec(command, (error, stdout, stderr) => {
            if (error) {
                reject(stderr || error.message);
            } else {
                resolve(stdout.trim());
            }
        });
    });
}

async function setupProject() {
    console.log('🚀 Configurando proyecto Chat con CodeLlama\n');
    
    try {
        // 1. Verificar Ollama
        console.log('🔍 Verificando Ollama...');
        try {
            await runCommand('ollama --version');
            console.log('✅ Ollama está instalado\n');
        } catch {
            console.log('❌ Ollama no está instalado');
            console.log('Descarga Ollama desde: https://ollama.com/download');
            process.exit(1);
        }
        
        // 2. Verificar si Ollama está ejecutándose
        console.log('🔍 Verificando servicio Ollama...');
        try {
            await runCommand('curl -s http://localhost:11434/api/tags');
            console.log('✅ Ollama está ejecutándose\n');
        } catch {
            console.log('⚠️  Ollama no está ejecutándose');
            console.log('Iniciando Ollama en segundo plano...');
            
            exec('start cmd /k "ollama serve"', { shell: true });
            console.log('Esperando 5 segundos para que Ollama inicie...');
            await new Promise(resolve => setTimeout(resolve, 5000));
        }
        
        // 3. Verificar CodeLlama
        console.log('🔍 Verificando modelo CodeLlama:7b...');
        try {
            const models = await runCommand('ollama list');
            if (!models.includes('codellama')) {
                console.log('📥 CodeLlama no está instalado');
                const answer = await new Promise(resolve => {
                    rl.question('¿Descargar CodeLlama:7b ahora? (s/n): ', resolve);
                });
                
                if (answer.toLowerCase() === 's') {
                    console.log('⏳ Descargando CodeLlama:7b (esto puede tomar unos minutos)...');
                    exec('ollama pull codellama:7b', (error, stdout, stderr) => {
                        if (error) {
                            console.log('❌ Error al descargar:', stderr);
                        } else {
                            console.log('✅ CodeLlama descargado correctamente');
                        }
                    });
                }
            } else {
                console.log('✅ CodeLlama está instalado\n');
            }
        } catch (error) {
            console.log('⚠️  No se pudo verificar modelos:', error);
        }
        
        // 4. Instalar dependencias
        console.log('📦 Instalando dependencias de Node.js...');
        await runCommand('npm install');
        console.log('✅ Dependencias instaladas\n');
        
        // 5. Crear estructura de archivos
        console.log('📁 Creando estructura de archivos...');
        
        if (!fs.existsSync('public')) {
            fs.mkdirSync('public');
        }
        
        console.log('✅ Proyecto configurado\n');
        
        // 6. Mostrar instrucciones
        console.log('══════════════════════════════════════════════════════════');
        console.log('🎉 ¡Configuración completada!');
        console.log('══════════════════════════════════════════════════════════');
        console.log('\nPara usar el chat por consola:');
        console.log('  node codellama-chat.js');
        console.log('\nPara usar la interfaz web:');
        console.log('  node web-chat.js');
        console.log('\nLuego abre en tu navegador:');
        console.log('  http://localhost:3000');
        console.log('\n══════════════════════════════════════════════════════════');
        
    } catch (error) {
        console.error('❌ Error durante la configuración:', error);
    } finally {
        rl.close();
    }
}

// Ejecutar configuración
setupProject();