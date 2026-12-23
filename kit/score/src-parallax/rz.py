# Read single files out of the remote VocalSet zip with HTTP range requests (Zenodo, CC BY 4.0).
import io, sys, zipfile, urllib.request, time, concurrent.futures as cf, pathlib, zlib, struct
URL = 'https://zenodo.org/records/1193957/files/VocalSet.zip?download=1'
def get(a, b):
    for k in range(6):
        try:
            r = urllib.request.urlopen(urllib.request.Request(URL, headers={'Range': 'bytes=%d-%d' % (a, b), 'User-Agent': 'score-render'}), timeout=90)
            assert r.status == 206
            return r.read()
        except Exception as e:
            print('retry', e, file=sys.stderr); time.sleep(3 * (k + 1))
    raise SystemExit('gave up')
SIZE = 2077087366
class F(io.RawIOBase):
    pos = 0
    def seekable(s): return True
    def readable(s): return True
    def tell(s): return s.pos
    def seek(s, o, w=0):
        s.pos = o if w == 0 else s.pos + o if w == 1 else SIZE + o; return s.pos
    def read(s, n=-1):
        n = SIZE - s.pos if n < 0 else min(n, SIZE - s.pos)
        if n <= 0: return b''
        d = tail[s.pos - (SIZE - len(tail)):][:n] if s.pos >= SIZE - len(tail) else get(s.pos, s.pos + n - 1)
        s.pos += len(d); return d
tail = get(SIZE - 3_000_000, SIZE - 1)
z = zipfile.ZipFile(F())
infos = z.infolist()
if sys.argv[1] == 'list':
    for i in infos: print(i.file_size, i.compress_size, i.filename)
else:
    want = [l.strip() for l in open(sys.argv[1]) if l.strip()]
    by = {i.filename: i for i in infos}
    def one(name):
        i = by[name]
        d = get(i.header_offset, i.header_offset + 30 + len(i.filename.encode()) + 200 + i.compress_size)
        nl, el = struct.unpack('<HH', d[26:30])
        raw = d[30 + nl + el:][:i.compress_size]
        out = zlib.decompress(raw, -15) if i.compress_type == 8 else raw
        p = pathlib.Path('vocal') / pathlib.Path(name).name
        p.write_bytes(out); print(p, len(out))
    pathlib.Path('vocal').mkdir(exist_ok=True)
    with cf.ThreadPoolExecutor(8) as ex: list(ex.map(one, want))
