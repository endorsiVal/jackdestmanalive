import * as THREE from '../vendor/three.module.min.js';

// Rooms are scaled in the same units as Aarya and reuse Atlas' material library.
export function buildInterior(kind, mats) {
  const group = new THREE.Group();
  const box = (w,h,d,x,y,z,mat) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
    mesh.position.set(x,y,z); mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh); return mesh;
  };
  const cylinder = (r,h,x,y,z,mat) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,16),mat);
    m.position.set(x,y,z); m.castShadow = true; group.add(m); return m;
  };
  const W=kind==='mansion'?20:18, D=kind==='mansion'?21:18;
  box(W,.32,D,0,-.16,0,kind==='gym'?mats.deepSlate:mats.mosaic);
  box(W,8,.35,0,4,-D/2,mats.limestone);
  // Open front wall leaves a view into the room from the camera.
  box(.35,8,D,-W/2,4,0,mats.marble);
  box(.35,8,D,W/2,4,0,mats.marble);
  for (const x of [-W/2+.5,W/2-.5]) for (const z of [-D/2+1,0,D/2-1]) {
    cylinder(.20,7.1,x,3.55,z,mats.marbleFluted);
    box(.7,.18,.7,x,7.1,z,mats.goldLeaf);
  }
  for (let z=-D/2+2;z<D/2;z+=4) box(W-.4,.16,.25,0,7.65,z,mats.marbleBright);
  // A threshold and side jambs communicate the doorway; the camera-facing wall is cut away.
  box(3.4,.1,1,0,.06,D/2-.8,mats.marbleBright);
  for(const x of [-1.8,1.8]) box(.25,3,.35,x,1.5,D/2-.6,mats.goldLeaf);
  box(3.8,.22,.35,0,3.1,D/2-.6,mats.marbleBright);
  const routes=[];
  if(kind==='gym') {
    // Climbing faces and individual color-coded hold paths on a continuous padded floor.
    const colors=['#f04c34','#ffca38','#3092e8','#42ba64'];
    const names=['Coral','Gold','Azure','Laurel'];
    for(let i=0;i<4;i++) {
      const x=-6.3+i*4.2;
      box(3.9,6.7,.45,x,3.35,-D/2+.48,mats.limestone);
      const mat=new THREE.MeshStandardMaterial({color:colors[i],roughness:.38,metalness:.05});
      for(let j=0;j<8;j++) {
        const h=new THREE.Mesh(new THREE.SphereGeometry(.22,12,8),mat);
        h.position.set(x+Math.sin(j*1.9+i)*.58,.65+j*.72,-D/2+.83);
        h.scale.set(1.2,.65,.65); group.add(h);
      }
      routes.push({name:names[i],x, z:-D/2+1.3, color:colors[i]});
    }
    for(let z=-6;z<8;z+=3) box(W-.4,.035,.035,0,.025,z,mats.marbleDark);
    for(const x of [-6,6]) {box(2,.25,.7,x,.55,6,mats.woodBark); for(const a of [-.75,.75]) box(.12,.5,.55,x+a,.25,6,mats.antiqueBronze);}
  } else if(kind==='mansion') {
    // Deep gilt frames surround paintings already shipped with the portfolio.
    const imgs=['../assets/living/portrait.webp','../assets/living/colonnade.webp','./textures/capitol-fresco.webp','./textures/sky-fresco.webp','./textures/aarya-portrait.webp','./textures/climbing-hero.webp'];
    const loader=new THREE.TextureLoader();
    imgs.forEach((url,i)=>{
      const tex=loader.load(url); tex.colorSpace=THREE.SRGBColorSpace;
      const m=new THREE.MeshStandardMaterial({map:tex,roughness:.8});
      const x=-7.5+i*3, z=-D/2+.24;
      box(2.45,2.55,.18,x,4.2,z,mats.goldLeaf);
      box(2.20,2.30,.08,x,4.2,z+.14,m);
    });
    // Two open galleries flank the central axis; furnishings sit outside circulation.
    for(const x of [-6,6]) {
      box(4,.15,1.2,x,.48,3,mats.woodBark);
      box(.18,.48,.8,x-1.5,.24,3,mats.antiqueBronze);
      box(.18,.48,.8,x+1.5,.24,3,mats.antiqueBronze);
      for(const z of [-5,1]) cylinder(.28,5.8,x,2.9,z,mats.marbleFluted);
    }
    box(5,.09,12,0,.06,0,mats.crimsonDrapery);
    for(let x=-8;x<=8;x+=4) box(.12,.12,D-.5,x,7.7,0,mats.goldLeaf);
  } else {
    // Inspired by the published San Bruno lobby, not a replica of private workspaces.
    box(7,4.3,.12,0,3.9,-D/2+.3,mats.crimsonDrapery);
    const white=new THREE.MeshStandardMaterial({color:'#fff8ec',roughness:.5});
    const shape=new THREE.Shape(); shape.moveTo(-.65,-.85);shape.lineTo(.85,0);shape.lineTo(-.65,.85);shape.closePath();
    const mark=new THREE.Mesh(new THREE.ShapeGeometry(shape),white); mark.position.set(0,4,-D/2+.4);group.add(mark);
    box(4,.9,1.2,0,.45,-4,mats.woodBark); box(4.2,.12,1.35,0,.95,-4,mats.marbleBright);
    for(const x of [-6,6]) {
      box(3,.2,1.4,x,.9,2,mats.woodBark);
      for(const dx of [-1.2,1.2]) box(.18,.9,1,x+dx,.45,2,mats.antiqueBronze);
      for(const z of [-5,-2,1,4]) {box(.5,.6,.5,x, .3,z,mats.terracotta); const plant=new THREE.Mesh(new THREE.SphereGeometry(.48,12,8),mats.oliveFoliage);plant.position.set(x,1,z);group.add(plant);}
    }
    for(const x of [-4,0,4]) box(.2,.2,D-1,x,7.6,0,mats.antiqueBronze);
  }
  return {group,routes,width:W,depth:D};
}
