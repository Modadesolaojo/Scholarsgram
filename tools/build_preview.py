#!/usr/bin/env python3
"""Bundle index.html + css + js into one self-contained preview file: dist/scholarsgram-v6.html"""
import re, pathlib
root = pathlib.Path(__file__).parent.parent
html = (root / 'index.html').read_text()
css = (root / 'css/styles.css').read_text()
html = html.replace('<link rel="stylesheet" href="css/styles.css" />', '<style>\n' + css + '\n</style>')
def inline(m):
    return '<script>\n' + (root / m.group(1)).read_text() + '\n</script>'
html = re.sub(r'<script src="(js/[\w-]+\.js)"></script>', inline, html)
(root / 'dist').mkdir(exist_ok=True)
(root / 'dist/scholarsgram-v6.html').write_text(html)
print('built dist/scholarsgram-v6.html', len(html) // 1024, 'KB')
