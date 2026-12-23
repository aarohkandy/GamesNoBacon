# name: source and cut. bvh=(100STYLE style, movement); cmu=(trial, start s, end s)
# len = loop length range in seconds; move = travel direction in body space (left = +X); curl = finger curl (L, R)
F, B, L, R = (0, 0, 1), (0, 0, -1), (1, 0, 0), (-1, 0, 0)
CLIPS = {
    # Afterlight
    "idle":        dict(bvh=("Neutral", "ID"), loop=True, len=(7, 10)),
    "idle_heavy":  dict(bvh=("Depressed", "ID"), loop=True, len=(6, 10)),
    "walk":        dict(bvh=("Neutral", "FW"), loop=True, len=(.9, 2.6), move=F),
    "walk_slow":   dict(bvh=("Depressed", "FW"), loop=True, len=(1.1, 3.2), move=F),
    # Crosswind
    "run":         dict(bvh=("Neutral", "FR"), loop=True, len=(.55, 1.7), move=F, curl=(.55, .55)),
    "run_back":    dict(bvh=("Neutral", "BR"), loop=True, len=(.55, 1.7), move=B, curl=(.55, .55), level=True),
    "walk_back":   dict(bvh=("Neutral", "BW"), loop=True, len=(.8, 2.2), move=B, level=True),
    "strafe_l":    dict(bvh=("Neutral", "SW"), loop=True, len=(.7, 2.2), move=L, level=True),
    "strafe_r":    dict(bvh=("Neutral", "SW"), loop=True, len=(.7, 2.2), move=R, level=True),
    "run_l":       dict(bvh=("Neutral", "SR"), loop=True, len=(.5, 1.6), move=L, curl=(.55, .55), level=True),
    "run_r":       dict(bvh=("Neutral", "SR"), loop=True, len=(.5, 1.6), move=R, curl=(.55, .55), level=True),
    "crouch_idle": dict(bvh=("Crouched", "ID"), loop=True, len=(4, 7)),
    "crouch_walk": dict(bvh=("Crouched", "FW"), loop=True, len=(.8, 2.4), move=F),
    "stop":        dict(bvh=("StartStop", "FR"), sec=(0, 200), stop=1.6, curl=(.5, .5)),
    # Parallax
    "dark_idle":   dict(bvh=("InTheDark", "ID"), loop=True, len=(5, 10), curl=(.1, .1), arms=.3),
    "dark_walk":   dict(bvh=("InTheDark", "FW"), loop=True, len=(1, 3.4), move=F, curl=(.1, .1), arms=.35, level=True),
    "grope_walk":  dict(bvh=("InTheDark", "FW"), loop=True, len=(1, 3.4), move=F, curl=(.05, .05)),
}
