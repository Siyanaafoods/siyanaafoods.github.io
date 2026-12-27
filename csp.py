"""Writes the content rules (CSP) into index.html and admin.html: which scripts, photos and services each page may use.
Run it after changing an inline <script> in index.html:  python csp.py"""
import base64, hashlib, re

SHARED = {
    'default-src': "'none'",
    'script-src': "'self'",
    'style-src': "'self' 'unsafe-inline' https://fonts.googleapis.com",
    'font-src': "'self' https://fonts.gstatic.com",
    'img-src': "'self' data: blob:",
    'connect-src': "'self' data: https://firestore.googleapis.com",
    'base-uri': "'none'",
    'form-action': "'none'",
    'object-src': "'none'",
}
MORE = {
    'index.html': {},
    'admin.html': {   # the Firebase library and its sign-in
        'script-src': ' https://www.gstatic.com/firebasejs/',
        'connect-src': ' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com',
    },
}
for page, more in MORE.items():
    s = open(page, encoding='utf8', newline='').read()
    prints = ["'sha256-%s'" % base64.b64encode(hashlib.sha256(x.encode()).digest()).decode() for x in re.findall(r'<script>(.*?)</script>', s, re.S)]
    rules = {k: v + more.get(k, '') for k, v in SHARED.items()}
    if prints: rules['script-src'] += ' ' + ' '.join(prints)
    tag = '<meta http-equiv="Content-Security-Policy" content="%s">' % '; '.join(f'{k} {v}' for k, v in rules.items())
    s, n = re.subn(r'<!--CSP-->|<meta http-equiv="Content-Security-Policy"[^>]*>', lambda m: tag, s, count=1)
    assert n, page + ': no place for the rules'
    open(page, 'w', encoding='utf8', newline='').write(s)
    print(page, len(prints), 'inline script(s)')
