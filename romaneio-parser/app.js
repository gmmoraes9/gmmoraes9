// Configure PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// DOM Elements
const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const fileName = document.getElementById('fileName');
const clearFile = document.getElementById('clearFile');
const loading = document.getElementById('loading');
const summarySection = document.getElementById('summarySection');
const salSection = document.getElementById('salSection');
const sseSection = document.getElementById('sseSection');
const sectionDivider = document.getElementById('sectionDivider');
const salGrid = document.getElementById('salGrid');
const sseGrid = document.getElementById('sseGrid');

// State
let parsedData = { sal: [], sse: [] };

// Event Listeners
uploadArea.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', handleFileSelect);
clearFile.addEventListener('click', resetAll);

// Drag and drop
uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('dragover');
});
uploadArea.addEventListener('dragleave', () => {
    uploadArea.classList.remove('dragover');
});
uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file && file.type === 'application/pdf') {
        processFile(file);
    }
});

// Print buttons
document.getElementById('printSAL').addEventListener('click', () => {
    document.body.classList.add('print-sal');
    document.body.classList.remove('print-sse');
    window.print();
    setTimeout(() => document.body.classList.remove('print-sal'), 500);
});

document.getElementById('printSSE').addEventListener('click', () => {
    document.body.classList.add('print-sse');
    document.body.classList.remove('print-sal');
    window.print();
    setTimeout(() => document.body.classList.remove('print-sse'), 500);
});

document.getElementById('printAll').addEventListener('click', () => {
    document.body.classList.remove('print-sal', 'print-sse');
    window.print();
});

function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) {
        processFile(file);
    }
}

async function processFile(file) {
    // Show loading
    uploadArea.style.display = 'none';
    loading.style.display = 'flex';
    fileInfo.style.display = 'flex';
    fileName.textContent = file.name;

    try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

        const allText = [];
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map(item => item.str).join(' ');
            allText.push(pageText);
        }

        parsedData = parseRomaneios(allText);
        displayResults();
    } catch (error) {
        console.error('Erro ao processar PDF:', error);
        alert('Erro ao processar o PDF. Verifique se o arquivo e valido.');
        resetAll();
    } finally {
        loading.style.display = 'none';
    }
}

function parseRomaneios(pagesText) {
    const result = { sal: [], sse: [] };

    // Join all pages text for processing
    const fullText = pagesText.join('\n');

    // Split by each romaneio (each page is typically one romaneio)
    // We process page by page since each page is a comprovante
    for (const pageText of pagesText) {
        // Extract romaneio ID
        const idMatch = pageText.match(/ID\s+(\d{13,19})/);
        const romaneioId = idMatch ? idMatch[1] : '';

        // Extract vehicle
        const veiculoMatch = pageText.match(/Ve[ií]culo:\s*([^\s]+(?:\s+[^\s]+)?(?:\s+[^\s]+)?)/i);
        let veiculo = veiculoMatch ? veiculoMatch[1].trim() : '';
        // Clean up veiculo - remove "Doca:" if captured
        veiculo = veiculo.replace(/Doca:.*/, '').trim();

        // Extract lacre
        const lacreMatch = pageText.match(/Lacre:\s*([^\n]+?)(?:\s+Destino|\s+$)/i);
        let lacre = lacreMatch ? lacreMatch[1].trim() : '';

        // Extract doca
        const docaMatch = pageText.match(/Doca:\s*(Doca\s*\d+)/i);
        const doca = docaMatch ? docaMatch[1].trim() : '';

        // Extract operador
        const operadorMatch = pageText.match(/Operador:\s*(\S+)/i);
        const operador = operadorMatch ? operadorMatch[1].trim() : '';

        // Extract time
        const inicioMatch = pageText.match(/In[ií]cio:\s*(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})/i);
        const horario = inicioMatch ? inicioMatch[1] : '';

        // Extract containers with their data
        // Pattern: container number [master] followed by quantity and canalization
        const containerPattern = /(\d{13,19})\s*(?:\[master\])?\s+(\d+)\s+(S(?:AL|SE)\d*_[A-Z])/gi;
        let match;

        while ((match = containerPattern.exec(pageText)) !== null) {
            const hu = match[1];
            const pacotes = parseInt(match[2]);
            const canalizacao = match[3];

            const entry = {
                hu,
                pacotes,
                canalizacao,
                veiculo,
                lacre,
                doca,
                operador,
                horario,
                romaneioId
            };

            if (canalizacao.toUpperCase().startsWith('SAL')) {
                result.sal.push(entry);
            } else if (canalizacao.toUpperCase().startsWith('SSE')) {
                result.sse.push(entry);
            }
        }
    }

    return result;
}

function displayResults() {
    const salCount = parsedData.sal.length;
    const sseCount = parsedData.sse.length;
    const totalHUs = salCount + sseCount;
    const totalPacotesSAL = parsedData.sal.reduce((sum, item) => sum + item.pacotes, 0);
    const totalPacotesSSE = parsedData.sse.reduce((sum, item) => sum + item.pacotes, 0);

    // Update summary
    document.getElementById('totalHUs').textContent = totalHUs;
    document.getElementById('totalSAL').textContent = salCount;
    document.getElementById('totalSSE').textContent = sseCount;
    document.getElementById('totalPacotesSAL').textContent = totalPacotesSAL.toLocaleString('pt-BR');
    document.getElementById('totalPacotesSSE').textContent = totalPacotesSSE.toLocaleString('pt-BR');
    document.getElementById('salCount').textContent = `${salCount} HUs`;
    document.getElementById('sseCount').textContent = `${sseCount} HUs`;

    // Show sections
    summarySection.style.display = 'block';

    if (salCount > 0) {
        salSection.style.display = 'block';
        renderQRCards(parsedData.sal, salGrid, 'sal');
    }

    if (salCount > 0 && sseCount > 0) {
        sectionDivider.style.display = 'block';
    }

    if (sseCount > 0) {
        sseSection.style.display = 'block';
        renderQRCards(parsedData.sse, sseGrid, 'sse');
    }
}

function renderQRCards(items, container, type) {
    container.innerHTML = '';

    for (const item of items) {
        const card = document.createElement('div');
        card.className = 'qr-card';

        // Create canvas for QR code
        const canvas = document.createElement('canvas');
        card.appendChild(canvas);

        // Generate QR Code using QRious
        try {
            new QRious({
                element: canvas,
                value: item.hu,
                size: 180,
                foreground: type === 'sal' ? '#1a7a3a' : '#c0560a',
                background: '#ffffff',
                level: 'M'
            });
        } catch (err) {
            console.error('Erro ao gerar QR Code:', err);
            canvas.style.display = 'none';
            const errorMsg = document.createElement('div');
            errorMsg.textContent = 'Erro no QR';
            errorMsg.style.color = '#e74c3c';
            card.appendChild(errorMsg);
        }

        const huLabel = document.createElement('div');
        huLabel.className = 'qr-hu-number';
        huLabel.textContent = item.hu;
        card.appendChild(huLabel);

        const pacotesLabel = document.createElement('div');
        pacotesLabel.className = 'qr-pacotes';
        pacotesLabel.textContent = `${item.pacotes} pacotes`;
        card.appendChild(pacotesLabel);

        const canalizacaoLabel = document.createElement('div');
        canalizacaoLabel.className = `qr-canalizacao ${type}`;
        canalizacaoLabel.textContent = item.canalizacao;
        card.appendChild(canalizacaoLabel);

        container.appendChild(card);
    }
}

function resetAll() {
    // Reset file input
    fileInput.value = '';
    uploadArea.style.display = 'block';
    fileInfo.style.display = 'none';
    loading.style.display = 'none';

    // Hide results
    summarySection.style.display = 'none';
    salSection.style.display = 'none';
    sseSection.style.display = 'none';
    sectionDivider.style.display = 'none';

    // Clear grids
    salGrid.innerHTML = '';
    sseGrid.innerHTML = '';

    // Reset data
    parsedData = { sal: [], sse: [] };
}
