"""pack.py weights.bin: writes parallax/src/light-net-weights.js, so the net travels with the code."""
import base64, os, sys

here = os.path.dirname(os.path.abspath(__file__))
data = open(sys.argv[1], 'rb').read()
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, '../../../GamesNoBacon/parallax/src/light-net-weights.js')
with open(out, 'w') as f:
    f.write('// Made by kit/handbench/net/pack.py from train.py output. Trained on rendered hands (MPFB bodies, CC0)\n'
            '// and the IPN Hand videos (CC BY 4.0, see ATTRIBUTION.md).\n'
            f"export const LIGHT_NET = '{base64.b64encode(data).decode()}'\n")
print(out, len(data), 'bytes of weights')
