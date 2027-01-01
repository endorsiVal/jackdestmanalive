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
  const W=kind==='studio'?20:18, D=kind==='studio'?21:18;
  const matte = color => new THREE.MeshStandardMaterial({color,roughness:.9}); const steel=matte('#333943'), padding=matte('#48535b'), chalk=matte('#e9dfca'), oak=matte('#a77c50'), stone=matte('#d8c7aa'), floor=matte('#eee6d6'), green=matte('#527b58'), rug=matte('#783e37'), walnut=matte('#674836');
  box(W,.32,D,0,-.16,0,kind==='gym'?padding:kind==='studio'?walnut:floor);
  box(W,8,.35,0,4,-D/2,kind==='gym'?chalk:stone);
  // Open front wall leaves a view into the room from the camera.
  box(.35,8,D,-W/2,4,0,kind==='gym'?chalk:stone);
  box(.35,8,D,W/2,4,0,kind==='gym'?chalk:stone);
  box(W,8,.35,0,4,D/2,kind==='gym'?chalk:stone);
  box(W,.25,D,0,8.125,0,kind==='gym'?chalk:stone);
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
  } else if(kind==='studio') {
    // One lofted studio, modeled from the supplied reference photographs.
    const cream=matte('#eee9d9'), white=matte('#f5f3eb'), dark=matte('#17191d'), metal=new THREE.MeshStandardMaterial({color:'#a4a7a5',metalness:.75,roughness:.35}), orange=matte('#bd5b16'), navy=matte('#182640'), pink=new THREE.MeshStandardMaterial({color:'#fd008b',emissive:'#bb006a',emissiveIntensity:.55}), turquoise=new THREE.MeshStandardMaterial({color:'#75ffff',emissive:'#37e5ee',emissiveIntensity:1}), wood=matte('#79502e');
    // Dark wood planks, individual seams.
    for(let x=-9.5;x<10;x+=.7) box(.025,.015,D,x,.012,0,matte('#3b281c')).userData.decal=true;
    for(let z=-9;z<10;z+=3) for(let x=-9;x<9;x+=1.4) box(.7,.016,.025,x,.032,z,matte('#4a3020')).userData.decal=true;
    // Loft and under-loft entry, open to the living area.
    box(12,.3,6.2,-3.7,3.75,-7.3,white).userData.loft=true;
    box(11.98,.35,.35,-3.7,3.77,-4.18,white).userData.loft=true;
    for(let x=-9.3;x<2.3;x+=1.4) box(.09,1.15,.09,x,4.45,-4.2,metal).userData.loft=true;
    for(let y=4.05;y<=5.2;y+=.3) box(11.5,.055,.055,-3.65,y,-4.2,metal).userData.loft=true;
    box(4.8,.22,3.1,-1,4.02,-8.1,dark); box(4.5,.32,2.8,-1,4.27,-8.1,matte('#303640')); box(1.2,.18,.55,-2.3,4.53,-9,cream);
    box(.6,.7,.6,1.2,4.25,-9,metal); box(.4,.35,.4,1.2,4.65,-9,cream);
    // Ladder leans up to loft; the narrow ramp is navigable.
    for(const x of [-5.5,-4.1]) { const rail=box(.14,4.6,.14,x,2.15,-3.4,wood); rail.rotation.x=-.36; rail.userData.ladder=true; }
    for(let i=0;i<9;i++) box(1.4,.12,.28,-4.8,.34+i*.43,-2.63-i*.16,wood).userData.ladder=true;
    box(2.1,3.5,.12,-1.5,1.75,-10.25,orange); cylinder(.09,.12,-.7,1.65,-10.12,metal).rotation.x=Math.PI/2;
    const mirror=box(1.3,3.5,.12,-3.0,1.75,-4.0,metal); mirror.rotation.z=.05; box(1.15,3.3,.04,-3,1.75,-3.92,matte('#9aaeb0')).rotation.z=.05;
    // Kitchen run, black cabinets, stainless range and refrigerator.
    box(1.5,3.3,1.5,-9.0,1.65,4.6,metal); box(.07,2.8,.08,-8.19,1.6,4.6,dark);
    box(1.4,1.55,6.2,-9.1,.785,.4,dark); box(1.49,.16,6.3,-9.05,1.63,.4,white);
    box(1.36,1.5,1.4,-9.04,.78,-.3,metal); box(1.3,.08,1.35,-9.04,1.61,-.3,dark);
    box(.04,.6,.65,-8.32,.8,-.3,dark); box(.05,.4,.45,-8.27,1.15,.05,matte('#73a856'));
    box(1.2,1.4,4.5,-9.25,5.6,.1,dark); box(1.3,.2,1.6,-9.05,4.55,-.3,metal);
    // Window and wall AC at the opposite end.
    box(6.2,3.6,.08,0,4.1,10.28,white); box(5.8,3.25,.05,0,4.1,10.21,matte('#526572'));
    box(.12,3.23,.06,0,4.1,10.17,white); box(5.9,.12,.08,0,4.1,10.15,white); box(5.9,.32,.12,0,5.83,10.15,white);
    box(2.5,.75,.4,2.0,2.1,10.0,white); for(let y=1.85;y<2.4;y+=.1) box(2.3,.025,.03,2,y,9.78,metal);
    // Desk alcove, pink screen, glass-sided RGB PC and white chair.
    box(4.4,.18,1.55,5.3,1.45,-7.8,white); for(const x of [3.5,7.1]) box(.13,1.4,1.2,x,.7,-7.8,dark);
    box(1.8,1.15,.12,4.8,2.37,-8.3,dark); box(1.67,1.02,.05,4.8,2.37,-8.22,pink); box(.16,.35,.16,4.8,1.73,-8.2,metal);
    box(.95,1.1,.85,6.7,2.08,-8.1,white); box(.04,.81,.7,6.2,2.12,-8.05,matte('#4b666e'));
    for(const z of [-8.34,-7.84]) {const fan=cylinder(.24,.04,6.17,2.15,z,turquoise);fan.rotation.z=Math.PI/2;}
    box(1,.07,.35,4.8,1.57,-7.35,white); box(.25,.07,.35,5.7,1.57,-7.3,cream); box(.45,.18,.4,3.7,1.6,-7.8,dark);
    box(1.05,.25,.9,5.0,.9,-6.25,white); box(1.03,1.3,.22,5,1.55,-6.62,white); box(.9,.95,.12,5,1.64,-6.49,navy); cylinder(.12,.8,5,.45,-6.25,metal);
    // Open closet, colorful hanging clothes and shoes.
    box(1.78,3.88,.14,2,1.95,-10.16,dark); box(1.8,.1,.8,2,.65,-9.75,white); box(1.8,.1,.8,2,1.15,-9.75,white);
    for(let i=0;i<5;i++) box(.3,1.5,.22,1.3+i*.35,2.8,-9.8,matte(['#d7b82a','#161719','#585b5d','#e8e0ca','#262730'][i]));
    for(let i=0;i<5;i++) for(const y of [.2,.75,1.25]) box(.24,.15,.42,1.3+i*.32,y,-9.5,i%2?white:dark);
    // Big TV, central rug and beanbag with draped textiles.
    box(.2,2.45,5.3,9.65,1.45,1,dark); box(.09,2.2,5.0,9.52,1.45,1,matte('#090b10'));
    box(5.7,.07,7,3,.045,1,navy); box(5.45,.03,6.75,3,.099,1,matte('#cf9a69'));
    box(5.15,.03,6.45,3,.134,1,navy);
    for(let x=.9;x<5.2;x+=.65) for(let z=-1.6;z<4;z+=.7) { const flower=new THREE.Mesh(new THREE.CircleGeometry(.16,6),matte((Math.floor((x+z)*10)%2)?'#db9479':'#e2bd87')); flower.rotation.x=-Math.PI/2;flower.position.set(x,.153,z);group.add(flower); }
    const bean=new THREE.Mesh(new THREE.SphereGeometry(1.35,24,16),dark);bean.scale.set(1,.68,1.1);bean.position.set(-1,.75,2);group.add(bean);
    const blanket=box(1.6,.18,1.25,-1,1.6,1.9,cream);blanket.rotation.z=.13;box(.8,.14,1.5,-.6,1.67,2,matte('#a5a5a0')).rotation.z=-.14;
    // Warm recessed lighting; open ceiling keeps the overhead game camera usable.
    for(const x of [-6,0,6]) for(const z of [-7,0,7]) {cylinder(.24,.08,x,7.8,z,white); const light=new THREE.PointLight('#ffd7a2',.45,9,2);light.position.set(x,7.3,z);group.add(light);}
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
  group.traverse(o => { if(!o.isMesh) return; if(o.position.y>7) o.castShadow=false; if(o.userData.decal && o.material) { o.material.polygonOffset=true; o.material.polygonOffsetFactor=-1; o.material.polygonOffsetUnits=-1; } });
  group.updateMatrixWorld(true);
  const colliders=[];
  group.traverse(mesh => {
    if(!mesh.isMesh || !mesh.geometry) return;
    mesh.geometry.computeBoundingBox();
    const bounds=mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
    if(!bounds.isEmpty()) { bounds.ladder=!!mesh.userData.ladder; bounds.loft=!!mesh.userData.loft; colliders.push(bounds); }
  });
  return {group,routes,width:W,depth:D,colliders};
}
