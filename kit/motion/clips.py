# name: source and cut. bvh=(100STYLE style, movement); cmu=(trial, start s, end s)
# len = loop length range in seconds; move = travel direction in body space (left = +X); curl = finger curl (L, R)
F, B, L, R = (0, 0, 1), (0, 0, -1), (1, 0, 0), (-1, 0, 0)
CLIPS = {
    # Afterlight
    "idle":        dict(bvh=("Neutral", "ID"), loop=True, len=(7, 10), sway=(.045, 3.5, 1.3)),
    "idle_heavy":  dict(bvh=("Depressed", "ID"), loop=True, len=(6, 10), sway=(.025, 2, 1.6)),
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
    "grope_walk":  dict(bvh=("InTheDark", "FW"), loop=True, len=(1, 3.4), move=F, curl=(.05, .05), arms=.62),
    # CMU. ref = a standing moment of the same take, so these share the origin where the person stood
    "sit_down":    dict(cmu=("113_15", .9, 3.6), ref=.2),
    "sit":         dict(cmu=("113_15", 3.0, 5.0), ref=.2, loop=True, len=(1.2, 1.9)),
    "stand_up":    dict(cmu=("113_15", 4.4, 7.0), ref=.2),
    "sit_think":   dict(cmu=("13_05", 4.0, 11.0), ref=1.0, loop=True, len=(4, 6.5)),
    "bowed":       dict(cmu=("22_03", 0, 6.8), loop=True, len=(4, 6.5), curl=(.2, .2), torso=.12),
    "kneel_down":  dict(cmu=("23_03", .2, 2.8), ref=.1),
    "kneel":       dict(cmu=("23_03", 2.3, 4.6), ref=.1, loop=True, len=(1.2, 2.2)),
    "kneel_up":    dict(cmu=("23_03", 4.2, 5.8), ref=.1),
    "reach":       dict(cmu=("22_07", 0, 2.5), curl=(.1, .1)),
    "rail":        dict(bvh=("Neutral", "ID"), loop=True, len=(5, 8), curl=(.28, .85), ik={"r": (-.24, 1.14, .48)}),
    "hold":        dict(bvh=("Neutral", "ID"), loop=True, len=(5, 8), curl=(.45, .45), arms_from=("111_36", .8)),
    "lift":        dict(cmu=("115_06", 0, 3.0), curl=(.45, .45)),
    "carry_walk":  dict(cmu=("111_36", 2.5, 6.8), loop=True, len=(1.0, 2.4), move=F, curl=(.45, .45)),
    "walk_sad":    dict(cmu=("91_13", 0, 40), loop=True, len=(1.1, 3.0), move=F),
    "look_wary":   dict(cmu=("77_04", 0, 7.4), loop=True, len=(4, 7)),
    "search":      dict(cmu=("77_01", 0, 20), loop=True, len=(5, 9)),
    "careful_walk": dict(cmu=("91_18", 0, 40), loop=True, len=(1.2, 3.0), move=F),
    "duck":        dict(cmu=("77_09", 1.0, 5.0)),
    "fall":        dict(cmu=("90_18", 0, 3.2), plant=False, torso=None, stand_ground=True),
    "idle_look":   dict(cmu=("77_02", 0, 7.8), loop=True, len=(5, 7.5), level=True),
}
