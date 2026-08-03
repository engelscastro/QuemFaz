@echo off
cd /d "%~dp0"

if not exist node_modules (
    echo Instalando dependencias pela primeira vez...
    call npm install
)

echo.
echo Iniciando QuemFaz em http://localhost:3000
echo Pressione Ctrl+C para parar o servidor.
echo.
call npm run dev
pause
