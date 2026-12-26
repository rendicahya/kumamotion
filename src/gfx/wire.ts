// Overhead wires: a line is always one pixel wide, so far away it would be much thicker than the real cable. Let it fade instead of clotting into black specks.
import * as THREE from 'three'
export function wireMat(): THREE.LineBasicMaterial {
  const m = new THREE.LineBasicMaterial({ color: 0x0b0b0c, transparent: true, opacity: .75 })
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vFar;\nvoid main() {').replace('#include <fog_vertex>', '#include <fog_vertex>\nvFar=-mvPosition.z;')
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vFar;\nvoid main() {').replace('#include <opaque_fragment>', 'diffuseColor.a*=1.-smoothstep(80.,480.,vFar); if(diffuseColor.a<.01) discard;\n#include <opaque_fragment>')
  }
  return m
}
