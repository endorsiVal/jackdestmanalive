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
  const matte = color => new THREE.MeshStandardMaterial({color,roughness:.9}); const steel=matte('#333943'), padding=matte('#48535b'), chalk=matte('#e9dfca'), oak=matte('#a77c50'), stone=matte('#d8c7aa'), floor=matte('#eee6d6'), green=matte('#527b58'), rug=matte('#783e37'), walnut=matte('#674836');
  box(W,.32,D,0,-.16,0,kind==='gym'?padding:floor);
  box(W,8,.35,0,4,-D/2,kind==='gym'?chalk:stone);
  // Open front wall leaves a view into the room from the camera.
  if(kind !== 'mansion') {
    box(.35,8,D,-W/2,4,0,kind==='gym'?chalk:stone);
    box(.35,8,D,W/2,4,0,kind==='gym'?chalk:stone);
  } else {
    for(const side of [-1,1]) {
      const x=side*W/2;
      for(const [z,d] of [[-8.25,4.5],[0,2],[8.25,4.5]]) box(.35,8,d,x,4,z,stone);
      for(const z of [-3,3]) {
        box(.35,2,4,x,7,z,stone);
        box(.25,6,4,side*11.35,3,z,matte('#b4b8b4'));
        box(1.5,.18,4,side*10.65,.02,z,floor);
        box(1.5,.22,4,side*10.65,6.05,z,stone).castShadow=false;
        for(const dz of [-2,2]) box(1.5,6,.24,side*10.65,3,z+dz,stone);
      }
    }
  }
  if (kind === 'mansion') { for (const x of [-W/2+.5,W/2-.5]) for (const z of [-D/2+1,0]) { cylinder(.20,7.1,x,3.55,z,mats.marbleFluted); box(.7,.18,.7,x,7.1,z,mats.goldLeaf); } }
  const routes=[];
  if(kind==='gym') {
    // Climbing faces and individual color-coded hold paths on a continuous padded floor.
    const colors=['#e85c43','#e2b84c','#4285b4','#6b9a65'];
    const names=['Coral','Gold','Azure','Laurel'];
    for(let i=0;i<4;i++) {
      const x=-6.3+i*4.2;
      const panel=box(3.9,6.7,.45,x,3.35,-D/2+.48,chalk); panel.rotation.x=[-.08,.08,-.16,.10][i];
      // Low-profile angular climbing volumes give each face a distinct silhouette.
      const volumeColors=['#d8cbb5','#c9bda8','#d9d4c8','#c7d0c9'];
      const volumeMat=matte(volumeColors[i]);
      for (let j=0;j<2;j++) {
        const v=new THREE.Mesh(new THREE.ConeGeometry(.55+j*.18,.85,4),volumeMat);
        v.position.set((j ? .95 : -.95),-.85+j*2.55,.36);
        v.rotation.x=Math.PI/2; v.rotation.y=(i+j)*.31; v.castShadow=false; panel.add(v);
      }
      const mat=new THREE.MeshStandardMaterial({color:colors[i],roughness:.92,metalness:0});
      for(let j=0;j<8;j++) {
        const h=new THREE.Mesh(new THREE.IcosahedronGeometry(.19+(j%3)*.06,1),mat);
        h.position.set(Math.sin(j*1.9+i)*.58,.65+j*.72-3.35,.32);
        h.scale.set(1.2,.65,.8); h.rotation.z=j*.72; panel.add(h);
      }
      routes.push({name:names[i],x, z:-D/2+1.3, color:colors[i]});
    }
    // Edge detailing and timber kickboards articulate the connected climbing wall.
    for(const x of [-8.35,-4.2,0,4.2,8.35]) {
      box(.075,6.9,.09,x,3.5,-D/2+.84,steel).castShadow=false;
    }
    for(let i=0;i<4;i++) {
      const x=-6.3+i*4.2;
      box(3.75,.18,.2,x,.14,-D/2+.8,oak);
      // Small route-identifying plaques: matching color in a charcoal holder.
      box(.62,.42,.14,x,.54,-D/2+.84,steel);
      box(.48,.28,.05,x,.54,-D/2+.93,matte(colors[i]));
    }
    // Soft seam strips give the continuous mat a more legible cushioned edge.
    for (const x of [-8.8,8.8]) box(.22,.14,D-.4,x,.07,0,steel);
    for (const z of [-8.5,8.5]) box(W-.4,.14,.22,0,.07,z,steel);
    // Industrial trusses: slender diagonal braces, no shadow stripes on routes.
    for(const z of [-6,0,6]) for(let x=-7;x<7;x+=2) {
      const brace=box(2.15,.07,.08,x+1,7.18,z,steel);
      brace.rotation.z=(Math.floor((x+7)/2)%2===0 ? .32 : -.32);
      brace.castShadow=false;
    }
    // Chalk tubs tucked near the walls, clear of the central approach.
    for(const x of [-7.7,7.7]) {
      cylinder(.34,.42,x,.21,3.8,steel);
      cylinder(.29,.06,x,.43,3.8,matte('#f4eee3'));
    }
    for(let z=-6;z<8;z+=3) box(W-.4,.035,.035,0,.025,z,steel); for(const x of [-8.5,8.5]) for(const z of [-7,0,7]) box(.22,7,.22,x,3.5,z,steel); for(const z of [-6,0,6]) { box(W-.4,.20,.22,0,7.45,z,steel); for(const x of [-5,0,5]) {cylinder(.06,.6,x,7.1,z,steel); cylinder(.30,.12,x,6.75,z,steel);} }
    for(const x of [-6,6]) {box(2,.25,.7,x,.55,6,oak); for(const a of [-.75,.75]) box(.12,.5,.55,x+a,.25,6,mats.antiqueBronze);}
  } else if(kind==='mansion') {
    // A shallow upper gallery and wide side stair extend the walkable gallery.
    box(W-1.1,.3,3.8,0,3.45,-D/2+2.3,stone);
    box(W-1.1,.12,.12,0,4.55,-D/2+4.18,mats.goldLeaf);
    for(let x=-9;x<=9;x+=1.5) box(.09,.85,.09,x,4.08,-D/2+4.18,mats.goldLeaf);
    // Closed limestone risers and solid stringers give the stair architectural mass.
    for(let i=0;i<12;i++) {
      const z=5-i*.9, y=(i+1)*.3;
      box(2.25,y,.91,-8,y/2,z,stone);
      box(2.32,.06,.94,-8,y+.03,z,floor);
      if(i%2===0) {
        box(.13,.9,.13,-6.88,y+.45,z,mats.antiqueBronze);
        box(.23,.1,.23,-6.88,y+.92,z,mats.antiqueBronze);
      }
    }
    const rail=box(.16,.16,11.4,-6.88,2.72,.05,walnut); rail.rotation.x=.32;
    const stringer=box(.22,.35,11.4,-6.82,1.85,.05,stone); stringer.rotation.x=.32;
    // Heavy fascia, pilasters and shallow side bays imply a larger house beyond.
    box(W-1.1,.48,.3,0,3.49,-D/2+4.14,stone);
    box(W-1.1,.12,.38,0,3.22,-D/2+4.14,mats.marbleBright);
    for(const x of [-9.7,9.7]) for(const z of [-4,2,7]) {
      box(.4,6.4,.48,x,3.2,z,stone);
      box(.7,.25,.8,x,6.5,z,mats.marbleBright);
      box(.68,.22,.8,x,.12,z,mats.marbleBright);
    }
    for(const x of [-9.6,9.6]) {
      box(.45,.38,D-.4,x,7.15,0,stone);
      box(.55,.15,D-.4,x,7.45,0,mats.marbleBright);
    }
    // Deep limestone returns and cool recesses behind the open bays.
    for(const side of [-1,1]) for(const z of [-3,3]) {
      for(const dz of [-2.05,2.05]) {
        box(.55,6.1,.42,side*9.78,3.05,z+dz,stone);
        box(.75,.25,.65,side*9.72,6.1,z+dz,mats.marbleBright);
      }
      box(.65,.44,4.5,side*9.76,6.3,z,stone);
      box(.78,.12,4.65,side*9.72,6.55,z,mats.marbleBright);
    }
    // A thicker balustrade and cornice make the upper level read as masonry.
    box(W-1.1,.18,.36,0,4.58,-D/2+4.18,stone);
    box(W-1.1,.13,.48,0,7.02,-D/2+.58,mats.marbleBright);
    box(W-1.1,.28,.34,0,6.8,-D/2+.48,stone);
    const ceilingInset=new THREE.MeshStandardMaterial({color:'#eee6d6',roughness:.95,emissive:'#ad9d82',emissiveIntensity:.34});
    // Roof panels leave a central skylight and conceal the open-box ceiling.
    for(const x of [-7,7]) box(5.5,.24,D-.4,x,7.85,0,ceilingInset).castShadow=false;
    for(const z of [-8,8]) box(8.5,.24,4.5,0,7.85,z,ceilingInset).castShadow=false;
    for(const x of [-4.2,4.2]) box(.35,.22,11.5,x,7.75,0,mats.marbleBright).castShadow=false;
    // Recessed coffer beams and warm pools under the skylight.

    for(const x of [-7,7]) for(const z of [-6,-2,2,6]) {
      box(3.9,.08,3.3,x,7.70,z,ceilingInset).castShadow=false;
      for(const dz of [-1.55,1.55]) box(4.0,.12,.10,x,7.61,z+dz,mats.marbleBright).castShadow=false;
    }
    for(const x of [-6,6]) { const lamp=new THREE.PointLight('#ffd69b',1.4,12,2); lamp.position.set(x,5.8,-2); group.add(lamp); }
    // Deep gilt frames surround paintings already shipped with the portfolio.
    const imgs=['../assets/living/colonnade.webp','./textures/capitol-fresco.webp','../assets/living/portrait.webp'];
    const loader=new THREE.TextureLoader();
    imgs.forEach((url,i)=>{
      const tex=loader.load(url); tex.colorSpace=THREE.SRGBColorSpace;
      const m=new THREE.MeshStandardMaterial({map:tex,roughness:.8});
      const x=[-6,0,6][i], z=-D/2+.24, w=i===1?4.4:2.65, h=i===1?2.5:2.15;
      box(w+.3,h+.3,.18,x,5.75,z,walnut); box(w+.12,h+.12,.12,x,5.75,z+.1,mats.goldLeaf);
      box(w,h,.08,x,5.75,z+.19,m); box(.7,.12,.07,x,5.75-h/2-.18,z+.16,mats.goldLeaf);
    });
    // Lower-level gallery canvases face inward; brass picture bars mark their frames.
    for(const side of [-1,1]) for(const [j,z] of [-3,3].entries()) {
      const tex=loader.load(imgs[(j+(side===1?1:0))%imgs.length]); tex.colorSpace=THREE.SRGBColorSpace;
      const art=new THREE.MeshStandardMaterial({map:tex,roughness:.8,side:THREE.DoubleSide});
      const x=side*10.12;
      box(.14,2.18,2.82,x,3.3,z,walnut);
      box(.12,2.03,2.66,x-side*.09,3.3,z,mats.goldLeaf);
      const canvas=new THREE.Mesh(new THREE.PlaneGeometry(2.5,1.88),art);
      canvas.position.set(x-side*.17,3.3,z); canvas.rotation.y=-side*Math.PI/2; group.add(canvas);
      box(.18,.12,1.05,x-side*.24,4.55,z,mats.goldLeaf).castShadow=false;
      box(.14,.12,.45,x-side*.23,2.08,z,mats.goldLeaf).castShadow=false;
    }
    for(const x of [-9.55,9.55]) { for(const z of [-6,0,6]) box(.18,7,.38,x,3.5,z,mats.marbleBright); box(.3,.3,D,x,7.4,0,mats.marbleBright); box(.25,.3,D,x,.15,0,mats.marbleBright); } for(const x of [-6,0,6]) box(1.3,.11,.22,x,7.18,-D/2+.55,mats.goldLeaf).castShadow=false;
    for(const x of [-6,6]) {
      box(3.2,.28,1.15,x,.55,3,walnut); box(2.8,.12,1,x,.75,3,rug);
      box(.18,.48,.8,x-1.5,.24,3,mats.antiqueBronze);
      box(.18,.48,.8,x+1.5,.24,3,mats.antiqueBronze);
      for(const z of [-5,1]) { cylinder(.28,5.8,x,2.9,z,mats.marbleFluted); cylinder(.42,.16,x,.08,z,mats.marbleBright); cylinder(.42,.16,x,5.85,z,mats.marbleBright); }
    }
    box(5.2,.07,12.2,0,.04,0,walnut); box(5,.07,12,0,.09,0,rug); for(const x of [-9,9]) box(.12,.03,D-2,x,.02,0,mats.goldLeaf); for(const z of [-D/2+1,D/2-1]) box(W-2,.03,.12,0,.02,z,mats.goldLeaf); box(1.1,1.1,1.1,7,.55,-4,stone); cylinder(.3,.8,7,1.5,-4,mats.marbleBright);
    for(const x of [-9,-5,5,9]) {box(.3,7.2,.25,x,3.6,-D/2+.3,mats.marble); box(.65,.22,.4,x,7.1,-D/2+.3,mats.marbleBright);} for(let x=-8;x<=8;x+=4) box(.12,.12,D-.5,x,7.7,0,mats.marbleBright).castShadow=false;
  } else {
    // Inspired by the published San Bruno lobby, not a replica of private workspaces.
    // Architectural interpretation: a daylit atrium with a sheltered reception axis.
    const officeWall=matte('#e7e2d7'), officeOak=matte('#b58c5c');
    for(const x of [-7.3,7.3]) {
      box(3.2,.22,D-.4,x,7.8,0,officeWall).castShadow=false;
      box(.15,7.4,.15,x,3.7,-1,steel);
    }
    for(const z of [-8,8]) box(8,.22,2,0,7.8,z,officeWall).castShadow=false;
    for(const x of [-4.3,4.3]) box(.14,.24,D-.5,x,7.65,0,steel).castShadow=false;
    for(const z of [-5,0,5]) box(8.5,.12,.12,0,7.65,z,steel).castShadow=false;
    for(const x of [-8.85,8.85]) for(const z of [-5,-2,1,4]) {
      box(.16,5.7,.16,x,2.85,z,officeOak);
      box(.2,.16,2.5,x,5.8,z+1.15,officeOak);
    }
    for(const x of [-5,5]) {
      box(2.8,.12,1.15,x,.53,4.2,officeOak);
      box(2.5,.22,1,x,.7,4.2,officeWall);
      for(const dx of [-1.15,1.15]) box(.12,.52,.8,x+dx,.26,4.2,steel);
    }

    box(3,1.8,.12,0,3.9,-D/2+.3,new THREE.MeshStandardMaterial({color:'#d94035',roughness:.8}));
    const white=new THREE.MeshStandardMaterial({color:'#fff8ec',roughness:.5});
    const shape=new THREE.Shape(); shape.moveTo(-.45,-.55);shape.lineTo(.65,0);shape.lineTo(-.45,.55);shape.closePath();
    const mark=new THREE.Mesh(new THREE.ShapeGeometry(shape),white); mark.position.set(0,4,-D/2+.4);group.add(mark);
    box(4,.9,1.2,0,.45,-4,mats.woodBark); box(4.2,.12,1.35,0,.95,-4,mats.marbleBright);
    for(const x of [-6,6]) {
      box(3,.2,1.4,x,.9,2,mats.woodBark);
      for(const dx of [-1.2,1.2]) box(.18,.9,1,x+dx,.45,2,mats.antiqueBronze);
      for(const z of [-5,-2,1,4]) {box(.5,.6,.5,x, .3,z,mats.terracotta); const plant=new THREE.Mesh(new THREE.SphereGeometry(.48,12,8),mats.oliveFoliage);plant.position.set(x,1,z);group.add(plant);}
    }
    for(const x of [-8,8]) for(const z of [-7,0,7]) box(.25,7.4,.25,x,3.7,z,steel); for(const z of [-6,0,6]) box(W-.4,.2,.2,0,7.5,z,steel); for(let x=-8;x<-4;x+=.65) for(let y=1;y<5;y+=.65) { const bush=new THREE.Mesh(new THREE.IcosahedronGeometry(.38,1),green); bush.position.set(x,y,-D/2+.6); group.add(bush); } for(const x of [-4,0,4]) box(.2,.2,D-1,x,7.6,0,steel);
  }
  group.traverse(o => { if(o.isMesh && o.position.y>7) o.castShadow=false; });
  return {group,routes,width:W,depth:D};
}
