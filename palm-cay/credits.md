## Animated wildlife and credits

The following assets are provided under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep the credits and links with redistributed copies. The models are adapted in scale, lighting, materials, animation timing and mesh resolution. Their presence does not imply endorsement.

- [Tyrannosaurus rex](https://sketchfab.com/3d-models/tyrannosaurus-rex-animated-3f39bdd3b5ee4e9494700c6addf51c23) by [Animal Animator](https://animalanimator.com/) · [artist page](https://animalanimator.com/free-3d-animated-t-rex-reference/)
- [Animated Argentinosaurus](https://sketchfab.com/3d-models/animated-argentinosaurus-free-e5f130a58bb04eb18520bc25f9f01576) by Anees Animates
- [Nile crocodile](https://sketchfab.com/3d-models/nile-crocodile-crocodylus-niloticus-animated-e1c06a4e9d7044a1a72f4e5933b1a5a2) by [Animal Animator](https://animalanimator.com/) · [artist page](https://animalanimator.com/free-3d-adult-male-nile-crocodile/)
- [Male Pteranodon](https://sketchfab.com/3d-models/male-pteranodon-natural-locomotion-rig-cfc9ae11a807447dbcaece3753ded59f) by [Animal Animator](https://animalanimator.com/) · [artist page](https://animalanimator.com/free-3d-animated-male-pteradon/)

The game uses the 1K texture editions. All four models retain their skeletons. The T. rex blends idle, walk and run. The Argentinosaurus has a single action that slows at rest. The crocodile switches between basking, high walking and swimming. Pteranodons alternate flapping with gliding. The island is fictional and combines animals from different places and times. Foot contact is approximate on slopes. The game remains exploration-only.

The skinned meshes share material and vertex data across instances. Alternate index buffers generated offline using meshoptimizer provide two additional resolutions per large mesh. Hysteresis reduces repeated switching. Animation updates slow down at distance. The renderer uses the Three.js r149 GLTFLoader and SkeletonUtils bundled in src/c4_loader.js. The animal models are separate glTF binary files. Distance meshes are stored in c6_lod.js.

## Credits
- three.js r149, MIT licence.
- Tree branching method and leaf textures from EZ-Tree, MIT licence, (c) 2024 Daniel Greenheck.
- Bark textures from Poly Haven, CC0.


### Additional materials and models

[Poly Haven](https://polyhaven.com/license) releases its assets under CC0. This build uses the following sources. The textures are embedded as JPEG data. The plant and stump meshes use the local coordinates of individual glTF variants. Geometry, shading, placement and scale are adapted to the game.

- [coast_sand_01](https://polyhaven.com/a/coast_sand_01)
- [forest_leaves_03](https://polyhaven.com/a/forest_leaves_03)
- [forest_ground_04](https://polyhaven.com/a/forest_ground_04)
- [leafy_grass](https://polyhaven.com/a/leafy_grass)
- [rock_face_03](https://polyhaven.com/a/rock_face_03)
- [mossy_rock](https://polyhaven.com/a/mossy_rock)
- [palm_tree_bark](https://polyhaven.com/a/palm_tree_bark)
- [fern_02](https://polyhaven.com/a/fern_02)
- [grass_medium_01](https://polyhaven.com/a/grass_medium_01)
- [tree_stump_01](https://polyhaven.com/a/tree_stump_01)

- [bark_brown_02](https://polyhaven.com/a/bark_brown_02)
- [bark_bluegum](https://polyhaven.com/a/bark_bluegum)
- [palm_bark](https://polyhaven.com/a/palm_bark)
## Web texture and geometry codecs

This release uses KTX2 UASTC texture data with mipmaps and lossless Meshoptimizer compression. The models retain their original vertex order. The browser loader includes the Three.js KTX2Loader with an embedded Basis Universal transcoder and Meshoptimizer decoder. License notices are in THREE-LICENSE.txt and codecs.txt.

## Web texture and geometry codecs

This release uses KTX2 UASTC texture data with mipmaps and lossless Meshoptimizer compression. The models retain their original vertex order. The browser loader includes the Three.js KTX2Loader with an embedded Basis Universal transcoder and Meshoptimizer decoder. License notices are in THREE-LICENSE.txt and codecs.txt.
