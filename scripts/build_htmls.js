const fs = require('fs');
const path = require('path');

const mdsDir = path.join(__dirname, '../mds');
const htmlsDir = path.join(__dirname, '../htmls');
const templatePath = path.join(__dirname, 'template.html');

console.log('Verificando diretórios...');
if (!fs.existsSync(htmlsDir)) {
    fs.mkdirSync(htmlsDir);
}

const templateContent = fs.readFileSync(templatePath, 'utf8');

// Ler todos os arquivos MD
const files = fs.readdirSync(mdsDir).filter(file => file.endsWith('.md'));

if (files.length === 0) {
    console.log('Nenhum arquivo markdown encontrado na pasta "mds".');
    process.exit(0);
}

// Generate HTMLs
files.forEach(file => {
    const mdPath = path.join(mdsDir, file);
    let markdownContent = fs.readFileSync(mdPath, 'utf8');

    // Title parsing (heuristic: use filename or first # title)
    const fileNameWithoutExt = path.parse(file).name;
    let title = fileNameWithoutExt.split('_').slice(1).join(' '); 
    if(!title || title === '') title = fileNameWithoutExt; // fallback
    title = title.charAt(0).toUpperCase() + title.slice(1);
    
    // HTML-escape a string to prevent injection in attributes and content
    function escapeHtml(str) {
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // Create sidebar links text (link to other .html files)
    let sidebarLinks = files.map(f => {
        const nameWithoutExt = path.parse(f).name;
        // Make nice label
        let label = nameWithoutExt.replace(/_/g, ' ');
        // capitalize
        label = label.charAt(0).toUpperCase() + label.slice(1);
        
        const className = f === file ? 'nav-item active' : 'nav-item';
        const safeLabel = escapeHtml(label);
        const safeName = escapeHtml(nameWithoutExt);
        return `<a href="${safeName}.html" class="${className}" title="${safeLabel}">${safeLabel}</a>`;
    }).join('\n            ');

    // Escape sequences that could break out of the textarea or inject scripts
    let safeMarkdown = markdownContent
        .replace(/<\/textarea>/gi, '&lt;/textarea&gt;')
        .replace(/<\/script>/gi, '<\\/script>');
    
    // Inject variables into template
    let outputHtml = templateContent
        .replace(/%%TITLE%%/g, escapeHtml(title))
        .replace(/%%SIDEBAR_LINKS%%/g, sidebarLinks)
        .replace(/%%MARKDOWN_CONTENT%%/g, safeMarkdown);

    const outputPath = path.join(htmlsDir, fileNameWithoutExt + '.html');
    fs.writeFileSync(outputPath, outputHtml, 'utf8');
    
    console.log(`✅ Gerado: ${fileNameWithoutExt}.html`);
});

console.log(`\n🎉 Processo concluído com sucesso! ${files.length} arquivos renderizados em ${htmlsDir}`);
