"""Play every pitched note the scores use, once, dry and without vibrato, and measure how far off it lands."""
import band
import engine as e

band.Piece.done = lambda *a, **k: None
import blackwater, cape, ridge, strike  # noqa: E402

for f in {**strike.PIECES, **blackwater.PIECES, **cape.PIECES, **ridge.PIECES}.values():
    f()
e.tuning_report()
