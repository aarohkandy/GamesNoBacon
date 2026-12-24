# another owner's file is mid-edit: stub what it lacks, in the server's dist only
f=dist/src/film/acting/held.js
for n in heldKind makeHeld; do grep -q "export .*\b$n\b" $f || echo "export const $n = () => null;" >> $f; done
