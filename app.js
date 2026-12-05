/**
 * Red Dead Redemption II — Wild West Interactive WebAR Poster (A-Frame + MindAR)
 * ==============================================================================
 * - Dynamically scales 3 stacked vertical tiers to match assets/poster.jpg aspect ratio
 *   (width = 1.0, height = naturalHeight / naturalWidth; each tier = 1/3 poster height)
 * - Wild West Ranch Timber Frame with Forged-Iron Corner Brackets, Brass Sheriff Stars & Flickering Lanterns
 * - Tier 1 (Top 1/3):    Wild West Saloon Bar Shelf, Oak Barrel & jd_bottle.glb   -> /assets/videos/bar_scene.mp4
 * - Tier 2 (Middle 1/3): Outlaw 38_special_revolver.glb & .38 Brass Shell Rack    -> /assets/videos/gunfight.mp4
 * - Tier 3 (Bottom 1/3): Deer vs. Wolf Honor Artwork Shadowbox (assets/wolf_deer.jpg) -> /assets/videos/arthur_ending.mp4
 */

(function () {
  "use strict";

  const DEFAULT_CONFIG = {
    posterSrc: "./assets/poster.jpg",
    wolfDeerImageSrc: "./assets/wolf_deer.jpg",
    targetMindSrc: "./assets/targets.mind",
    fallbackAspectRatio: 1.4949,
    videos: {
      bar: "./assets/videos/bar_scene.mp4",
      revolver: "./assets/videos/gunfight.mp4",
      ending: "./assets/videos/arthur_ending.mp4",
    },
    customModels: {
      barBottle: "./assets/models/jd_bottle.glb",
      revolver: "./assets/models/38_special_revolver.glb",
      wolfDeer: null,
    },
  };

  const SCENE_META = {
    bar: {
      key: "bar",
      tierBadge: "★ TIER I • VALENTINE SALOON",
      title: "Smithfield's Saloon — Bar Scene",
      toast: "★ Tier I • Saloon Bar Scene",
      videoElId: "video-bar",
      defaultPath: "./assets/videos/bar_scene.mp4",
      palette: { bg1: "#261008", bg2: "#6b2610", accent: "#f0b44c" },
      caption: "LENNY!! A quiet whiskey in Valentine… before the whole saloon erupts.",
    },
    revolver: {
      key: "revolver",
      tierBadge: "★ TIER II • OUTLAW SHOWDOWN",
      title: ".38 Special — High Noon Gunfight",
      toast: "★ Tier II • Gunfight Scene",
      videoElId: "video-revolver",
      defaultPath: "./assets/videos/gunfight.mp4",
      palette: { bg1: "#240807", bg2: "#8f1a14", accent: "#ffcf6e" },
      caption: "Dead Eye locked. Six brass chambers ready on dusty ground.",
    },
    ending: {
      key: "ending",
      tierBadge: "★ TIER III • HIGH & LOW HONOR",
      title: "Deer & Wolf — Arthur's Ending",
      toast: "★ Tier III • Arthur's Ending",
      videoElId: "video-ending",
      defaultPath: "./assets/videos/arthur_ending.mp4",
      palette: { bg1: "#4a2c0c", bg2: "#241c3b", accent: "#eab86a" },
      caption: "May I stand unshaken… amidst a crashing world.",
    },
  };

  const appState = {
    config: structuredClone(DEFAULT_CONFIG),
    posterWidth: 685,
    posterHeight: 1024,
    aspectRatio: 1.4949,
    hasMindTarget: false,
    mode: "idle", // "idle" | "ar" | "preview"
    isTargetTracked: false,
    activeSceneKey: null,
    hoveredSceneKey: null,
    wasPlayingBeforeLoss: false,
    lastTriggerTs: 0,
    interactiveRoots: {},
    tierComponents: {},
    videoAvailability: {},
    wolfDeerImg: null,
    fallbackPlayer: {
      rafId: null,
      playing: false,
      muted: false,
      elapsed: 0,
      duration: 18,
      lastTick: 0,
      sceneKey: null,
      audioCtx: null,
      gainNode: null,
      oscillators: [],
    },
  };

  /* ==========================================================================
     1. WILD WEST SHARED 3D GEOMETRY HELPERS
     ========================================================================== */

  function tagSceneHierarchy(object3D, sceneKey) {
    object3D.traverse((child) => {
      child.userData.sceneKey = sceneKey;
    });
  }

  function createHitBox(width, height, depth, sceneKey, pos = [0, 0, 0.08]) {
    const THREE = AFRAME.THREE;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd27d,
      transparent: true,
      opacity: 0.001,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.userData.sceneKey = sceneKey;
    mesh.userData.isHitBox = true;
    return mesh;
  }

  function makeGlowRing(innerR, outerR, colorHex) {
    const THREE = AFRAME.THREE;
    const geom = new THREE.RingGeometry(innerR, outerR, 44);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    return new THREE.Mesh(geom, mat);
  }

  /** Sculpt a 3D 5-pointed Western Brass Sheriff Star */
  function createSheriffStar(outerR, innerR, depth, material) {
    const THREE = AFRAME.THREE;
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const ang = Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? outerR : innerR;
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.25,
      bevelSize: outerR * 0.08,
      bevelSegments: 1,
    });
    geom.center();
    return new THREE.Mesh(geom, material);
  }

  /** Ensure loaded PBR GLB metals & glass gleam nicely under our golden-hour lighting rig */
  function polishGlbMaterials(model) {
    model.traverse((node) => {
      if (!node.isMesh || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (m.isMeshStandardMaterial) {
          // Slightly soften pure mirrors so steel & bottle glass catch directional highlights without an HDRI
          if (m.metalness > 0.78) {
            m.metalness = 0.68;
            m.roughness = Math.max(0.24, Math.min(m.roughness, 0.45));
          }
          m.needsUpdate = true;
        }
      }
    });
  }

  /**
   * Component: rdr-poster-frame
   * Builds a weathered ranch-timber frame with forged-iron corner plates, 5-point brass
   * sheriff stars, timber tier divider beams, and two flickering corner saloon oil lanterns!
   */
  AFRAME.registerComponent("rdr-poster-frame", {
    schema: {
      aspect: { type: "number", default: 1.4949 },
    },
    init: function () {
      this.group = new AFRAME.THREE.Group();
      this.lanternFlames = [];
      this.el.setObject3D("frame", this.group);
      this.rebuild(this.data.aspect);
    },
    update: function () {
      this.rebuild(this.data.aspect);
    },
    rebuild: function (H) {
      const THREE = AFRAME.THREE;
      while (this.group.children.length) {
        this.group.remove(this.group.children[0]);
      }
      this.lanternFlames = [];

      const W = 1.0;
      const beamT = 0.028;
      const beamD = 0.026;

      const timberDark = new THREE.MeshStandardMaterial({
        color: 0x3b1f11,
        roughness: 0.9,
        metalness: 0.06,
      });
      const timberTrim = new THREE.MeshStandardMaterial({
        color: 0x5c321a,
        roughness: 0.82,
        metalness: 0.08,
      });
      const ironMat = new THREE.MeshStandardMaterial({
        color: 0x241f1d,
        roughness: 0.55,
        metalness: 0.72,
      });
      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xdca852,
        roughness: 0.28,
        metalness: 0.75,
      });

      const addBeam = (w, h, d, x, y, z, mat) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        this.group.add(m);
      };

      // Thick rustic outer ranch-wood beams
      addBeam(W + beamT * 2.2, beamT, beamD, 0, H / 2 + beamT * 0.45, 0.01, timberDark);
      addBeam(W + beamT * 2.2, beamT, beamD, 0, -H / 2 - beamT * 0.45, 0.01, timberDark);
      addBeam(beamT, H + beamT * 2, beamD, -W / 2 - beamT * 0.45, 0, 0.01, timberDark);
      addBeam(beamT, H + beamT * 2, beamD, W / 2 + beamT * 0.45, 0, 0.01, timberDark);

      // Thin aged-brass inner fillet trim
      addBeam(W, 0.008, 0.014, 0, H / 2 - 0.002, 0.016, brassMat);
      addBeam(W, 0.008, 0.014, 0, -H / 2 + 0.002, 0.016, brassMat);
      addBeam(0.008, H, 0.014, -W / 2 + 0.002, 0, 0.016, brassMat);
      addBeam(0.008, H, 0.014, W / 2 - 0.002, 0, 0.016, brassMat);

      // Forged-iron corner brackets + 5-pointed Brass Sheriff Stars
      const corners = [
        [-W / 2 - 0.01, H / 2 + 0.01],
        [W / 2 + 0.01, H / 2 + 0.01],
        [-W / 2 - 0.01, -H / 2 - 0.01],
        [W / 2 + 0.01, -H / 2 - 0.01],
      ];
      for (const [cx, cy] of corners) {
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.056, 0.032), ironMat);
        plate.position.set(cx, cy, 0.012);
        this.group.add(plate);

        const star = createSheriffStar(0.022, 0.009, 0.007, brassMat);
        star.position.set(cx, cy, 0.032);
        this.group.add(star);
      }

      // Two Rustic Timber + Brass Tier Dividers separating the 3 equal vertical bands
      const dividerY = H / 6;
      for (const dy of [dividerY, -dividerY]) {
        addBeam(W + 0.01, 0.018, 0.02, 0, dy, 0.014, timberTrim);
        addBeam(W - 0.02, 0.005, 0.024, 0, dy, 0.018, brassMat);

        // Center Sheriff Star + side brass rivets on each divider
        const midStar = createSheriffStar(0.02, 0.0085, 0.007, brassMat);
        midStar.position.set(0, dy, 0.032);
        this.group.add(midStar);

        for (const rx of [-0.36, 0.36]) {
          const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 10), brassMat);
          rivet.position.set(rx, dy, 0.028);
          this.group.add(rivet);
        }
      }

      // Two Miniature Hanging Wild West Oil Lanterns on the upper left & right corners
      for (const side of [-1, 1]) {
        const lx = side * (W / 2 - 0.055);
        const ly = H / 2 - 0.068;
        const lantern = new THREE.Group();
        lantern.position.set(lx, ly, 0.068);

        // Wall hook arm
        const hook = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.06), ironMat);
        hook.position.set(0, 0.044, -0.028);
        lantern.add(hook);

        // Lantern cap & base
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.022, 8), ironMat);
        cap.position.y = 0.03;
        lantern.add(cap);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.016, 8), brassMat);
        base.position.y = -0.028;
        lantern.add(base);

        // Glowing amber glass globe
        const flameMat = new THREE.MeshBasicMaterial({
          color: 0xffb84d,
          transparent: true,
          opacity: 0.92,
        });
        const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.017, 0.042, 10), flameMat);
        lantern.add(globe);

        // Soft warm aura disc behind lantern
        const glowMat = new THREE.MeshBasicMaterial({
          color: 0xffa630,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
        });
        const glow = new THREE.Mesh(new THREE.CircleGeometry(0.065, 18), glowMat);
        glow.position.z = -0.012;
        lantern.add(glow);

        this.lanternFlames.push({ globe, glow, phase: side * 1.7 });
        this.group.add(lantern);
      }
    },
    tick: function (time) {
      if (!this.lanternFlames.length) return;
      const t = time * 0.001;
      for (const l of this.lanternFlames) {
        const flicker = 0.85 + Math.sin(t * 7.5 + l.phase) * 0.09 + Math.sin(t * 15.2 + l.phase) * 0.06;
        l.globe.scale.setScalar(0.95 + flicker * 0.07);
        l.glow.material.opacity = 0.22 * flicker;
      }
    },
  });

  /**
   * Component: rdr-bar-tier (TIER 1 — Top 1/3)
   * Wild West Saloon Bar Counter, Weathered Wooden Shelf, Oak Whiskey Barrel, Companion Bottles,
   * and the User's Real `jd_bottle.glb` as the Hero Interactive Bottle!
   */
  AFRAME.registerComponent("rdr-bar-tier", {
    init: function () {
      const THREE = AFRAME.THREE;
      const root = new THREE.Group();
      const saloon = new THREE.Group();
      root.add(saloon);

      // Rustic Wild West Saloon Materials
      const woodDark = new THREE.MeshStandardMaterial({ color: 0x33190d, roughness: 0.9, metalness: 0.05 });
      const woodWarm = new THREE.MeshStandardMaterial({ color: 0x592e17, roughness: 0.82, metalness: 0.08 });
      const woodLight = new THREE.MeshStandardMaterial({ color: 0x784222, roughness: 0.78, metalness: 0.08 });
      const brass = new THREE.MeshStandardMaterial({ color: 0xdca952, roughness: 0.28, metalness: 0.76 });
      const iron = new THREE.MeshStandardMaterial({ color: 0x221d1b, roughness: 0.55, metalness: 0.7 });
      const labelMat = new THREE.MeshStandardMaterial({ color: 0xf1deb5, roughness: 0.9 });
      const corkMat = new THREE.MeshStandardMaterial({ color: 0x9b6b3e, roughness: 0.95 });

      // Saloon back-bar timber planks (semi-open so Arthur's hat & yellow sun still show behind!)
      const headerBeam = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.03, 0.042), woodDark);
      headerBeam.position.set(0, 0.155, 0.025);
      saloon.add(headerBeam);

      // Decorative saloon header brass studs & warm lantern strip
      const lanternBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.008, 0.012),
        new THREE.MeshBasicMaterial({ color: 0xffc15e })
      );
      lanternBar.position.set(0, 0.138, 0.036);
      saloon.add(lanternBar);

      // Side timber saloon shelf posts
      for (const px of [-0.4, 0.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.26, 0.036), woodDark);
        post.position.set(px, 0.03, 0.024);
        saloon.add(post);
      }

      // Main Rustic Wooden Bottle Shelf
      const shelfTopY = -0.072;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.026, 0.13), woodWarm);
      shelf.position.set(0, shelfTopY - 0.013, 0.072);
      saloon.add(shelf);

      // Forged-iron scroll support brackets
      for (const bx of [-0.34, 0.34]) {
        const br = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.056, 0.095), iron);
        br.position.set(bx, shelfTopY - 0.052, 0.055);
        saloon.add(br);
      }

      // Lower Oak Saloon Bar Counter + Polished Brass Foot/Bar Rail
      const counterTopY = -0.158;
      const counter = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.032, 0.17), woodDark);
      counter.position.set(0, counterTopY - 0.016, 0.095);
      saloon.add(counter);

      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.86, 12), brass);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, counterTopY - 0.005, 0.185);
      saloon.add(rail);

      // Miniature Wild West Oak Whiskey Barrel on the left side of the bar counter!
      const barrelGroup = new THREE.Group();
      barrelGroup.position.set(-0.31, counterTopY + 0.04, 0.125);
      barrelGroup.rotation.z = Math.PI / 2;
      const barrelBody = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.088, 14), woodLight);
      barrelGroup.add(barrelBody);
      for (const hx of [-0.03, 0, 0.03]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.0035, 8, 18), iron);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.y = hx;
        barrelGroup.add(hoop);
      }
      // Brass spigot tap
      const spigot = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.022, 8), brass);
      spigot.position.set(0, -0.05, 0);
      barrelGroup.add(spigot);
      saloon.add(barrelGroup);

      // Two Western Shot Glasses on the right side of the bar counter
      const glassMatClear = new THREE.MeshStandardMaterial({
        color: 0xf6d899,
        roughness: 0.14,
        metalness: 0.22,
        transparent: true,
        opacity: 0.78,
      });
      for (const gx of [0.24, 0.31]) {
        const shot = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.01, 0.03, 12), glassMatClear);
        shot.position.set(gx, counterTopY + 0.015, 0.13);
        saloon.add(shot);
      }

      // Helper for sculpted companion saloon bottles flanking the hero JD Whiskey Bottle
      const buildCompanionBottle = (height, radius, glassColor) => {
        const grp = new THREE.Group();
        const pts = [
          new THREE.Vector2(0.001, 0),
          new THREE.Vector2(radius, 0),
          new THREE.Vector2(radius, height * 0.56),
          new THREE.Vector2(radius * 0.84, height * 0.68),
          new THREE.Vector2(radius * 0.36, height * 0.78),
          new THREE.Vector2(radius * 0.34, height * 0.96),
          new THREE.Vector2(radius * 0.42, height),
          new THREE.Vector2(radius * 0.24, height),
        ];
        const glassMat = new THREE.MeshStandardMaterial({
          color: glassColor,
          roughness: 0.26,
          metalness: 0.15,
        });
        grp.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 16), glassMat));
        const lbl = new THREE.Mesh(
          new THREE.CylinderGeometry(radius * 1.02, radius * 1.02, height * 0.28, 14, 1, true, -0.9, 1.8),
          labelMat
        );
        lbl.position.y = height * 0.34;
        grp.add(lbl);
        const cork = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.26, radius * 0.24, height * 0.09, 10), corkMat);
        cork.position.y = height * 1.02;
        grp.add(cork);
        return grp;
      };

      // 4 Companion Saloon Bottles along the shelf
      for (const spec of [
        { x: -0.32, z: 0.062, h: 0.145, r: 0.025, col: 0x5c2e14 },
        { x: -0.19, z: 0.072, h: 0.165, r: 0.027, col: 0x244f2c },
        { x: 0.19, z: 0.072, h: 0.16, r: 0.026, col: 0x6b1d1a },
        { x: 0.32, z: 0.062, h: 0.14, r: 0.024, col: 0x3b2c22 },
      ]) {
        const b = buildCompanionBottle(spec.h, spec.r, spec.col);
        b.position.set(spec.x, shelfTopY, spec.z);
        saloon.add(b);
      }

      // HERO INTERACTIVE WHISKEY BOTTLE CONTAINER (Center-Front, loads user's jd_bottle.glb!)
      const heroWrap = new THREE.Group();
      heroWrap.position.set(0, shelfTopY + 0.004, 0.105);

      const heroModelPivot = new THREE.Group();
      heroWrap.add(heroModelPivot);

      // Procedural fallback bottle (immediately hidden as soon as jd_bottle.glb loads)
      const heroFallback = buildCompanionBottle(0.22, 0.036, 0xe08d1e);
      heroModelPivot.add(heroFallback);

      // Western Golden Halo Ring + Brass Pedestal Ring highlighting the interactive bottle
      const haloRing = makeGlowRing(0.078, 0.094, 0xffca63);
      haloRing.position.set(0, 0.115, -0.025);
      heroWrap.add(haloRing);

      const baseRing = makeGlowRing(0.044, 0.06, 0xffb84d);
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.set(0, 0.003, 0);
      heroWrap.add(baseRing);

      saloon.add(heroWrap);

      // Load real user GLB model (`jd_bottle.glb`) using A-Frame's built-in gltf-model loader
      const glbHolder = document.createElement("a-entity");
      const glbSrc = appState.config.customModels.barBottle || "#jd-bottle-asset";
      glbHolder.setAttribute("gltf-model", glbSrc);
      glbHolder.addEventListener("model-loaded", () => {
        const model = glbHolder.getObject3D("mesh");
        if (!model) return;
        polishGlbMaterials(model);

        // Measure in pure local space (detached from parent transforms)
        const measureGroup = new THREE.Group();
        model.position.set(0, 0, 0);
        model.rotation.set(0, 0, 0);
        model.scale.set(1, 1, 1);
        measureGroup.add(model);
        measureGroup.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(measureGroup);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        // Scale bottle cleanly to 0.245 height so it stands prominently on the saloon shelf
        const targetHeight = 0.245;
        const scale = targetHeight / (size.y || 1);
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

        tagSceneHierarchy(model, "bar");
        heroFallback.visible = false;
        heroModelPivot.add(model);
      });
      this.el.appendChild(glbHolder);

      // Generous invisible tap collider
      const hitBox = createHitBox(0.6, 0.36, 0.28, "bar", [0, 0, 0.11]);
      root.add(hitBox);

      tagSceneHierarchy(root, "bar");
      this.el.setObject3D("mesh", root);
      this.el.classList.add("interactive-target");
      this.el.dataset.scene = "bar";

      this.heroWrap = heroWrap;
      this.heroModelPivot = heroModelPivot;
      this.haloRing = haloRing;
      this.baseY = shelfTopY + 0.004;
      this.highlighted = false;
      this.pulseBoost = 0;

      appState.interactiveRoots.bar = root;
      appState.tierComponents.bar = this;
    },
    setHighlighted: function (on) {
      this.highlighted = on;
    },
    triggerTapFlash: function () {
      this.pulseBoost = 1.0;
    },
    tick: function (time, delta) {
      if (!this.heroWrap) return;
      const t = time * 0.001;
      const dt = Math.min(delta || 16, 50) * 0.001;
      this.pulseBoost = Math.max(0, this.pulseBoost - dt * 2.5);

      const bob = Math.sin(t * 2.3) * 0.009;
      this.heroWrap.position.y = this.baseY + bob + (this.highlighted ? 0.014 : 0);
      // Gentle showcase turn so user sees the Jack Daniel's label gleaming in 3D
      this.heroModelPivot.rotation.y = Math.sin(t * 1.0) * 0.42;

      const targetScale = 1 + (this.highlighted ? 0.12 : 0) + this.pulseBoost * 0.16;
      const s = AFRAME.THREE.MathUtils.lerp(this.heroWrap.scale.x, targetScale, 0.16);
      this.heroWrap.scale.setScalar(s);

      const ringPulse = 0.94 + Math.sin(t * 3.2) * 0.09 + this.pulseBoost * 0.3;
      this.haloRing.scale.setScalar(ringPulse);
      this.haloRing.material.opacity = (this.highlighted ? 0.92 : 0.48) + this.pulseBoost * 0.35;
    },
  });

  /**
   * Component: rdr-revolver-tier (TIER 2 — Middle 1/3)
   * Displays the User's Real `38_special_revolver.glb` broadside in an Outlaw Wild West
   * Brass Sunburst Reticle above a Leather Gunbelt Ledge lined with 6 Brass .38 Cartridges!
   */
  AFRAME.registerComponent("rdr-revolver-tier", {
    init: function () {
      const THREE = AFRAME.THREE;
      const root = new THREE.Group();
      const stage = new THREE.Group();
      root.add(stage);

      const leatherMat = new THREE.MeshStandardMaterial({ color: 0x452011, roughness: 0.85, metalness: 0.06 });
      const brass = new THREE.MeshStandardMaterial({ color: 0xdca850, roughness: 0.28, metalness: 0.78 });
      const copper = new THREE.MeshStandardMaterial({ color: 0xb86836, roughness: 0.35, metalness: 0.72 });
      const bluedSteel = new THREE.MeshStandardMaterial({ color: 0x2c313a, roughness: 0.3, metalness: 0.75 });

      // Rotating Western Brass Dead-Eye Reticle & Sunburst Medallion Ring behind revolver
      const reticleGroup = new THREE.Group();
      reticleGroup.position.set(0, 0.015, 0.022);
      const backingRing = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.008, 12, 48), brass);
      reticleGroup.add(backingRing);

      // 4 Dead-Eye Brass Crosshair Ticks
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2;
        const tick = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.04, 0.008), brass);
        tick.position.set(Math.cos(ang) * 0.185, Math.sin(ang) * 0.185, 0.004);
        tick.rotation.z = ang + Math.PI / 2;
        reticleGroup.add(tick);
      }
      stage.add(reticleGroup);

      const haloRing = makeGlowRing(0.195, 0.214, 0xffc660);
      haloRing.position.set(0, 0.015, 0.02);
      stage.add(haloRing);

      // Rustic Stamped-Leather Gun Rack Ledge with 6 Standing .38 Brass Cartridges!
      const rackY = -0.17;
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.022, 0.095), leatherMat);
      rack.position.set(0, rackY, 0.065);
      stage.add(rack);

      const beltTrim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.006, 0.099), brass);
      beltTrim.position.set(0, rackY + 0.012, 0.065);
      stage.add(beltTrim);

      // 6 upright .38 Special brass cartridges (3 left, 3 right)
      for (const bx of [-0.28, -0.22, -0.16, 0.16, 0.22, 0.28]) {
        const shellGroup = new THREE.Group();
        shellGroup.position.set(bx, rackY + 0.014, 0.075);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.005, 10), brass);
        rim.position.y = 0.0025;
        shellGroup.add(rim);
        const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.038, 10), brass);
        casing.position.y = 0.022;
        shellGroup.add(casing);
        const bulletTip = new THREE.Mesh(new THREE.SphereGeometry(0.0092, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65), copper);
        bulletTip.scale.set(1, 1.5, 1);
        bulletTip.position.y = 0.041;
        shellGroup.add(bulletTip);
        stage.add(shellGroup);
      }

      // Revolver Pivot Group (floats proudly in front of the Dead-Eye reticle)
      const gun = new THREE.Group();
      gun.position.set(0, 0.025, 0.115);

      // Minimal procedural silhouette fallback (hidden immediately when 38_special_revolver.glb loads)
      const fallbackGun = new THREE.Group();
      const fbBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.34, 8), bluedSteel);
      fbBarrel.rotation.z = Math.PI / 2;
      fbBarrel.position.set(-0.14, 0.03, 0);
      const fbCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.1, 14), brass);
      fbCyl.rotation.z = Math.PI / 2;
      fbCyl.position.set(0.06, 0.01, 0);
      const fbGrip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.15, 0.04), leatherMat);
      fbGrip.position.set(0.16, -0.09, 0);
      fbGrip.rotation.z = 0.4;
      fallbackGun.add(fbBarrel, fbCyl, fbGrip);
      gun.add(fallbackGun);

      stage.add(gun);

      // Load real user GLB (`38_special_revolver.glb`) & auto-orient broadside facing the viewer
      const glbHolder = document.createElement("a-entity");
      const glbSrc = appState.config.customModels.revolver || "#revolver-asset";
      glbHolder.setAttribute("gltf-model", glbSrc);
      glbHolder.addEventListener("model-loaded", () => {
        const model = glbHolder.getObject3D("mesh");
        if (!model) return;
        polishGlbMaterials(model);

        // Measure in pure local space (detached from parent tier/orbit transforms)
        const measureGroup = new THREE.Group();
        model.position.set(0, 0, 0);
        model.rotation.set(0, 0, 0);
        model.scale.set(1, 1, 1);
        measureGroup.add(model);
        measureGroup.updateMatrixWorld(true);

        const rawBox = new THREE.Box3().setFromObject(measureGroup);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);

        // Wrap to rotate broadside if barrel lies along Z (our inspection showed X=38, Y=143, Z=248)
        const orientWrap = new THREE.Group();
        orientWrap.add(model);
        if (rawSize.z > rawSize.x * 1.25) {
          orientWrap.rotation.y = Math.PI / 2;
        }
        orientWrap.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(orientWrap);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        // Fit cleanly within middle tier (width <= 0.60, height <= 0.34)
        const scale = Math.min(0.6 / (size.x || 1), 0.34 / (size.y || 1));
        orientWrap.scale.setScalar(scale);
        orientWrap.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

        tagSceneHierarchy(orientWrap, "revolver");
        fallbackGun.visible = false;
        gun.add(orientWrap);
      });
      this.el.appendChild(glbHolder);

      // Generous invisible collider
      const hitBox = createHitBox(0.72, 0.38, 0.26, "revolver", [0, 0, 0.1]);
      root.add(hitBox);

      tagSceneHierarchy(root, "revolver");
      this.el.setObject3D("mesh", root);
      this.el.classList.add("interactive-target");
      this.el.dataset.scene = "revolver";

      this.gun = gun;
      this.reticleGroup = reticleGroup;
      this.haloRing = haloRing;
      this.highlighted = false;
      this.pulseBoost = 0;

      appState.interactiveRoots.revolver = root;
      appState.tierComponents.revolver = this;
    },
    setHighlighted: function (on) {
      this.highlighted = on;
    },
    triggerTapFlash: function () {
      this.pulseBoost = 1.0;
    },
    tick: function (time, delta) {
      if (!this.gun) return;
      const t = time * 0.001;
      const dt = Math.min(delta || 16, 50) * 0.001;
      this.pulseBoost = Math.max(0, this.pulseBoost - dt * 2.2);

      // Outlaw floating gunslinger hover & subtle 3/4 tilt
      this.gun.position.y = 0.025 + Math.sin(t * 2.0) * 0.012;
      this.gun.rotation.y = Math.sin(t * 1.05) * 0.34;
      this.gun.rotation.z = Math.sin(t * 1.5) * 0.045;

      const targetScale = 1 + (this.highlighted ? 0.11 : 0) + this.pulseBoost * 0.15;
      const s = AFRAME.THREE.MathUtils.lerp(this.gun.scale.x, targetScale, 0.16);
      this.gun.scale.setScalar(s);

      this.haloRing.scale.setScalar(0.97 + Math.sin(t * 2.8) * 0.05 + this.pulseBoost * 0.16);
      this.haloRing.material.opacity = (this.highlighted ? 0.92 : 0.48) + this.pulseBoost * 0.38;
      this.reticleGroup.rotation.z = t * (0.3 + (this.highlighted ? 0.8 : 0) + this.pulseBoost * 2.5);
    },
  });

  /**
   * Component: rdr-wolf-deer-tier (TIER 3 — Bottom 1/3)
   * Displays the User's Attached Deer vs. Wolf Artwork (`assets/wolf_deer.jpg`)
   * inside a 3D Rustic Wild West Timber & Brass Shadowbox with Split Golden/Moonlit Glow & Embers!
   */
  AFRAME.registerComponent("rdr-wolf-deer-tier", {
    init: function () {
      const THREE = AFRAME.THREE;
      const root = new THREE.Group();
      const shrine = new THREE.Group();
      shrine.position.set(0, 0.008, 0.068);
      root.add(shrine);

      const woodDark = new THREE.MeshStandardMaterial({ color: 0x351a0e, roughness: 0.88, metalness: 0.06 });
      const brass = new THREE.MeshStandardMaterial({ color: 0xdca952, roughness: 0.3, metalness: 0.76 });
      const iron = new THREE.MeshStandardMaterial({ color: 0x241f1d, roughness: 0.55, metalness: 0.7 });

      // Square 1:1 artwork dimensions matching wolf_deer.jpg (1024x1024)
      const imgW = 0.375;
      const imgH = 0.375;
      const frameT = 0.024;
      const frameD = 0.044;

      // Load texture directly via THREE.TextureLoader for crisp sRGB colors
      const texLoader = new THREE.TextureLoader();
      const wolfDeerTex = texLoader.load(appState.config.wolfDeerImageSrc || "./assets/wolf_deer.jpg");
      wolfDeerTex.colorSpace = THREE.SRGBColorSpace;

      const artworkMat = new THREE.MeshStandardMaterial({
        map: wolfDeerTex,
        roughness: 0.55,
        metalness: 0.05,
        emissive: 0x22150a,
        emissiveIntensity: 0.25,
      });

      // Artwork Canvas Plane recessed gently inside the shadowbox
      const artworkPlane = new THREE.Mesh(new THREE.PlaneGeometry(imgW, imgH), artworkMat);
      artworkPlane.position.set(0, 0, 0.012);
      shrine.add(artworkPlane);

      // Backing wood slab behind artwork
      const backSlab = new THREE.Mesh(new THREE.BoxGeometry(imgW + frameT * 1.4, imgH + frameT * 1.4, 0.02), woodDark);
      backSlab.position.set(0, 0, -0.002);
      shrine.add(backSlab);

      // 4 Weathered Timber Shadowbox Frame Beams protruding forward around the artwork
      const addBeam = (w, h, d, x, y, z, mat) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        shrine.add(m);
      };
      addBeam(imgW + frameT * 2.4, frameT, frameD, 0, imgH / 2 + frameT * 0.45, 0.012, woodDark);
      addBeam(imgW + frameT * 2.4, frameT, frameD, 0, -imgH / 2 - frameT * 0.45, 0.012, woodDark);
      addBeam(frameT, imgH + frameT * 2, frameD, -imgW / 2 - frameT * 0.45, 0, 0.012, woodDark);
      addBeam(frameT, imgH + frameT * 2, frameD, imgW / 2 + frameT * 0.45, 0, 0.012, woodDark);

      // Inner aged-brass trim strip
      addBeam(imgW + 0.008, 0.006, 0.026, 0, imgH / 2 + 0.002, 0.024, brass);
      addBeam(imgW + 0.008, 0.006, 0.026, 0, -imgH / 2 - 0.002, 0.024, brass);
      addBeam(0.006, imgH + 0.008, 0.026, -imgW / 2 - 0.002, 0, 0.024, brass);
      addBeam(0.006, imgH + 0.008, 0.026, imgW / 2 + 0.002, 0, 0.024, brass);

      // Forged-iron corner plates + brass studs
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const cx = sx * (imgW / 2 + frameT * 0.55);
          const cy = sy * (imgH / 2 + frameT * 0.55);
          const corner = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, 0.048), iron);
          corner.position.set(cx, cy, 0.014);
          shrine.add(corner);

          const stud = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), brass);
          stud.position.set(cx, cy, 0.04);
          shrine.add(stud);
        }
      }

      // Top Brass Sheriff Star Crest on the shadowbox
      const crestStar = createSheriffStar(0.02, 0.0085, 0.007, brass);
      crestStar.position.set(0, imgH / 2 + frameT * 0.6, 0.038);
      shrine.add(crestStar);

      // Split Backlit Honor Aura matching the artwork: LEFT = Golden Amber (Deer), RIGHT = Violet Moonlight (Wolf)
      const leftAuraMat = new THREE.MeshBasicMaterial({
        color: 0xf4a836,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      const leftAura = new THREE.Mesh(new THREE.PlaneGeometry(imgW * 0.62, imgH + 0.08), leftAuraMat);
      leftAura.position.set(-imgW * 0.28, 0, -0.018);
      shrine.add(leftAura);

      const rightAuraMat = new THREE.MeshBasicMaterial({
        color: 0x7b72d6,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      const rightAura = new THREE.Mesh(new THREE.PlaneGeometry(imgW * 0.62, imgH + 0.08), rightAuraMat);
      rightAura.position.set(imgW * 0.28, 0, -0.018);
      shrine.add(rightAura);

      // Floating Embers: Golden Sunbeams on Left (Deer) + Twilight Silver-Violet Motes on Right (Wolf)
      const embers = [];
      const emberGeom = new THREE.OctahedronGeometry(0.007, 0);
      for (let i = 0; i < 14; i++) {
        const isDeerSide = i < 7;
        const em = new THREE.Mesh(
          emberGeom,
          new THREE.MeshBasicMaterial({
            color: isDeerSide ? 0xffc85c : 0xb3a8ff,
            transparent: true,
            opacity: 0.82,
          })
        );
        const startX = isDeerSide
          ? -0.04 - Math.random() * 0.2
          : 0.04 + Math.random() * 0.2;
        em.position.set(startX, -0.17 + Math.random() * 0.34, 0.042 + Math.random() * 0.035);
        em.userData.phase = Math.random() * Math.PI * 2;
        em.userData.speed = 0.28 + Math.random() * 0.35;
        shrine.add(em);
        embers.push(em);
      }

      // Generous invisible collider
      const hitBox = createHitBox(0.68, 0.42, 0.24, "ending", [0, 0, 0.09]);
      root.add(hitBox);

      tagSceneHierarchy(root, "ending");
      this.el.setObject3D("mesh", root);
      this.el.classList.add("interactive-target");
      this.el.dataset.scene = "ending";

      this.shrine = shrine;
      this.artworkMat = artworkMat;
      this.leftAura = leftAura;
      this.rightAura = rightAura;
      this.embers = embers;
      this.highlighted = false;
      this.pulseBoost = 0;

      appState.interactiveRoots.ending = root;
      appState.tierComponents.ending = this;
    },
    setHighlighted: function (on) {
      this.highlighted = on;
    },
    triggerTapFlash: function () {
      this.pulseBoost = 1.0;
    },
    tick: function (time, delta) {
      if (!this.shrine) return;
      const t = time * 0.001;
      const dt = Math.min(delta || 16, 50) * 0.001;
      this.pulseBoost = Math.max(0, this.pulseBoost - dt * 2.2);

      // Gentle 3D depth parallax breathing so the framed Deer/Wolf artwork feels alive
      this.shrine.rotation.y = Math.sin(t * 0.9) * 0.12;
      this.shrine.position.y = 0.008 + Math.sin(t * 1.8) * 0.007;

      const targetScale = 1 + (this.highlighted ? 0.08 : 0) + this.pulseBoost * 0.12;
      const s = AFRAME.THREE.MathUtils.lerp(this.shrine.scale.x, targetScale, 0.15);
      this.shrine.scale.setScalar(s);

      const auraOpacity = 0.28 + Math.sin(t * 2.2) * 0.08 + (this.highlighted ? 0.28 : 0) + this.pulseBoost * 0.32;
      this.leftAura.material.opacity = auraOpacity;
      this.rightAura.material.opacity = auraOpacity;
      this.artworkMat.emissiveIntensity = 0.22 + (this.highlighted ? 0.32 : 0) + this.pulseBoost * 0.4;

      for (const em of this.embers) {
        em.position.y += dt * 0.07 * em.userData.speed;
        em.position.x += Math.sin(t * 1.9 + em.userData.phase) * dt * 0.012;
        em.rotation.y += dt * 2.2;
        if (em.position.y > 0.2) {
          em.position.y = -0.18;
        }
      }
    },
  });

  /**
   * Component: rdr-preview-orbit
   * Smoothly tilts & zooms the 3D poster in Preview Mode via pointer drag + wheel.
   */
  AFRAME.registerComponent("rdr-preview-orbit", {
    init: function () {
      this.isDragging = false;
      this.lastX = 0;
      this.lastY = 0;
      this.rotY = -0.15;
      this.rotX = 0.04;
      this.targetRotY = -0.15;
      this.targetRotX = 0.04;
      this.zoomZ = -2.15;

      this.onDown = (e) => {
        if (appState.mode !== "preview" || appState.activeSceneKey) return;
        if (e.target.tagName !== "CANVAS") return;
        this.isDragging = true;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      };
      this.onMove = (e) => {
        if (!this.isDragging || appState.mode !== "preview") return;
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.targetRotY = AFRAME.THREE.MathUtils.clamp(this.targetRotY + dx * 0.006, -0.95, 0.95);
        this.targetRotX = AFRAME.THREE.MathUtils.clamp(this.targetRotX + dy * 0.005, -0.55, 0.55);
      };
      this.onUp = () => {
        this.isDragging = false;
      };
      this.onWheel = (e) => {
        if (appState.mode !== "preview" || appState.activeSceneKey) return;
        this.zoomZ = AFRAME.THREE.MathUtils.clamp(this.zoomZ - e.deltaY * 0.0012, -3.2, -1.35);
      };

      window.addEventListener("pointerdown", this.onDown);
      window.addEventListener("pointermove", this.onMove);
      window.addEventListener("pointerup", this.onUp);
      window.addEventListener("wheel", this.onWheel, { passive: true });
    },
    tick: function () {
      if (appState.mode !== "preview") return;
      this.rotY = AFRAME.THREE.MathUtils.lerp(this.rotY, this.targetRotY, 0.12);
      this.rotX = AFRAME.THREE.MathUtils.lerp(this.rotX, this.targetRotX, 0.12);
      this.el.object3D.rotation.set(this.rotX, this.rotY, 0);
      this.el.object3D.position.z = AFRAME.THREE.MathUtils.lerp(this.el.object3D.position.z, this.zoomZ, 0.14);
    },
  });

  /* ==========================================================================
     2. DYNAMIC POSTER ASPECT RATIO & 3-TIER VERTICAL LAYOUT ENGINE
     ========================================================================== */

  function applyPosterLayout(aspectRatio) {
    appState.aspectRatio = aspectRatio;
    const H = aspectRatio;
    const tierH = H / 3;
    const tierScale = Math.min(1.0, tierH / 0.498);

    const previewPlane = document.getElementById("preview-poster-plane");
    if (previewPlane) {
      previewPlane.setAttribute("width", "1");
      previewPlane.setAttribute("height", H.toFixed(4));
    }

    const previewStage = document.getElementById("preview-stage");
    if (previewStage) {
      const idealZ = -Math.max(1.88, H * 1.44);
      previewStage.setAttribute("position", `0 0 ${idealZ.toFixed(2)}`);
      if (previewStage.components && previewStage.components["rdr-preview-orbit"]) {
        previewStage.components["rdr-preview-orbit"].zoomZ = idealZ;
      }
    }

    const frameEntity = document.getElementById("poster-frame-entity");
    if (frameEntity) {
      frameEntity.setAttribute("rdr-poster-frame", `aspect: ${H.toFixed(4)}`);
    }

    const tierBar = document.getElementById("tier-bar");
    const tierRevolver = document.getElementById("tier-revolver");
    const tierWolfDeer = document.getElementById("tier-wolf-deer");

    if (tierBar) {
      tierBar.setAttribute("position", `0 ${tierH.toFixed(4)} 0`);
      tierBar.setAttribute("scale", `${tierScale.toFixed(4)} ${tierScale.toFixed(4)} ${tierScale.toFixed(4)}`);
    }
    if (tierRevolver) {
      tierRevolver.setAttribute("position", "0 0 0");
      tierRevolver.setAttribute("scale", `${tierScale.toFixed(4)} ${tierScale.toFixed(4)} ${tierScale.toFixed(4)}`);
    }
    if (tierWolfDeer) {
      tierWolfDeer.setAttribute("position", `0 ${(-tierH).toFixed(4)} 0`);
      tierWolfDeer.setAttribute("scale", `${tierScale.toFixed(4)} ${tierScale.toFixed(4)} ${tierScale.toFixed(4)}`);
    }
  }

  function detectPosterDimensions(posterSrc) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || 685;
        const h = img.naturalHeight || 1024;
        appState.posterWidth = w;
        appState.posterHeight = h;
        resolve({ width: w, height: h, aspectRatio: h / w });
      };
      img.onerror = () => {
        resolve({
          width: 685,
          height: Math.round(685 * appState.config.fallbackAspectRatio),
          aspectRatio: appState.config.fallbackAspectRatio,
        });
      };
      img.src = posterSrc;
    });
  }

  async function loadConfig() {
    try {
      const res = await fetch("./assets/config.json", { cache: "no-store" });
      if (res.ok) {
        const parsed = await res.json();
        appState.config = {
          ...DEFAULT_CONFIG,
          ...parsed,
          videos: { ...DEFAULT_CONFIG.videos, ...(parsed.videos || {}) },
          customModels: { ...DEFAULT_CONFIG.customModels, ...(parsed.customModels || {}) },
        };
      }
    } catch (_) {}
  }

  async function checkMindTargetExists() {
    try {
      const res = await fetch(appState.config.targetMindSrc, { method: "HEAD", cache: "no-store" });
      const size = Number(res.headers.get("content-length") || "1");
      appState.hasMindTarget = res.ok && size > 0;
    } catch (_) {
      appState.hasMindTarget = false;
    }
    return appState.hasMindTarget;
  }

  /* ==========================================================================
     3. VIDEO PLAYER + WILD WEST ANIMATED PREVIEW FALLBACK + AUDIO ISOLATION
     ========================================================================== */

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? "0" : ""}${r}`;
  }

  function stopFallbackAudio() {
    const fp = appState.fallbackPlayer;
    for (const osc of fp.oscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch (_) {}
    }
    fp.oscillators = [];
    if (fp.gainNode) {
      try {
        fp.gainNode.disconnect();
      } catch (_) {}
      fp.gainNode = null;
    }
  }

  function startFallbackAudio(sceneKey) {
    const fp = appState.fallbackPlayer;
    stopFallbackAudio();
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!fp.audioCtx) fp.audioCtx = new AudioCtx();
      if (fp.audioCtx.state === "suspended") fp.audioCtx.resume();

      const gain = fp.audioCtx.createGain();
      gain.gain.value = fp.muted ? 0 : 0.042;
      gain.connect(fp.audioCtx.destination);
      fp.gainNode = gain;

      const chordMap = {
        bar: [146.83, 220.0, 293.66],
        revolver: [130.81, 196.0, 233.08],
        ending: [164.81, 246.94, 329.63],
      };
      for (const f of chordMap[sceneKey] || chordMap.bar) {
        const osc = fp.audioCtx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = f;
        osc.connect(gain);
        osc.start();
        fp.oscillators.push(osc);
      }
    } catch (_) {}
  }

  function drawFallbackCanvasFrame(sceneKey, t, duration) {
    const canvas = document.getElementById("preview-video-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    const meta = SCENE_META[sceneKey];

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, meta.palette.bg1);
    grad.addColorStop(0.62, meta.palette.bg2);
    grad.addColorStop(1, "#0d0605");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    if (sceneKey === "bar") {
      const glow = ctx.createRadialGradient(W * 0.5, H * 0.34, 20, W * 0.5, H * 0.44, 350);
      glow.addColorStop(0, `rgba(255, 198, 96, ${0.34 + Math.sin(t * 2.5) * 0.08})`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = "#26120b";
      ctx.fillRect(140, 365, W - 280, 18);
      [250, 355, 480, 605, 710].forEach((bx, idx) => {
        const isHero = idx === 2;
        const bh = isHero ? 158 : 114 + (idx % 2) * 16;
        const bw = isHero ? 50 : 34;
        const bob = isHero ? Math.sin(t * 3) * 5 : 0;
        ctx.fillStyle = isHero ? "#d98d24" : "#3d1e12";
        ctx.fillRect(bx - bw / 2, 365 - bh + 38 + bob, bw, bh - 38);
        ctx.fillRect(bx - bw / 5, 365 - bh + bob, (bw * 2) / 5, 42);
        ctx.fillStyle = isHero ? "#181412" : "#f2dfb8";
        ctx.fillRect(bx - bw / 2 + 5, 365 - bh * 0.52 + bob, bw - 10, 36);
      });
    } else if (sceneKey === "revolver") {
      const cx = W / 2;
      const cy = H / 2 - 10;
      ctx.strokeStyle = "rgba(255, 204, 108, 0.58)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 118 + Math.sin(t * 4) * 5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 1.45);
      ctx.fillStyle = "rgba(24, 16, 14, 0.88)";
      ctx.beginPath();
      ctx.arc(0, 0, 82, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#e6b45a";
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 46, Math.sin(a) * 46, 17, 0, Math.PI * 2);
        ctx.fillStyle = i === Math.floor(t * 2.2) % 6 ? "#ffcf70" : "#5e1b14";
        ctx.fill();
      }
      ctx.restore();
    } else {
      // Showcase the user's attached Deer vs. Wolf artwork with slow Ken Burns cinematic zoom & embers!
      if (appState.wolfDeerImg && appState.wolfDeerImg.complete) {
        const zoom = 1.0 + Math.sin(t * 0.35) * 0.06;
        const drawH = (H - 112) * zoom;
        const drawW = drawH;
        ctx.globalAlpha = 0.92;
        ctx.drawImage(appState.wolfDeerImg, (W - drawW) / 2, (H - drawH) / 2, drawW, drawH);
        ctx.globalAlpha = 1;
      }
      for (let i = 0; i < 26; i++) {
        const isLeft = i % 2 === 0;
        const px = (isLeft ? 180 + ((i * 37) % 280) : 500 + ((i * 37) % 280)) + Math.sin(t * 1.3 + i) * 16;
        const py = H - 64 - ((t * 42 + i * 39) % (H - 128));
        ctx.fillStyle = isLeft ? "rgba(255, 206, 110, 0.8)" : "rgba(182, 168, 255, 0.72)";
        ctx.beginPath();
        ctx.arc(px, py, 2.5 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Western letterbox bars
    ctx.fillStyle = "rgba(8, 4, 3, 0.78)";
    ctx.fillRect(0, 0, W, 58);
    ctx.fillRect(0, H - 58, W, 58);

    ctx.fillStyle = "#f0dfb9";
    ctx.font = "400 28px Rye, Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(meta.title.toUpperCase(), W / 2, 40);

    ctx.fillStyle = "rgba(240, 223, 185, 0.9)";
    ctx.font = "italic 18px Georgia, serif";
    ctx.fillText(`"${meta.caption}"`, W / 2, H - 22);

    const pct = Math.min(100, (t / duration) * 100);
    const fill = document.getElementById("video-progress-fill");
    const lbl = document.getElementById("video-time-label");
    if (fill) fill.style.width = `${pct}%`;
    if (lbl) lbl.textContent = `${formatTime(t)} / ${formatTime(duration)}`;
  }

  function stopFallbackLoop() {
    const fp = appState.fallbackPlayer;
    fp.playing = false;
    if (fp.rafId) {
      cancelAnimationFrame(fp.rafId);
      fp.rafId = null;
    }
    stopFallbackAudio();
  }

  function runFallbackLoop() {
    const fp = appState.fallbackPlayer;
    if (!fp.playing || !fp.sceneKey) return;
    const now = performance.now();
    const dt = (now - fp.lastTick) * 0.001;
    fp.lastTick = now;
    fp.elapsed = (fp.elapsed + dt) % fp.duration;
    drawFallbackCanvasFrame(fp.sceneKey, fp.elapsed, fp.duration);
    fp.rafId = requestAnimationFrame(runFallbackLoop);
  }

  function getAllVideoElements() {
    return Object.values(SCENE_META)
      .map((m) => document.getElementById(m.videoElId))
      .filter(Boolean);
  }

  function pauseAndResetAllVideos() {
    for (const v of getAllVideoElements()) {
      try {
        v.pause();
        v.currentTime = 0;
        v.classList.add("hidden");
      } catch (_) {}
    }
    stopFallbackLoop();
    const canvas = document.getElementById("preview-video-canvas");
    if (canvas) canvas.classList.add("hidden");
    const pill = document.getElementById("sample-video-pill");
    if (pill) pill.classList.add("hidden");
  }

  function updatePlaybackButtons(isPlaying, isMuted) {
    const btnPlay = document.getElementById("btn-play-pause");
    const btnMute = document.getElementById("btn-mute");
    if (btnPlay) btnPlay.textContent = isPlaying ? "❚❚ Pause" : "▶ Play";
    if (btnMute) btnMute.textContent = isMuted ? "🔇 Muted" : "🔊 Audio On";
  }

  function showToast(text) {
    const toast = document.getElementById("interaction-toast");
    if (!toast) return;
    toast.textContent = text;
    toast.classList.remove("hidden");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.add("hidden"), 2000);
  }

  function startFallbackScene(sceneKey) {
    const fp = appState.fallbackPlayer;
    const meta = SCENE_META[sceneKey];
    const videoSrc = appState.config.videos[sceneKey] || meta.defaultPath;

    const canvas = document.getElementById("preview-video-canvas");
    const pill = document.getElementById("sample-video-pill");
    if (canvas) canvas.classList.remove("hidden");
    if (pill) {
      pill.textContent = `Preview Reel • Drop MP4 at ${videoSrc.replace("./", "/")}`;
      pill.classList.remove("hidden");
    }

    fp.sceneKey = sceneKey;
    fp.elapsed = 0;
    fp.lastTick = performance.now();
    fp.playing = true;
    fp.muted = false;

    startFallbackAudio(sceneKey);
    updatePlaybackButtons(true, false);
    runFallbackLoop();
  }

  async function openSceneVideo(sceneKey) {
    const now = performance.now();
    if (now - appState.lastTriggerTs < 380 && appState.activeSceneKey === sceneKey) return;
    appState.lastTriggerTs = now;

    const meta = SCENE_META[sceneKey];
    if (!meta) return;

    if (appState.tierComponents[sceneKey]) {
      appState.tierComponents[sceneKey].triggerTapFlash();
    }

    pauseAndResetAllVideos();

    appState.activeSceneKey = sceneKey;
    appState.wasPlayingBeforeLoss = false;
    showToast(meta.toast);

    document.getElementById("video-tier-badge").textContent = meta.tierBadge;
    document.getElementById("video-title").textContent = meta.title;
    document.getElementById("target-lost-banner").classList.add("hidden");
    document.getElementById("target-resume-banner").classList.add("hidden");
    document.getElementById("video-overlay").classList.remove("hidden");

    const videoSrc = appState.config.videos[sceneKey] || meta.defaultPath;
    const videoEl = document.getElementById(meta.videoElId);

    let mode = appState.videoAvailability[sceneKey];
    if (!mode) {
      try {
        const res = await fetch(videoSrc, { method: "HEAD", cache: "no-store" });
        const len = Number(res.headers.get("content-length") || "1");
        mode = res.ok && len > 0 ? "mp4" : "fallback";
      } catch (_) {
        mode = "fallback";
      }
      appState.videoAvailability[sceneKey] = mode;
    }

    if (mode === "mp4" && videoEl) {
      if (videoEl.getAttribute("src") !== videoSrc) {
        videoEl.setAttribute("src", videoSrc);
      }
      videoEl.classList.remove("hidden");
      videoEl.muted = false;
      videoEl.volume = 1.0;
      videoEl.currentTime = 0;

      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => updatePlaybackButtons(true, videoEl.muted))
          .catch(() => {
            videoEl.muted = true;
            videoEl
              .play()
              .then(() => updatePlaybackButtons(true, true))
              .catch(() => updatePlaybackButtons(false, true));
          });
      }
    } else {
      startFallbackScene(sceneKey);
    }
  }

  function closeVideoOverlay() {
    pauseAndResetAllVideos();
    appState.activeSceneKey = null;
    appState.wasPlayingBeforeLoss = false;
    document.getElementById("video-overlay").classList.add("hidden");
    document.getElementById("target-lost-banner").classList.add("hidden");
    document.getElementById("target-resume-banner").classList.add("hidden");
  }

  function getActiveMp4Element() {
    if (!appState.activeSceneKey) return null;
    if (appState.videoAvailability[appState.activeSceneKey] !== "mp4") return null;
    return document.getElementById(SCENE_META[appState.activeSceneKey].videoElId);
  }

  function pauseActivePlayback() {
    const mp4 = getActiveMp4Element();
    if (mp4) {
      const wasPlaying = !mp4.paused && !mp4.ended;
      mp4.pause();
      updatePlaybackButtons(false, mp4.muted);
      return wasPlaying;
    }
    const fp = appState.fallbackPlayer;
    if (fp.sceneKey && fp.playing) {
      stopFallbackLoop();
      updatePlaybackButtons(false, fp.muted);
      return true;
    }
    return false;
  }

  function resumeActivePlayback() {
    if (!appState.activeSceneKey) return;
    document.getElementById("target-lost-banner").classList.add("hidden");
    document.getElementById("target-resume-banner").classList.add("hidden");

    const mp4 = getActiveMp4Element();
    if (mp4) {
      const p = mp4.play();
      if (p && typeof p.then === "function") {
        p.then(() => updatePlaybackButtons(true, mp4.muted)).catch(() => {
          document.getElementById("target-resume-banner").classList.remove("hidden");
        });
      }
      return;
    }

    const fp = appState.fallbackPlayer;
    if (fp.sceneKey) {
      fp.playing = true;
      fp.lastTick = performance.now();
      startFallbackAudio(fp.sceneKey);
      updatePlaybackButtons(true, fp.muted);
      runFallbackLoop();
    }
  }

  /* ==========================================================================
     4. TARGET FOUND / TARGET LOST LIFECYCLE
     ========================================================================== */

  function updateTrackingStatusUI(state, text) {
    const pill = document.getElementById("tracking-pill");
    const label = document.getElementById("tracking-text");
    const reticle = document.getElementById("scan-reticle");
    if (!pill || !label) return;

    pill.classList.remove("searching", "locked", "lost");
    pill.classList.add(state);
    label.textContent = text;

    if (reticle) {
      reticle.classList.toggle("hidden", state === "locked" || appState.mode !== "ar");
    }
  }

  function handleTargetFound() {
    appState.isTargetTracked = true;
    updateTrackingStatusUI(
      "locked",
      appState.mode === "preview" ? "★ Saloon 3D Preview Active" : "★ Poster Locked — Tap a Relic"
    );

    if (appState.activeSceneKey) {
      document.getElementById("target-lost-banner").classList.add("hidden");
      if (appState.wasPlayingBeforeLoss) {
        appState.wasPlayingBeforeLoss = false;
        resumeActivePlayback();
      }
    }
  }

  function handleTargetLost() {
    appState.isTargetTracked = false;
    updateTrackingStatusUI(
      "lost",
      appState.mode === "preview"
        ? "Simulated Target Lost — Tap Restore"
        : "Poster Lost — Aim Back at Poster"
    );

    if (appState.activeSceneKey) {
      const wasPlaying = pauseActivePlayback();
      if (wasPlaying) {
        appState.wasPlayingBeforeLoss = true;
      }
      document.getElementById("target-resume-banner").classList.add("hidden");
      document.getElementById("target-lost-banner").classList.remove("hidden");
    }
  }

  /* ==========================================================================
     5. DUAL RAYCASTER (THREE.RAYCASTER POINTER TAP + A-FRAME HOVER)
     ========================================================================== */

  function setHoveredTier(sceneKey) {
    if (appState.hoveredSceneKey === sceneKey) return;
    appState.hoveredSceneKey = sceneKey;

    for (const key of ["bar", "revolver", "ending"]) {
      if (appState.tierComponents[key]) {
        appState.tierComponents[key].setHighlighted(key === sceneKey);
      }
    }

    const sceneEl = document.getElementById("ar-scene");
    if (sceneEl && sceneEl.canvas) {
      sceneEl.canvas.style.cursor = sceneKey ? "pointer" : "default";
    }
  }

  function setupDirectRaycaster(sceneEl) {
    const THREE = AFRAME.THREE;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let downTime = 0;

    function pickSceneAtClientXY(clientX, clientY) {
      if (appState.mode === "idle" || appState.activeSceneKey) return null;
      if (!appState.isTargetTracked) return null;
      const canvas = sceneEl.canvas;
      const camera = sceneEl.camera;
      if (!canvas || !camera) return null;

      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;

      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const roots = Object.values(appState.interactiveRoots).filter(Boolean);
      const hits = raycaster.intersectObjects(roots, true);
      for (const hit of hits) {
        let obj = hit.object;
        while (obj) {
          if (obj.userData && obj.userData.sceneKey) {
            return obj.userData.sceneKey;
          }
          obj = obj.parent;
        }
      }
      return null;
    }

    window.addEventListener("pointerdown", (e) => {
      if (e.target.tagName !== "CANVAS") return;
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
    });

    window.addEventListener("pointermove", (e) => {
      if (e.target.tagName !== "CANVAS") {
        setHoveredTier(null);
        return;
      }
      setHoveredTier(pickSceneAtClientXY(e.clientX, e.clientY));
    });

    window.addEventListener("pointerup", (e) => {
      if (e.target.tagName !== "CANVAS") return;
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      const elapsed = performance.now() - downTime;
      if (dist < 14 && elapsed < 650) {
        const hitKey = pickSceneAtClientXY(e.clientX, e.clientY);
        if (hitKey) openSceneVideo(hitKey);
      }
    });
  }

  /* ==========================================================================
     6. MODE SWITCHING (LIVE MINDAR CAMERA vs. 3D SALOON PREVIEW)
     ========================================================================== */

  function mountPosterContentTo(parentId) {
    const contentRoot = document.getElementById("poster-content-root");
    const targetParent = document.getElementById(parentId);
    if (!contentRoot || !targetParent) return;
    if (contentRoot.object3D && targetParent.object3D) {
      targetParent.object3D.add(contentRoot.object3D);
      contentRoot.object3D.position.set(0, 0, 0);
      contentRoot.object3D.rotation.set(0, 0, 0);
      contentRoot.object3D.scale.set(1, 1, 1);
    }
    contentRoot.setAttribute("visible", "true");
  }

  async function startLiveAR() {
    const hasTarget = await checkMindTargetExists();
    if (!hasTarget) {
      document.getElementById("launch-overlay").classList.add("hidden");
      document.getElementById("mind-setup-modal").classList.remove("hidden");
      return;
    }

    const sceneEl = document.getElementById("ar-scene");
    document.getElementById("preview-stage").setAttribute("visible", "false");
    mountPosterContentTo("poster-target");

    appState.mode = "ar";
    appState.isTargetTracked = false;

    document.getElementById("launch-overlay").classList.add("hidden");
    document.getElementById("mind-setup-modal").classList.add("hidden");
    document.getElementById("ar-hud").classList.remove("hidden");
    document.getElementById("btn-sim-tracking").classList.add("hidden");
    updateTrackingStatusUI("searching", "Drawing camera & MindAR…");

    try {
      const mindarSystem = sceneEl.systems["mindar-image-system"];
      if (!mindarSystem) throw new Error("MindAR system not ready.");
      await mindarSystem.start();
      updateTrackingStatusUI("searching", "Scouting for RDR2 poster…");
    } catch (_) {
      updateTrackingStatusUI("lost", "Camera unavailable — reload to try again");
      showToast("Camera unavailable — reload the page");
    }
  }

  function startPreviewMode() {
    document.getElementById("preview-stage").setAttribute("visible", "true");
    mountPosterContentTo("preview-stage");

    appState.mode = "preview";
    appState.isTargetTracked = true;

    document.getElementById("launch-overlay").classList.add("hidden");
    document.getElementById("mind-setup-modal").classList.add("hidden");
    document.getElementById("ar-hud").classList.remove("hidden");
    document.getElementById("scan-reticle").classList.add("hidden");

    const simBtn = document.getElementById("btn-sim-tracking");
    simBtn.classList.remove("hidden");
    simBtn.textContent = "Simulate Target Lost";

    updateTrackingStatusUI("locked", "★ Saloon 3D Preview Active");
  }

  /* ==========================================================================
     7. BOOTSTRAP & EVENT WIRING
     ========================================================================== */

  async function initApp() {
    await loadConfig();

    // Preload Deer vs. Wolf artwork for both 3D shrine and fallback canvas reel
    const wdImg = new Image();
    wdImg.src = appState.config.wolfDeerImageSrc || "./assets/wolf_deer.jpg";
    appState.wolfDeerImg = wdImg;

    const posterInfo = await detectPosterDimensions(appState.config.posterSrc);
    applyPosterLayout(posterInfo.aspectRatio);

    const aspectEl = document.getElementById("meta-aspect-value");
    if (aspectEl) {
      aspectEl.textContent = `${posterInfo.width}×${posterInfo.height} (1 : ${posterInfo.aspectRatio.toFixed(2)})`;
    }

    const sceneEl = document.getElementById("ar-scene");
    const posterTarget = document.getElementById("poster-target");

    if (posterTarget) {
      posterTarget.addEventListener("targetFound", handleTargetFound);
      posterTarget.addEventListener("targetLost", handleTargetLost);
    }

    if (sceneEl) {
      sceneEl.addEventListener("arReady", () => {
        if (appState.mode === "ar") {
          updateTrackingStatusUI("searching", "Scouting for RDR2 poster…");
        }
      });
      sceneEl.addEventListener("arError", () => {
        if (appState.mode === "ar") {
          updateTrackingStatusUI("lost", "Camera/MindAR error — reload the page");
        }
      });

      const wireSceneReady = () => {
        setupDirectRaycaster(sceneEl);
        document.querySelectorAll(".interactive-target").forEach((el) => {
          el.addEventListener("mouseenter", () => {
            if (appState.isTargetTracked && !appState.activeSceneKey) {
              setHoveredTier(el.dataset.scene);
            }
          });
          el.addEventListener("mouseleave", () => setHoveredTier(null));
        });
      };

      if (sceneEl.hasLoaded) {
        wireSceneReady();
      } else {
        sceneEl.addEventListener("loaded", wireSceneReady);
      }
    }

    document.getElementById("btn-start-ar").addEventListener("click", startLiveAR);
    document.getElementById("btn-start-preview").addEventListener("click", startPreviewMode);
    document.getElementById("btn-modal-preview").addEventListener("click", startPreviewMode);
    document.getElementById("btn-modal-close").addEventListener("click", () => {
      document.getElementById("mind-setup-modal").classList.add("hidden");
      document.getElementById("launch-overlay").classList.remove("hidden");
    });

    const simBtn = document.getElementById("btn-sim-tracking");
    simBtn.addEventListener("click", () => {
      if (appState.isTargetTracked) {
        handleTargetLost();
        simBtn.textContent = "Simulate Target Found";
      } else {
        handleTargetFound();
        simBtn.textContent = "Simulate Target Lost";
      }
    });

    document.getElementById("btn-close-video").addEventListener("click", closeVideoOverlay);
    document.getElementById("btn-resume-video").addEventListener("click", resumeActivePlayback);

    document.getElementById("btn-play-pause").addEventListener("click", () => {
      const mp4 = getActiveMp4Element();
      if (mp4) {
        if (mp4.paused) {
          mp4.play().then(() => updatePlaybackButtons(true, mp4.muted)).catch(() => {});
        } else {
          mp4.pause();
          updatePlaybackButtons(false, mp4.muted);
        }
        return;
      }
      const fp = appState.fallbackPlayer;
      if (fp.playing) {
        stopFallbackLoop();
        updatePlaybackButtons(false, fp.muted);
      } else if (fp.sceneKey) {
        resumeActivePlayback();
      }
    });

    document.getElementById("btn-replay").addEventListener("click", () => {
      const mp4 = getActiveMp4Element();
      if (mp4) {
        mp4.currentTime = 0;
        mp4.play().then(() => updatePlaybackButtons(true, mp4.muted)).catch(() => {});
        return;
      }
      const fp = appState.fallbackPlayer;
      if (fp.sceneKey) {
        fp.elapsed = 0;
        if (!fp.playing) resumeActivePlayback();
      }
    });

    document.getElementById("btn-mute").addEventListener("click", () => {
      const mp4 = getActiveMp4Element();
      if (mp4) {
        mp4.muted = !mp4.muted;
        updatePlaybackButtons(!mp4.paused, mp4.muted);
        return;
      }
      const fp = appState.fallbackPlayer;
      fp.muted = !fp.muted;
      if (fp.gainNode) fp.gainNode.gain.value = fp.muted ? 0 : 0.042;
      updatePlaybackButtons(fp.playing, fp.muted);
    });

    for (const [key, meta] of Object.entries(SCENE_META)) {
      const v = document.getElementById(meta.videoElId);
      if (!v) continue;
      v.addEventListener("timeupdate", () => {
        if (appState.activeSceneKey !== key) return;
        const dur = v.duration || 0;
        const pct = dur > 0 ? (v.currentTime / dur) * 100 : 0;
        document.getElementById("video-progress-fill").style.width = `${pct}%`;
        document.getElementById("video-time-label").textContent = `${formatTime(v.currentTime)} / ${formatTime(dur)}`;
      });
      v.addEventListener("ended", () => {
        if (appState.activeSceneKey === key) updatePlaybackButtons(false, v.muted);
      });
      v.addEventListener("error", () => {
        if (appState.activeSceneKey === key) {
          appState.videoAvailability[key] = "fallback";
          v.classList.add("hidden");
          startFallbackScene(key);
        }
      });
    }

    document.getElementById("video-overlay").addEventListener("click", (e) => {
      if (e.target.id === "video-overlay") closeVideoOverlay();
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && appState.activeSceneKey) closeVideoOverlay();
    });

    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "preview") {
      startPreviewMode();
    }
  }

  document.addEventListener("DOMContentLoaded", initApp);
})();
