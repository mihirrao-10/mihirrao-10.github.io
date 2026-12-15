import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { gaussian } from './astronomy-materials.js';
import { stars } from './stellar-volumes.js';

export function createMonolith(scene) {
  const content = new THREE.Group(); scene.root.add(content);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, depthTest: true,
    uniforms: { ...scene.uniforms },
    vertexShader: `varying vec3 normalView,viewDirection;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.0);normalView=normalize(normalMatrix*normal);
      viewDirection=-p.xyz;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform float presence;varying vec3 normalView,viewDirection;
      void main(){vec3 n=normalize(normalView),v=normalize(viewDirection),r=reflect(-v,n);
      float diffuse=max(0.0,dot(n,normalize(vec3(-.7,.8,1.0))));
      float strip=exp(-pow(abs((r.x+.78)/.14),2.0))*(.62+.38*smoothstep(-.8,.8,r.y));
      float other=exp(-pow(abs((r.x-.65)/.10),4.0))*.45;
      float spec=pow(max(0.0,dot(n,normalize(v+normalize(vec3(-.7,.8,1.0))))),90.0);
      float fresnel=pow(1.0-max(0.0,dot(n,v)),4.0);
      float sheen=.006+.043*diffuse+.055*strip+.13*other+.065*spec+.15*fresnel;
      gl_FragColor=vec4(vec3(sheen),presence);}`,
  });
  material.userData.bodyDepth = true; scene.materials.add(material);
  const slab = new THREE.Mesh(new RoundedBoxGeometry(1.8, 4.05, .45, 4, .018), material);
  slab.userData.posterKind = 'monolith'; slab.userData.role = 'monolith'; content.add(slab);

  // A thin, tilted stream with a diffuse fringe. The shared star shader
  // advances each grain at its own orbital speed without uploading new buffers.
  const belt = stars(scene, content, 42000, 2001009, rng => {
    const angle = rng() * 2 * Math.PI;
    const spread = rng() ** 3;
    const radius = THREE.MathUtils.clamp(2 + gaussian(rng) * (.04 + .37 * spread), 1.35, 2.85);
    const height = THREE.MathUtils.clamp(gaussian(rng) * (.022 + .27 * spread), -.9, .9);
    return {
      position: [radius * Math.cos(angle), height, radius * Math.sin(angle)],
      rate: .25 / radius ** 1.5,
      size: .6 + 2.4 * rng() ** 5,
      strength: .24 + .55 * rng(),
    };
  });
  // Midtones keep foreground dust visible against the black surface.
  belt.material.uniforms.shade.value = .36;
  belt.rotation.set(.16, 0, .38);
  scene.animate = time => {
    content.rotation.set(.08, -.36 + Math.sin(time * .05) * .18, -.11 + Math.sin(time * .055) * .045);
  };
  scene.theme = 'Monolith'; scene.volumeKind = 'monolith'; scene.radius = 3.05;
  scene.proportions = [1, 4, 9];
}
