# Draws assets/beacon.svg, the page's icon: a lit lamp in a tower. Run: python3 scripts/make-icon.py
import math
from pathlib import Path

rays = ''.join(
    f'M{32 + 13 * math.cos(a):.1f} {22 + 13 * math.sin(a):.1f}L{32 + 21 * math.cos(a):.1f} {22 + 21 * math.sin(a):.1f}'
    for a in (math.radians(d) for d in (-180, -150, -30, 0)))
Path(__file__).parents[1].joinpath('assets/beacon.svg').write_text(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="13" fill="#07181c"/>
<circle cx="32" cy="22" r="6" fill="#ffd297"/>
<g fill="none" stroke="#ffd297" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
<path d="{rays}"/>
<path d="M25 30h14M24 14l8-6 8 6M27 30l-4 25h18l-4-25M25 43h14M16 55h32"/>
</g></svg>
''')
