import fcntl, time  # jobs that began waiting before 18:38 still know the old render places 1 and 2: keep those shut for an hour
f = [open(f"/Users/aaroh/gamebacon/kit/.m3/slot-{i}", "a") for i in (1, 2)]
for x in f: fcntl.flock(x, fcntl.LOCK_EX)
time.sleep(3600)
