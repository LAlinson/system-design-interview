import os
import glob
import html as html_module

base_dir = os.path.dirname(os.path.abspath(__file__))
workspace_dir = os.path.dirname(base_dir)
mds_dir = os.path.join(workspace_dir, 'mds')
htmls_dir = os.path.join(workspace_dir, 'htmls')
template_path = os.path.join(base_dir, 'template.html')

if not os.path.exists(htmls_dir):
    os.makedirs(htmls_dir)

with open(template_path, 'r', encoding='utf-8') as f:
    template_content = f.read()

md_files = glob.glob(os.path.join(mds_dir, '*.md'))
if not md_files:
    print('Nenhum arquivo markdown encontrado.')
    exit(0)

md_filenames = [os.path.basename(f) for f in md_files]
md_filenames.sort()

def generate_sidebar(current_file):
    links = []
    for f in md_filenames:
        name_no_ext = os.path.splitext(f)[0]
        # Clean naming logic avoiding numbers for sidebars
        clean_name = name_no_ext.split('_', 1)[1] if '_' in name_no_ext and name_no_ext.split('_')[0].isdigit() else name_no_ext
        label = clean_name.replace('_', ' ').strip().title()
        active_class = ' active' if f == current_file else ''
        safe_label = html_module.escape(label)
        safe_name = html_module.escape(name_no_ext)
        links.append(f'<a href="{safe_name}.html" class="nav-item{active_class}" title="{safe_label}">{safe_label}</a>')
    return '\n            '.join(links)

for md_path in md_files:
    filename = os.path.basename(md_path)
    name_no_ext = os.path.splitext(filename)[0]
    
    parts = name_no_ext.split('_')
    if parts[0].isdigit() and len(parts) > 1:
        title = ' '.join(parts[1:]).title()
    else:
        title = name_no_ext.replace('_', ' ').title()
        
    with open(md_path, 'r', encoding='utf-8') as mf:
        content = mf.read()
        
    # Escape sequences that could break out of the textarea or inject scripts
    safe_markdown = content.replace('</textarea>', '&lt;/textarea&gt;').replace('</script>', '<\\/script>')
    sidebar = generate_sidebar(filename)
    
    output_html = template_content.replace('%%TITLE%%', html_module.escape(title))
    output_html = output_html.replace('%%SIDEBAR_LINKS%%', sidebar)
    output_html = output_html.replace('%%MARKDOWN_CONTENT%%', safe_markdown)
    
    out_file = os.path.join(htmls_dir, name_no_ext + '.html')
    with open(out_file, 'w', encoding='utf-8') as of:
        of.write(output_html)
        
    print(f"✅ Gerado: {name_no_ext}.html")

print(f"\n🎉 Processo concluído com sucesso! {len(md_files)} arquivos renderizados.")
