#!/usr/bin/env python3
"""Apply patch zips at repo root. Usage: apply.py patches/a.zip [...]
Zip = repo-relative files + optional DELETE.txt. Refuses unsafe paths."""
import sys, os, zipfile, posixpath

def unsafe(p):
    p = p.replace('\\', '/')
    n = posixpath.normpath(p)
    return (p.startswith('/') or n.startswith('..') or '/../' in '/' + n or ':' in p.split('/')[0]
            or n == '.git' or n.startswith('.git/') or n == '.github' or n.startswith('.github/')
            or n.startswith('patches/') or n == '.env' or os.path.isabs(p))

def main(zips):
    for z in zips:
        print(f'== {z}')
        with zipfile.ZipFile(z) as zf:
            names = [i.filename for i in zf.infolist() if not i.is_dir()]
            bad = [n for n in names if n != 'DELETE.txt' and unsafe(n)]
            dels = []
            if 'DELETE.txt' in names:
                dels = [l.strip() for l in zf.read('DELETE.txt').decode('utf8').splitlines() if l.strip()]
                bad += [d for d in dels if unsafe(d)]
            if bad:
                print('REFUSED unsafe paths:', *bad, sep='\n  '); return 1
            for n in names:
                if n == 'DELETE.txt': continue
                os.makedirs(os.path.dirname(n) or '.', exist_ok=True)
                with open(n, 'wb') as f: f.write(zf.read(n))
                print('  write', n)
            for d in dels:
                if os.path.isfile(d): os.remove(d); print('  delete', d)
                else: print('  (already gone)', d)
    return 0

if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
