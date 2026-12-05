Optional Custom 3D Models (.glb)
================================
By default, all 3 tiers render rich procedural Three.js / A-Frame 3D scenes immediately with zero external model files required.

If you want to upgrade any tier with a custom .glb model:
  1. Place your file here:
       - bar_scene.glb   (or bottle.glb)
       - revolver.glb
       - wolf_deer.glb
  2. Open assets/config.json and set the corresponding entry under "customModels" to the relative path (e.g. "./assets/models/revolver.glb").

Each loaded .glb is automatically centered and scaled to fit cleanly inside its 1/3 vertical poster tier.
