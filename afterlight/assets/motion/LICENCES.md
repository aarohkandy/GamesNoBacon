# Motion capture licences

Every clip in `clips/` comes from one of two sources, both allowed in a free public game.

## Credits to show in each game
> Motion: The 100STYLE Dataset by Ian Mason (CC BY 4.0), retargeted, trimmed and looped.
> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

## 100STYLE (CC BY 4.0, credit required)
https://zenodo.org/records/8127870 , licence id `cc-by-4.0`, https://creativecommons.org/licenses/by/4.0/
Changes made: retargeted to another skeleton, posture and arms adjusted, cut, looped, feet re-planted.
Clips: idle, idle_heavy, walk, walk_slow, run, run_back, walk_back, strafe_l, strafe_r, run_l, run_r,
crouch_idle, crouch_walk, stop, dark_idle, dark_walk, grope_walk, rail, hold (legs and torso).

## CMU Graphics Lab Motion Capture Database
CMU's own wording, from its home and FAQ pages:

> "This dataset of motions is free for all uses."

> "This data is free for use in research projects. You may include this data in commercially-sold products,
> but you may not resell this data directly, even in converted form."

> "The motion capture data may be copied, modified, or redistributed without permission."

mocap.cs.cmu.edu did not answer on the day of download, so the pages (snapshots of 2026-01-03 and
2026-02-05) and CMU's original `allasfamc.zip` (snapshot 2016-03-25) were fetched from web.archive.org.
No third-party conversion is used.

Clips: all the others, and the arm pose in `hold`.

Full page copies and the Zenodo record are saved beside the downloaded data on the render server,
in `~/gamesnobacon/motion/licence/`.
