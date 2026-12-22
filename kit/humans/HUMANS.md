# Shared humans (GLB). Load with three.js GLTFLoader + SkeletonUtils.clone. Files in kit/humans/out/.
glTF 2.0, Y-up, metres, feet at origin (0,0,0), character faces +Z, character's left is +X.
Clips (bodies only): idle (6 s), walk (1.07 s, in place, ~1.3 m/s), run (0.73 s, in place), aim (3 s, two-handed, long gun/lamp). All loop.
Bones (identical on every file): Root pelvis spine_01 spine_02 spine_03 neck_01 head eye_L eye_R; per side _l/_r: clavicle upperarm lowerarm hand thigh calf foot ball, thumb_01..03 index_01..03 middle_01..03 ring_01..03 pinky_01..03.
Eyes: separate meshes eye_L_mesh / eye_R_mesh, 100% on bones eye_L / eye_R (bone points forward; rotate a few degrees to dart).
Morphs: blinkL blinkR jawOpen mouthPucker(ooh) mouthWide(ee) mouthClose browUp browDown smile frown. They are split across several meshes (body, lashes, brows, teeth, tongue): set the weight on EVERY mesh whose morphTargetDictionary has the name.
Skinned meshes: set frustumCulled=false or the bounds cull them mid-animation.
Materials are named <part>_<file> (skin_*, jacket_*, trousers_*, hair_*, boots_*, eyes_*, ...). Hair/lashes are alphaMode MASK, brows BLEND; all double-sided.

## Files
- body_male.glb    1.93 m, 14.9k tris, tee + trousers + shoes (stage 1)
- body_female.glb  1.68 m, 14.9k tris, tee + trousers + shoes, ponytail (stage 1; also use for the Oda silhouette)
- arms_bare.glb    first person, 7.8k tris. Origin = EYE point, arms reach toward +Z and below (three.js camera looks -Z: add to camera with rotation.y = PI). Meshes arms_L arms_R sleeve_L sleeve_R. No clips; rest pose = relaxed hold.
- arms_gloved.glb  same, worn leather work gloves: meshes gloves_L gloves_R glove_cuff_l glove_cuff_r.
